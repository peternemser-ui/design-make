import { describe, expect, it } from 'vitest';
import { MATERIAL_SPECIES } from '@dm/core';
import { materialTint } from '../src/three/tints.js';

describe('materialTint', () => {
  it('returns a hex tint for every species in the taxonomy', () => {
    for (const species of Object.values(MATERIAL_SPECIES)) {
      const tint = materialTint({ class: species.class, species: species.id });
      expect(tint.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('falls back to the class tint for unknown species', () => {
    const tint = materialTint({ class: 'solid-wood', species: 'future-wood' });
    expect(tint.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(tint.opacity).toBe(1);
  });

  it('renders acrylic translucent and everything else opaque', () => {
    expect(materialTint({ class: 'acrylic', species: 'acrylic-clear' }).opacity).toBeLessThan(1);
    expect(materialTint({ class: 'stone', species: 'marble' }).opacity).toBe(1);
  });
});
