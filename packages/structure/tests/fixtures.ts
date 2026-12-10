/**
 * Tiny builders for test designs. Transforms follow the geometry package's
 * local-coordinate conventions: board/panel/slab solids span from their
 * placed corner (+length X, +thickness Y, +width Z); rod/tube/turned solids
 * stand on their placed point, centered on the Y axis.
 */
import type { Design, Joint, JointKind, LoadSpec, PartInstance, Transform } from '@dm/core';

export function at(x: number, y: number, z: number): Transform {
  return { position: { x, y, z }, rotation: { rx: 0, ry: 0, rz: 0 } };
}

export function makeDesign(
  id: string,
  parts: PartInstance[],
  joints: Joint[] = [],
  loads?: LoadSpec,
): Design {
  const d: Design = {
    schemaVersion: 1,
    id,
    meta: { name: id },
    units: 'mm',
    parts,
    joints,
  };
  if (loads) d.loads = loads;
  return d;
}

export function makeJoint(id: string, kind: JointKind, receivesPartId: string, attachesPartId: string): Joint {
  return { id, kind, a: { partId: receivesPartId }, b: { partId: attachesPartId } };
}
