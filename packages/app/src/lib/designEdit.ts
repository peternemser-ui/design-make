import type { Design, PartInstance, SolidSpec } from '@dm/core';
import { MATERIAL_SPECIES, FINISHES, type FinishId } from '@dm/core';

/**
 * Pure, immutable editing helpers for the Studio inspector. Every edit
 * produces a new Design object so React state and the derived pipelines
 * (validateDesign + runChecks) re-run naturally.
 */

export function updatePart(
  design: Design,
  partId: string,
  update: (part: PartInstance) => PartInstance,
): Design {
  return {
    ...design,
    parts: design.parts.map((p) => (p.id === partId ? update(p) : p)),
  };
}

/** Set one dimension on a solid, keeping invariants (turned profiles scale with length). */
export function setSolidDimension(solid: SolidSpec, key: string, value: number): SolidSpec {
  if (!(value > 0)) return solid;
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      if (key === 'length' || key === 'width' || key === 'thickness') {
        return { ...solid, [key]: value };
      }
      return solid;
    case 'rod':
      if (key === 'diameter' || key === 'length') return { ...solid, [key]: value };
      return solid;
    case 'tube':
      if (key === 'outerDiameter' || key === 'wallThickness' || key === 'length') {
        return { ...solid, [key]: value };
      }
      return solid;
    case 'profile':
      if (key === 'a' || key === 'b' || key === 'wallThickness' || key === 'length') {
        return { ...solid, [key]: value };
      }
      return solid;
    case 'turned': {
      if (key === 'boreDiameter') return { ...solid, boreDiameter: value };
      if (key === 'length') {
        // Scale the profile with the new length so y stays strictly
        // increasing inside [0, length] (a validateDesign invariant).
        const factor = value / solid.length;
        return {
          ...solid,
          length: value,
          profile: solid.profile.map((pt) => ({ y: pt.y * factor, radius: pt.radius })),
        };
      }
      return solid;
    }
    case 'extrusion':
      if (key === 'depth') return { ...solid, depth: value };
      return solid;
  }
}

/** Change a part's species; class follows the species, finish resets when it no longer applies. */
export function setPartSpecies(part: PartInstance, speciesId: string): PartInstance {
  const species = MATERIAL_SPECIES[speciesId];
  if (!species) return part;
  const material = { class: species.class, species: species.id };
  const finish = part.finish;
  const keepsFinish = finish !== undefined && FINISHES[finish]?.appliesTo.includes(species.class);
  return { ...part, material, finish: keepsFinish ? finish : undefined };
}

export function setPartFinish(part: PartInstance, finish: FinishId | undefined): PartInstance {
  if (finish === undefined || finish === 'none') {
    const { finish: _drop, ...rest } = part;
    return rest;
  }
  return { ...part, finish };
}

/** Kebab-case a user-typed name into a design id. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^[^a-z0-9]/, '');
  return slug || 'design';
}

/** First id from `base`, `base-2`, `base-3`… not already taken. */
export function uniqueDesignId(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** A renamed deep copy of a design, used to save an edited example into the library. */
export function copyDesign(design: Design, newId: string, newName: string): Design {
  const copy = JSON.parse(JSON.stringify(design)) as Design;
  copy.id = newId;
  copy.meta = { ...copy.meta, name: newName };
  return copy;
}
