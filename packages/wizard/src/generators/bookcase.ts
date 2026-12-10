import { MATERIAL_SPECIES } from '@dm/core';
import type { Design, Feature, Joint, JointKind, PartInstance, SolidSpec } from '@dm/core';
import { backUp, bool, matRef, num, str, t, upright } from './common.js';
import type { Answers } from './common.js';

/**
 * Bookcase: two sides, a fixed bottom and top, N evenly spaced shelves, and
 * an optional 6 mm back set into rabbets.
 *
 * Honest dimensioning — the arithmetic the cut list and the tests rely on:
 * - panel thickness t: 18 mm sheet goods, 19 mm solid wood.
 * - dado construction: every housed panel (bottom + shelves) sits in a 6 mm
 *   deep dado in each side, and the top sits in 6 mm rabbets at the side
 *   tops, so housed length = W − 2t + 2·DADO_DEPTH. Dado width equals the
 *   panel thickness (exact fit, glued).
 * - cam-lock / pocket-screw construction: panels butt between the sides, so
 *   housed length = W − 2t. Cam locks add real machining: 15 mm cam housings
 *   bored in each panel underside and 5 mm stud pilots in the side faces.
 * - back panel: 6 mm, set into rabbets (width 6, depth t/2) along the sides'
 *   rear inside edges → back width = W − 2t + 2·(t/2) = W − t. Shelves give
 *   up that 6 mm of depth so the back sits flush: shelf depth = D − 6.
 * - bottom sits 60 mm off the floor (kick space); shelves divide the space
 *   between bottom and top into equal clear openings.
 *
 * Side orientation: sides stand UPRIGHT (rz 90), which maps the local +Y
 * (thickness) face to world −X. That makes the left side's inner face its
 * local 'bottom' and the right side's inner face its local 'top' — all side
 * features are cut on those inner faces.
 */
