import { MATERIAL_SPECIES } from '@dm/core';
import type { Design, Joint, PartInstance, Transform } from '@dm/core';
import { flatZ, matRef, num, onEdgeX, placed, str, t, upright } from './common.js';
import type { Answers } from './common.js';

/**
 * Storage shelving: framing-lumber rack with plywood decks — the classic
 * garage build. 2×4 (38 × 89) posts in front/back pairs at every bay
 * boundary, full-length 2×4 rails on edge bolted across the post faces at
 * each level, flat 2×4 crosses between the rails at every post station, and
 * a deck panel dropped into each bay.
 *
 * Honest dimensioning:
 * - overall width = bays·bayWidth + (bays+1)·38: bayWidth is the clear
 *   opening between posts, so the deck panel length IS the bay width.
 * - overall depth D holds the two 38 mm rails flush front and back; crosses
 *   and decks span the remaining D − 76 between them.
 * - deck tops land at H·(k+1)/levels — the top deck is flush with the posts.
 * - duty above 150 kg adds a mid-span cross under every bay, halving the
 *   deck's free span. loads.shelfLoadKg carries the answered duty straight
 *   into the structural checks.
 */
export function generateStorageShelving(a: Answers, id: string): Design {
  const bays = Math.round(num(a, 'bays'));
  const bayW = num(a, 'bayWidth');
  const D = num(a, 'depth');
  const H = num(a, 'height');
  const levels = Math.round(num(a, 'shelvesPerBay'));
  const duty = num(a, 'dutyKg');
  const deckSpecies = str(a, 'deckMaterial');
  const deckInfo = MATERIAL_SPECIES[deckSpecies];
  if (!deckInfo) throw new Error(`wizard: unknown deck species "${deckSpecies}"`);

  const POST_T = 38; // 2×4 actual: 38 × 89
  const POST_W = 89;
  const deckT = deckSpecies === 'mdf' ? 19 : 18;
  const totalW = bays * bayW + (bays + 1) * POST_T;
  // Mid-span crosses halve the deck's free span (16× less sag). The simply-
  // supported sag formula says an 18 mm deck over a ~760 mm clear bay passes
  // span/360 only up to ~50 kg — so anything above that, or any wide bay,
  // gets the extra cross rather than a failing deck.
  const heavy = duty > 50 || bayW > 700;

  // Bay-boundary stations: left x of each post, left → right.
  const stations: number[] = [];
  for (let i = 0; i <= bays; i++) stations.push(-totalW / 2 + i * (bayW + POST_T));
  // Deck-top heights, lowest level first.
  const deckTops: number[] = [];
  for (let k = 0; k < levels; k++) deckTops.push((H * (k + 1)) / levels);

  const frontPostZ = -D / 2 + POST_T; // posts tucked behind the front rail
  const backPostZ = D / 2 - POST_T - POST_W;

  /* ------------------------------- parts ------------------------------- */

  // Posts: UPRIGHT box is x ∈ [px − 38, px], z ∈ [pz, pz + 89].
  const postTs: Transform[] = [];
  for (const pz of [frontPostZ, backPostZ]) {
    for (const x0 of stations) postTs.push(upright(x0 + POST_T, 0, pz));
  }
  const post = placed(
    {
      id: 'post',
      name: 'Upright post (2×4)',
      role: 'leg',
      material: matRef('pine-stud'),
      solid: { kind: 'board', length: H, width: POST_W, thickness: POST_T, grainMatters: true },
    },
    postTs,
  );

  // Rails: full-length 2×4 on edge across the post faces, front and back of
  // every level. Rail top sits one deck-thickness below the deck top.
  const railTs: Transform[] = [];
  for (const topY of deckTops) {
    for (const pz of [-D / 2, D / 2 - POST_T]) railTs.push(onEdgeX(-totalW / 2, topY - deckT, pz));
  }
  const rail = placed(
    {
      id: 'rail',
      name: 'Shelf rail (2×4 on edge)',
      role: 'stretcher',
      material: matRef('pine-stud'),
      solid: { kind: 'board', length: totalW, width: POST_W, thickness: POST_T, grainMatters: true },
    },
    railTs,
  );

  // Crosses: flat 2×4 between the rails, centered on every post station —
  // plus mid-bay for heavy duty. FLAT-Z box is x ∈ [px − 89, px].
  const crossLen = D - 2 * POST_T;
  const crossTs: Transform[] = [];
  for (const topY of deckTops) {
    const centers = stations.map((x0) => x0 + POST_T / 2);
    if (heavy) {
      for (let i = 0; i < bays; i++) {
        const s = stations[i];
        if (s !== undefined) centers.push(s + POST_T + bayW / 2);
      }
    }
    for (const cx of centers) crossTs.push(flatZ(cx + POST_W / 2, topY - deckT - POST_T, -D / 2 + POST_T));
  }
  const cross = placed(
    {
      id: 'cross',
      name: 'Cross support (2×4 flat)',
      role: 'stretcher',
      material: matRef('pine-stud'),
      solid: { kind: 'board', length: crossLen, width: POST_W, thickness: POST_T, grainMatters: true },
    },
    crossTs,
  );

  // Decks: one panel per bay per level, resting on the crosses, flush between
  // the rails. Grain direction is free — either way nests fine.
  const deckTs: Transform[] = [];
  for (const topY of deckTops) {
    for (const x0 of stations.slice(0, bays)) deckTs.push(t(x0 + POST_T, topY - deckT, -D / 2 + POST_T));
  }
  const deck = placed(
    {
      id: 'deck',
      name: `Deck panel (${deckInfo.name.toLowerCase()})`,
      role: 'shelf',
      material: matRef(deckSpecies),
      solid: { kind: 'panel', length: bayW, width: crossLen, thickness: deckT, grainMatters: false },
    },
    deckTs,
  );

  const parts: PartInstance[] = [post, rail, cross, deck];

  /* ------------------------------- joints ------------------------------- */

  const joints: Joint[] = [
    {
      id: 'jt-rail-post',
      kind: 'bolt-through',
      a: { partId: 'post' },
      b: { partId: 'rail' },
      fastenerCount: bays + 1,
      note: '8 mm carriage bolt, washer and nut at every post crossing — one per station per rail',
    },
    {
      id: 'jt-cross-rail',
      kind: 'butt-screw',
      a: { partId: 'rail' },
      b: { partId: 'cross' },
      fastenerCount: 2,
      note: 'Two 75 mm screws through the rail face into each cross end',
    },
    {
      id: 'jt-deck-cross',
      kind: 'butt-screw',
      a: { partId: 'cross' },
      b: { partId: 'deck' },
      fastenerCount: 4,
      note: '40 mm screws down through the deck into the crosses',
    },
  ];

  /* ------------------------------- design ------------------------------- */

  return {
    schemaVersion: 1,
    id,
    units: 'mm',
    meta: {
      name: 'Storage shelving',
      archetype: 'storage-shelving',
      description:
        `${bays}-bay rack, ${totalW} mm wide × ${H} mm tall × ${D} mm deep, rated ${duty} kg per shelf.` +
        (heavy ? ' Heavy duty: a mid-span cross support is added under every bay.' : ''),
    },
    parts,
    joints,
    groups: [
      { id: 'frame', name: 'Frame', partIds: ['post', 'rail', 'cross'] },
      { id: 'decks', name: 'Shelf decks', partIds: ['deck'] },
    ],
    // Duty straight from the answer; the 15 kg top pull is the standard
    // anti-tip assumption for tall racks. Garage racks are always rated
    // wall-anchored (strap kit on the hardware BOM; tipping reported
    // conditioned on the strap).
    loads: { shelfLoadKg: duty, tipPullKg: 15, wallAnchored: true },
  };
}
