/**
 * The tool vocabulary joint rules draw from. Ids are stable and referenced
 * by JOINT_RULES[].tools and by the instruction exporter (which also uses
 * ids like 'stud-finder' for wall-anchored designs even though no joint
 * rule requires it).
 */
export const TOOL_INFO: Record<string, { id: string; name: string }> = {
  'drill': { id: 'drill', name: 'Power drill' },
  'driver': { id: 'driver', name: 'Screwdriver / impact driver' },
  'pocket-jig': { id: 'pocket-jig', name: 'Pocket-hole jig' },
  'allen-key': { id: 'allen-key', name: 'Allen (hex) key' },
  'wrench': { id: 'wrench', name: 'Adjustable wrench' },
  'circular-saw': { id: 'circular-saw', name: 'Circular saw' },
  'hand-saw': { id: 'hand-saw', name: 'Hand saw' },
  'clamps': { id: 'clamps', name: 'Clamps' },
  'welder': { id: 'welder', name: 'MIG welder' },
  'file': { id: 'file', name: 'Metal file' },
  'level': { id: 'level', name: 'Spirit level' },
  'stud-finder': { id: 'stud-finder', name: 'Stud finder' },
};
