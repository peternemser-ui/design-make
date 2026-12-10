/**
 * @dm/geometry — meshing, exact volumes/masses, assembly bounds/footprint and
 * orthographic part drawings for the Design+Make solid model.
 */
export type {
  MeshData,
  SolidMesher,
  PartVolumeFn,
  PartMassFn,
  AssemblyMassFn,
  AssemblyBoundsFn,
  FootprintFn,
  DrawingOpts,
  PartDrawingFn,
} from './api.js';

export { polygonArea, polygonCentroid, triangulate, type Point2 } from './triangulate.js';
export {
  IDENTITY_MAT3,
  applyMat3,
  applyTransform,
  eulerToMat3,
  mulMat3,
  partTransforms,
  rotX,
  rotY,
  rotZ,
  type Mat3,
} from './transform.js';
export { profileSection, profileWall, type ProfileSection } from './section.js';
export { meshSolid } from './mesh.js';
export { assemblyMass, localCenterOfMass, partMass, partVolume } from './volume.js';
export { assemblyBounds, footprint, localBounds, type Aabb } from './bounds.js';
export { partDrawing } from './drawing.js';
