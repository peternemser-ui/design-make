import { MATERIAL_SPECIES, FINISHES } from './materials.js';
import type { Design, PartInstance, SolidSpec } from './model.js';

export interface ValidationIssue {
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

export interface ValidationReport {
  ok: boolean;
  issues: ValidationIssue[];
}

/** Structural + referential validation of a Design. */
export function validateDesign(design: Design): ValidationReport {
  const issues: ValidationIssue[] = [];
  const err = (path: string, message: string) => issues.push({ severity: 'error', path, message });
  const warn = (path: string, message: string) => issues.push({ severity: 'warning', path, message });

  if (design.schemaVersion !== 1) err('schemaVersion', `unsupported schemaVersion ${String(design.schemaVersion)}`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(design.id)) err('id', `design id "${design.id}" must be kebab-case`);
  if (design.units !== 'mm') err('units', 'units must be "mm"');
  if (!design.meta.name.trim()) err('meta.name', 'design needs a name');
  if (design.parts.length === 0) err('parts', 'design has no parts');

  const partIds = new Set<string>();
  design.parts.forEach((p, i) => {
    if (partIds.has(p.id)) err(`parts[${i}].id`, `duplicate part id "${p.id}"`);
    partIds.add(p.id);
    validatePart(p, i, issues);
  });

  const jointIds = new Set<string>();
  design.joints.forEach((j, i) => {
    if (jointIds.has(j.id)) err(`joints[${i}].id`, `duplicate joint id "${j.id}"`);
    jointIds.add(j.id);
    if (!partIds.has(j.a.partId)) err(`joints[${i}].a`, `unknown part "${j.a.partId}"`);
    if (!partIds.has(j.b.partId)) err(`joints[${i}].b`, `unknown part "${j.b.partId}"`);
    if (j.a.partId === j.b.partId) err(`joints[${i}]`, 'joint connects a part to itself');
    if (j.fastenerCount !== undefined && (!Number.isInteger(j.fastenerCount) || j.fastenerCount < 1)) {
      err(`joints[${i}].fastenerCount`, 'fastenerCount must be a positive integer');
    }
  });

  design.groups?.forEach((g, i) => {
    g.partIds.forEach((pid, j) => {
      if (!partIds.has(pid)) err(`groups[${i}].partIds[${j}]`, `unknown part "${pid}"`);
    });
  });

  // Connectivity: a multi-part design where some part has no joint is usually a mistake.
  if (design.parts.length > 1) {
    const joined = new Set<string>();
    design.joints.forEach((j) => {
      joined.add(j.a.partId);
      joined.add(j.b.partId);
    });
    for (const p of design.parts) {
      if (!joined.has(p.id)) warn('joints', `part "${p.id}" is not connected by any joint`);
    }
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}

function validatePart(p: PartInstance, i: number, issues: ValidationIssue[]): void {
  const err = (path: string, message: string) => issues.push({ severity: 'error', path, message });
  const warn = (path: string, message: string) => issues.push({ severity: 'warning', path, message });

  if (!/^[a-z0-9][a-z0-9-]*$/.test(p.id)) err(`parts[${i}].id`, `part id "${p.id}" must be kebab-case`);
  const species = MATERIAL_SPECIES[p.material.species];
  if (!species) err(`parts[${i}].material`, `unknown species "${p.material.species}"`);
  else if (species.class !== p.material.class) {
    err(`parts[${i}].material`, `species "${p.material.species}" is ${species.class}, not ${p.material.class}`);
  }
  if (p.finish && !FINISHES[p.finish]) err(`parts[${i}].finish`, `unknown finish "${p.finish}"`);
  if (p.finish && species && !FINISHES[p.finish]?.appliesTo.includes(species.class)) {
    warn(`parts[${i}].finish`, `finish "${p.finish}" is unusual on ${species.class}`);
  }
  if (p.qty !== undefined) {
    if (!Number.isInteger(p.qty) || p.qty < 1) err(`parts[${i}].qty`, 'qty must be a positive integer');
    const copies = p.copyTransforms?.length ?? 0;
    if (p.qty > 1 && copies !== p.qty - 1) {
      err(`parts[${i}].copyTransforms`, `qty ${p.qty} needs ${p.qty - 1} copyTransforms, got ${copies}`);
    }
  }
  validateSolid(p.solid, `parts[${i}].solid`, issues);
}

function validateSolid(s: SolidSpec, path: string, issues: ValidationIssue[]): void {
  const pushErr = (p: string, message: string) => issues.push({ severity: 'error', path: p, message });
  const pos = (v: number | undefined, name: string) => {
    if (v === undefined || !(v > 0)) pushErr(`${path}.${name}`, `${name} must be > 0`);
  };
  switch (s.kind) {
    case 'board':
    case 'panel':
      pos(s.length, 'length'); pos(s.width, 'width'); pos(s.thickness, 'thickness');
      if (s.kind === 'board' && s.width > 400) {
        issues.push({ severity: 'warning', path, message: 'board wider than 400 mm — consider a panel (sheet good) or a glue-up' });
      }
      break;
    case 'rod':
      pos(s.diameter, 'diameter'); pos(s.length, 'length');
      break;
    case 'tube':
      pos(s.outerDiameter, 'outerDiameter'); pos(s.wallThickness, 'wallThickness'); pos(s.length, 'length');
      if (s.wallThickness * 2 >= s.outerDiameter) pushErr(path, 'tube wall meets in the middle — wallThickness too large');
      break;
    case 'profile':
      pos(s.a, 'a'); pos(s.b, 'b'); pos(s.length, 'length');
      break;
    case 'slab':
      pos(s.length, 'length'); pos(s.width, 'width'); pos(s.thickness, 'thickness');
      break;
    case 'turned': {
      pos(s.length, 'length');
      if (s.profile.length < 2) pushErr(`${path}.profile`, 'turned profile needs at least 2 points');
      let prevY = -1;
      for (const [idx, pt] of s.profile.entries()) {
        if (!(pt.radius > 0)) pushErr(`${path}.profile[${idx}]`, 'radius must be > 0');
        if (pt.y < 0 || pt.y > s.length) pushErr(`${path}.profile[${idx}]`, 'profile y outside [0, length]');
        if (pt.y <= prevY) pushErr(`${path}.profile[${idx}]`, 'profile y values must strictly increase');
        prevY = pt.y;
      }
      if (s.boreDiameter !== undefined) {
        const minRadius = Math.min(...s.profile.map((p) => p.radius));
        if (s.boreDiameter / 2 >= minRadius) pushErr(`${path}.boreDiameter`, 'bore exceeds the thinnest profile radius');
      }
      break;
    }
    case 'extrusion':
      pos(s.depth, 'depth');
      if (s.outline.length < 3) pushErr(`${path}.outline`, 'extrusion outline needs at least 3 points');
      break;
  }
}