export function generateBookcase(a: Answers, id: string): Design {
  const W = num(a, 'width');
  const H = num(a, 'height');
  const D = num(a, 'depth');
  const N = Math.round(num(a, 'shelfCount'));
  const species = str(a, 'material');
  const hasBack = bool(a, 'hasBack');
  const construction = str(a, 'construction');
  const duty = num(a, 'dutyKg');

  const info = MATERIAL_SPECIES[species];
  if (!info) throw new Error(`wizard: unknown case species "${species}"`);
  const solidWood = info.class === 'solid-wood';
  const T = solidWood ? 19 : 18;
  const BACK_T = 6;
  const KICK = 60;
  const DADO_DEPTH = 6; // ~t/3, the furniture-maker's rule

  const dado = construction === 'dado';
  const camLock = construction === 'cam-lock';
  const housedLen = dado ? W - 2 * T + 2 * DADO_DEPTH : W - 2 * T;
  const shelfDepth = hasBack ? D - BACK_T : D;
  const grain = solidWood || species === 'baltic-birch-ply' || species === 'sande-ply';
  const finish = solidWood ? ('danish-oil' as const)
    : species === 'mdf' ? ('paint' as const)
    : species === 'melamine' ? undefined
    : ('polyurethane' as const);
  const mat = matRef(species);

  // Housed horizontal panels (everything except the top, which is joined
  // differently under dado construction): underside heights.
  const interior = H - T - (KICK + T);
  const gap = (interior - N * T) / (N + 1);
  const housed: Array<{ id: string; y: number; name: string }> = [
    { id: 'bottom', y: KICK, name: 'Bottom shelf' },
  ];
  for (let k = 0; k < N; k++) {
    housed.push({ id: `shelf-${k + 1}`, y: KICK + T + (k + 1) * gap + k * T, name: `Shelf ${k + 1}` });
  }
  const topY = H - T;

  /* ------------------------------ features ------------------------------ */

  const sideFeatures = (inner: 'top' | 'bottom'): Feature[] => {
    const fs: Feature[] = [];
    if (dado) {
      // One dado per housed panel; `at` is the dado centerline up the side
      // (side local u runs floor → top since the side's position.y is 0).
      for (const h of housed) {
        fs.push({ kind: 'dado', face: inner, alongU: false, at: h.y + T / 2, width: T, depth: DADO_DEPTH });
      }
      fs.push({ kind: 'rabbet', edge: 'u1', face: inner, width: T, depth: DADO_DEPTH }); // top rabbet
    } else if (camLock) {
      // Two cam-stud pilots per panel end, 50 mm in from front and back.
      for (const h of [...housed, { id: 'top', y: topY, name: 'Top' }]) {
        for (const v of [50, shelfDepth - 50]) {
          fs.push({ kind: 'hole', face: inner, u: h.y + T / 2, v, diameter: 5, depth: 11 });
        }
      }
    }
    if (hasBack) {
      // Rear inside rabbet that receives the back: 6 mm wide (the back's
      // thickness, flush at the rear), t/2 into the side's thickness.
      fs.push({ kind: 'rabbet', edge: 'v1', face: inner, width: BACK_T, depth: T / 2 });
    }
    return fs;
  };

  // Cam housings: 15 mm dia × 13 mm deep in the panel underside, 34 mm from
  // each end (standard cam boring), 50 mm in from front and back edges.
  const camFeatures = (): Feature[] => {
    if (!camLock) return [];
    const fs: Feature[] = [];
    for (const u of [34, housedLen - 34]) {
      for (const v of [50, shelfDepth - 50]) {
        fs.push({ kind: 'hole', face: 'bottom', u, v, diameter: 15, depth: 13 });
      }
    }
    return fs;
  };

  const mkPanel = (length: number, width: number, features: Feature[]): SolidSpec =>
    solidWood
      ? { kind: 'board', length, width, thickness: T, features, grainMatters: true }
      : { kind: 'panel', length, width, thickness: T, features, grainMatters: grain };

  /* ------------------------------- parts ------------------------------- */

  const parts: PartInstance[] = [
    {
      id: 'side-left',
      name: 'Left side',
      role: 'side',
      material: mat,
      finish,
      solid: mkPanel(H, D, sideFeatures('bottom')),
      transform: upright(-W / 2 + T, 0, -D / 2),
    },
    {
      id: 'side-right',
      name: 'Right side',
      role: 'side',
      material: mat,
      finish,
      solid: mkPanel(H, D, sideFeatures('top')),
      transform: upright(W / 2, 0, -D / 2),
    },
  ];

  for (const h of housed) {
    parts.push({
      id: h.id,
      name: h.name,
      role: 'shelf',
      material: mat,
      finish,
      solid: mkPanel(housedLen, shelfDepth, camFeatures()),
      transform: t(-housedLen / 2, h.y, -D / 2),
    });
  }

  parts.push({
    id: 'top',
    name: 'Top',
    role: 'top',
    material: mat,
    finish,
    solid: mkPanel(housedLen, shelfDepth, camFeatures()),
    transform: t(-housedLen / 2, topY, -D / 2),
  });

  if (hasBack) {
    parts.push({
      id: 'back',
      name: 'Back panel',
      role: 'back',
      material: matRef('sande-ply'), // thin utility ply regardless of case material
      solid: { kind: 'panel', length: H, width: W - T, thickness: BACK_T, grainMatters: false },
      transform: backUp(-(W - T) / 2, 0, D / 2 - BACK_T),
    });
  }

  /* ------------------------------- joints ------------------------------- */

  const joints: Joint[] = [];
  const pocketCount = D < 250 ? 2 : 3;
  const panelJointKind: JointKind = dado ? 'dado' : camLock ? 'cam-lock' : 'pocket-screw';
  const panelJointNote = dado
    ? 'Glued into the housed dado'
    : camLock
      ? 'Two cam locks per end: stud into the side pilot, cam in the panel housing'
      : `${pocketCount} pocket screws per end, pockets on the underside`;

  const sides: Array<{ suffix: string; partId: string; face: 'top' | 'bottom' }> = [
    { suffix: 'left', partId: 'side-left', face: 'bottom' },
    { suffix: 'right', partId: 'side-right', face: 'top' },
  ];

  for (const h of housed) {
    for (const s of sides) {
      joints.push({
        id: `jt-${h.id}-${s.suffix}`,
        kind: panelJointKind,
        a: { partId: s.partId, face: s.face },
        b: { partId: h.id },
        fastenerCount: dado ? undefined : camLock ? 2 : pocketCount,
        note: panelJointNote,
      });
    }
  }
  for (const s of sides) {
    joints.push({
      id: `jt-top-${s.suffix}`,
      kind: dado ? 'rabbet' : panelJointKind,
      a: { partId: s.partId, face: s.face },
      b: { partId: 'top' },
      fastenerCount: dado ? undefined : camLock ? 2 : pocketCount,
      note: dado ? 'Glued into the top rabbet' : panelJointNote,
    });
  }
  if (hasBack) {
    for (const s of sides) {
      joints.push({
        id: `jt-back-${s.suffix}`,
        kind: 'rabbet',
        a: { partId: s.partId, face: s.face },
        b: { partId: 'back' },
        note: 'Back sits in the rear rabbet, pinned every 150 mm',
      });
    }
    joints.push(
      {
        id: 'jt-back-top',
        kind: 'butt-screw',
        a: { partId: 'top' },
        b: { partId: 'back' },
        fastenerCount: 4,
        note: 'Brads or 16 mm screws through the back into the top edge',
      },
      {
        id: 'jt-back-bottom',
        kind: 'butt-screw',
        a: { partId: 'bottom' },
        b: { partId: 'back' },
        fastenerCount: 4,
        note: 'Brads or 16 mm screws through the back into the bottom edge',
      },
    );
  }

  /* ------------------------------- design ------------------------------- */

  const constructionLabel = dado ? 'housed dados' : camLock ? 'cam locks' : 'pocket screws';
  return {
    schemaVersion: 1,
    id,
    units: 'mm',
    meta: {
      name: 'Bookcase',
      archetype: 'bookcase',
      description: `${W} × ${H} × ${D} mm bookcase in ${info.name.toLowerCase()}, built with ${constructionLabel}.`,
    },
    parts,
    joints,
    groups: [
      { id: 'carcass', name: 'Carcass', partIds: ['side-left', 'side-right', 'bottom', 'top'] },
      { id: 'shelves', name: 'Shelves', partIds: housed.filter((h) => h.id !== 'bottom').map((h) => h.id) },
      ...(hasBack ? [{ id: 'back-group', name: 'Back', partIds: ['back'] }] : []),
    ],
    // Shelf duty from the wizard answer; the 10 kg top pull is the standard
    // anti-tip assumption for casework. Cases 1.2 m and taller are rated
    // wall-anchored — the flat-pack convention; the strap kit lands on the
    // hardware BOM and the tipping check reports conditioned on the strap.
    loads: { shelfLoadKg: duty, tipPullKg: 10, ...(H >= 1200 ? { wallAnchored: true } : {}) },
  };
}
