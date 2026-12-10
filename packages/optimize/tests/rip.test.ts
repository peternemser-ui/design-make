/**
 * Rip-down matching: solid wood may be sourced from WIDER stock at the same
 * thickness (ripping to width is a home-saw operation), while metal sections
 * must match exactly. The cost optimizer still prefers an exact-width stick
 * when it is cheaper.
 */
import { describe, expect, it } from 'vitest';
import type { MaterialRef } from '@dm/core';
import { planCuts } from '@dm/optimize';
import { lin, stick } from './fixtures.js';

const STEEL: MaterialRef = { class: 'metal-steel', species: 'mild-steel' };

describe('rip-down sourcing for solid wood', () => {
  it('a 120 mm glue-up strip comes off a 140 mm (1×6) stick', () => {
    const stocks = [stick('oak-1x6', 2440, 12, { sectionA: 140, sectionB: 19 })];
    const plan = planCuts([lin('strip', 900, { sectionA: 120, sectionB: 19 })], { catalog: stocks });
    expect(plan.unplaceable).toHaveLength(0);
    expect(plan.lines[0]?.stock.id).toBe('oak-1x6');
  });

  it('never rips thickness: a 19 mm strip cannot come from 12 mm stock', () => {
    const stocks = [stick('thin', 2440, 12, { sectionA: 140, sectionB: 12 })];
    const plan = planCuts([lin('strip', 900, { sectionA: 120, sectionB: 19 })], { catalog: stocks });
    expect(plan.unplaceable).toHaveLength(1);
  });

  it('metal profiles never rip: wider steel stock does not satisfy a narrower section', () => {
    const stocks = [
      stick('steel-wide', 1830, 20, { material: STEEL, sectionA: 50, sectionB: 6 }),
    ];
    const plan = planCuts(
      [lin('bar', 500, { material: STEEL, sectionA: 30, sectionB: 6 })],
      { catalog: stocks },
    );
    expect(plan.unplaceable).toHaveLength(1);
  });

  it('prefers the exact-width stick when it is cheaper than the wider one', () => {
    const stocks = [
      stick('exact-1x4', 2440, 8, { sectionA: 89, sectionB: 19 }),
      stick('wide-1x6', 2440, 12, { sectionA: 140, sectionB: 19 }),
    ];
    const plan = planCuts([lin('rail', 900, { sectionA: 89, sectionB: 19 })], { catalog: stocks });
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]?.stock.id).toBe('exact-1x4');
  });
});
