import { describe, expect, it } from 'vitest';
import { STOCK_CATALOG, TOLERANCE_MM, findStock, hardware, searchUrl } from '@dm/catalog';

describe('findStock tolerance matching', () => {
  it('finds 18.3 mm plywood for an 18 mm request', () => {
    const hits = findStock({ form: 'sheet', materialClass: 'sheet-good', thicknessMm: 18 });
    expect(hits.some((h) => h.id === 'sande-ply-18mm-4x8')).toBe(true);
    expect(hits.some((h) => h.id === 'birch-ply-18mm-4x8')).toBe(true);
    for (const h of hits) {
      expect(Math.abs((h.thicknessMm ?? NaN) - 18), h.id).toBeLessThanOrEqual(TOLERANCE_MM);
    }
  });

  it('does NOT offer 18.3 mm plywood for a 12 mm request', () => {
    const hits = findStock({ form: 'sheet', materialClass: 'sheet-good', thicknessMm: 12 });
    expect(hits.length).toBeGreaterThan(0); // 11.9 / 12 / 12.7 mm stock exists
    expect(hits.some((h) => h.id === 'sande-ply-18mm-4x8')).toBe(false);
    for (const h of hits) {
      expect(Math.abs((h.thicknessMm ?? NaN) - 12), h.id).toBeLessThanOrEqual(TOLERANCE_MM);
    }
  });

  it('matches cross-sections within ±1.5 mm (true imperial 38.1 x 88.9 finds the 38 x 89 stud)', () => {
    const hits = findStock({ form: 'linear', species: 'pine-stud', sectionA: 88.9, sectionB: 38.1, minLengthMm: 2400 });
    expect(hits.some((h) => h.id === 'stud-2x4-96')).toBe(true);
  });

  it('rejects cross-sections beyond the tolerance', () => {
    // 85 mm is 4 mm off the nearest stocked width (89 mm) — nothing matches.
    const hits = findStock({ form: 'linear', materialClass: 'solid-wood', sectionA: 85, sectionB: 19 });
    expect(hits).toHaveLength(0);
  });

  it('treats minLengthMm as a minimum (stock gets cut down, never stretched)', () => {
    const long = findStock({ form: 'linear', species: 'pine-select', minLengthMm: 2000 });
    expect(long.length).toBeGreaterThan(0);
    for (const h of long) expect(h.lengthMm ?? 0).toBeGreaterThanOrEqual(2000);
    expect(findStock({ form: 'linear', species: 'pine-select', minLengthMm: 2500 })).toHaveLength(0);
  });

  it('filters by species and by form', () => {
    const oak = findStock({ species: 'red-oak' });
    expect(oak.length).toBeGreaterThan(0);
    for (const h of oak) expect(h.material?.species).toBe('red-oak');

    const slabs = findStock({ form: 'slab' });
    expect(slabs.length).toBeGreaterThan(0);
    for (const h of slabs) expect(h.form).toBe('slab');
  });

  it('items missing a queried dimension never match it', () => {
    // hardware has no thicknessMm → a thickness query must exclude all of it
    const hits = findStock({ thicknessMm: 19 });
    for (const h of hits) expect(h.form, h.id).not.toBe('hardware');
  });

  it('returns results cheapest-first, deterministically', () => {
    const a = findStock({ form: 'sheet', thicknessMm: 18 });
    const b = findStock({ form: 'sheet', thicknessMm: 18 });
    expect(a.map((i) => i.id)).toEqual(b.map((i) => i.id));
    for (let i = 1; i < a.length; i++) {
      const prev = a[i - 1];
      const cur = a[i];
      expect(prev && cur && prev.priceUsd <= cur.priceUsd).toBe(true);
    }
  });
});

describe('searchUrl', () => {
  const halfInchPly = STOCK_CATALOG.find((i) => i.id === 'sande-ply-12mm-4x8');

  it('url-encodes the query: "1/2 in" becomes %2F / %20, no raw spaces survive', () => {
    expect(halfInchPly).toBeDefined();
    if (!halfInchPly) return;
    expect(halfInchPly.searchQuery).toContain('1/2 in');
    const url = searchUrl(halfInchPly, 'home-depot');
    expect(url).toBe(`https://www.homedepot.com/s/${encodeURIComponent(halfInchPly.searchQuery)}`);
    expect(url).toContain('1%2F2%20in');
    expect(url).not.toContain(' ');
  });

  it('fills each national template around the encoded query', () => {
    expect(halfInchPly).toBeDefined();
    if (!halfInchPly) return;
    const q = encodeURIComponent(halfInchPly.searchQuery);
    expect(searchUrl(halfInchPly, 'amazon')).toBe(`https://www.amazon.com/s?k=${q}`);
    expect(searchUrl(halfInchPly, 'lowes')).toBe(`https://www.lowes.com/search?searchTerm=${q}`);
    expect(searchUrl(halfInchPly, 'ace')).toBe(`https://www.acehardware.com/search?query=${q}`);
  });

  it('returns undefined for retailers without a search template', () => {
    expect(halfInchPly).toBeDefined();
    if (!halfInchPly) return;
    expect(searchUrl(halfInchPly, 'lumber-yard')).toBeUndefined();
    expect(searchUrl(halfInchPly, 'local-hardware')).toBeUndefined();
    expect(searchUrl(halfInchPly, 'metal-supplier')).toBeUndefined();
    expect(searchUrl(halfInchPly, 'stone-yard')).toBeUndefined();
    expect(searchUrl(halfInchPly, 'fab-shop')).toBeUndefined();
  });
});

describe('hardware lookup', () => {
  it('finds hardware and kit items by id', () => {
    expect(hardware('wood-screws-8-32mm')?.form).toBe('hardware');
    expect(hardware('lamp-kit-e26')?.form).toBe('kit');
    expect(hardware('cam-lock-kit-20')?.packQty).toBe(20);
  });

  it('returns undefined for non-hardware ids and unknown ids', () => {
    expect(hardware('stud-2x4-96')).toBeUndefined(); // linear stock, not hardware
    expect(hardware('danish-oil-qt')).toBeUndefined(); // finish, not hardware
    expect(hardware('no-such-item')).toBeUndefined();
  });
});
