# Architecture

## One design, every consequence

```
            guided wizards / free-form factory (@dm/wizard)
                              │
                              ▼
                    ┌──────────────────┐
                    │      Design      │   parts (parametric solids + features)
                    │    (@dm/core)    │   joints · materials · loads
                    └──────────────────┘
          ┌───────────────┼───────────────────┬────────────────┐
          ▼               ▼                   ▼                ▼
   3D studio view   structural checks   cut requirements   assembly order
   (@dm/geometry)   (@dm/structure)     (@dm/optimize)     (@dm/joinery)
          │               │                   │                │
          │               │         ┌─────────┴───────┐        │
          │               │         ▼                 ▼        ▼
          │               │   purchasable cuts   RFQ parts   instruction kit
          │               │   nested into stock  (drawings   (Assembly Atlas
          │               │   (@dm/catalog)      via         schema)
          │               │         │            geometry)   (@dm/export)
          ▼               ▼         ▼                 ▼        
        the studio app (@dm/app): design · check · buy · make
```

Boundaries that carry the design:

1. **The Design is the only source of truth.** Wizards produce it, the inspector edits
   it, and everything else — meshes, checks, cuts, quotes, instructions — is a pure
   function of it. Nothing downstream stores private state about a design.
2. **Checks never guess.** A structural check without a declared load reports `n/a`,
   not a pass. Every verdict carries its formula (`basis`) and its numbers (`detail`),
   so a user can disagree with the engineering, not with a black box.
3. **The catalog is data, not a service.** Stock items, prices and retailer
   availability are indicative, versioned, user-editable seed records. Retailer
   integration is a search URL, generated offline. Nothing phones home.
4. **Buildable vs. fabricated is a property, not a feature.** Any part the cut
   optimizer cannot source from catalog stock — turned stone, CNC outlines, welded
   frames, anything marked `custom` — flows to the RFQ package with the same drawings
   and tolerances a shop would expect. The two paths add up to the whole bill of
   materials, always.

## The optimizer

`cutRequirements` flattens the design (quantity copies included) into cuts, each tagged
linear / sheet / slab with grain constraints. `planCuts` then:

- groups by material and cross-section, matching catalog stock within tolerance
  (nominal-vs-actual lumber sizes are modeled correctly: a "2×4" is 38 × 89 mm);
- nests linear cuts by first-fit-decreasing with a swap-improvement pass, kerf between
  neighbors; sheets by guillotine shelf nesting with rotation only where grain allows;
- chooses the purchase mix (which lengths, which sheets, how many) by bounded exact
  search on small groups and guided local search beyond, minimizing dollars, not
  offcuts — waste is reported, cost is optimized;
- reports stats against the no-waste lower bound and a deterministic hash (same design,
  same plan, every run).

The test suite holds the optimizer to brute-force optimality on small instances, exact
kerf arithmetic, geometric non-overlap, grain respect, and determinism.

## The structural checks

Simply-supported uniform-load deflection (5wL⁴/384EI) for shelves and tops against
span/360 and a visible-sag threshold; overturning vs. restoring moments for tipping
(center of mass from real part masses — tube walls, turned profiles and stone density
included); Euler buckling for slender legs; conservative span rules for stone. The
engineering table cites typical published values per species; the point is honest
guidance at design time, not a stamp — and the reports say exactly that.

## The instruction export

`@dm/joinery` orders assembly from the joint graph (floor-supporting parts first, then
connectivity), and `@dm/export` turns the stages into a step-by-step instruction
document in the Assembly Atlas schema (schemaVersion 1): parts and quantities per step,
tools from the joint rules, auto-attached warnings (two-person lifts, anti-tip
anchoring, stone handling). A design leaves the system with everything needed to buy
it, make it, and put it together.
