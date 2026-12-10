import { describe, expect, it } from 'vitest';
import { RETAILERS, STOCK_CATALOG } from '@dm/catalog';
import { MATERIAL_SPECIES } from '@dm/core';

/**
 * Catalog data integrity: every item downstream code touches must be
 * well-formed, because the optimizer, shopping list and BOM all index into
 * this data without re-validating it.
 */

const KEBAB = /^[a-z0-9][a-z0-9-]*$/;

describe('STOCK_CATALOG integrity', () => {
  it('has at least 100 items', () => {
    expect(STOCK_CATALOG.length).toBeGreaterThanOrEqual(100);
  });

  it('ids are unique and kebab-case', () => {
    const seen = new Set<string>();
    for (const item of STOCK_CATALOG) {
      expect(item.id, `id "${item.id}" is not kebab-case`).toMatch(KEBAB);
      expect(seen.has(item.id), `duplicate id "${item.id}"`).toBe(false);
      seen.add(item.id);
    }
  });

  it('every price is a positive finite number', () => {
    for (const item of STOCK_CATALOG) {
      expect(Number.isFinite(item.priceUsd), item.id).toBe(true);
      expect(item.priceUsd, item.id).toBeGreaterThan(0);
    }
  });

  it('every item is available at one or more known retailers', () => {
    for (const item of STOCK_CATALOG) {
      expect(item.availability.length, item.id).toBeGreaterThan(0);
      for (const r of item.availability) {
        expect(RETAILERS[r], `${item.id}: unknown retailer "${r}"`).toBeDefined();
      }
    }
  });

  it('every material species exists in MATERIAL_SPECIES with the matching class', () => {
    for (const item of STOCK_CATALOG) {
      if (!item.material) continue;
      const species = MATERIAL_SPECIES[item.material.species];
      expect(species, `${item.id}: unknown species "${item.material.species}"`).toBeDefined();
      expect(species?.class, `${item.id}: class mismatch`).toBe(item.material.class);
    }
  });

  it('linear stock carries a usable length and a full cross-section', () => {
    for (const item of STOCK_CATALOG) {
      if (item.form !== 'linear') continue;
      expect(item.lengthMm, item.id).toBeGreaterThan(0);
      expect(item.sectionA, item.id).toBeGreaterThan(0);
      expect(item.sectionB, item.id).toBeGreaterThan(0);
      expect(item.thicknessMm, item.id).toBeGreaterThan(0);
    }
  });

  it('sheet and slab stock carries all three dimensions', () => {
    for (const item of STOCK_CATALOG) {
      if (item.form !== 'sheet' && item.form !== 'slab') continue;
      expect(item.lengthMm, item.id).toBeGreaterThan(0);
      expect(item.widthMm, item.id).toBeGreaterThan(0);
      expect(item.thicknessMm, item.id).toBeGreaterThan(0);
    }
  });

  it('hardware and kits declare a positive integer pack quantity', () => {
    for (const item of STOCK_CATALOG) {
      if (item.form !== 'hardware' && item.form !== 'kit') continue;
      expect(Number.isInteger(item.packQty), item.id).toBe(true);
      expect(item.packQty, item.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('every item has a non-empty search query', () => {
    for (const item of STOCK_CATALOG) {
      expect(item.searchQuery.trim().length, item.id).toBeGreaterThan(0);
    }
  });

  it('covers every required coverage area (spot-check by id)', () => {
    const required = [
      // dimensional lumber
      'stud-2x4-96', 'stud-2x6-96',
      'pine-select-1x2-48', 'pine-select-1x4-96', 'pine-select-1x12-72',
      'oak-1x3-48', 'oak-1x6-96', 'oak-1x8-72',
      'poplar-1x2-96', 'poplar-1x6-72', 'poplar-1x12-48',
      'maple-19x140-96', 'maple-44x140-96', 'walnut-19x184-96', 'walnut-44x140-96',
      'dowel-poplar-10mm-48', 'dowel-oak-25mm-48',
      // sheet goods
      'sande-ply-5mm-4x8', 'sande-ply-12mm-4x8', 'sande-ply-18mm-4x8',
      'birch-ply-5mm-4x8', 'birch-ply-12mm-4x8', 'birch-ply-18mm-4x8',
      'baltic-birch-12mm-5x5', 'baltic-birch-18mm-5x5',
      'mdf-19mm-4x8', 'melamine-19mm-4x8',
      'acrylic-eighth-18x24', 'acrylic-quarter-24x48',
      // metal
      'rod-steel-10mm-36', 'rod-steel-13mm-72',
      'sqtube-steel-1in-36', 'sqtube-steel-15in-36',
      'angle-steel-15in-36', 'flatbar-steel-1in-36', 'rndtube-steel-1in-36',
      'rod-alum-13mm-36', 'sqtube-alum-1in-72', 'angle-alum-15in-36',
      'flatbar-alum-1in-72', 'rndtube-alum-1in-36',
      // stone
      'marble-remnant-12x24-20mm', 'marble-remnant-24x48-20mm', 'marble-remnant-26x96-20mm',
      'granite-remnant-12x24-20mm', 'soapstone-remnant-24x48-20mm',
      // hardware
      'wood-screws-8-32mm', 'wood-screws-8-64mm',
      'pocket-screws-coarse-32mm', 'pocket-screws-fine-32mm',
      'cam-lock-kit-20', 'threaded-inserts-m6-25', 'hex-bolts-m6-50mm-10',
      'corner-brackets-4', 'hairpin-legs-16in-set4',
      'lamp-kit-e26', 'lamp-pipe-ips-12in', 'shade-ring-set',
      'felt-pads-16', 'anti-tip-kit', 'furniture-levelers-4',
      // finishes
      'danish-oil-qt', 'wipe-on-poly-qt', 'paint-interior-qt',
      'stone-sealer-qt', 'powder-coat-service',
    ];
    const ids = new Set(STOCK_CATALOG.map((i) => i.id));
    for (const id of required) {
      expect(ids.has(id), `missing required item "${id}"`).toBe(true);
    }
  });
});

describe('RETAILERS integrity', () => {
  it('registry keys match the ids inside each entry', () => {
    for (const [key, info] of Object.entries(RETAILERS)) {
      expect(info.id).toBe(key);
      expect(info.name.trim().length).toBeGreaterThan(0);
    }
  });

  it('every national retailer template contains {q} exactly once', () => {
    const nationals = Object.values(RETAILERS).filter((r) => r.kind === 'national');
    expect(nationals.length).toBe(4);
    for (const r of nationals) {
      expect(r.searchUrlTemplate, r.id).toBeDefined();
      // split on the placeholder: exactly one occurrence → exactly two halves
      expect(r.searchUrlTemplate?.split('{q}'), r.id).toHaveLength(2);
    }
  });

  it('pins the exact search templates from the spec', () => {
    expect(RETAILERS['amazon'].searchUrlTemplate).toBe('https://www.amazon.com/s?k={q}');
    expect(RETAILERS['home-depot'].searchUrlTemplate).toBe('https://www.homedepot.com/s/{q}');
    expect(RETAILERS['lowes'].searchUrlTemplate).toBe('https://www.lowes.com/search?searchTerm={q}');
    expect(RETAILERS['ace'].searchUrlTemplate).toBe('https://www.acehardware.com/search?query={q}');
  });

  it('local and fabrication retailers have no search template', () => {
    for (const r of Object.values(RETAILERS)) {
      if (r.kind === 'national') continue;
      expect(r.searchUrlTemplate, r.id).toBeUndefined();
    }
  });
});

describe('nominal vs actual dimensions', () => {
  it('a 2x4 is actually 38 x 89 mm, 8 ft is 2438 mm', () => {
    const stud = STOCK_CATALOG.find((i) => i.id === 'stud-2x4-96');
    expect(stud).toBeDefined();
    expect(stud?.sectionA).toBe(89); // 3-1/2 in
    expect(stud?.sectionB).toBe(38); // 1-1/2 in
    expect(stud?.lengthMm).toBe(2438); // 96 in
  });

  it('3/4 in plywood is actually 18.3 mm; baltic birch is true 18 mm', () => {
    const sande = STOCK_CATALOG.find((i) => i.id === 'sande-ply-18mm-4x8');
    expect(sande?.thicknessMm).toBe(18.3);
    const baltic = STOCK_CATALOG.find((i) => i.id === 'baltic-birch-18mm-5x5');
    expect(baltic?.thicknessMm).toBe(18);
    expect(baltic?.widthMm).toBe(1525);
    expect(baltic?.lengthMm).toBe(1525);
  });

  it('a 1x6 select board is actually 19 x 140 mm', () => {
    const b = STOCK_CATALOG.find((i) => i.id === 'pine-select-1x6-96');
    expect(b?.sectionA).toBe(140);
    expect(b?.sectionB).toBe(19);
  });
});
