/** Shared formatting/escaping helpers for the HTML and SVG exporters. */

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** XML attribute/text escaping — the same five entities are valid in SVG. */
export const escapeXml = escapeHtml;

/** `$1,234.56` — deterministic and locale-free (no toLocaleString). */
export function fmtUsd(n: number): string {
  const sign = n < 0 ? '−' : '';
  const fixed = Math.abs(n).toFixed(2);
  const dot = fixed.indexOf('.');
  const int = fixed.slice(0, dot).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${int}${fixed.slice(dot)}`;
}

/** Round to cents. Every money line in a report is rounded with this so bucket totals equal the sum of their lines exactly. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "A", "A and B", "A, B and C" — the {names} production of the instruction template grammar. */
export function joinNames(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
}
