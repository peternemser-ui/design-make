# Design+Make

Design your own furniture — a lamp, a bookcase, a dining table, garage shelving — in a
guided 3D studio, check that it will actually stand up, and turn the design into the
cheapest buildable order: optimized cut lists, shopping lists for the stores that carry
the parts, fabrication quotes for the pieces no store sells, the full economics, and a
complete assembly instruction kit.

From marble to steel: if a home center, lumber yard, metal supplier or stone fabricator
can sell it, Design+Make can spec it.

## What it does

1. **Guide** — archetype wizards (table lamp, bookcase, table/bench, storage shelving)
   ask the questions a good shop assistant would: dimensions, materials, how it joins,
   what it must carry. Free-form parametric components for everything else.
2. **Model** — one validated parametric design: boards, panels, tubes, slabs, turned
   profiles, extrusions; machining features; real joinery (dados, cam locks, pocket
   screws, mortise-and-tenon, welds) with material-compatibility rules.
3. **Check** — engineering sanity before money is spent: shelf sag against span limits,
   tipping stability, leg buckling, stone span rules — each check names its formula and
   shows its numbers.
4. **Buy** — the hard core: a cut-list and sourcing optimizer that nests every cut into
   purchasable stock (kerf-aware, grain-aware, 1D sticks and 2D sheets), then picks the
   purchase mix that minimizes cost across retailers. Output: per-retailer shopping
   lists with search links, nesting diagrams, waste percentages against the theoretical
   lower bound.
5. **Make** — parts no store sells (turned stone, CNC outlines, welded frames) become a
   professional RFQ package with orthographic drawings, tolerances and material specs,
   ready to send to a local fabrication shop.
6. **Assemble** — the design exports a complete step-by-step instruction document
   (assembly order derived from the joint graph), in the Assembly Atlas instruction
   schema, plus cost and weight reports.

All catalog prices are **indicative seed data** — structured, realistic, user-editable —
never live quotes. The system runs fully offline; retailer links are plain search URLs
you open wherever you like. There is no AI anywhere in the pipeline: wizards are rules,
checks are formulas, optimization is algorithms.

## Packages

| Package | What it does |
|---|---|
| `@dm/core` | The design model: parts, parametric solids, features, joints, materials, loads; validation; payload types |
| `@dm/geometry` | Meshes for the 3D studio, exact volumes/masses/centroids, bounds, footprints, orthographic drawings |
| `@dm/catalog` | The stock catalog: lumber, sheet goods, metals, stone, hardware, finishes, with retailer availability |
| `@dm/joinery` | Joint rules, material compatibility, tools, hardware consumption, assembly ordering |
| `@dm/structure` | The engineering checks, with cited formulas and real numbers in every verdict |
| `@dm/optimize` | Cut nesting (1D + guillotine 2D) and cross-retailer sourcing optimization |
| `@dm/wizard` | The guided archetypes and the free-form component factory |
| `@dm/export` | Shopping lists, cost reports, RFQ packages with drawings, instruction-kit export |
| `@dm/app` | The studio: wizard flow, 3D viewport with exploded view, structure panel, buy/make dashboards |

## Quick start

```bash
npm install
npm test          # the whole suite, optimizer optimality proofs included
npm run demo      # three designs end-to-end → output/ (shopping lists, RFQs, instructions)
npm run app:dev   # the studio
```

## Example journey

> "I want a lamp with a marble base."

The lamp wizard asks for base shape and stone, stem (turned walnut or steel lamp pipe),
shade size, overall height. The structure check confirms the base keeps it stable. The
optimizer sends the steel pipe, wiring kit and felt pads to the shopping list — and the
marble disc, which no store sells, to an RFQ for the local stone fabricator, drawing
included. The export tab hands you the instruction kit for the evening it all arrives.

## Roadmap

- 2D nesting upgrades (non-guillotine, offcut reuse across projects)
- Hardware-store inventory import (user-supplied CSV price books)
- More archetypes: desks, bed frames, wall units, workbenches
- Animated assembly previews driven by the instruction export

## License

MIT
