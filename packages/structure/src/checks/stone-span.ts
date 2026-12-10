/**
 * Stone-span check — the fabricator's span-to-thickness rule of thumb.
 *
 * Stone is strong in compression and treacherous in bending: flexural
 * capacity is governed by veins and flaws, so slabs are sized by a
 * conservative geometric rule rather than a stress calculation. Industry
 * guidance for unsupported natural-stone spans clusters around 24× the slab
 * thickness (e.g. ~600 mm for 2 cm material); past that, fabricators demand
 * continuous support or lamination.
 *
 * Span uses the same 20 mm-per-end bearing allowance as the shelf check.
 * This check is geometric: it needs no declared loads, and it never fails —
 * warn-level only, because full support underneath (which we cannot see
 * from the model) makes long slabs perfectly fine.
 */
import type { CheckResult, Design } from '@dm/core';
import { BEARING_MM, fmt, notApplicable, result } from './common.js';

const CHECK_NAME = 'Stone slab span';
const BASIS =
  'stone slab span/thickness ≤ 24 rule of thumb (conservative engineering practice; verify support with the fabricator)';

/** Maximum unsupported span as a multiple of slab thickness. */
export const STONE_SPAN_RATIO_LIMIT = 24;

export function checkStoneSpan(design: Design): CheckResult[] {
  const slabs = design.parts.filter((p) => p.material.class === 'stone' && p.solid.kind === 'slab');
  if (slabs.length === 0) {
    return [notApplicable('stone-span', CHECK_NAME, BASIS, 'n/a — no stone slab parts in the design')];
  }

  return slabs.map((part) => {
    const solid = part.solid;
    if (solid.kind !== 'slab') throw new Error('unreachable: filtered to slabs');
    const span = Math.max(0, solid.length - 2 * BEARING_MM);
    const ratio = span / solid.thickness;
    const status = ratio > STONE_SPAN_RATIO_LIMIT ? 'warn' : 'pass';
    const detail =
      `span ${fmt(span)} mm over thickness ${fmt(solid.thickness)} mm → ratio ${fmt(ratio)} ` +
      `(limit ${STONE_SPAN_RATIO_LIMIT}); assumes the span between end bearings is unsupported`;
    return result(`stone-span:${part.id}`, CHECK_NAME, status, detail, BASIS, [part.id]);
  });
}
