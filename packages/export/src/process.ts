import type { PartInstance, RfqItem } from '@dm/core';

/** The fabrication processes an RFQ item can be routed to (from core's RfqItem). */
export type RfqProcess = RfqItem['process'];

/**
 * Default fabrication tolerance per process, ± mm. Per the build spine:
 * cnc ±0.5, lathe ±1, weld-fab ±2, stone ±3. Laser cutting shares the CNC
 * default (both are machine-guided cutting); 'other' gets the lathe default
 * as a middle-of-the-road general-fabrication figure.
 */
export const PROCESS_TOLERANCE_MM: Record<RfqProcess, number> = {
  'cnc-route': 0.5,
  'laser-cut': 0.5,
  'lathe-turn': 1,
  'weld-fab': 2,
  'stone-fab': 3,
  'other': 1,
};

/** Human-readable process names for RFQ documents. */
export const PROCESS_LABEL: Record<RfqProcess, string> = {
  'cnc-route': 'CNC routing',
  'laser-cut': 'Laser cutting',
  'lathe-turn': 'Lathe turning',
  'weld-fab': 'Welded fabrication',
  'stone-fab': 'Stone fabrication',
  'other': 'General fabrication',
};

/**
 * Process inference per the build spine, applied in priority order:
 *   1. turned solids → lathe-turn (regardless of material; a stone turning
 *      is rare enough that the lathe shop decides);
 *   2. any stone part → stone-fab (slabs per the spine, and a stone yard is
 *      also the right shop for any other stone shape);
 *   3. extrusion outlines → laser-cut for metals, cnc-route otherwise;
 *   4. metal parts that participate in a weld joint → weld-fab (welded
 *      profile frames; pass the weld-connected part ids in weldedPartIds);
 *   5. remaining wood / sheet-good customs → cnc-route (shaped outlines,
 *      template work);
 *   6. everything else → other.
 */
export function inferProcess(part: PartInstance, weldedPartIds?: ReadonlySet<string>): RfqProcess {
  const cls = part.material.class;
  const isMetal = cls === 'metal-steel' || cls === 'metal-aluminum';
  if (part.solid.kind === 'turned') return 'lathe-turn';
  if (cls === 'stone') return 'stone-fab';
  if (part.solid.kind === 'extrusion') return isMetal ? 'laser-cut' : 'cnc-route';
  if (isMetal && weldedPartIds?.has(part.id)) return 'weld-fab';
  if (cls === 'solid-wood' || cls === 'sheet-good') return 'cnc-route';
  return 'other';
}

/** Part ids that participate in at least one weld joint. */
export function weldedPartIds(design: { joints: Array<{ kind: string; a: { partId: string }; b: { partId: string } }> }): Set<string> {
  const ids = new Set<string>();
  for (const joint of design.joints) {
    if (joint.kind !== 'weld') continue;
    ids.add(joint.a.partId);
    ids.add(joint.b.partId);
  }
  return ids;
}
