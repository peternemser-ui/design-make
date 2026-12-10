import { describe, expect, it } from 'vitest';
import { localCenterOfMass, partMass, partVolume } from '@dm/geometry';
import { partOf } from './helpers.js';

describe('partVolume — exact closed forms', () => {
  it('board = length × width × thickness', () => {
    expect(partVolume({ kind: 'board', length: 100, width: 50, thickness: 20 })).toBeCloseTo(100_000, 9);
  });

  it('panel and slab are boxes too', () => {
    expect(partVolume({ kind: 'panel', length: 600, width: 400, thickness: 18 })).toBeCloseTo(4_320_000, 6);
    expect(partVolume({ kind: 'slab', length: 1200, width: 600, thickness: 30 })).toBeCloseTo(21_600_000, 6);
  });

  it('rod = π r² L', () => {
    expect(partVolume({ kind: 'rod', diameter: 20, length: 100 })).toBeCloseTo(Math.PI * 100 * 100, 6);
  });

  it('tube = π (R² − r²) L', () => {
    const v = partVolume({ kind: 'tube', outerDiameter: 30, wallThickness: 3, length: 100 });
    expect(v).toBeCloseTo(Math.PI * (15 * 15 - 12 * 12) * 100, 6);
  });

  it('tube whose walls meet becomes a solid rod', () => {
    const v = partVolume({ kind: 'tube', outerDiameter: 20, wallThickness: 10, length: 50 });
    expect(v).toBeCloseTo(Math.PI * 100 * 50, 6);
  });

  it('turned cylinder (two profile points) = π r² L', () => {
    const v = partVolume({
      kind: 'turned',
      length: 50,
      profile: [
        { y: 0, radius: 10 },
        { y: 50, radius: 10 },
      ],
    });
    expect(v).toBeCloseTo(Math.PI * 100 * 50, 6);
  });

  it('turned cylinder with bore subtracts the bore cylinder', () => {
    const v = partVolume({
      kind: 'turned',
      length: 50,
      profile: [
        { y: 0, radius: 10 },
        { y: 50, radius: 10 },
      ],
      boreDiameter: 10,
    });
    expect(v).toBeCloseTo(Math.PI * (100 - 25) * 50, 6);
  });

  it('turned cone matches π r² h / 3', () => {
    const v = partVolume({
      kind: 'turned',
      length: 90,
      profile: [
        { y: 0, radius: 30 },
        { y: 90, radius: 0 },
      ],
    });
    expect(v).toBeCloseTo((Math.PI * 30 * 30 * 90) / 3, 6);
  });

  it('extrusion = outline area × depth (square)', () => {
    const v = partVolume({
      kind: 'extrusion',
      outline: [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 10, z: 10 },
        { x: 0, z: 10 },
      ],
      depth: 5,
    });
    expect(v).toBeCloseTo(500, 9);
  });

  it('extrusion tolerates clockwise outlines', () => {
    const v = partVolume({
      kind: 'extrusion',
      outline: [
        { x: 0, z: 0 },
        { x: 0, z: 10 },
        { x: 10, z: 10 },
        { x: 10, z: 0 },
      ],
      depth: 5,
    });
    expect(v).toBeCloseTo(500, 9);
  });

  it('profile flat-bar = a·b·L', () => {
    const v = partVolume({ kind: 'profile', profile: 'flat-bar', a: 50, b: 5, length: 1000 });
    expect(v).toBeCloseTo(250_000, 6);
  });

  it('profile angle = t(a + b − t)·L', () => {
    const v = partVolume({ kind: 'profile', profile: 'angle', a: 40, b: 40, wallThickness: 5, length: 100 });
    expect(v).toBeCloseTo(5 * (40 + 40 - 5) * 100, 6);
  });

  it('profile channel = t(a + 2b − 2t)·L', () => {
    const v = partVolume({ kind: 'profile', profile: 'channel', a: 50, b: 25, wallThickness: 5, length: 10 });
    expect(v).toBeCloseTo(5 * (50 + 2 * 25 - 2 * 5) * 10, 6);
  });

  it('profile square-tube = (ab − (a−2t)(b−2t))·L', () => {
    const v = partVolume({ kind: 'profile', profile: 'square-tube', a: 25, b: 25, wallThickness: 2, length: 10 });
    expect(v).toBeCloseTo((25 * 25 - 21 * 21) * 10, 6);
  });

  it('profile round-tube = π(R² − r²)·L', () => {
    const v = partVolume({ kind: 'profile', profile: 'round-tube', a: 25, b: 25, wallThickness: 2, length: 10 });
    expect(v).toBeCloseTo(Math.PI * (12.5 * 12.5 - 10.5 * 10.5) * 10, 6);
  });
});

describe('partMass', () => {
  it('a 1000×100×25 red oak board weighs 1.75 kg at 700 kg/m³', () => {
    const part = partOf(
      { kind: 'board', length: 1000, width: 100, thickness: 25 },
      { material: { class: 'solid-wood', species: 'red-oak' } },
    );
    expect(partMass(part)).toBeCloseTo(1.75, 9);
  });

  it('throws on an unknown species', () => {
    const part = partOf(
      { kind: 'board', length: 100, width: 100, thickness: 10 },
      { material: { class: 'solid-wood', species: 'not-a-species' } },
    );
    expect(() => partMass(part)).toThrow(/unknown material species/);
  });
});

describe('localCenterOfMass', () => {
  it('box CoM is the box centre', () => {
    const c = localCenterOfMass({ kind: 'board', length: 100, width: 50, thickness: 20 });
    expect(c).toEqual({ x: 50, y: 10, z: 25 });
  });

  it('turned cylinder CoM sits at mid-height on the axis', () => {
    const c = localCenterOfMass({
      kind: 'turned',
      length: 50,
      profile: [
        { y: 0, radius: 10 },
        { y: 50, radius: 10 },
      ],
      boreDiameter: 8,
    });
    expect(c.x).toBeCloseTo(0, 12);
    expect(c.z).toBeCloseTo(0, 12);
    expect(c.y).toBeCloseTo(25, 9);
  });

  it('turned cone CoM sits a quarter of the height above the base', () => {
    const c = localCenterOfMass({
      kind: 'turned',
      length: 90,
      profile: [
        { y: 0, radius: 30 },
        { y: 90, radius: 0 },
      ],
    });
    expect(c.y).toBeCloseTo(22.5, 9);
  });

  it('extrusion CoM is the outline centroid at half depth', () => {
    const c = localCenterOfMass({
      kind: 'extrusion',
      outline: [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 10, z: 10 },
        { x: 0, z: 10 },
      ],
      depth: 8,
    });
    expect(c).toEqual({ x: 5, y: 4, z: 5 });
  });
});
