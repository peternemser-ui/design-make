import { MATERIAL_SPECIES } from '@dm/core';
import type { Design, Feature, Joint, PartInstance } from '@dm/core';
import { matRef, num, str, t } from './common.js';
import type { Answers } from './common.js';

/**
 * Table lamp: a weighted base and a cord-carrying stem.
 *
 * Construction logic (all dimensions derived, never guessed):
 * - base thickness: 30 mm for stone (standard slab), 40 mm for wood;
 *   stem length = totalHeight − base thickness, so the answered height is
 *   exact to the top of the stem.
 * - stone base is always a rectangular slab and goes to the stone shop
 *   (custom: true) regardless of the shape answer — slabs are not turned.
 * - the cord path is modeled, not implied: a steel lamp pipe carries the cord
 *   inside its bore; a turned wood stem gets a 10 mm through-bore, the base a
 *   matching through-hole, and block/slab bases a 10 × 6 mm exit slot milled
 *   in the underside so the lamp sits flat with the cord under it.
 * - mounting hardware by material pair: steel pipe → threaded-rod joint
 *   (lamp-pipe kit: locknuts + washers); wood stem on wood base →
 *   glued round tenon (mortise-tenon); wood stem on stone → epoxied
 *   threaded insert.
 */
export function generateTableLamp(a: Answers, id: string): Design {
  const totalH = num(a, 'totalHeight');
  const baseSize = num(a, 'baseSize');
  const shadeDia = num(a, 'shadeDiameter');
  const baseSpecies = str(a, 'baseMaterial');
  const stemStyle = str(a, 'stemStyle');

  const baseInfo = MATERIAL_SPECIES[baseSpecies];
  if (!baseInfo) throw new Error(`wizard: unknown base species "${baseSpecies}"`);
  const isStone = baseInfo.class === 'stone';
  const baseShape = isStone ? 'block' : str(a, 'baseShape'); // stone is always a sawn block
  const steel = stemStyle === 'steel-pipe';

  const BASE_T = isStone ? 30 : 40;
  const stemLen = totalH - BASE_T;
  // Steel: a 10 mm OD lamp pipe passes through the base, so the base hole is
  // 14 mm for clearance. Wood: only the cord passes, 10 mm.
  const centerHoleDia = steel ? 14 : 10;
  const CORD_BORE = 10;

  /* ------------------------------- stem ------------------------------- */
  let stem: PartInstance;
  if (steel) {
    stem = {
      id: 'stem',
      name: 'Steel lamp pipe (1/8 IP)',
      role: 'stem',
      material: matRef('mild-steel'),
      // 1/8 IP lamp pipe: ~10 mm OD, cord runs inside the ~7 mm bore.
      solid: { kind: 'tube', outerDiameter: 10, wallThickness: 1.5, length: stemLen },
      transform: t(0, BASE_T, 0),
    };
  } else {
    const stemSpecies = str(a, 'stemWoodSpecies');
    const stemInfo = MATERIAL_SPECIES[stemSpecies];
    if (!stemInfo) throw new Error(`wizard: unknown stem species "${stemSpecies}"`);
    const R = num(a, 'stemDiameter') / 2;
    // A classic vase profile as radius fractions of the widest bead. The
    // slimmest neck is 0.52·R; at the 32 mm minimum diameter that is 8.3 mm,
    // comfortably over the 5 mm cord-bore radius.
    const profile = [
      { y: 0, radius: R },
      { y: stemLen * 0.06, radius: R * 0.8 },
      { y: stemLen * 0.3, radius: R * 0.62 },
      { y: stemLen * 0.55, radius: R * 0.52 },
      { y: stemLen * 0.8, radius: R * 0.66 },
      { y: stemLen, radius: R * 0.58 },
    ];
    stem = {
      id: 'stem',
      name: `Turned ${stemInfo.name.toLowerCase()} stem`,
      role: 'stem',
      material: matRef(stemSpecies),
      finish: 'danish-oil',
      solid: { kind: 'turned', length: stemLen, profile, boreDiameter: CORD_BORE },
      transform: t(0, BASE_T, 0),
      // Species the home center does not stock are turned by a lathe shop.
      custom: stemInfo.homeCenterCommon ? undefined : true,
    };
  }

  /* ------------------------------- base ------------------------------- */
  const c = baseSize / 2;
  // Underside cord-exit slot: from the center hole to the edge, so the base
  // sits flat on the table with the cord routed beneath it.
  const exitSlot: Feature = {
    kind: 'slot',
    face: 'bottom',
    u: baseSize * 0.75, // slot center: spans u ∈ [size/2, size]
    v: c,
    length: baseSize / 2,
    width: 10,
    alongU: true,
    depth: 6,
  };

  let base: PartInstance;
  if (isStone) {
    const features: Feature[] = [
      { kind: 'hole', face: 'top', u: c, v: c, diameter: centerHoleDia }, // through
      { kind: 'hole', face: 'bottom', u: c, v: c, diameter: 22, depth: 8 }, // locknut recess
      exitSlot,
    ];
    base = {
      id: 'base',
      name: `${baseInfo.name} base block`,
      role: 'base',
      material: matRef(baseSpecies),
      finish: 'stone-sealer',
      solid: { kind: 'slab', length: baseSize, width: baseSize, thickness: BASE_T, edgeProfile: 'eased', features },
      transform: t(-c, 0, -c),
      custom: true, // stone work is a fabrication job
    };
  } else if (baseShape === 'block') {
    const features: Feature[] = [
      { kind: 'hole', face: 'top', u: c, v: c, diameter: centerHoleDia }, // through
      exitSlot,
      { kind: 'roundover', radius: 3 },
    ];
    if (steel) {
      features.push({ kind: 'hole', face: 'bottom', u: c, v: c, diameter: 22, depth: 8 }); // locknut recess
    } else {
      features.push({ kind: 'hole', face: 'top', u: c, v: c, diameter: 25, depth: 20 }); // tenon mortise, concentric counterbore
    }
    base = {
      id: 'base',
      name: `${baseInfo.name} base block`,
      role: 'base',
      material: matRef(baseSpecies),
      finish: 'danish-oil',
      solid: { kind: 'board', length: baseSize, width: baseSize, thickness: BASE_T, features, grainMatters: true },
      transform: t(-c, 0, -c),
    };
  } else {
    // Turned disc, bored through on the axis. Turned solids carry no face
    // features, so the cord exit is a drilling note on the joint instead.
    base = {
      id: 'base',
      name: `${baseInfo.name} base disc`,
      role: 'base',
      material: matRef(baseSpecies),
      finish: 'danish-oil',
      solid: {
        kind: 'turned',
        length: BASE_T,
        profile: [
          { y: 0, radius: c },
          { y: BASE_T - 6, radius: c },
          { y: BASE_T, radius: c - 4 }, // eased top edge
        ],
        boreDiameter: centerHoleDia,
      },
      transform: t(0, 0, 0),
      custom: baseInfo.homeCenterCommon ? undefined : true,
    };
  }

  /* ------------------------------- joint ------------------------------- */
  let joint: Joint;
  if (steel) {
    joint = {
      id: 'jt-stem-base',
      kind: 'threaded-rod',
      a: { partId: 'base', face: 'top' },
      b: { partId: 'stem' },
      fastenerCount: 2,
      note:
        'Lamp-pipe kit: locknut and washer above and below the base; the cord runs inside the pipe.' +
        (baseShape === 'disc' ? ' Drill a 10 mm cord exit from the bore to the disc edge on the underside.' : ''),
    };
  } else if (isStone) {
    // Threaded inserts seat in wood/sheet only — stone takes a threaded rod
    // (epoxied nipple) per the joint rules, the same hardware the note says.
    joint = {
      id: 'jt-stem-base',
      kind: 'threaded-rod',
      a: { partId: 'base', face: 'top' },
      b: { partId: 'stem' },
      fastenerCount: 1,
      note: 'Epoxy a threaded lamp nipple into the stone; the stem threads on and the cord passes through it into the underside slot.',
    };
  } else {
    joint = {
      id: 'jt-stem-base',
      kind: 'mortise-tenon',
      a: { partId: 'base', face: 'top' },
      b: { partId: 'stem' },
      note:
        'Turn a 25 mm round tenon on the stem foot and glue it into the base mortise; the 10 mm cord bore continues through both.' +
        (baseShape === 'disc' ? ' Drill a 10 mm cord exit from the bore to the disc edge on the underside.' : ''),
    };
  }

  return {
    schemaVersion: 1,
    id,
    units: 'mm',
    meta: {
      name: 'Table lamp',
      archetype: 'table-lamp',
      description:
        `Fits a ${shadeDia} mm shade on a standard harp. Socket, harp, cord set and the mounting hardware ` +
        'are off-the-shelf lamp parts; the shade is bought, not built.',
    },
    parts: [base, stem],
    joints: [joint],
    groups: [
      { id: 'base-group', name: 'Base', partIds: ['base'] },
      { id: 'stem-group', name: 'Stem', partIds: ['stem'] },
    ],
    // Nudge assumption: a firm cord tug / shade adjustment, ~0.25 kg of
    // sideways pull at the top, must not tip the lamp. (A 2 kg pull tips any
    // table lamp ever made — the check would just always fail.)
    loads: { tipPullKg: 0.25 },
  };
}
