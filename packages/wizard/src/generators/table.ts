import { MATERIAL_SPECIES } from '@dm/core';
import type { Design, Group, Joint, PartInstance } from '@dm/core';
import { flatZ, matRef, num, onEdgeX, onEdgeZ, str, t, upright } from './common.js';
import type { Answers } from './common.js';

/**
 * Table: a top (solid-wood glue-up or fabricated stone slab) on one of three
 * bases (tapered wood legs + aprons, welded steel frame, bolt-on hairpins).
 *
 * Honest dimensioning:
 * - the kind sets the height (dining 745, coffee 430, console 800, bench 440)
 *   and the top is 30 mm thick, so leg length = height − 30 exactly.
 * - a glue-up is modeled as the individual boards you actually glue:
 *   k = max(2, ceil(W / 140)) boards of width W / k, edge-joined with
 *   adhesive joints — not one impossibly wide board.
 * - legs sit with their outer faces inset 40 mm (the overhang) from the top
 *   edge, so apron/rail length = top dimension − 2·overhang − 2·leg size.
 *   That is the length you cut, not an approximation.
 * - tapered wood legs are listed as the 70 mm square blanks you buy and cut;
 *   the decorative taper on the two inside faces is a shaping step (see
 *   meta.description), so the cut list stays truthful.
 * - the welded steel frame (38 mm square tube) is marked custom and goes out
 *   as a weld-fab job; hairpin legs are purchased hardware that bolt on.
 */
