import { describe, expect, it } from 'vitest';
import { validateDesign, type Design, type PartInstance } from '@dm/core';
import { ENGINEERING, runChecks, shelfSagDeflectionMm } from '@dm/structure';
import { at, makeDesign } from './fixtures.js';

/**
 * Independent re-derivation of the check's formula, kept deliberately
 * duplicated here: δ = 5WL³/384EI (≡ 5wL⁴/384EI with w = W/L), I = b·h³/12,
 * span = length − 20 mm bearing per end.
 */
const WIDTH = 250;
const LOAD_KG = 30;
const G = 9.81;
const E_SANDE = ENGINEERING['sande-ply']!.modulusMPa;

function expectedDeflectionMm(lengthMm: number, thicknessMm: number): number {
  const span = lengthMm - 40;
  const totalLoadN = LOAD_KG * G;
  const inertia = (WIDTH * thicknessMm ** 3) / 12;
  return (5 * totalLoadN * span ** 3) / (384 * E_SANDE * inertia);
}

function shelfDesign(lengthMm: number, thicknessMm: number): Design {
  const shelf: PartInstance = {
    id: 'shelf',
    name: 'Shelf',
    role: 'shelf',
    material: { class: 'sheet-good', species: 'sande-ply' },
    solid: { kind: 'panel', length: lengthMm, width: WIDTH, thickness: thicknessMm },
    transform: at(0, 400, 0),
  };
  return makeDesign(`shelf-${lengthMm}-${thicknessMm}`, [shelf], [], { shelfLoadKg: LOAD_KG });
}

function sagResult(design: Design) {
  const report = runChecks(design);
  const r = report.results.find((x) => x.id === 'shelf-sag:shelf');
  expect(r, 'shelf-sag result present').toBeDefined();
  return r!;
}

describe('shelf-sag check', () => {
  it('fixtures are valid designs', () => {
    expect(validateDesign(shelfDesign(900, 18)).ok).toBe(true);
    expect(validateDesign(shelfDesign(400, 18)).ok).toBe(true);
  });

  it('900 mm span, 18 mm ply, 30 kg: deflection exceeds the span/360 hard limit → fails or warns', () => {
    const span = 900 - 40;
    const expected = expectedDeflectionMm(900, 18); // ≈ 2.51 mm
    expect(expected).toBeCloseTo(2.508, 2);

    // Magnitude: the library computes the same number from the same formula.
    const got = shelfSagDeflectionMm({
      loadKg: LOAD_KG,
      spanMm: span,
      widthMm: WIDTH,
      thicknessMm: 18,
      modulusMPa: E_SANDE,
    });
    expect(got).toBeCloseTo(expected, 9);

    // Direction: past the hard serviceability limit.
    expect(expected).toBeGreaterThan(span / 360);

    const r = sagResult(shelfDesign(900, 18));
    expect(['fail', 'warn']).toContain(r.status);
    expect(r.detail).toContain('2.51'); // the actual deflection number
    expect(r.detail).toContain('mm');
    expect(r.basis).toContain('5wL⁴/384EI');
  });

  it('same shelf at 400 mm span passes with a small deflection', () => {
    const span = 400 - 40;
    const expected = expectedDeflectionMm(400, 18); // ≈ 0.18 mm
    expect(expected).toBeCloseTo(0.184, 2);
    expect(expected).toBeLessThan(span / 360);

    const r = sagResult(shelfDesign(400, 18));
    expect(r.status).toBe('pass');
    expect(r.detail).toContain('0.18');
  });

  it('doubling thickness makes the shelf ~8× stiffer (within 5%)', () => {
    const thin = shelfSagDeflectionMm({ loadKg: LOAD_KG, spanMm: 860, widthMm: WIDTH, thicknessMm: 18, modulusMPa: E_SANDE });
    const thick = shelfSagDeflectionMm({ loadKg: LOAD_KG, spanMm: 860, widthMm: WIDTH, thicknessMm: 36, modulusMPa: E_SANDE });
    const ratio = thin / thick;
    expect(ratio).toBeGreaterThan(8 * 0.95);
    expect(ratio).toBeLessThan(8 * 1.05);

    // And the status flips: the 36 mm shelf passes at the same 900 mm length.
    expect(sagResult(shelfDesign(900, 36)).status).toBe('pass');
  });

  it('is n/a when the design declares no shelf load', () => {
    const d = shelfDesign(900, 18);
    delete d.loads;
    const r = runChecks(d).results.find((x) => x.id === 'shelf-sag');
    expect(r).toBeDefined();
    expect(r!.status).toBe('n/a');
  });
});
