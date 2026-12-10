import { MATERIAL_SPECIES } from '@dm/core';
import type {
  Design,
  EulerDeg,
  Feature,
  FinishId,
  Group,
  Joint,
  JointKind,
  BoardFace,
  LoadSpec,
  PartInstance,
  ProfileSolid,
  SlabSolid,
  Transform,
  Vec3,
} from '@dm/core';

/**
 * The freeform factory — hand-build any design the archetype wizards don't
 * cover, with the same honest model the wizards emit.
 *
 * Conventions (shared with the generators, see generators/common.ts):
 * - all lengths mm, world Y-up, floor at y = 0;
 * - board-like solids span x ∈ [0, length], y ∈ [0, thickness],
 *   z ∈ [0, width] in local coordinates; axial solids (rod/tube/turned) run
 *   along local Y centered on x = z = 0; profiles span x ∈ [0, length] with
 *   cross-section a along Y, b along Z; extrusions extrude their XZ outline
 *   along +Y;
 * - `at` places the local origin in world space, `rotate` is intrinsic XYZ
 *   Euler degrees applied about that origin (world = Rx·Ry·Rz · local).
 *
 * Every part builder takes its defining dimensions positionally and a
 * FreeformOpts bag. Only `id` is required; every default is a sensible,
 * buildable choice and is documented on the builder.
 */

/** Options accepted by every part builder. */
export interface FreeformOpts {
  /** Stable kebab-case part id, unique within the design. Required. */
  id: string;
  /** Display name; defaults to the id. */
  name?: string;
  /** Functional role for checks and instructions: 'shelf', 'leg', 'top', 'stem', 'stretcher', 'back', ... */
  role?: string;
  /** MATERIAL_SPECIES id; each builder documents its default. Unknown ids throw. */
  species?: string;
  finish?: FinishId;
  /** World position of the part's local origin; missing axes are 0. */
  at?: Partial<Vec3>;
  /** Intrinsic XYZ Euler rotation in degrees; missing axes are 0. */
  rotate?: Partial<EulerDeg>;
  /**
   * Placements for identical extra copies (legs ×4 → three entries here).
   * qty becomes copies.length + 1 and copyTransforms is filled to match, so
   * the pair can never drift apart.
   */
  copies?: Transform[];
  /** Route to the fabrication-RFQ path instead of the cut list. */
  custom?: boolean;
  /** Machining features — meaningful on board/panel/slab solids only; ignored elsewhere. */
  features?: Feature[];
  /** Board/panel only: grain runs along length and limits cut rotation. */
  grainMatters?: boolean;
}

export interface FreeformJoinOpts {
  /** Joint id; defaults to `jt-<aId>-<bId>-<kind>` — pass one explicitly when the same pair gets two joints of one kind. */
  id?: string;
  /** Face of the receiving part the joint lands on. */
  aFace?: BoardFace;
  bFace?: BoardFace;
  fastenerCount?: number;
  note?: string;
}

export interface FreeformDesignOpts {
  archetype?: string;
  description?: string;
  groups?: Group[];
  loads?: LoadSpec;
}

export interface TurnedProfilePoint {
  y: number;
  radius: number;
}

export interface FreeformFactory {
  /** Solid-wood board. Default species 'pine-select'. */
  board(length: number, width: number, thickness: number, opts: FreeformOpts): PartInstance;
  /** Sheet-good panel. Default species 'baltic-birch-ply'. */
  panel(length: number, width: number, thickness: number, opts: FreeformOpts): PartInstance;
  /** Round rod (dowel). Default species 'red-oak'. */
  rod(diameter: number, length: number, opts: FreeformOpts): PartInstance;
  /** Round tube. Default species 'mild-steel'. */
  tube(outerDiameter: number, wallThickness: number, length: number, opts: FreeformOpts): PartInstance;
  /** Linear metal profile bought by the stick. Default species 'mild-steel'. */
  profile(
    shape: ProfileSolid['profile'],
    a: number,
    b: number,
    length: number,
    opts: FreeformOpts & { wallThickness?: number },
  ): PartInstance;
  /** Stone/solid-surface slab. Default species 'granite'; custom defaults to true (fab-shop work). */
  slab(
    length: number,
    width: number,
    thickness: number,
    opts: FreeformOpts & { edgeProfile?: SlabSolid['edgeProfile'] },
  ): PartInstance;
  /** Lathe-turned solid; profile points bottom→top, y strictly increasing in [0, length]. Default species 'red-oak'. */
  turned(
    length: number,
    profile: TurnedProfilePoint[],
    opts: FreeformOpts & { boreDiameter?: number },
  ): PartInstance;
  /** CNC/laser outline (counter-clockwise XZ points) extruded along +Y. Default species 'baltic-birch-ply'; custom defaults to true. */
  extrusion(outline: Array<{ x: number; z: number }>, depth: number, opts: FreeformOpts): PartInstance;
  /** Joint between two parts (instances or ids). `a` receives/carries, `b` attaches. */
  join(a: PartInstance | string, b: PartInstance | string, kind: JointKind, opts?: FreeformJoinOpts): Joint;
  /** Assemble a Design (schemaVersion 1, units mm). Validate with core's validateDesign. */
  design(id: string, name: string, parts: PartInstance[], joints: Joint[], opts?: FreeformDesignOpts): Design;
}

