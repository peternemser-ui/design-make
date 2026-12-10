import { describe, expect, it } from 'vitest';
import type { Design, Joint, JointKind, MaterialRef, PartInstance, SolidSpec } from '@dm/core';
import { IDENTITY_TRANSFORM } from '@dm/core';
import { validateJoints } from '@dm/joinery';

/* Freeform-style helpers, inline: the smallest way to stand up a Design. */

const PINE: MaterialRef = { class: 'solid-wood', species: 'pine-select' };
const STEEL: MaterialRef = { class: 'metal-steel', species: 'mild-steel' };
const MARBLE: MaterialRef = { class: 'stone', species: 'marble' };

function part(id: string, material: MaterialRef, solid: SolidSpec): PartInstance {
  return { id, name: id, material, solid, transform: IDENTITY_TRANSFORM };
}

function board(id: string, material: MaterialRef, length = 600, width = 100, thickness = 19): PartInstance {
  return part(id, material, { kind: 'board', length, width, thickness });
}

function join(id: string, a: string, b: string, kind: JointKind, fastenerCount?: number): Joint {
  return { id, kind, a: { partId: a }, b: { partId: b }, ...(fastenerCount !== undefined ? { fastenerCount } : {}) };
}

function design(parts: PartInstance[], joints: Joint[]): Design {
  return { schemaVersion: 1, id: 'test-design', meta: { name: 'Test design' }, units: 'mm', parts, joints };
}

describe('validateJoints', () => {
  it('rejects weld on wood with an error', () => {
    const d = design(
      [board('rail', PINE), board('stile', PINE)],
      [join('j1', 'rail', 'stile', 'weld')],
    );
    const issues = validateJoints(d);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe('error');
    expect(issues[0]?.message).toMatch(/cannot join solid-wood/);
  });

  it('passes weld on steel-steel with no issues', () => {
    const leg = part('leg-a', STEEL, { kind: 'profile', profile: 'square-tube', a: 25, b: 25, wallThickness: 1.5, length: 700 });
    const rail = part('rail-a', STEEL, { kind: 'profile', profile: 'square-tube', a: 25, b: 25, wallThickness: 1.5, length: 400 });
    const d = design([leg, rail], [join('w1', 'leg-a', 'rail-a', 'weld')]);
    expect(validateJoints(d)).toEqual([]);
  });

  it('rejects cam-lock between metal parts', () => {
    const d = design(
      [
        part('post-a', STEEL, { kind: 'profile', profile: 'square-tube', a: 25, b: 25, length: 400 }),
        part('post-b', STEEL, { kind: 'profile', profile: 'square-tube', a: 25, b: 25, length: 400 }),
      ],
      [join('c1', 'post-a', 'post-b', 'cam-lock', 2)],
    );
    const issues = validateJoints(d);
    expect(issues.some((i) => i.severity === 'error' && /cam-lock|Cam-lock/i.test(i.message))).toBe(true);
  });

  it('warns when a weak joint (strength ≤ 2) carries a part over 10 kg', () => {
    // 600×600×30 marble: 10.8e6 mm³ × 2700 kg/m³ ≈ 29 kg — well over the limit.
    const top = part('stone-top', MARBLE, { kind: 'slab', length: 600, width: 600, thickness: 30 });
    const base = board('base', PINE, 500, 300, 38);
    const d = design([top, base], [join('g1', 'stone-top', 'base', 'adhesive')]);
    const issues = validateJoints(d);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe('warning');
    expect(issues[0]?.message).toMatch(/stone-top/);
    expect(issues[0]?.message).toMatch(/stronger joint/);
  });

  it('does not warn for a weak joint on light parts', () => {
    const d = design(
      [board('a', PINE, 300, 80, 19), board('b', PINE, 300, 80, 19)],
      [join('g1', 'a', 'b', 'adhesive')],
    );
    expect(validateJoints(d)).toEqual([]);
  });

  it('flags joints that reference unknown parts', () => {
    const d = design([board('only', PINE)], [join('j1', 'only', 'ghost', 'butt-screw', 2)]);
    const issues = validateJoints(d);
    expect(issues.some((i) => i.severity === 'error' && i.message.includes('ghost'))).toBe(true);
  });
});
