/**
 * @dm/geometry contract — copied verbatim from the shared build conventions.
 * Concrete implementations live in the sibling modules and are re-exported
 * from index.ts:
 *   meshSolid      : SolidMesher      (mesh.ts)
 *   partVolume     : PartVolumeFn     (volume.ts)
 *   partMass       : PartMassFn       (volume.ts)
 *   assemblyMass   : AssemblyMassFn   (volume.ts)
 *   assemblyBounds : AssemblyBoundsFn (bounds.ts)
 *   footprint      : FootprintFn      (bounds.ts)
 *   partDrawing    : PartDrawingFn    (drawing.ts)
 */
import type { Design, PartInstance, SolidSpec, Vec3 } from '@dm/core';

export interface MeshData { positions: number[]; normals: number[]; indices: number[]; }
export type SolidMesher = (solid: SolidSpec, opts?: { segments?: number }) => MeshData;      // local coords per model.ts conventions
export type PartVolumeFn = (solid: SolidSpec) => number;                                     // mm³, exact for all 8 kinds
export type PartMassFn = (part: PartInstance) => number;                                     // kg, via MATERIAL_SPECIES density; one copy only
export type AssemblyMassFn = (design: Design) => { totalKg: number; centerOfMass: Vec3 };    // world coords, qty copies included
export type AssemblyBoundsFn = (design: Design) => { min: Vec3; max: Vec3 };
export type FootprintFn = (design: Design) => { minX: number; maxX: number; minZ: number; maxZ: number }; // support polygon bbox: parts whose AABB bottom is within 2mm of the assembly's lowest y
export interface DrawingOpts { view: 'front' | 'top' | 'side'; scale?: number; dims?: boolean; }
export type PartDrawingFn = (part: PartInstance, opts: DrawingOpts) => string;               // orthographic SVG with dimension annotations; features (holes/dados) drawn per drafting convention