function materialFor(species: string) {
  const s = MATERIAL_SPECIES[species];
  if (!s) throw new Error(`freeform: unknown material species "${species}"`);
  return { class: s.class, species: s.id } as const;
}

function transformOf(opts: FreeformOpts): Transform {
  return {
    position: { x: opts.at?.x ?? 0, y: opts.at?.y ?? 0, z: opts.at?.z ?? 0 },
    rotation: { rx: opts.rotate?.rx ?? 0, ry: opts.rotate?.ry ?? 0, rz: opts.rotate?.rz ?? 0 },
  };
}

function basePart(opts: FreeformOpts, defaultSpecies: string, defaultCustom = false): Omit<PartInstance, 'solid'> {
  const copies = opts.copies ?? [];
  return {
    id: opts.id,
    name: opts.name ?? opts.id,
    role: opts.role,
    material: materialFor(opts.species ?? defaultSpecies),
    finish: opts.finish,
    transform: transformOf(opts),
    custom: opts.custom ?? (defaultCustom ? true : undefined),
    ...(copies.length > 0 ? { qty: copies.length + 1, copyTransforms: copies } : {}),
  };
}

const partId = (p: PartInstance | string): string => (typeof p === 'string' ? p : p.id);

export const freeform: FreeformFactory = {
  board(length, width, thickness, opts) {
    return {
      ...basePart(opts, 'pine-select'),
      solid: { kind: 'board', length, width, thickness, features: opts.features, grainMatters: opts.grainMatters ?? true },
    };
  },

  panel(length, width, thickness, opts) {
    return {
      ...basePart(opts, 'baltic-birch-ply'),
      solid: { kind: 'panel', length, width, thickness, features: opts.features, grainMatters: opts.grainMatters ?? false },
    };
  },

  rod(diameter, length, opts) {
    return { ...basePart(opts, 'red-oak'), solid: { kind: 'rod', diameter, length } };
  },

  tube(outerDiameter, wallThickness, length, opts) {
    return { ...basePart(opts, 'mild-steel'), solid: { kind: 'tube', outerDiameter, wallThickness, length } };
  },

  profile(shape, a, b, length, opts) {
    return {
      ...basePart(opts, 'mild-steel'),
      solid: { kind: 'profile', profile: shape, a, b, wallThickness: opts.wallThickness, length },
    };
  },

  slab(length, width, thickness, opts) {
    return {
      ...basePart(opts, 'granite', true),
      solid: { kind: 'slab', length, width, thickness, edgeProfile: opts.edgeProfile, features: opts.features },
    };
  },

  turned(length, profile, opts) {
    return {
      ...basePart(opts, 'red-oak'),
      solid: { kind: 'turned', length, profile, boreDiameter: opts.boreDiameter },
    };
  },

  extrusion(outline, depth, opts) {
    return { ...basePart(opts, 'baltic-birch-ply', true), solid: { kind: 'extrusion', outline, depth } };
  },

  join(a, b, kind, opts) {
    const aId = partId(a);
    const bId = partId(b);
    return {
      id: opts?.id ?? `jt-${aId}-${bId}-${kind}`,
      kind,
      a: { partId: aId, face: opts?.aFace },
      b: { partId: bId, face: opts?.bFace },
      fastenerCount: opts?.fastenerCount,
      note: opts?.note,
    };
  },

  design(id, name, parts, joints, opts) {
    return {
      schemaVersion: 1,
      id,
      units: 'mm',
      meta: { name, archetype: opts?.archetype, description: opts?.description },
      parts,
      joints,
      groups: opts?.groups,
      loads: opts?.loads,
    };
  },
};
