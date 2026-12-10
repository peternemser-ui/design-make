import { describe, expect, it } from 'vitest';
import type { Design, PartInstance, SolidSpec } from '@dm/core';
import { PROCESS_TOLERANCE_MM, inferProcess, rfqHtml, rfqPackage } from '@dm/export';

function part(solid: SolidSpec, cls: PartInstance['material']['class'], species: string, extra?: Partial<PartInstance>): PartInstance {
  return {
    id: 'p1',
    name: 'Part',
    material: { class: cls, species },
    solid,
    transform: { position: { x: 0, y: 0, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
    ...extra,
  };
}

describe('inferProcess', () => {
  it('routes turned solids to lathe-turn', () => {
    const p = part({ kind: 'turned', length: 300, profile: [{ y: 0, radius: 20 }, { y: 300, radius: 15 }] }, 'solid-wood', 'red-oak');
    expect(inferProcess(p)).toBe('lathe-turn');
  });

  it('routes stone slabs to stone-fab', () => {
    const p = part({ kind: 'slab', length: 200, width: 200, thickness: 30 }, 'stone', 'marble');
    expect(inferProcess(p)).toBe('stone-fab');
  });

  it('routes steel extrusions to laser-cut', () => {
    const outline = [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 60 }, { x: 0, z: 60 }];
    const p = part({ kind: 'extrusion', outline, depth: 6 }, 'metal-steel', 'mild-steel');
    expect(inferProcess(p)).toBe('laser-cut');
  });

  it('routes wood extrusions to cnc-route', () => {
    const outline = [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 60 }, { x: 0, z: 60 }];
    const p = part({ kind: 'extrusion', outline, depth: 18 }, 'solid-wood', 'red-oak');
    expect(inferProcess(p)).toBe('cnc-route');
  });

  it('routes weld-connected metal profiles to weld-fab', () => {
    const p = part({ kind: 'profile', profile: 'square-tube', a: 25, b: 25, wallThickness: 2, length: 700 }, 'metal-steel', 'mild-steel');
    expect(inferProcess(p, new Set(['p1']))).toBe('weld-fab');
  });

  it('uses the spine tolerance defaults per process', () => {
    expect(PROCESS_TOLERANCE_MM['cnc-route']).toBe(0.5);
    expect(PROCESS_TOLERANCE_MM['lathe-turn']).toBe(1);
    expect(PROCESS_TOLERANCE_MM['weld-fab']).toBe(2);
    expect(PROCESS_TOLERANCE_MM['stone-fab']).toBe(3);
  });
});

describe('rfqPackage / rfqHtml', () => {
  const design: Design = {
    schemaVersion: 1,
    id: 'lamp-base-test',
    meta: { name: 'Lamp base test' },
    units: 'mm',
    parts: [
      {
        id: 'base',
        name: 'Marble base',
        material: { class: 'stone', species: 'marble' },
        finish: 'stone-sealer',
        solid: { kind: 'slab', length: 180, width: 180, thickness: 30, edgeProfile: 'eased' },
        transform: { position: { x: 0, y: 15, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
        custom: true,
      },
      {
        id: 'stem',
        name: 'Turned stem',
        material: { class: 'solid-wood', species: 'red-oak' },
        solid: { kind: 'turned', length: 350, profile: [{ y: 0, radius: 24 }, { y: 350, radius: 15 }], boreDiameter: 10 },
        transform: { position: { x: 0, y: 205, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
      },
    ],
    joints: [{ id: 'base-stem', kind: 'threaded-rod', a: { partId: 'base' }, b: { partId: 'stem' }, fastenerCount: 1 }],
  };

  it('collects custom + candidate parts with process-default tolerances and one drawing sheet each', () => {
    const pkg = rfqPackage(design);
    const byId = new Map(pkg.items.map((i) => [i.partId, i]));

    const base = byId.get('base');
    expect(base).toBeDefined();
    expect(base?.process).toBe('stone-fab');
    expect(base?.toleranceMm).toBe(3);

    // The turned stem is an RFQ candidate by solid kind, custom flag or not.
    const stem = byId.get('stem');
    expect(stem).toBeDefined();
    expect(stem?.process).toBe('lathe-turn');
    expect(stem?.toleranceMm).toBe(1);

    for (const item of pkg.items) {
      const sheet = pkg.drawings[item.partId];
      expect(sheet).toBeDefined();
      expect(sheet).toContain('<svg');
      expect(sheet).toContain('TOLERANCE');
    }
  });

  it('renders a printable document with no scripts or external resources', () => {
    const html = rfqHtml(rfqPackage(design));
    expect(html).toContain('Request for Quotation');
    expect(html).toContain('Marble base');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    // No network fetches at all: an RFQ has no retailer links. (The SVG
    // xmlns namespace identifier is not a fetched resource — exclude it.)
    const stripped = html.replace(/xmlns(:[a-z]+)?="[^"]*"/g, '');
    expect(stripped).not.toMatch(/https?:\/\//);
  });
});
