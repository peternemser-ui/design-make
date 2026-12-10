/** Small deterministic factories shared by the geometry test suites. */
import type { Design, PartInstance, SolidSpec, Transform } from '@dm/core';

export const tr = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Transform => ({
  position: { x, y, z },
  rotation: { rx, ry, rz },
});

export const partOf = (solid: SolidSpec, over: Partial<PartInstance> = {}): PartInstance => ({
  id: 'p1',
  name: 'Part',
  material: { class: 'solid-wood', species: 'pine-select' },
  solid,
  transform: tr(),
  ...over,
});

export const designOf = (parts: PartInstance[]): Design => ({
  schemaVersion: 1,
  id: 'test-design',
  meta: { name: 'Test design' },
  units: 'mm',
  parts,
  joints: [],
});
