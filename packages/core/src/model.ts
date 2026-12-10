import type { Millimeters, Transform } from './units.js';
import type { FinishId, MaterialRef } from './materials.js';

/**
 * The design model — the single source of truth a user's project lives in.
 *
 * A Design is a set of parametric parts placed in space plus the joints that
 * connect them. Everything downstream derives from it: the 3D view renders
 * its solids, the structural checks read its spans and loads, the optimizer
 * turns its parts into cuts and purchases, the exporters turn it into
 * shopping lists, fabrication RFQs and assembly instructions.
 */
export interface Design {
  schemaVersion: 1;
  /** kebab-case id. */
  id: string;
  meta: DesignMeta;
  units: 'mm';
  parts: PartInstance[];
  joints: Joint[];
  /** Optional named groups for the UI (e.g. "base", "shade assembly"). */
  groups?: Group[];
  /** What the design is expected to carry — drives structural checks. */
  loads?: LoadSpec;
}

export interface DesignMeta {
  name: string;
  /** Wizard archetype that generated it, if any ("lamp", "bookcase", "table", "shelving"). */
  archetype?: string;
  description?: string;
  author?: string;
  /** ISO date. */
  created?: string;
}

export interface Group {
  id: string;
  name: string;
  partIds: string[];
}

export interface LoadSpec {
  /** Uniform load each shelf must carry, kg. */
  shelfLoadKg?: number;
  /** Point/distributed load on the top surface, kg. */
  topLoadKg?: number;
  /** Design must not tip when this horizontal pull (kg-equivalent) is applied at the top. */
  tipPullKg?: number;
  /**
   * The design is intended to be strapped to the wall (anti-tip kit).
   * A tipping check that fails free-standing is then reported as a warning
   * conditioned on the strap, not a failure — the way tall flat-pack
   * casework is actually rated.
   */
  wallAnchored?: boolean;
}

/* ------------------------------ parts ------------------------------ */

export interface PartInstance {
  /** Stable id within the design, e.g. "side-left". */
  id: string;
  name: string;
  /** Functional role used by checks and instructions, e.g. "shelf", "leg", "top", "stem", "stretcher", "back". */
  role?: string;
  material: MaterialRef;
  finish?: FinishId;
  solid: SolidSpec;
  transform: Transform;
  /**
   * True when this part cannot be made from home-center stock with basic
   * tools (CNC outline, lathe-turned stone, welded frame) — routes it to the
   * fabrication-RFQ path instead of the cut list.
   */
  custom?: boolean;
  /** How many identical copies exist (legs ×4). Copies share geometry; transforms for copies live in copyTransforms. */
  qty?: number;
  copyTransforms?: Transform[];
}

/**
 * Parametric solids — the closed set of shapes furniture is actually made
 * of. Local coordinates: length along X, width along Z, thickness along Y
 * for board-like solids; axial solids (rod, tube, turned) run along Y.
 */
export type SolidSpec =
  | BoardSolid
  | PanelSolid
  | RodSolid
  | TubeSolid
  | ProfileSolid
  | SlabSolid
  | TurnedSolid
  | ExtrusionSolid;

/** Solid-wood board (bought as dimensional lumber, cut to length). */
export interface BoardSolid {
  kind: 'board';
  length: Millimeters;
  width: Millimeters;
  thickness: Millimeters;
  features?: Feature[];
  /** Grain runs along length; matters for strength and for cut nesting. */
  grainMatters?: boolean;
}

/** Sheet-good panel (cut from a 4×8 etc. sheet). */
export interface PanelSolid {
  kind: 'panel';
  length: Millimeters;
  width: Millimeters;
  thickness: Millimeters;
  features?: Feature[];
  grainMatters?: boolean;
}

export interface RodSolid {
  kind: 'rod';
  diameter: Millimeters;
  length: Millimeters;
}

export interface TubeSolid {
  kind: 'tube';
  outerDiameter: Millimeters;
  wallThickness: Millimeters;
  length: Millimeters;
}

/** Standard linear metal profiles bought by the stick. */
export interface ProfileSolid {
  kind: 'profile';
  profile: 'angle' | 'flat-bar' | 'square-tube' | 'round-tube' | 'channel';
  /** Cross-section size, e.g. legA/legB for angle, width/thickness for flat bar. */
  a: Millimeters;
  b: Millimeters;
  wallThickness?: Millimeters;
  length: Millimeters;
}

/** Stone/solid-surface slab piece — fabricated, heavy, edge-profiled. */
export interface SlabSolid {
  kind: 'slab';
  length: Millimeters;
  width: Millimeters;
  thickness: Millimeters;
  edgeProfile?: 'eased' | 'bullnose' | 'bevel' | 'raw';
  features?: Feature[];
}

/** Lathe-turned profile (lamp stems, legs): radius as a function of height. */
export interface TurnedSolid {
  kind: 'turned';
  length: Millimeters;
  /** Profile points bottom→top; y in [0, length], radius > 0. At least 2 points. */
  profile: Array<{ y: Millimeters; radius: Millimeters }>;
  /** Through-bore for cords (lamps), 0 = none. */
  boreDiameter?: Millimeters;
}

/** CNC/laser-cut outline extruded to a depth (custom brackets, shade frames). */
export interface ExtrusionSolid {
  kind: 'extrusion';
  /** Closed outline in the XZ plane, ≥3 points, counter-clockwise. */
  outline: Array<{ x: Millimeters; z: Millimeters }>;
  depth: Millimeters;
}

/* ----------------------------- features ----------------------------- */

export type BoardFace = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right';

/** Machining features on board/panel/slab solids. Positions are on the named face's 2D coordinate system (u along length, v along the other axis). */
export type Feature =
  | { kind: 'hole'; face: BoardFace; u: Millimeters; v: Millimeters; diameter: Millimeters; depth?: Millimeters /* undefined = through */ }
  | { kind: 'dado'; face: BoardFace; alongU: boolean; at: Millimeters; width: Millimeters; depth: Millimeters }
  | { kind: 'rabbet'; edge: 'u0' | 'u1' | 'v0' | 'v1'; face: BoardFace; width: Millimeters; depth: Millimeters }
  | { kind: 'miter'; edge: 'u0' | 'u1'; angleDeg: number }
  | { kind: 'roundover'; radius: Millimeters }
  | { kind: 'slot'; face: BoardFace; u: Millimeters; v: Millimeters; length: Millimeters; width: Millimeters; alongU: boolean; depth?: Millimeters };

/* ------------------------------ joints ------------------------------ */

export type JointKind =
  | 'butt-screw'
  | 'pocket-screw'
  | 'dowel'
  | 'cam-lock'
  | 'dado'
  | 'rabbet'
  | 'mortise-tenon'
  | 'bracket'
  | 'bolt-through'
  | 'threaded-insert'
  | 'weld'
  | 'adhesive'
  | 'threaded-rod';

export interface Joint {
  id: string;
  kind: JointKind;
  /** The part that receives (carries) and the part that attaches. */
  a: JointEnd;
  b: JointEnd;
  /** Fastener count for hardware-consuming joints (screws per joint etc.). */
  fastenerCount?: number;
  note?: string;
}

export interface JointEnd {
  partId: string;
  face?: BoardFace;
}
