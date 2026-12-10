import type { HardwareBomFn, JointRule } from './api.js';
import { JOINT_RULES } from './rules.js';

/**
 * Hardware bill of materials: for every joint whose rule names a
 * hardwareCatalogId, add fastenerCount × hardwarePerFastener units,
 * aggregated per catalog id. A hardware-consuming joint with no
 * fastenerCount counts as 1 fastener (one cam, one bolt, ...) so it is
 * never silently dropped from the shopping list. Output is sorted by
 * catalogId; forJoints keeps design joint order — both deterministic.
 */
export const hardwareBom: HardwareBomFn = (design) => {
  const byCatalogId = new Map<string, { qty: number; forJoints: string[] }>();

  for (const joint of design.joints) {
    const rule: JointRule | undefined = JOINT_RULES[joint.kind];
    if (!rule?.hardwareCatalogId) continue;
    const units = (joint.fastenerCount ?? 1) * (rule.hardwarePerFastener ?? 1);
    const entry = byCatalogId.get(rule.hardwareCatalogId) ?? { qty: 0, forJoints: [] };
    entry.qty += units;
    entry.forJoints.push(joint.id);
    byCatalogId.set(rule.hardwareCatalogId, entry);
  }

  // A design rated for wall anchoring buys its strap kit here, so the
  // shopping list can never omit the hardware the tipping rating depends on.
  if (design.loads?.wallAnchored) {
    const entry = byCatalogId.get('anti-tip-kit') ?? { qty: 0, forJoints: [] };
    entry.qty += 1;
    byCatalogId.set('anti-tip-kit', entry);
  }

  return [...byCatalogId.entries()]
    .map(([catalogId, entry]) => ({ catalogId, qty: entry.qty, forJoints: entry.forJoints }))
    .sort((a, b) => (a.catalogId < b.catalogId ? -1 : a.catalogId > b.catalogId ? 1 : 0));
};
