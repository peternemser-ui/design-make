/**
 * End-to-end demo: generate the three showcase designs through the wizard,
 * run every downstream consequence (validation, structural checks, cut
 * optimization, shopping list, cost report, RFQ, instruction kit), write the
 * artifacts to output/<design>/, and print a one-line-per-design summary.
 *
 *   npm run demo
 *
 * Exits non-zero when any design fails validation (core validateDesign
 * errors or joint-rule errors from @dm/joinery).
 *
 * The table lamp is generated with a STONE base — the override below flips
 * the wizard's base-material answer to the first stone choice the schema
 * offers — so the RFQ path is exercised with a non-empty package.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { hashValue, validateDesign } from '@dm/core';
import type { Design, ValidationIssue } from '@dm/core';
import { WIZARDS, generate } from '@dm/wizard';
import type { ArchetypeId, WizardSchema } from '@dm/wizard';
import { runChecks } from '@dm/structure';
import { hardwareBom, validateJoints } from '@dm/joinery';
import { cutRequirements, planCuts, shoppingList } from '@dm/optimize';
import { costReport, instructionExport, rfqHtml, rfqPackage, shoppingListHtml } from '@dm/export';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = join(repoRoot, 'output');
const examplesDir = join(repoRoot, 'examples');

/** Every field's declared default, the wizard's own starting answers. */
function defaultAnswers(schema: WizardSchema): Record<string, number | string | boolean> {
  const answers: Record<string, number | string | boolean> = {};
  for (const field of schema.fields) answers[field.id] = field.default;
  return answers;
}

/**
 * Flip the lamp's base material to stone so the demo exercises the RFQ path.
 * Field ids belong to @dm/wizard, so this searches the schema instead of
 * hard-coding one: prefer a choice/material field whose id or label mentions
 * "base" and whose choices include a stone-ish id; fall back to any field
 * with a stone choice.
 */
function overrideToStoneBase(schema: WizardSchema, answers: Record<string, number | string | boolean>): boolean {
  const stoneRe = /marble|granite|soapstone|stone/i;
  const candidates = schema.fields.filter((f) => (f.type === 'choice' || f.type === 'material') && f.choices?.some((c) => stoneRe.test(c.id)));
  const baseField = candidates.find((f) => /base/i.test(`${f.id} ${f.label}`)) ?? candidates[0];
  const stoneChoice = baseField?.choices?.find((c) => stoneRe.test(c.id));
  if (!baseField || !stoneChoice) return false;
  answers[baseField.id] = stoneChoice.id;
  return true;
}

interface Row {
  design: string;
  parts: number;
  checks: string;
  cost: string;
  waste: string;
  retailers: number;
  rfq: number;
  steps: number;
}

function issueLines(issues: ValidationIssue[]): string {
  return issues.map((i) => `    [${i.severity}] ${i.path}: ${i.message}`).join('\n');
}

