import type { Design, Feature, PartInstance } from '@dm/core';
import type { WizardSchema } from '@dm/wizard';

/**
 * Test grid over a wizard schema: defaults, every numeric field at its min,
 * every numeric field at its max, and each choice/material/toggle branch
 * (with its dependsOn prerequisite set so the branch is actually active).
 */
export interface GridCase {
  label: string;
  answers: Record<string, number | string | boolean>;
}

export function answerGrid(schema: WizardSchema): GridCase[] {
  const cases: GridCase[] = [{ label: 'defaults', answers: {} }];

  const mins: Record<string, number> = {};
  const maxs: Record<string, number> = {};
  for (const f of schema.fields) {
    if (f.type === 'number') {
      if (f.min !== undefined) mins[f.id] = f.min;
      if (f.max !== undefined) maxs[f.id] = f.max;
    }
  }
  cases.push({ label: 'min-bounds', answers: mins }, { label: 'max-bounds', answers: maxs });

  for (const f of schema.fields) {
    const dep = f.dependsOn ? { [f.dependsOn.fieldId]: f.dependsOn.equals } : {};
    if ((f.type === 'choice' || f.type === 'material') && f.choices) {
      for (const c of f.choices) {
        cases.push({ label: `${f.id}=${c.id}`, answers: { ...dep, [f.id]: c.id } });
      }
    } else if (f.type === 'toggle') {
      for (const v of [true, false]) {
        cases.push({ label: `${f.id}=${String(v)}`, answers: { ...dep, [f.id]: v } });
      }
    }
  }
  return cases;
}

/** Narrow away undefined with a useful failure message. */
export function must<T>(value: T | undefined, what = 'value'): T {
  if (value === undefined) throw new Error(`expected ${what} to be defined`);
  return value;
}

/** Find a part by id or fail loudly. */
export function part(d: Design, id: string): PartInstance {
  return must(
    d.parts.find((p) => p.id === id),
    `part "${id}" in design "${d.id}"`,
  );
}

/** Narrowing filter over the Feature union. */
export function ofKind<K extends Feature['kind']>(
  features: Feature[] | undefined,
  kind: K,
): Array<Extract<Feature, { kind: K }>> {
  return (features ?? []).filter((f): f is Extract<Feature, { kind: K }> => f.kind === kind);
}
