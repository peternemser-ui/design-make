import { formatLength } from '@dm/core';

/** USD for display. Indicative planning prices only — never live quotes. */
export function formatUsd(n: number): string {
  return `$${n.toFixed(2)}`;
}

export function formatKg(n: number): string {
  return n >= 10 ? `${n.toFixed(1)} kg` : `${n.toFixed(2)} kg`;
}

export function formatPct(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

export function formatMm(mm: number): string {
  return formatLength(mm);
}

/** Compact mm for tight UI spots: `457`. */
export function mmValue(mm: number): string {
  return String(Math.round(mm * 10) / 10);
}

/** W × D × H summary of a bounding box, in mm. */
export function formatSize(w: number, d: number, h: number): string {
  return `${Math.round(w)} × ${Math.round(d)} × ${Math.round(h)} mm`;
}
