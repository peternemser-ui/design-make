import { describe, expect, it } from 'vitest';
import type { Design, Joint, JointKind, PartInstance, Vec3 } from '@dm/core';
import { assemblyGraph, assemblyOrder, hardwareBom, validateJoints } from '@dm/joinery';

/* Freeform-style helpers, inline: build a bookcase the way @dm/wizard would. */

const NO_ROTATION = { rx: 0, ry: 0, rz: 0 };

function panel(
  id: string,
  length: number,
  width: number,
  thickness: number,
  position: Vec3,
  rotation = NO_ROTATION,
  role?: string,
): PartInstance {
  return {
    id,
    name: id,
    ...(role !== undefined ? { role } : {}),
    material: { class: 'sheet-good', species: 'baltic-birch-ply' },
    solid: { kind: 'panel', length, width, thickness },
    transform: { position, rotation },
  };
}

function join(id: string, a: string, b: string, kind: JointKind, fastenerCount: number): Joint {
  return { id, kind, a: { partId: a }, b: { partId: b }, fastenerCount };
}

function design(id: string, parts: PartInstance[], joints: Joint[]): Design {
  return { schemaVersion: 1, id, meta: { name: id }, units: 'mm', parts, joints };
}

/**
 * A bookcase, solids centered on their local origins (length→X, thickness→Y,
 * width→Z), Y up, floor at y = 0:
 * - two sides: 1800-long panels stood upright (rz 90°), bottoms at y = 0;
 * - bottom/middle/top shelves spanning the sides (cam-lock, flat-pack style);
 * - a back panel screwed to the bottom shelf and the top (rx 90°), hung
 *   10 mm clear of the floor so only the sides are floor-supporting.
 */
function bookcase(): Design {
  const parts = [
    panel('side-left', 1800, 300, 18, { x: -391, y: 900, z: 0 }, { rx: 0, ry: 0, rz: 90 }, 'side'),
    panel('side-right', 1800, 300, 18, { x: 391, y: 900, z: 0 }, { rx: 0, ry: 0, rz: 90 }, 'side'),
    panel('shelf-bottom', 764, 300, 18, { x: 0, y: 100, z: 0 }, NO_ROTATION, 'shelf'),
    panel('shelf-mid', 764, 300, 18, { x: 0, y: 900, z: 0 }, NO_ROTATION, 'shelf'),
    panel('top', 764, 300, 18, { x: 0, y: 1791, z: 0 }, NO_ROTATION, 'top'),
    panel('back', 782, 1800, 6, { x: 0, y: 910, z: 147 }, { rx: 90, ry: 0, rz: 0 }, 'back'),
  ];
  const joints = [
    join('j-sb-l', 'shelf-bottom', 'side-left', 'cam-lock', 2),
    join('j-sb-r', 'shelf-bottom', 'side-right', 'cam-lock', 2),
    join('j-sm-l', 'shelf-mid', 'side-left', 'cam-lock', 2),
    join('j-sm-r', 'shelf-mid', 'side-right', 'cam-lock', 2),
    join('j-top-l', 'top', 'side-left', 'cam-lock', 2),
    join('j-top-r', 'top', 'side-right', 'cam-lock', 2),
    join('j-back-b', 'back', 'shelf-bottom', 'butt-screw', 6),
    join('j-back-t', 'back', 'top', 'butt-screw', 6),
  ];
  return design('test-bookcase', parts, joints);
}

describe('assemblyGraph', () => {
  it('connects every part of the bookcase', () => {
    const graph = assemblyGraph(bookcase());
    expect(graph.size).toBe(6);
    for (const [id, neighbors] of graph) {
      expect(neighbors.length, `part "${id}" is isolated`).toBeGreaterThan(0);
    }
    expect(graph.get('side-left')).toEqual(['shelf-bottom', 'shelf-mid', 'top']);
    expect(graph.get('back')).toEqual(['shelf-bottom', 'top']);
  });

  it('lists isolated parts with empty adjacency', () => {
    const d = design('loose', [
      panel('a', 100, 100, 18, { x: 0, y: 9, z: 0 }),
      panel('b', 100, 100, 18, { x: 300, y: 9, z: 0 }),
    ], []);
    const graph = assemblyGraph(d);
    expect(graph.get('a')).toEqual([]);
    expect(graph.get('b')).toEqual([]);
  });
});

describe('assemblyOrder', () => {
  it('starts with the floor-touching sides, then BFS stages, covering every part once', () => {
    const stages = assemblyOrder(bookcase());
    expect(stages[0]).toEqual(['side-left', 'side-right']);
    expect(stages[1]).toEqual(['shelf-bottom', 'shelf-mid', 'top']);
    expect(stages[2]).toEqual(['back']);
    const flat = stages.flat();
    expect(flat.length).toBe(6);
    expect(new Set(flat).size).toBe(6);
  });

  it('is deterministic across two runs', () => {
    const a = assemblyOrder(bookcase());
    const b = assemblyOrder(bookcase());
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('stages a disconnected remainder by lowest bottom instead of dropping it', () => {
    const d = design('split', [
      panel('base', 400, 400, 18, { x: 0, y: 9, z: 0 }),
      panel('float-high', 200, 200, 18, { x: 0, y: 1000, z: 0 }),
      panel('float-low', 200, 200, 18, { x: 500, y: 200, z: 0 }),
    ], []);
    const stages = assemblyOrder(d);
    expect(stages.flat().sort()).toEqual(['base', 'float-high', 'float-low']);
    expect(stages[0]).toEqual(['base']);
    // re-seeded by lowest remaining bottom: float-low (191) before float-high (991)
    expect(stages[1]).toEqual(['float-low']);
    expect(stages[2]).toEqual(['float-high']);
  });
});

describe('bookcase integration', () => {
  it('passes joint validation (sheet-good cam-lock and butt-screw are legal, parts are light)', () => {
    expect(validateJoints(bookcase())).toEqual([]);
  });

  it('consumes cams for cam-lock joints and screws for the back', () => {
    const bom = hardwareBom(bookcase());
    const cams = bom.find((line) => line.catalogId === 'cam-lock-kit-20');
    expect(cams).toBeDefined();
    expect(cams?.qty).toBe(12); // 6 joints × 2 fasteners × 1 per fastener
    expect(cams?.forJoints).toEqual(['j-sb-l', 'j-sb-r', 'j-sm-l', 'j-sm-r', 'j-top-l', 'j-top-r']);
    const screws = bom.find((line) => line.catalogId === 'wood-screws-8-41mm');
    expect(screws?.qty).toBe(12); // 2 joints × 6 fasteners
  });
});
