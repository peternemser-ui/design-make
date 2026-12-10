import { MATERIAL_SPECIES, hashValue } from '@dm/core';
import type { MaterialRef, PartInstance, Transform } from '@dm/core';
import type { WizardField, WizardSchema } from '../api.js';

/**
 * Shared machinery for the archetype generators: answer resolution (defaults,
 * clamping, step snapping, dependsOn), material lookup, deterministic design
 * ids, and the placement conventions every generator uses.
 *
 * Placement conventions
 * ---------------------
 * Core solids live in local coordinates: board-like solids (board/panel/slab)
 * span x ∈ [0, length], y ∈ [0, thickness], z ∈ [0, width]; axial solids
 * (rod/tube/turned) run along the local Y axis from 0 to length, centered on
 * x = z = 0; profiles span x ∈ [0, length] with cross-section a along Y and
 * b along Z; extrusions extrude their XZ outline along +Y. World space is
 * Y-up with the floor at y = 0 (per core/units.ts).
 *
 * Rotations are intrinsic XYZ Euler in degrees, composed world = Rx·Ry·Rz
 * (the three.js 'XYZ' convention). The presets below each document the world
 * axis-aligned box a board-like solid occupies after the rotation, relative
 * to its position p — generators place parts by solving those boxes, which is
 * what keeps the dimensioning honest instead of approximate.
 */

export type AnswerValue = number | string | boolean;
export type Answers = Record<string, AnswerValue>;

/**
 * Resolve raw wizard answers against a schema: unknown keys are ignored,
 * missing/mistyped values fall back to the field default, numbers are clamped
 * to [min, max] and snapped to the step grid (anchored at min), choices must
 * be one of the declared ids, and a field whose dependsOn is not satisfied is
 * pinned to its default. Fields are resolved in declaration order, so a
 * dependsOn may only reference an earlier field.
 */
export function resolveAnswers(schema: WizardSchema, answers: Record<string, AnswerValue>): Answers {
  const out: Answers = {};
  for (const f of schema.fields) {
    const active = !f.dependsOn || out[f.dependsOn.fieldId] === f.dependsOn.equals;
    out[f.id] = coerce(f, active ? answers[f.id] : undefined);
  }
  return out;
}

function coerce(f: WizardField, raw: AnswerValue | undefined): AnswerValue {
  switch (f.type) {
    case 'number': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return f.default;
      let v = raw;
      if (f.min !== undefined) v = Math.max(f.min, v);
      if (f.max !== undefined) v = Math.min(f.max, v);
      if (f.step !== undefined && f.step > 0) {
        const base = f.min ?? 0;
        v = base + Math.round((v - base) / f.step) * f.step;
        if (f.min !== undefined) v = Math.max(f.min, v);
        if (f.max !== undefined) v = Math.min(f.max, v);
        v = Math.round(v * 1000) / 1000; // kill float dust from the division
      }
      return v;
    }
    case 'choice':
    case 'material':
      return typeof raw === 'string' && (f.choices ?? []).some((c) => c.id === raw) ? raw : f.default;
    case 'toggle':
      return typeof raw === 'boolean' ? raw : f.default;
  }
}

/** Typed readers for resolved answers — a miss is a programming error, not user input. */
export function num(a: Answers, id: string): number {
  const v = a[id];
  if (typeof v !== 'number') throw new Error(`wizard: expected numeric answer "${id}"`);
  return v;
}

export function str(a: Answers, id: string): string {
  const v = a[id];
  if (typeof v !== 'string') throw new Error(`wizard: expected string answer "${id}"`);
  return v;
}

export function bool(a: Answers, id: string): boolean {
  const v = a[id];
  if (typeof v !== 'boolean') throw new Error(`wizard: expected boolean answer "${id}"`);
  return v;
}

/** MaterialRef from a MATERIAL_SPECIES id; throws on an unknown id. */
export function matRef(speciesId: string): MaterialRef {
  const s = MATERIAL_SPECIES[speciesId];
  if (!s) throw new Error(`wizard: unknown material species "${speciesId}"`);
  return { class: s.class, species: s.id };
}

/**
 * Deterministic design id: archetype plus an FNV-1a hash of the resolved
 * answers. Same archetype + same answers → same id, always.
 */
export function designId(archetype: string, resolved: Answers): string {
  return `${archetype}-${hashValue({ archetype, answers: resolved })}`;
}

/** Transform shorthand. */
export function t(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Transform {
  return { position: { x, y, z }, rotation: { rx, ry, rz } };
}

/**
 * UPRIGHT (rz 90): local length stands vertical.
 * Box: x ∈ [p.x − thickness, p.x], y ∈ [p.y, p.y + length], z ∈ [p.z, p.z + width].
 */
export const upright = (x: number, y: number, z: number): Transform => t(x, y, z, 0, 0, 90);

/**
 * ON-EDGE ALONG X (rx 90): length along world X, the width dimension vertical.
 * Box: x ∈ [p.x, p.x + length], y ∈ [p.y − width, p.y], z ∈ [p.z, p.z + thickness].
 */
export const onEdgeX = (x: number, y: number, z: number): Transform => t(x, y, z, 90, 0, 0);

/**
 * ON-EDGE ALONG Z (rx 90, rz 90): length along world Z, width vertical.
 * Box: x ∈ [p.x − thickness, p.x], y ∈ [p.y − width, p.y], z ∈ [p.z, p.z + length].
 */
export const onEdgeZ = (x: number, y: number, z: number): Transform => t(x, y, z, 90, 0, 90);

/**
 * FLAT ALONG Z (ry −90): lying flat, length along world Z.
 * Box: x ∈ [p.x − width, p.x], y ∈ [p.y, p.y + thickness], z ∈ [p.z, p.z + length].
 */
export const flatZ = (x: number, y: number, z: number): Transform => t(x, y, z, 0, -90, 0);

/**
 * BACK-PANEL UPRIGHT (ry 90, rz 90): length vertical, width along world X,
 * thickness along world Z (a vertical panel facing front/back).
 * Box: x ∈ [p.x, p.x + width], y ∈ [p.y, p.y + length], z ∈ [p.z, p.z + thickness].
 */
export const backUp = (x: number, y: number, z: number): Transform => t(x, y, z, 0, 90, 90);

/**
 * Attach one or more placements to a part. A single transform stays a plain
 * part; several become qty + copyTransforms exactly as core's validator
 * expects (qty n ⇒ n − 1 copies).
 */
export function placed(
  part: Omit<PartInstance, 'transform' | 'qty' | 'copyTransforms'>,
  transforms: Transform[],
): PartInstance {
  const [first, ...rest] = transforms;
  if (!first) throw new Error(`wizard: part "${part.id}" placed with no transforms`);
  return rest.length > 0
    ? { ...part, transform: first, qty: transforms.length, copyTransforms: rest }
    : { ...part, transform: first };
}
