import { describe, expect, it } from 'vitest';
import { validateDesign, type Design, type PartInstance, type SolidSpec } from '@dm/core';
import {
  BUCKLING_SAFETY_FACTOR,
  eulerCriticalLoadN,
  minAxisI,
  rectTubeMinI,
  runChecks,
} from '@dm/structure';
import { at, makeDesign, makeJoint } from './fixtures.js';

/**
 * A single-leg pedestal: one vertical leg under a 400×400 pine top loaded
 * with 40 kg. One leg ⇒ no load sharing, so the expected axial load is just
 * (top load + top's own mass) · g, and Euler's Pcr = π²EI/L² can be
 * re-derived by hand in the assertions.
 */
const G = 9.81;
const TOP_KG = 0.4 * 0.4 * 0.018 * 480; // pine-select 400×400×18 ≈ 1.38 kg
const PER_LEG_N = (40 + TOP_KG) * G; // ≈ 405.96 N
const E_STEEL = 200000;

function pedestal(leg: SolidSpec, id: string): Design {
  const legPart: PartInstance = {
    id: 'leg',
    name: 'Leg',
    role: 'leg',
    material: { class: 'metal-steel', species: 'mild-steel' },
    solid: leg,
    transform: at(0, 0, 0),
  };
  const top: PartInstance = {
    id: 'top',
    name: 'Top',
    role: 'top',
    material: { class: 'solid-wood', species: 'pine-select' },
    solid: { kind: 'board', length: 400, width: 400, thickness: 18 },
    transform: at(-200, 1600, -200),
  };
  return makeDesign(id, [legPart, top], [makeJoint('j1', 'threaded-insert', 'leg', 'top')], {
    topLoadKg: 40,
  });
}

const ROD: SolidSpec = { kind: 'rod', diameter: 10, length: 1600 };
const SQUARE_TUBE: SolidSpec = { kind: 'profile', profile: 'square-tube', a: 60, b: 60, wallThickness: 3, length: 1600 };

describe('leg-buckling check', () => {
  it('fixtures are valid designs', () => {
    expect(validateDesign(pedestal(ROD, 'pedestal-rod')).ok).toBe(true);
    expect(validateDesign(pedestal(SQUARE_TUBE, 'pedestal-tube')).ok).toBe(true);
  });

  it('a 1600 mm × 10 mm steel rod leg under 40 kg buckles (Pcr below the actual load)', () => {
    // Hand-derived: I = πd⁴/64, Pcr = π²EI/L².
    const inertia = (Math.PI * 10 ** 4) / 64; // ≈ 490.87 mm⁴
    const pcr = (Math.PI ** 2 * E_STEEL * inertia) / 1600 ** 2; // ≈ 378.5 N

    expect(minAxisI(ROD)).toBeCloseTo(inertia, 9);
    expect(eulerCriticalLoadN(E_STEEL, inertia, 1600)).toBeCloseTo(pcr, 9);
    expect(pcr).toBeCloseTo(378.5, 1);

    // Direction: the critical load is below the load the leg actually sees —
    // not just below the 3× safety threshold.
    expect(pcr).toBeLessThan(PER_LEG_N);

    const r = runChecks(pedestal(ROD, 'pedestal-rod')).results.find((x) => x.id === 'leg-buckling:leg');
    expect(r).toBeDefined();
    expect(r!.status).toBe('fail');
    expect(r!.detail).toContain('378.49'); // Pcr, N
    expect(r!.basis).toContain('π²EI/L²');
  });

  it('a 60 mm square-tube steel leg passes with a huge margin', () => {
    const inertia = (60 * 60 ** 3 - 54 * 54 ** 3) / 12; // 371412 mm⁴ exactly
    expect(rectTubeMinI(60, 60, 3)).toBe(inertia);
    const pcr = (Math.PI ** 2 * E_STEEL * inertia) / 1600 ** 2; // ≈ 286 kN
    expect(pcr).toBeGreaterThan(BUCKLING_SAFETY_FACTOR * PER_LEG_N);

    const r = runChecks(pedestal(SQUARE_TUBE, 'pedestal-tube')).results.find((x) => x.id === 'leg-buckling:leg');
    expect(r!.status).toBe('pass');
  });

  it('is n/a when no gravity load is declared', () => {
    const d = pedestal(SQUARE_TUBE, 'pedestal-tube');
    delete d.loads;
    const r = runChecks(d).results.find((x) => x.id === 'leg-buckling');
    expect(r!.status).toBe('n/a');
  });
});
