import type { ShoppingList } from '@dm/core';

/** RFC-4180 style field escaping: quote when the value needs it. */
export function csvField(value: string | number): string {
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvRow(fields: Array<string | number>): string {
  return fields.map(csvField).join(',');
}

/**
 * Shopping list → CSV, one row per purchase line, grouped the way the UI
 * shows it (by retailer), with a grand-total row. Prices are indicative
 * seed data for planning, not live quotes — the header says so.
 */
export function shoppingListCsv(list: ShoppingList): string {
  const rows: string[] = [
    csvRow(['Retailer', 'Item', 'Qty', 'Unit price (USD, indicative)', 'Line total (USD)', 'Search link']),
  ];
  for (const group of list.byRetailer) {
    for (const item of group.items) {
      rows.push(
        csvRow([
          group.retailer.name,
          item.stock.name,
          item.qty,
          item.stock.priceUsd.toFixed(2),
          item.lineTotalUsd.toFixed(2),
          item.searchUrl ?? '',
        ]),
      );
    }
  }
  rows.push(csvRow(['Total', '', '', '', list.totalUsd.toFixed(2), '']));
  return rows.join('\r\n') + '\r\n';
}
