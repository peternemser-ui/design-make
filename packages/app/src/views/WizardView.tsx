import { useMemo, useState } from 'react';
import { WIZARDS, generate, type WizardField } from '@dm/wizard';
import { MATERIAL_SPECIES, validateDesign, type Design, type ValidationIssue } from '@dm/core';
import { assemblyBounds, assemblyMass } from '@dm/geometry';
import { useAppDispatch, useAppState, type WizardSession } from '../state/store.js';
import { NumberField, SelectField, TextField, ToggleField } from '../components/fields.js';
import { formatKg, formatSize } from '../lib/format.js';
import { copyDesign, slugify, uniqueDesignId } from '../lib/designEdit.js';
import { safely } from '../state/derived.js';

const MATERIAL_OPTIONS = Object.values(MATERIAL_SPECIES).map((s) => ({
  id: s.id,
  label: `${s.name}${s.homeCenterCommon ? '' : ' (fabrication shop)'}`,
}));

function fieldVisible(field: WizardField, answers: Record<string, number | string | boolean>) {
  if (!field.dependsOn) return true;
  return answers[field.dependsOn.fieldId] === field.dependsOn.equals;
}

function Field({
  field,
  value,
  onChange,
}: {
  field: WizardField;
  value: number | string | boolean;
  onChange: (v: number | string | boolean) => void;
}) {
  switch (field.type) {
    case 'number':
      return (
        <NumberField
          label={field.label}
          value={typeof value === 'number' ? value : Number(field.default)}
          onCommit={onChange}
          min={field.min}
          max={field.max}
          step={field.step}
          unit={field.unit}
          help={field.help}
        />
      );
    case 'choice':
      return (
        <SelectField
          label={field.label}
          value={String(value)}
          options={field.choices ?? []}
          onChange={onChange}
          help={field.help}
        />
      );
    case 'material':
      return (
        <SelectField
          label={field.label}
          value={String(value)}
          options={field.choices ?? MATERIAL_OPTIONS}
          onChange={onChange}
          help={field.help}
        />
      );
    case 'toggle':
      return (
        <ToggleField
          label={field.label}
          value={value === true}
          onChange={onChange}
          help={field.help}
        />
      );
  }
}

/** Live summary of what the current answers would produce. */
function Preview({ design }: { design: Design | null }) {
  const stats = useMemo(() => {
    if (!design) return null;
    const bounds = safely('bounds', () => assemblyBounds(design));
    const mass = safely('mass', () => assemblyMass(design));
    const partCount = design.parts.reduce((n, p) => n + (p.qty ?? 1), 0);
    const customCount = design.parts.filter((p) => p.custom).length;
    return { bounds, mass, partCount, customCount };
  }, [design]);

  if (!design || !stats) {
    return (
      <p className="text-muted text-[13px]">
        Answers that don't produce a buildable design yet will show up here as soon as they do.
      </p>
    );
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
      <dt className="text-muted">Parts</dt>
      <dd className="mono">{stats.partCount}</dd>
      <dt className="text-muted">Size</dt>
      <dd className="mono">
        {stats.bounds.ok
          ? formatSize(
              stats.bounds.value.max.x - stats.bounds.value.min.x,
              stats.bounds.value.max.z - stats.bounds.value.min.z,
              stats.bounds.value.max.y - stats.bounds.value.min.y,
            )
          : '—'}
      </dd>
      <dt className="text-muted">Weight</dt>
      <dd className="mono">{stats.mass.ok ? formatKg(stats.mass.value.totalKg) : '—'}</dd>
      <dt className="text-muted">Fabrication</dt>
      <dd>
        {stats.customCount > 0
          ? `${stats.customCount} part${stats.customCount > 1 ? 's' : ''} need a shop quote`
          : 'Everything is home-buildable'}
      </dd>
    </dl>
  );
}

export function WizardView({ session }: { session: WizardSession }) {
  const dispatch = useAppDispatch();
  const { entries } = useAppState();
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const schema = WIZARDS[session.archetype];

  // Regenerate on every answer change: generators are cheap parametric code.
  const previewDesign = useMemo(() => {
    try {
      const d = generate(session.archetype, session.answers);
      return validateDesign(d).ok ? d : null;
    } catch {
      return null;
    }
  }, [session.archetype, session.answers]);

  const create = () => {
    let design: Design;
    try {
      design = generate(session.archetype, session.answers);
    } catch (e) {
      setIssues([
        {
          severity: 'error',
          path: 'generator',
          message: e instanceof Error ? e.message : String(e),
        },
      ]);
      return;
    }
    const report = validateDesign(design);
    if (!report.ok) {
      setIssues(report.issues.filter((i) => i.severity === 'error'));
      return;
    }
    const taken = new Set(entries.map((e) => e.design.id));
    const name = session.name.trim() || design.meta.name;
    const id = uniqueDesignId(session.name.trim() ? slugify(name) : design.id, taken);
    dispatch({ type: 'add-design', design: copyDesign(design, id, name) });
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <div className="mb-6">
        <button
          type="button"
          className="btn btn-quiet mb-3"
          onClick={() => dispatch({ type: 'wizard-cancel' })}
        >
          Back to library
        </button>
        <h2 className="text-[20px] font-semibold tracking-tight">{schema.title}</h2>
        <p className="text-muted text-[13px] max-w-xl mt-1">{schema.intro}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="panel p-5">
          {schema.fields.filter((f) => fieldVisible(f, session.answers)).map((field) => (
            <Field
              key={field.id}
              field={field}
              value={session.answers[field.id] ?? field.default}
              onChange={(value) => dispatch({ type: 'wizard-answer', fieldId: field.id, value })}
            />
          ))}
          <hr className="border-line my-4" />
          <TextField
            label="Name (optional)"
            value={session.name}
            placeholder={previewDesign?.meta.name ?? schema.title}
            onChange={(name) => dispatch({ type: 'wizard-name', name })}
          />
          {issues.length > 0 ? (
            <div
              className="panel px-3 py-2 mb-3 text-[12.5px]"
              role="alert"
              style={{ borderColor: 'color-mix(in srgb, var(--fail) 45%, transparent)' }}
            >
              <p className="font-medium mb-1" style={{ color: 'var(--fail)' }}>
                These answers don't produce a buildable design
              </p>
              <ul className="list-disc ml-4 text-muted">
                {issues.slice(0, 6).map((i, n) => (
                  <li key={n}>
                    <span className="mono">{i.path}</span>: {i.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" onClick={create}>
              Create design
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'wizard-cancel' })}
            >
              Cancel
            </button>
          </div>
        </div>

        <aside>
          <div className="panel p-4 sticky top-4">
            <h3 className="font-semibold text-[13px] mb-3">What you'll get</h3>
            <Preview design={previewDesign} />
            <p className="text-[11.5px] text-muted mt-4">
              Structure checks, cut optimization and prices run in the studio once the design is
              created.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
