import { describe, expect, it } from 'vitest';
import type { BoardSolid, PanelSolid } from '@dm/core';
import { generate } from '@dm/wizard';
import { part } from './grid.js';

describe('storage-shelving generator', () => {
  it('shelfLoadKg equals the duty answer', () => {
    for (const duty of [50, 125, 300]) {
      const d = generate('storage-shelving', { dutyKg: duty });
      expect(d.loads?.shelfLoadKg).toBe(duty);
    }
  });

  it('part counts follow bays and levels', () => {
    const bays = 3;
    const levels = 4;
    // Light duty + narrow bays: the base frame, no mid-span crosses.
    const d = generate('storage-shelving', { bays, shelvesPerBay: levels, dutyKg: 40, bayWidth: 600 });
    expect(part(d, 'post').qty).toBe(2 * (bays + 1)); // front + back pair per station
    expect(part(d, 'rail').qty).toBe(2 * levels); // front + back per level
    expect(part(d, 'cross').qty).toBe(levels * (bays + 1)); // one per station per level
    expect(part(d, 'deck').qty).toBe(levels * bays); // one per bay per level
  });

  it('heavy duty or wide bays add a mid-span cross under every bay', () => {
    const bays = 2;
    const levels = 3;
    const normal = generate('storage-shelving', { bays, shelvesPerBay: levels, dutyKg: 40, bayWidth: 600 });
    expect(part(normal, 'cross').qty).toBe(levels * (bays + 1));

    const heavy = generate('storage-shelving', { bays, shelvesPerBay: levels, dutyKg: 175, bayWidth: 600 });
    expect(part(heavy, 'cross').qty).toBe(levels * (2 * bays + 1));

    const wide = generate('storage-shelving', { bays, shelvesPerBay: levels, dutyKg: 40, bayWidth: 900 });
    expect(part(wide, 'cross').qty).toBe(levels * (2 * bays + 1));
  });

  it('racks are rated wall-anchored', () => {
    const d = generate('storage-shelving', { dutyKg: 100 });
    expect(d.loads?.wallAnchored).toBe(true);
  });

  it('deck spans exactly the clear bay width between the rails', () => {
    const bayWidth = 700;
    const depth = 500;
    const d = generate('storage-shelving', { bayWidth, depth });
    const deck = part(d, 'deck').solid as PanelSolid;
    expect(deck.kind).toBe('panel');
    expect(deck.length).toBe(bayWidth);
    expect(deck.width).toBe(depth - 2 * 38); // between the front and back rails
  });

  it('rails run the full frame width: bays·bayWidth + (bays+1)·post', () => {
    const bays = 4;
    const bayWidth = 600;
    const d = generate('storage-shelving', { bays, bayWidth });
    const rail = part(d, 'rail').solid as BoardSolid;
    expect(rail.kind).toBe('board');
    expect(rail.length).toBe(bays * bayWidth + (bays + 1) * 38);
  });

  it('decks sit at even heights with the top deck flush with the posts', () => {
    const height = 2000;
    const levels = 4;
    const d = generate('storage-shelving', { height, shelvesPerBay: levels });
    const deck = part(d, 'deck');
    const deckT = (deck.solid as PanelSolid).thickness;
    const ys = [deck.transform, ...(deck.copyTransforms ?? [])].map((t) => t.position.y + deckT);
    const expected = Array.from({ length: levels }, (_, k) => (height * (k + 1)) / levels);
    for (const y of ys) {
      expect(expected.some((e) => Math.abs(e - y) < 1e-9)).toBe(true);
    }
    expect(Math.max(...ys)).toBeCloseTo(height, 9);
  });
});
