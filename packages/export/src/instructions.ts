import type { InstructionExport, Joint, JointKind, PartInstance } from '@dm/core';
import { JOINT_RULES, TOOL_INFO, assemblyOrder } from '@dm/joinery';
import { assemblyMass } from '@dm/geometry';
import type { InstructionExportFn } from './api.js';
import { joinNames } from './fmt.js';

/**
 * Assembly-instruction exporter. One build stage from @dm/joinery's
 * assemblyOrder becomes one step; step text is generated English from a
 * small template grammar (below); tools come from the joint rules; warnings
 * follow the spine's three rules (heavy assembly, wall anchoring, stone
 * handling). The output matches core's InstructionExport shape exactly
 * (Assembly Atlas instruction schema, schemaVersion 1).
 */

/** Assemblies heavier than this get the two-person caution and meta.people = 2. */
const TWO_PEOPLE_KG = 25;

/**
 * Template grammar — one sentence pattern per joint family:
 *   fastened:       "Attach the {names} to the {target} with {n} {fastener}."
 *   dado/rabbet:    "Slide/Seat the {names} into the {dadoes|rabbets} cut in the {target}."
 *   mortise-tenon:  "Fit the tenons on the {names} into the mortises in the {target}, then clamp until fully seated."
 *   weld:           "Weld the {names} to the {target} along the joint seam."
 *   adhesive:       "Glue the {names} to the {target}, clamp, and allow the adhesive to cure."
 * {names}/{target} are comma-"and" lists of part names (qty-prefixed for
 * multi-copy parts); {n} is the summed fastenerCount; {fastener} pluralizes.
 */
const FASTENER_NOUN: Partial<Record<JointKind, [singular: string, plural: string]>> = {
  'butt-screw': ['wood screw', 'wood screws'],
  'pocket-screw': ['pocket screw', 'pocket screws'],
  'dowel': ['dowel pin', 'dowel pins'],
  'cam-lock': ['cam-lock fitting', 'cam-lock fittings'],
  'bracket': ['bracket', 'brackets'],
  'bolt-through': ['bolt', 'bolts'],
  'threaded-insert': ['machine screw', 'machine screws'],
  'threaded-rod': ['threaded rod', 'threaded rods'],
};

function sentenceFor(kind: JointKind, names: string, target: string, fastenerTotal: number): string {
  switch (kind) {
    case 'dado':
      return `Slide the ${names} into the dadoes cut in the ${target}.`;
    case 'rabbet':
      return `Seat the ${names} in the rabbets cut in the ${target}.`;
    case 'mortise-tenon':
      return `Fit the tenons on the ${names} into the mortises in the ${target}, then clamp until fully seated.`;
    case 'weld':
      return `Weld the ${names} to the ${target} along the joint seam.`;
    case 'adhesive':
      return `Glue the ${names} to the ${target}, clamp, and allow the adhesive to cure.`;
    default: {
      const noun = FASTENER_NOUN[kind] ?? ['fastener', 'fasteners'];
      return `Attach the ${names} to the ${target} with ${fastenerTotal} ${fastenerTotal === 1 ? noun[0] : noun[1]}.`;
    }
  }
}

/**
 * Wall-anchor detection: the model has no wall entity, so a part counts as a
 * wall anchor when its role, id, or name says so ("anchor", "anti-tip") —
 * the convention the wizard generators use for anti-tip hardware parts.
 */
function isWallAnchorPart(part: PartInstance): boolean {
  const haystack = `${part.role ?? ''} ${part.id} ${part.name}`.toLowerCase();
  return haystack.includes('anchor') || haystack.includes('anti-tip');
}

/** Display label for a part inside a sentence: multi-copy parts carry their count. */
function partLabel(part: PartInstance): string {
  const qty = part.qty ?? 1;
  return qty > 1 ? `${qty} × ${part.name}` : part.name;
}

