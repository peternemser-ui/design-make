import { describe, expect, it } from 'vitest';
import type { ShoppingList } from '@dm/core';
import { csvField, csvRow, shoppingListCsv } from '../src/lib/csv.js';

describe('csvField', () => {
  it('passes plain values through', () => {
    expect(csvField('pine 2x4')).toBe('pine 2x4');
    expect(csvField(12)).toBe('12');
  });

  it('quotes commas, quotes and newlines', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('two\nlines')).toBe('"two\nlines"');
  });
});

describe('shoppingListCsv', () => {
  const list: ShoppingList = {
    byRetailer: [
      {
        retailer: { id: 'home-depot', name: 'The Home Depot', kind: 'national' },
        items: [
          {
            stock: {
              id: 'pine-2x4-96',
              name: 'Pine 2x4, 96"',
              form: 'linear',
              priceUsd: 4.5,
              availability: ['home-depot'],
              searchQuery: 'pine 2x4 stud',
            },
            qty: 3,
            lineTotalUsd: 13.5,
            searchUrl: 'https://www.homedepot.com/s/pine%202x4%20stud',
          },
        ],
        subtotalUsd: 13.5,
      },
    ],
    totalUsd: 13.5,
  };

  it('emits header, one row per item, and a total row', () => {
    const csv = shoppingListCsv(list);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Retailer');
    expect(lines[1]).toContain('The Home Depot');
    expect(lines[1]).toContain('"Pine 2x4, 96"""');
    expect(lines[2]).toContain('13.50');
  });

  it('is deterministic for the same input', () => {
    expect(shoppingListCsv(list)).toBe(shoppingListCsv(list));
  });
});
