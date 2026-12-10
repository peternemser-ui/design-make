import { describe, expect, it } from 'vitest';
import { validateDesign } from '@dm/core';
import type { BoardSolid, PanelSolid } from '@dm/core';
import { generate } from '@dm/wizard';
import { must, ofKind, part } from './grid.js';

/** Board-like solids expose length/width/thickness/features the same way. */
function boardLike(p: { solid: { kind: string } }): BoardSolid | PanelSolid {
  if (p.solid.kind !== 'board' && p.solid.kind !== 'panel') {
    throw new Error(`expected a board/panel solid, got ${p.solid.kind}`);
  }
  return p.solid as BoardSolid | PanelSolid;
}

describe('bookcase generator', () => {
  it('honors the shelf count', () => {
    for (const n of [1, 3, 8]) {
      const d = generate('bookcase', { shelfCount: n });
      const shelves = must(d.groups?.find((g) => g.id === 'shelves'), 'shelves group');
      expect(shelves.partIds).toHaveLength(n);
      for (let k = 1; k <= n; k++) expect(shelves.partIds).toContain(`shelf-${k}`);
      // The parts really exist and are shelves.
      for (const pid of shelves.partIds) expect(part(d, pid).role).toBe('shelf');
    }
  });

  it('dado construction: shelf width = case width − 2×side thickness + 2×dado depth', () => {
    const W = 1000;
    const d = generate('bookcase', { width: W, shelfCount: 3, construction: 'dado' });
    const side = boardLike(part(d, 'side-left'));
    const t = side.thickness;

    const dados = ofKind(side.features, 'dado');
    // bottom + 3 shelves are housed in dados (the top sits in a rabbet).
    expect(dados).toHaveLength(4);
    const dd = must(dados[0], 'first dado').depth;
    expect(dd).toBeGreaterThan(0);
    expect(dd).toBeLessThan(t);
    // Dado width is an exact fit for the panel thickness.
    for (const f of dados) expect(f.width).toBeCloseTo(t, 9);

    // THE arithmetic: housed panels reach dd into each side.
    const shelf = boardLike(part(d, 'shelf-1'));
    expect(shelf.length).toBeCloseTo(W - 2 * t + 2 * dd, 9);
    expect(boardLike(part(d, 'bottom')).length).toBeCloseTo(W - 2 * t + 2 * dd, 9);
    // Top sits in rabbets of the same depth → same length.
    expect(boardLike(part(d, 'top')).length).toBeCloseTo(W - 2 * t + 2 * dd, 9);
    const topRabbet = must(
      ofKind(side.features, 'rabbet').find((f) => f.edge === 'u1'),
      'top rabbet',
    );
    expect(topRabbet.depth).toBeCloseTo(dd, 9);

    // Dado joints on both sides for every housed panel.
    const dadoJoints = d.joints.filter((j) => j.kind === 'dado');
    expect(dadoJoints).toHaveLength(8); // (bottom + 3 shelves) × 2 sides
  });

  it('cam-lock construction: butt-fit shelves, cam housings and stud pilots', () => {
    const W = 800;
    const d = generate('bookcase', { width: W, construction: 'cam-lock' });
    const side = boardLike(part(d, 'side-left'));
    const t = side.thickness;

    const shelf = boardLike(part(d, 'shelf-1'));
    expect(shelf.length).toBeCloseTo(W - 2 * t, 9);
    // No dados under cam-lock; stud pilot holes instead.
    expect(ofKind(side.features, 'dado')).toHaveLength(0);
    expect(ofKind(side.features, 'hole').length).toBeGreaterThan(0);
    // Each shelf carries 4 cam housings (2 per end) in its underside.
    const housings = ofKind(shelf.features, 'hole').filter((f) => f.diameter === 15);
    expect(housings).toHaveLength(4);

    const camJoints = d.joints.filter((j) => j.kind === 'cam-lock');
    expect(camJoints.length).toBeGreaterThan(0);
    for (const j of camJoints) expect(j.fastenerCount).toBe(2);
  });

  it('pocket-screw construction: butt-fit shelves, pocket joints, no side machining beyond the back rabbet', () => {
    const W = 800;
    const d = generate('bookcase', { width: W, construction: 'pocket-screw' });
    const side = boardLike(part(d, 'side-left'));
    const t = side.thickness;

    expect(boardLike(part(d, 'shelf-1')).length).toBeCloseTo(W - 2 * t, 9);
    expect(ofKind(side.features, 'dado')).toHaveLength(0);
    expect(ofKind(side.features, 'hole')).toHaveLength(0);
    expect(d.joints.some((j) => j.kind === 'pocket-screw')).toBe(true);
  });

  it('back toggle: rabbeted 6 mm back, shelves give up the back thickness', () => {
    const W = 900;
    const D = 300;
    const withBack = generate('bookcase', { width: W, depth: D, hasBack: true });
    const side = boardLike(part(withBack, 'side-left'));
    const t = side.thickness;

    const back = boardLike(part(withBack, 'back'));
    expect(back.thickness).toBe(6);
    // Back spans into a t/2 rabbet on each side: width = W − 2t + 2·(t/2) = W − t.
    expect(back.width).toBeCloseTo(W - t, 9);
    // Back runs the full case height.
    expect(back.length).toBeCloseTo(side.length, 9);
    const backRabbet = must(
      ofKind(side.features, 'rabbet').find((f) => f.edge === 'v1'),
      'back rabbet',
    );
    expect(backRabbet.width).toBe(6);
    expect(backRabbet.depth).toBeCloseTo(t / 2, 9);
    // Shelves stop short of the back so it sits flush.
    expect(boardLike(part(withBack, 'shelf-1')).width).toBeCloseTo(D - 6, 9);

    const noBack = generate('bookcase', { width: W, depth: D, hasBack: false });
    expect(noBack.parts.some((p) => p.id === 'back')).toBe(false);
    expect(boardLike(part(noBack, 'shelf-1')).width).toBeCloseTo(D, 9);
    const sideNoBack = boardLike(part(noBack, 'side-left'));
    expect(ofKind(sideNoBack.features, 'rabbet').some((f) => f.edge === 'v1')).toBe(false);
  });

  it('solid wood uses 19 mm boards, sheet goods 18 mm panels', () => {
    const oak = generate('bookcase', { material: 'red-oak' });
    const oakSide = part(oak, 'side-left');
    expect(oakSide.solid.kind).toBe('board');
    expect(boardLike(oakSide).thickness).toBe(19);

    const ply = generate('bookcase', { material: 'baltic-birch-ply' });
    const plySide = part(ply, 'side-left');
    expect(plySide.solid.kind).toBe('panel');
    expect(boardLike(plySide).thickness).toBe(18);
  });

  it('shelf duty lands in loads.shelfLoadKg', () => {
    const d = generate('bookcase', { dutyKg: 60 });
    expect(d.loads?.shelfLoadKg).toBe(60);
  });

  it('out-of-range width clamps to the schema max before the arithmetic', () => {
    const d = generate('bookcase', { width: 99999, construction: 'dado' });
    const side = boardLike(part(d, 'side-left'));
    const t = side.thickness;
    const dd = must(ofKind(side.features, 'dado')[0], 'dado').depth;
    expect(boardLike(part(d, 'shelf-1')).length).toBeCloseTo(1200 - 2 * t + 2 * dd, 9);
    expect(validateDesign(d).ok).toBe(true);
  });
});
