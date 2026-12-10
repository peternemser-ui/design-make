import { describe, expect, it } from 'vitest';
import { validateDesign, type Design, type PartInstance } from '@dm/core';
import { computeTipping, runChecks, TIP_SAFETY_FACTOR } from '@dm/structure';
import { at, makeDesign, makeJoint } from './fixtures.js';

/**
 * A tall bookcase-like tower: a flat base on the floor, a 1.8 m steel mast,
 * a cap on top. Only the base touches the floor, so the footprint is the
 * base's x/z extent. All parts are centered on x = z = 0, so the combined
 * CoM sits at the origin and the worst restoring arm is simply half of the
 * base's smaller plan dimension.
 */
const G = 9.81;
const PULL_KG = 1;
const TOP_MM = 18 + 1800 + 18; // base + mast + cap

// Hand-computed masses (volume m³ × density kg/m³ from @dm/core species).
const BASE_NARROW_KG = 0.6 * 0.2 * 0.018 * 480; // pine-select board 600×200×18
const BASE_WIDE_KG = 0.6 * 0.6 * 0.018 * 680; // baltic birch panel 600×600×18
const MAST_KG = (Math.PI / 4) * (0.06 ** 2 - 0.054 ** 2) * 1.8 * 7850; // steel tube OD60 w3 ×1800
const CAP_KG = BASE_NARROW_KG;

function tower(wide: boolean): Design {
  const base: PartInstance = wide
    ? {
        id: 'base',
        name: 'Base',
        material: { class: 'sheet-good', species: 'baltic-birch-ply' },
        solid: { kind: 'panel', length: 600, width: 600, thickness: 18 },
        transform: at(-300, 0, -300),
      }
    : {
        id: 'base',
        name: 'Base',
        material: { class: 'solid-wood', species: 'pine-select' },
        solid: { kind: 'board', length: 600, width: 200, thickness: 18 },
        transform: at(-300, 0, -100),
      };
  const mast: PartInstance = {
    id: 'mast',
    name: 'Mast',
    material: { class: 'metal-steel', species: 'mild-steel' },
    solid: { kind: 'tube', outerDiameter: 60, wallThickness: 3, length: 1800 },
    transform: at(0, 18, 0),
  };
  const cap: PartInstance = {
    id: 'cap',
    name: 'Cap',
    material: { class: 'solid-wood', species: 'pine-select' },
    solid: { kind: 'board', length: 600, width: 200, thickness: 18 },
    transform: at(-300, 1818, -100),
  };
  return makeDesign(
    wide ? 'tower-wide' : 'tower-narrow',
    [base, mast, cap],
    [makeJoint('j-base', 'bolt-through', 'base', 'mast'), makeJoint('j-cap', 'bolt-through', 'mast', 'cap')],
    { tipPullKg: PULL_KG },
  );
}

describe('tipping check', () => {
  it('fixtures are valid designs', () => {
    expect(validateDesign(tower(false)).ok).toBe(true);
    expect(validateDesign(tower(true)).ok).toBe(true);
  });

  it('computes the moment balance from the stated formula (magnitudes)', () => {
    const totalKg = BASE_NARROW_KG + MAST_KG + CAP_KG; // ≈ 9.66 kg
    const expectedOverturn = PULL_KG * G * (TOP_MM / 1000); // ≈ 18.01 N·m
    const expectedRestoring = totalKg * G * 0.1; // 100 mm arm ≈ 9.48 N·m

    const out = computeTipping({
      massKg: totalKg,
      comXMm: 0,
      comZMm: 0,
      footprint: { minX: -300, maxX: 300, minZ: -100, maxZ: 100 },
      topHeightMm: TOP_MM,
      pullKg: PULL_KG,
    });
    expect(out.overturnNm).toBeCloseTo(expectedOverturn, 6);
    expect(out.restoringNm).toBeCloseTo(expectedRestoring, 6);
    expect(out.armMm).toBe(100);
    expect(out.ratio).toBeLessThan(1); // overturning wins → tips over
    expect(out.status).toBe('fail');
  });

  it('tall narrow tower under a 1 kg top pull fails', () => {
    const report = runChecks(tower(false));
    const r = report.results.find((x) => x.id === 'tipping');
    expect(r).toBeDefined();
    expect(r!.status).toBe('fail');
    expect(r!.detail).toContain('N·m');
    expect(r!.basis).toContain('M_over');
    expect(report.worst).toBe('fail');
  });

  it('same tower on a wide base passes with margin ≥ the 1.5 stability factor', () => {
    const totalKg = BASE_WIDE_KG + MAST_KG + CAP_KG; // ≈ 13.03 kg
    const expectedOverturn = PULL_KG * G * (TOP_MM / 1000);
    const expectedRestoring = totalKg * G * 0.3; // 300 mm arm ≈ 38.36 N·m
    expect(expectedRestoring / expectedOverturn).toBeGreaterThan(TIP_SAFETY_FACTOR);

    const out = computeTipping({
      massKg: totalKg,
      comXMm: 0,
      comZMm: 0,
      footprint: { minX: -300, maxX: 300, minZ: -300, maxZ: 300 },
      topHeightMm: TOP_MM,
      pullKg: PULL_KG,
    });
    expect(out.restoringNm).toBeCloseTo(expectedRestoring, 6);
    expect(out.status).toBe('pass');

    const r = runChecks(tower(true)).results.find((x) => x.id === 'tipping');
    expect(r!.status).toBe('pass');
  });

  it('is n/a when no tipPullKg is declared', () => {
    const d = tower(false);
    delete d.loads;
    const r = runChecks(d).results.find((x) => x.id === 'tipping');
    expect(r!.status).toBe('n/a');
  });

  it('a free-standing fail becomes a conditioned warning when the design is rated wall-anchored', () => {
    const d = tower(false);
    d.loads = { tipPullKg: PULL_KG, wallAnchored: true };
    const r = runChecks(d).results.find((x) => x.id === 'tipping');
    expect(r!.status).toBe('warn');
    expect(r!.detail).toContain('wall anchor');
    // The honest numbers stay in the report — anchoring never hides the ratio.
    expect(r!.detail).toContain('stability ratio');
  });

  it('wall anchoring never upgrades a genuine pass or dilutes it', () => {
    const d = tower(true);
    d.loads = { tipPullKg: PULL_KG, wallAnchored: true };
    const r = runChecks(d).results.find((x) => x.id === 'tipping');
    expect(r!.status).toBe('pass');
    expect(r!.detail).not.toContain('wall anchor');
  });
});
