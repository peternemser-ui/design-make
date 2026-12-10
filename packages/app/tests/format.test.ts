import { describe, expect, it } from 'vitest';
import { formatKg, formatPct, formatSize, formatUsd, mmValue } from '../src/lib/format.js';

describe('display formatting', () => {
  it('formats USD with two decimals', () => {
    expect(formatUsd(4.5)).toBe('$4.50');
    expect(formatUsd(0)).toBe('$0.00');
  });

  it('formats kilograms with sensible precision', () => {
    expect(formatKg(0.125)).toBe('0.13 kg');
    expect(formatKg(42.19)).toBe('42.2 kg');
  });

  it('formats fractions as percentages', () => {
    expect(formatPct(0.1234)).toBe('12.3%');
  });

  it('rounds sizes to whole millimetres', () => {
    expect(formatSize(600.4, 299.6, 450)).toBe('600 × 300 × 450 mm');
  });

  it('keeps a tenth of a millimetre where it matters', () => {
    expect(mmValue(18.25)).toBe('18.3');
    expect(mmValue(18)).toBe('18');
  });
});
