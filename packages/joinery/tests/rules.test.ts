import { describe, expect, it } from 'vitest';
import type { JointKind } from '@dm/core';
import { JOINT_RULES, TOOL_INFO } from '@dm/joinery';

/** The full closed set from core/model.ts — the rules table must cover it all. */
const ALL_KINDS: JointKind[] = [
  'butt-screw', 'pocket-screw', 'dowel', 'cam-lock', 'dado', 'rabbet',
  'mortise-tenon', 'bracket', 'bolt-through', 'threaded-insert', 'weld',
  'adhesive', 'threaded-rod',
];

/** Tool vocabulary promised by the build spine. */
const SPINE_TOOLS = [
  'drill', 'driver', 'pocket-jig', 'allen-key', 'wrench', 'circular-saw',
  'hand-saw', 'clamps', 'welder', 'file', 'level', 'stud-finder',
];

describe('JOINT_RULES', () => {
  it('has a rule for every JointKind with non-empty allowedPairs and tools', () => {
    for (const kind of ALL_KINDS) {
      const rule = JOINT_RULES[kind];
      expect(rule, `rule for ${kind}`).toBeDefined();
      expect(rule.kind).toBe(kind);
      expect(rule.allowedPairs.length, `${kind} allowedPairs`).toBeGreaterThan(0);
      expect(rule.tools.length, `${kind} tools`).toBeGreaterThan(0);
      expect([1, 2, 3, 4, 5]).toContain(rule.strengthClass);
    }
  });

  it('references only tools that exist in TOOL_INFO', () => {
    for (const kind of ALL_KINDS) {
      for (const tool of JOINT_RULES[kind].tools) {
        expect(TOOL_INFO[tool], `${kind} uses unknown tool "${tool}"`).toBeDefined();
      }
    }
  });

  it('weld joins only metal to metal and is not home-buildable', () => {
    const weld = JOINT_RULES['weld'];
    expect(weld.homeBuildable).toBe(false);
    expect(weld.strengthClass).toBe(5);
    for (const [a, b] of weld.allowedPairs) {
      expect(a.startsWith('metal-'), `weld pair ${a}/${b}`).toBe(true);
      expect(b.startsWith('metal-'), `weld pair ${a}/${b}`).toBe(true);
    }
  });

  it('mortise-tenon is solid-wood only at strength 5', () => {
    const mt = JOINT_RULES['mortise-tenon'];
    expect(mt.strengthClass).toBe(5);
    expect(mt.allowedPairs).toEqual([['solid-wood', 'solid-wood']]);
  });

  it('every hardware-consuming rule declares units per fastener', () => {
    for (const kind of ALL_KINDS) {
      const rule = JOINT_RULES[kind];
      if (rule.hardwareCatalogId !== undefined) {
        expect(rule.hardwarePerFastener, `${kind} hardwarePerFastener`).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('TOOL_INFO', () => {
  it('covers the spine tool list with self-consistent ids', () => {
    for (const id of SPINE_TOOLS) {
      const tool = TOOL_INFO[id];
      expect(tool, `tool "${id}"`).toBeDefined();
      expect(tool?.id).toBe(id);
      expect(tool?.name.length).toBeGreaterThan(0);
    }
  });
});