export const instructionExport: InstructionExportFn = (design) => {
  const partById = new Map<string, PartInstance>();
  for (const part of design.parts) if (!partById.has(part.id)) partById.set(part.id, part);
  const label = (id: string) => {
    const part = partById.get(id);
    return part ? partLabel(part) : id;
  };

  const totalCopies = design.parts.reduce((n, p) => n + (p.qty ?? 1), 0);
  const totalKg = assemblyMass(design).totalKg;
  const heavy = totalKg > TWO_PEOPLE_KG;
  const stoneIds = new Set(design.parts.filter((p) => p.material.class === 'stone').map((p) => p.id));
  const anchorIds = new Set(design.parts.filter(isWallAnchorPart).map((p) => p.id));

  /* ------------------------------ warnings ------------------------------ */
  const warnings: InstructionExport['warnings'] = [];
  if (heavy) {
    warnings.push({
      id: 'two-people',
      level: 'caution',
      text: { en: `The finished assembly weighs about ${Math.round(totalKg)} kg — have two people lift and position it.` },
    });
  }
  const needsAnchor = anchorIds.size > 0 || design.loads?.wallAnchored === true;
  if (needsAnchor) {
    warnings.push({
      id: 'wall-anchor',
      level: 'danger',
      text: { en: 'This piece must be anchored to the wall before use. Locate a stud with a stud finder and fasten the anti-tip hardware into solid framing — tip-over can be fatal to children.' },
    });
  }
  if (stoneIds.size > 0) {
    warnings.push({
      id: 'stone-handling',
      level: 'caution',
      text: { en: 'Stone parts are heavy and brittle. Lift them with both hands, keep edges padded, and never pry or hammer against the stone.' },
    });
  }

  /* -------------------------------- tools ------------------------------- */
  const toolIds: string[] = [];
  const seenTools = new Set<string>();
  for (const joint of design.joints) {
    for (const toolId of JOINT_RULES[joint.kind].tools) {
      if (!seenTools.has(toolId)) {
        seenTools.add(toolId);
        toolIds.push(toolId);
      }
    }
  }
  if (needsAnchor && !seenTools.has('stud-finder')) toolIds.push('stud-finder');
  const tools = toolIds.map((id) => ({ id, name: { en: TOOL_INFO[id]?.name ?? id } }));

  /* -------------------------------- steps ------------------------------- */
  const stages = assemblyOrder(design);
  const built = new Set<string>();
  const steps: InstructionExport['steps'] = stages.map((stage, index) => {
    const stageSet = new Set(stage);

    // Joints realized in this stage: one end in the stage, the other end
    // already built or also in the stage (intra-stage joints — the base
    // stage's own connections included).
    const realized = design.joints.filter((joint) => {
      const aStage = stageSet.has(joint.a.partId);
      const bStage = stageSet.has(joint.b.partId);
      const aDone = aStage || built.has(joint.a.partId);
      const bDone = bStage || built.has(joint.b.partId);
      return (aStage || bStage) && aDone && bDone;
    });

    // Group realized joints by kind, preserving first-appearance order.
    const byKind = new Map<JointKind, Joint[]>();
    for (const joint of realized) {
      const group = byKind.get(joint.kind) ?? [];
      group.push(joint);
      byKind.set(joint.kind, group);
    }

    const sentences: string[] = [];
    if (index === 0) {
      sentences.push(`Place the ${joinNames(stage.map(label))} on a flat, level work surface.`);
    }
    for (const [kind, group] of byKind) {
      const attachIds: string[] = [];
      const targetIds: string[] = [];
      let fastenerTotal = 0;
      for (const joint of group) {
        // The attaching end is the one newly placed this stage; when both
        // ends are new, honor the model's convention (a receives, b attaches).
        const aNew = stageSet.has(joint.a.partId) && !built.has(joint.a.partId);
        const bNew = stageSet.has(joint.b.partId) && !built.has(joint.b.partId);
        const attach = bNew ? joint.b.partId : aNew ? joint.a.partId : joint.b.partId;
        const target = attach === joint.b.partId ? joint.a.partId : joint.b.partId;
        if (!attachIds.includes(attach)) attachIds.push(attach);
        if (!targetIds.includes(target) && !attachIds.includes(target)) targetIds.push(target);
        fastenerTotal += joint.fastenerCount ?? 1;
      }
      const targets = targetIds.filter((id) => !attachIds.includes(id));
      const targetNames = targets.length > 0 ? joinNames(targets.map(label)) : 'assembly';
      sentences.push(sentenceFor(kind, joinNames(attachIds.map(label)), targetNames, fastenerTotal));
    }
    if (index > 0 && sentences.length === 0) {
      sentences.push(`Position the ${joinNames(stage.map(label))} against the assembly.`);
    }

    // Tools this step needs: the rule tools of its realized joints.
    const stepTools: string[] = [];
    const seen = new Set<string>();
    for (const joint of realized) {
      for (const toolId of JOINT_RULES[joint.kind].tools) {
        if (!seen.has(toolId)) {
          seen.add(toolId);
          stepTools.push(toolId);
        }
      }
    }

    // Step warnings: stone handling / wall anchoring when the stage touches
    // such parts; the two-person caution rides on the final step (standing
    // the finished piece up).
    const stepWarnings: string[] = [];
    if (stage.some((id) => stoneIds.has(id))) stepWarnings.push('stone-handling');
    if (stage.some((id) => anchorIds.has(id))) stepWarnings.push('wall-anchor');
    if (heavy && index === stages.length - 1) stepWarnings.push('two-people');

    const usesParts = stage.map((partId) => ({ partId, qty: partById.get(partId)?.qty ?? 1 }));

    for (const id of stage) built.add(id);

    return {
      id: `step-${index + 1}`,
      index,
      text: { en: sentences.join(' ') },
      usesParts,
      usesTools: stepTools,
      warnings: stepWarnings,
      illustration: {
        kind: 'placeholder' as const,
        actors: stage.map((partId) => ({ kind: 'part', partId, qty: partById.get(partId)?.qty ?? 1 })),
        arrows: [],
      },
      callouts: stage.map((partId) => ({ kind: 'count' as const, partId, qty: partById.get(partId)?.qty ?? 1 })),
    };
  });

  /* --------------------------- difficulty 1..5 --------------------------- */
  // Heuristic: start at 1; +1 for a busy build (>6 part copies), +1 again
  // for a big one (>14); +1 when the strongest joint class is ≥4 (precise
  // joinery: dados must fit, bolts must align); any non-home-buildable
  // joint (welding) pins the build at 5.
  let maxStrength = 0;
  let anyNonHomeBuildable = false;
  for (const joint of design.joints) {
    const rule = JOINT_RULES[joint.kind];
    maxStrength = Math.max(maxStrength, rule.strengthClass);
    if (!rule.homeBuildable) anyNonHomeBuildable = true;
  }
  let difficultyScore = 1;
  if (totalCopies > 6) difficultyScore += 1;
  if (totalCopies > 14) difficultyScore += 1;
  if (maxStrength >= 4) difficultyScore += 1;
  if (anyNonHomeBuildable) difficultyScore = 5;
  const difficulty = Math.min(5, Math.max(1, difficultyScore)) as 1 | 2 | 3 | 4 | 5;

  // Duration heuristic: 10 min per step + 2 min per part copy + 1 min per
  // fastener, rounded up to the nearest 5, minimum 15.
  const fastenerCount = design.joints.reduce((n, j) => n + (j.fastenerCount ?? 1), 0);
  const durationMin = Math.max(15, Math.ceil((10 * steps.length + 2 * totalCopies + fastenerCount) / 5) * 5);

  const meta: InstructionExport['meta'] = {
    title: { en: design.meta.name },
    difficulty,
    durationMin,
    people: heavy ? 2 : 1,
  };
  if (design.meta.description) meta.subtitle = { en: design.meta.description };

  return {
    schemaVersion: 1,
    id: `${design.id}-instructions`,
    meta,
    languages: ['en'],
    defaultLanguage: 'en',
    parts: design.parts.map((part) => ({ id: part.id, name: { en: part.name }, qty: part.qty ?? 1 })),
    tools,
    warnings,
    steps,
  };
};