function writeJson(dir: string, name: string, value: unknown): void {
  writeFileSync(join(dir, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function compareWithExample(design: Design): string | undefined {
  const fixturePath = join(examplesDir, `${design.id}.json`);
  if (!existsSync(fixturePath)) return `no fixture examples/${design.id}.json`;
  const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as unknown;
  if (hashValue(fixture) !== hashValue(design)) return `examples/${design.id}.json differs from generate() output — regenerate the fixture from output/${design.id}/design.json`;
  return undefined;
}

let validationFailed = false;
const rows: Row[] = [];
const notes: string[] = [];

// exampleId is the stable identity shared by examples/<id>.json and the
// app's static imports; generate()'s own answers-hash id is replaced with
// it so renaming a wizard default never orphans the fixtures.
const runs: Array<{ archetype: ArchetypeId; exampleId: string; stoneBase: boolean }> = [
  { archetype: 'table-lamp', exampleId: 'table-lamp', stoneBase: true },
  { archetype: 'bookcase', exampleId: 'bookcase', stoneBase: false },
  { archetype: 'storage-shelving', exampleId: 'storage-shelving', stoneBase: false },
];

/** `npm run demo -- --write-examples` regenerates examples/*.json from generate(). */
const writeExamples = process.argv.includes('--write-examples');

for (const run of runs) {
  const schema = WIZARDS[run.archetype];
  const answers = defaultAnswers(schema);
  if (run.stoneBase && !overrideToStoneBase(schema, answers)) {
    notes.push(`${run.archetype}: no stone choice found in the wizard schema — RFQ may be empty`);
  }

  const design = generate(run.archetype, answers);
  design.id = run.exampleId;
  const dir = join(outputRoot, design.id);
  mkdirSync(dir, { recursive: true });
  if (writeExamples) {
    writeFileSync(join(examplesDir, `${design.id}.json`), JSON.stringify(design, null, 2) + '\n', 'utf8');
  }

  // Validation gates the run's exit code but not the artifact writes — a
  // failing design's reports are exactly what you want to inspect.
  const validation = validateDesign(design);
  const jointIssues = validateJoints(design);
  const jointErrors = jointIssues.filter((i) => i.severity === 'error');
  if (!validation.ok || jointErrors.length > 0) {
    validationFailed = true;
    console.error(`VALIDATION FAILED — ${design.id}`);
    if (!validation.ok) console.error(issueLines(validation.issues));
    if (jointErrors.length > 0) console.error(issueLines(jointErrors));
  }

  const checks = runChecks(design);
  const { cuts } = cutRequirements(design);
  const plan = planCuts(cuts);
  const hardware = hardwareBom(design);
  const list = shoppingList(plan, hardware.map(({ catalogId, qty }) => ({ catalogId, qty })));
  const cost = costReport(design, plan, hardware);
  const rfq = rfqPackage(design);
  const instructions = instructionExport(design);

  writeJson(dir, 'design.json', design);
  writeJson(dir, 'validation.json', { design: validation, joints: jointIssues });
  writeJson(dir, 'checks.json', checks);
  writeJson(dir, 'cut-plan.json', plan);
  writeJson(dir, 'shopping-list.json', list);
  writeFileSync(join(dir, 'shopping-list.html'), shoppingListHtml(design, list), 'utf8');
  writeJson(dir, 'cost-report.json', cost);
  writeJson(dir, 'rfq.json', rfq);
  writeFileSync(join(dir, 'rfq.html'), rfqHtml(rfq), 'utf8');
  writeJson(dir, 'instructions.json', instructions);

  const drift = compareWithExample(design);
  if (drift) notes.push(drift);

  rows.push({
    design: design.id,
    parts: design.parts.reduce((n, p) => n + (p.qty ?? 1), 0),
    checks: checks.worst,
    cost: `$${cost.totalUsd.toFixed(2)}`,
    waste: `${(plan.stats.totalWasteFraction * 100).toFixed(1)}%`,
    retailers: list.byRetailer.length,
    rfq: rfq.items.length,
    steps: instructions.steps.length,
  });
}

/* ------------------------- compact console table ------------------------- */
const headerCells = ['design', 'parts', 'checks', 'cost', 'waste', 'retailers', 'rfq', 'steps'];
const rowCells = (r: Row): string[] => [r.design, String(r.parts), r.checks, r.cost, r.waste, String(r.retailers), String(r.rfq), String(r.steps)];
const table = [headerCells, ...rows.map(rowCells)];
const widths = headerCells.map((_, col) => Math.max(...table.map((row) => (row[col] ?? '').length)));
for (const [i, row] of table.entries()) {
  console.log(row.map((cell, col) => cell.padEnd(widths[col] ?? 0)).join('  '));
  if (i === 0) console.log(widths.map((w) => '-'.repeat(w)).join('  '));
}

console.log(`\nArtifacts written to ${outputRoot}`);
for (const note of notes) console.log(`note: ${note}`);

if (validationFailed) {
  console.error('\nOne or more designs failed validation.');
  process.exitCode = 1;
}
