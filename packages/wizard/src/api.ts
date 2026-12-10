/**
 * @dm/wizard — public contract, copied verbatim from the design-make spine
 * (shared build conventions, "Cross-package contracts"):
 *
 * ```ts
 * export type ArchetypeId = 'table-lamp' | 'bookcase' | 'table' | 'storage-shelving';
 * export interface WizardField { id: string; label: string; type: 'number' | 'choice' | 'toggle' | 'material'; min?: number; max?: number; step?: number; default: number | string | boolean; choices?: Array<{ id: string; label: string }>; unit?: 'mm' | 'kg' | 'count'; dependsOn?: { fieldId: string; equals: string | boolean }; help?: string; }
 * export interface WizardSchema { archetype: ArchetypeId; title: string; intro: string; fields: WizardField[]; }
 * export const WIZARDS: Record<ArchetypeId, WizardSchema>;
 * export type GenerateFn = (archetype: ArchetypeId, answers: Record<string, number | string | boolean>) => Design;  // always returns a validateDesign-clean Design with joints, groups, loads, qty/copyTransforms
 * export const freeform: { board(...): PartInstance; panel(...), rod(...), tube(...), profile(...), slab(...), turned(...), extrusion(...): PartInstance; join(a, b, kind, opts?): Joint; design(id, name, parts, joints): Design };  // exact signatures your choice, documented
 * ```
 *
 * Archetype substance (minimum): table-lamp (base disc/block in wood or stone
 * [stone → custom:true slab], stem choice turned-wood [custom when species not
 * homeCenterCommon] or steel lamp-pipe with hardware kit, bore for cord, shade
 * diameter, total height 300–800) · bookcase (W 400–1200, H 600–2400, D
 * 200–400, shelf count, material, back toggle, construction choice
 * dado|cam-lock|pocket-screw changing joints AND features) · table (kind
 * dining|coffee|console|bench; top panel-glue-up or slab [custom]; legs
 * tapered-wood|square-tube-steel [welded → custom frame]|hairpin [hardware];
 * aprons/stretchers by kind) · storage-shelving (bays 1–4, bay width, depth,
 * shelves/bay, duty kg/shelf 50–300 → sets loads.shelfLoadKg, lumber+sheet
 * construction).
 *
 * The declarations below are the compilable form of that contract. The two
 * value exports it names — `WIZARDS` and `freeform` — are implemented in
 * schemas.ts and freeform.ts and re-exported (with these types) from index.ts;
 * the generate() implementation of GenerateFn lives in generate.ts.
 */
import type { Design } from '@dm/core';

export type ArchetypeId = 'table-lamp' | 'bookcase' | 'table' | 'storage-shelving';

export interface WizardField {
  id: string;
  label: string;
  type: 'number' | 'choice' | 'toggle' | 'material';
  min?: number;
  max?: number;
  step?: number;
  default: number | string | boolean;
  choices?: Array<{ id: string; label: string }>;
  unit?: 'mm' | 'kg' | 'count';
  dependsOn?: { fieldId: string; equals: string | boolean };
  help?: string;
}

export interface WizardSchema {
  archetype: ArchetypeId;
  title: string;
  intro: string;
  fields: WizardField[];
}

/**
 * Always returns a validateDesign-clean Design with joints, groups, loads and
 * qty/copyTransforms. Answers are keyed by WizardField.id; missing or invalid
 * answers fall back to the field default, numbers are clamped to [min, max]
 * and snapped to the field's step, so any answer record yields a buildable
 * design.
 */
export type GenerateFn = (
  archetype: ArchetypeId,
  answers: Record<string, number | string | boolean>,
) => Design;
