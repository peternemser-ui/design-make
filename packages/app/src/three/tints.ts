import type { MaterialClass, MaterialRef } from '@dm/core';

/**
 * Viewport tints derived from the material taxonomy — close enough to read
 * as "pine vs walnut vs steel" at a glance, flat enough to stay quiet under
 * the single-light, no-shadow renderer.
 */
export interface Tint {
  /** CSS hex, shared with the SVG nesting diagrams. */
  hex: string;
  /** 1 = opaque; acrylic renders translucent. */
  opacity: number;
}

const SPECIES_HEX: Record<string, string> = {
  'pine-stud': '#dfc497',
  'pine-select': '#e8d2a6',
  'red-oak': '#c08c54',
  'maple': '#ecd9b8',
  'walnut': '#5e4532',
  'poplar': '#d6cda5',
  'baltic-birch-ply': '#eddcb0',
  'sande-ply': '#d7b98c',
  'mdf': '#c7ad89',
  'melamine': '#f1efe9',
  'mild-steel': '#8e959e',
  'stainless-steel': '#b9c0c7',
  'aluminum-6061': '#cbd2d8',
  'marble': '#eae7e0',
  'granite': '#565a5e',
  'soapstone': '#4e555a',
  'acrylic-clear': '#bfd9e2',
};

const CLASS_HEX: Record<MaterialClass, string> = {
  'solid-wood': '#d6b586',
  'sheet-good': '#e3cfa2',
  'metal-steel': '#8e959e',
  'metal-aluminum': '#cbd2d8',
  'stone': '#b9b5ac',
  'acrylic': '#bfd9e2',
  'other': '#b0a89a',
};

export function materialTint(material: MaterialRef): Tint {
  const hex = SPECIES_HEX[material.species] ?? CLASS_HEX[material.class];
  return { hex, opacity: material.class === 'acrylic' ? 0.55 : 1 };
}
