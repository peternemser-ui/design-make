import { describe, expect, it } from 'vitest';
import type { Design, ShoppingList, StockItem } from '@dm/core';
import { shoppingListHtml } from '@dm/export';

const design: Design = {
  schemaVersion: 1,
  id: 'test-shelf',
  meta: { name: 'Test shelf <&> "quoted"' },
  units: 'mm',
  parts: [
    {
      id: 'shelf',
      name: 'Shelf',
      material: { class: 'solid-wood', species: 'pine-select' },
      solid: { kind: 'board', length: 800, width: 140, thickness: 19 },
      transform: { position: { x: 0, y: 9.5, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
    },
  ],
  joints: [],
};

const stud: StockItem = {
  id: 'stud-2x4-96',
  name: 'Pine stud 2x4 x 8 ft',
  form: 'linear',
  material: { class: 'solid-wood', species: 'pine-stud' },
  lengthMm: 2438,
  sectionA: 89,
  sectionB: 38,
  thicknessMm: 38,
  priceUsd: 3.85,
  availability: ['home-depot', 'lowes'],
  searchQuery: '2x4x96 pine stud',
};

const screws: StockItem = {
  id: 'wood-screws-8',
  name: 'Wood screws #8 x 1-1/4 in (100 ct)',
  form: 'hardware',
  packQty: 100,
  priceUsd: 8.47,
  availability: ['amazon', 'home-depot'],
  searchQuery: 'wood screws #8 1-1/4 in 100 pack',
};

const list: ShoppingList = {
  byRetailer: [
    {
      retailer: { id: 'home-depot', name: 'The Home Depot', searchUrlTemplate: 'https://www.homedepot.com/s/{q}', kind: 'national' },
      items: [{ stock: stud, qty: 3, lineTotalUsd: 11.55, searchUrl: 'https://www.homedepot.com/s/2x4x96%20pine%20stud' }],
      subtotalUsd: 11.55,
    },
    {
      retailer: { id: 'amazon', name: 'Amazon', searchUrlTemplate: 'https://www.amazon.com/s?k={q}', kind: 'national' },
      items: [{ stock: screws, qty: 1, lineTotalUsd: 8.47, searchUrl: 'https://www.amazon.com/s?k=wood%20screws' }],
      subtotalUsd: 8.47,
    },
    {
      retailer: { id: 'lumber-yard', name: 'Local lumber yard', kind: 'local' },
      items: [{ stock: { ...stud, id: 'oak-1x6-96', name: 'Red oak 1x6 x 8 ft', priceUsd: 32.84 }, qty: 1, lineTotalUsd: 32.84 }],
      subtotalUsd: 32.84,
    },
  ],
  totalUsd: 52.86,
};

describe('shoppingListHtml', () => {
  const html = shoppingListHtml(design, list);

  it('groups by retailer with a header per group and subtotals', () => {
    expect(html).toContain('The Home Depot');
    expect(html).toContain('Amazon');
    expect(html).toContain('Local lumber yard');
    expect(html).toContain('Subtotal — The Home Depot');
    expect(html).toContain('Subtotal — Amazon');
    expect(html).toContain('$11.55');
    expect(html).toContain('$52.86');
  });

  it('shows qty and unit price columns and search links', () => {
    expect(html).toContain('Qty');
    expect(html).toContain('Unit price');
    expect(html).toContain('$3.85');
    expect(html).toContain('href="https://www.homedepot.com/s/2x4x96%20pine%20stud"');
  });

  it('carries the indicative-pricing disclaimer box', () => {
    expect(html).toMatch(/indicative pricing/i);
    expect(html).toContain('disclaimer');
  });

  it('escapes design-supplied text', () => {
    expect(html).toContain('Test shelf &lt;&amp;&gt; &quot;quoted&quot;');
    expect(html).not.toContain('<&>');
  });

  it('references no external resources besides the retailer links themselves', () => {
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('@import');
    expect(html).not.toMatch(/<link\b/);
    expect(html).not.toMatch(/url\(/);
    // Every http(s) occurrence must be an <a href> value; after masking
    // those, no scheme may remain anywhere (styles, text, attributes).
    const masked = html.replace(/href="https?:\/\/[^"]*"/g, 'href="#"');
    expect(masked).not.toMatch(/https?:\/\//);
  });
});