export function generateTable(a: Answers, id: string): Design {
  const kind = str(a, 'kind');
  const L = num(a, 'topLength');
  const W = num(a, 'topWidth');
  const topStyle = str(a, 'topStyle');
  const legStyle = str(a, 'legStyle');
  const duty = num(a, 'dutyKg');

  const HEIGHTS: Record<string, number> = { dining: 745, coffee: 430, console: 800, bench: 440 };
  const NAMES: Record<string, string> = { dining: 'Dining table', coffee: 'Coffee table', console: 'Console table', bench: 'Bench' };
  const kindH = HEIGHTS[kind] ?? 745;
  const stone = topStyle === 'stone-slab';
  // Wood tops are 44 mm — surfaced 8/4, the thickness lumber yards actually
  // sell, so every glue-up strip comes straight off yard stock. Stone tops
  // are 30 mm — the "3 cm" slab standard stone shops fabricate.
  const TOP_T = stone ? 30 : 44;
  const O = 40; // top overhang past the leg outer face, all four sides
  const legH = kindH - TOP_T;
  const apronW = kindH < 500 ? 70 : 90; // lower tables take a shallower apron
  const APRON_T = 19;
  const woodSpecies = stone ? 'red-oak' : str(a, 'woodSpecies'); // stone top rides on an oak base
  const woodInfo = MATERIAL_SPECIES[woodSpecies];
  if (!woodInfo) throw new Error(`wizard: unknown top species "${woodSpecies}"`);

  const parts: PartInstance[] = [];
  const joints: Joint[] = [];

  /* -------------------------------- top -------------------------------- */

  const topIds: string[] = [];
  let boardCount = 0;
  let boardW = 0;
  if (stone) {
    const stoneSpecies = str(a, 'stoneSpecies');
    const stoneInfo = MATERIAL_SPECIES[stoneSpecies];
    if (!stoneInfo) throw new Error(`wizard: unknown stone species "${stoneSpecies}"`);
    parts.push({
      id: 'top',
      name: `${stoneInfo.name} slab top`,
      role: 'top',
      material: matRef(stoneSpecies),
      finish: 'stone-sealer',
      solid: { kind: 'slab', length: L, width: W, thickness: TOP_T, edgeProfile: 'eased' },
      transform: t(-L / 2, legH, -W / 2),
      custom: true, // templated and cut by the stone shop
    });
    topIds.push('top');
  } else {
    boardCount = Math.max(2, Math.ceil(W / 140));
    boardW = W / boardCount;
    for (let i = 1; i <= boardCount; i++) {
      const pid = `top-board-${i}`;
      parts.push({
        id: pid,
        name: `Top board ${i} of ${boardCount}`,
        role: 'top',
        material: matRef(woodSpecies),
        finish: 'danish-oil',
        solid: { kind: 'board', length: L, width: boardW, thickness: TOP_T, grainMatters: true },
        transform: t(-L / 2, legH, -W / 2 + (i - 1) * boardW),
      });
      topIds.push(pid);
      if (i > 1) {
        joints.push({
          id: `jt-glue-${i - 1}`,
          kind: 'adhesive',
          a: { partId: `top-board-${i - 1}` },
          b: { partId: pid },
          note: 'Edge glue-up — alternate the growth rings, clamp, and flatten',
        });
      }
    }
  }

  /* -------------------------------- base -------------------------------- */

  const baseIds: string[] = ['leg'];
  const legT = legStyle === 'steel-square-tube' ? 38 : 70;
  // Corner placements for an UPRIGHT solid (box: x ∈ [px − legT, px],
  // z ∈ [pz, pz + legT]); order front-left, front-right, back-left, back-right.
  const corners = [
    upright(-L / 2 + O + legT, 0, -W / 2 + O),
    upright(L / 2 - O, 0, -W / 2 + O),
    upright(-L / 2 + O + legT, 0, W / 2 - O - legT),
    upright(L / 2 - O, 0, W / 2 - O - legT),
  ];
  const [c0, ...cRest] = corners;
  if (!c0) throw new Error('unreachable');

  if (legStyle === 'hairpin') {
    // Purchased hardware: modeled as the mounting envelope (a 10 mm rod),
    // bought as a finished item — see the shopping list, not the cut list.
    const inX = L / 2 - 80;
    const inZ = W / 2 - 80;
    parts.push({
      id: 'leg',
      name: 'Hairpin leg (purchased, three-rod)',
      role: 'leg',
      material: matRef('mild-steel'),
      solid: { kind: 'rod', diameter: 10, length: legH },
      transform: t(-inX, 0, -inZ),
      qty: 4,
      copyTransforms: [t(inX, 0, -inZ), t(-inX, 0, inZ), t(inX, 0, inZ)],
    });
    if (stone) {
      joints.push({
        id: 'jt-legs-top',
        kind: 'adhesive',
        a: { partId: 'top' },
        b: { partId: 'leg' },
        note: 'Stone shop drills 8 mm anchor holes; epoxy the plate studs — never screw into stone',
      });
    } else {
      for (const pid of [`top-board-1`, `top-board-${boardCount}`]) {
        joints.push({
          id: `jt-legs-${pid}`,
          kind: 'bracket',
          a: { partId: pid },
          b: { partId: 'leg' },
          fastenerCount: 5,
          note: 'Hairpin mounting plate, 5 wood screws per leg — keep 25 mm from the board edge',
        });
      }
    }
  } else if (legStyle === 'steel-square-tube') {
    parts.push({
      id: 'leg',
      name: 'Steel leg, 38 mm square tube',
      role: 'leg',
      material: matRef('mild-steel'),
      finish: 'powder-coat',
      solid: { kind: 'profile', profile: 'square-tube', a: 38, b: 38, wallThickness: 1.6, length: legH },
      transform: c0,
      qty: 4,
      copyTransforms: cRest,
      custom: true, // part of the welded frame
    });
    const longLen = L - 2 * O - 2 * legT;
    const shortLen = W - 2 * O - 2 * legT;
    const railSolid = (len: number) =>
      ({ kind: 'profile', profile: 'square-tube', a: 38, b: 38, wallThickness: 1.6, length: len }) as const;
    const rails: Array<{ id: string; name: string; len: number; tr: ReturnType<typeof t> }> = [
      { id: 'rail-front', name: 'Front rail', len: longLen, tr: t(-L / 2 + O + legT, legH - 38, -W / 2 + O) },
      { id: 'rail-back', name: 'Back rail', len: longLen, tr: t(-L / 2 + O + legT, legH - 38, W / 2 - O - 38) },
      { id: 'rail-left', name: 'Left rail', len: shortLen, tr: flatZ(-L / 2 + O + 38, legH - 38, -W / 2 + O + legT) },
      { id: 'rail-right', name: 'Right rail', len: shortLen, tr: flatZ(L / 2 - O, legH - 38, -W / 2 + O + legT) },
    ];
    for (const r of rails) {
      parts.push({
        id: r.id,
        name: r.name,
        role: 'apron',
        material: matRef('mild-steel'),
        finish: 'powder-coat',
        solid: railSolid(r.len),
        transform: r.tr,
        custom: true,
      });
      baseIds.push(r.id);
      joints.push({
        id: `jt-weld-${r.id}`,
        kind: 'weld',
        a: { partId: 'leg' },
        b: { partId: r.id },
        note: 'Fillet weld both ends, ground smooth — fab-shop work',
      });
    }
    if (stone) {
      for (const r of ['rail-front', 'rail-back']) {
        joints.push({
          id: `jt-top-${r}`,
          kind: 'adhesive',
          a: { partId: r },
          b: { partId: 'top' },
          note: 'Silicone beads on the rails — stone must float, never hard-fixed',
        });
      }
    } else {
      for (let i = 1; i <= boardCount; i++) {
        const zc = -W / 2 + (i - 0.5) * boardW;
        joints.push({
          id: `jt-top-${i}`,
          kind: 'bolt-through',
          a: { partId: zc < 0 ? 'rail-front' : 'rail-back' },
          b: { partId: `top-board-${i}` },
          fastenerCount: 2,
          note: 'Bolt up through pre-drilled rail holes into threaded inserts in the board',
        });
      }
    }
  } else {
    // Tapered wood legs with aprons.
    parts.push({
      id: 'leg',
      name: 'Tapered leg (70 mm square blank)',
      role: 'leg',
      material: matRef(woodSpecies),
      finish: 'danish-oil',
      solid: { kind: 'board', length: legH, width: 70, thickness: 70, grainMatters: true },
      transform: c0,
      qty: 4,
      copyTransforms: cRest,
    });
    const longLen = L - 2 * O - 2 * legT;
    const shortLen = W - 2 * O - 2 * legT;
    const apronSolid = (len: number) =>
      ({ kind: 'board', length: len, width: apronW, thickness: APRON_T, grainMatters: true }) as const;
    // Apron tops sit flush under the top (y = legH), outer faces flush with
    // the leg outer faces.
    const aprons: Array<{ id: string; name: string; len: number; tr: ReturnType<typeof t> }> = [
      { id: 'apron-front', name: 'Front apron', len: longLen, tr: onEdgeX(-L / 2 + O + legT, legH, -W / 2 + O) },
      { id: 'apron-back', name: 'Back apron', len: longLen, tr: onEdgeX(-L / 2 + O + legT, legH, W / 2 - O - APRON_T) },
      { id: 'apron-left', name: 'Left apron', len: shortLen, tr: onEdgeZ(-L / 2 + O + APRON_T, legH, -W / 2 + O + legT) },
      { id: 'apron-right', name: 'Right apron', len: shortLen, tr: onEdgeZ(L / 2 - O, legH, -W / 2 + O + legT) },
    ];
    for (const ap of aprons) {
      parts.push({
        id: ap.id,
        name: ap.name,
        role: 'apron',
        material: matRef(woodSpecies),
        finish: 'danish-oil',
        solid: apronSolid(ap.len),
        transform: ap.tr,
      });
      baseIds.push(ap.id);
      joints.push({
        id: `jt-${ap.id}-legs`,
        kind: 'pocket-screw',
        a: { partId: 'leg' },
        b: { partId: ap.id },
        fastenerCount: 4,
        note: 'Two pocket screws per end, pockets on the apron inside face',
      });
    }
    if (stone) {
      for (const apId of ['apron-front', 'apron-back']) {
        joints.push({
          id: `jt-top-${apId}`,
          kind: 'adhesive',
          a: { partId: apId },
          b: { partId: 'top' },
          note: 'Silicone beads on the apron tops — stone must float, never hard-fixed',
        });
      }
    } else {
      for (let i = 1; i <= boardCount; i++) {
        const zc = -W / 2 + (i - 0.5) * boardW;
        joints.push({
          id: `jt-top-${i}`,
          kind: 'bracket',
          a: { partId: zc < 0 ? 'apron-front' : 'apron-back' },
          b: { partId: `top-board-${i}` },
          fastenerCount: 2,
          note: 'Figure-eight tabletop fasteners — they let the solid top move with the seasons',
        });
      }
    }
    if (kind === 'bench') {
      // A low stretcher between the short aprons stiffens a bench against
      // the racking a seated person puts into it.
      const stretcherLen = L - 2 * O - 2 * APRON_T;
      const stretcherTopY = Math.round(legH * 0.4);
      parts.push({
        id: 'stretcher',
        name: 'Center stretcher',
        role: 'stretcher',
        material: matRef(woodSpecies),
        finish: 'danish-oil',
        solid: { kind: 'board', length: stretcherLen, width: 70, thickness: APRON_T, grainMatters: true },
        transform: onEdgeX(-L / 2 + O + APRON_T, stretcherTopY, -APRON_T / 2),
      });
      baseIds.push('stretcher');
      for (const apId of ['apron-left', 'apron-right']) {
        joints.push({
          id: `jt-stretcher-${apId}`,
          kind: 'pocket-screw',
          a: { partId: apId },
          b: { partId: 'stretcher' },
          fastenerCount: 2,
          note: 'Two pocket screws into the apron face',
        });
      }
    }
  }

  /* ------------------------------- design ------------------------------- */

  const groups: Group[] = [
    { id: 'top-group', name: 'Top', partIds: topIds },
    { id: 'base-group', name: 'Base', partIds: baseIds },
  ];

  const description = [
    stone
      ? 'The stone top is templated and cut by a stone fabricator; everything else is home work.'
      : 'The top is a solid-wood glue-up: edge-glue the listed boards, clamp, then flatten.',
    legStyle === 'tapered-wood'
      ? 'Tapered legs are cut from the listed 70 mm square blanks — taper the two inside faces below the apron line with a simple saw jig.'
      : legStyle === 'steel-square-tube'
        ? 'The steel base is welded as one frame by a fabrication shop, then powder-coated.'
        : 'Hairpin legs are purchased finished and screw straight to the underside.',
  ].join(' ');

  return {
    schemaVersion: 1,
    id,
    units: 'mm',
    meta: {
      name: NAMES[kind] ?? 'Table',
      archetype: 'table',
      description,
    },
    parts,
    joints,
    groups,
    // Top duty straight from the wizard answer — drives the sag, leg and
    // joint checks downstream.
    loads: { topLoadKg: duty },
  };
}
