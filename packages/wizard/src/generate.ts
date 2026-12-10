import type { ArchetypeId, GenerateFn } from './api.js';
import { WIZARDS } from './schemas.js';
import { designId, resolveAnswers } from './generators/common.js';
import { generateTableLamp } from './generators/table-lamp.js';
import { generateBookcase } from './generators/bookcase.js';
import { generateTable } from './generators/table.js';
import { generateStorageShelving } from './generators/storage-shelving.js';

/**
 * Turn wizard answers into a complete, validateDesign-clean Design.
 *
 * Answers are resolved against the archetype's schema first (defaults,
 * clamping to [min, max], step snapping, choice validation, dependsOn), so
 * any answer record — including an empty one — produces a buildable design.
 * The design id is deterministic: archetype + hash of the resolved answers.
 */
export const generate: GenerateFn = (archetype, answers) => {
  const schema = WIZARDS[archetype];
  if (!schema) throw new Error(`wizard: unknown archetype "${String(archetype)}"`);
  const resolved = resolveAnswers(schema, answers);
  const id = designId(archetype, resolved);
  switch (archetype) {
    case 'table-lamp':
      return generateTableLamp(resolved, id);
    case 'bookcase':
      return generateBookcase(resolved, id);
    case 'table':
      return generateTable(resolved, id);
    case 'storage-shelving':
      return generateStorageShelving(resolved, id);
  }
};

/** The schema defaults as an answers record — the wizard's starting state. */
export function defaultAnswers(archetype: ArchetypeId): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  for (const f of WIZARDS[archetype].fields) out[f.id] = f.default;
  return out;
}
