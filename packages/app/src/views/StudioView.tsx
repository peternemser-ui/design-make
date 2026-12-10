import { useMemo } from 'react';
import {
  FINISHES,
  MATERIAL_SPECIES,
  type CheckResult,
  type Design,
  type FinishId,
  type PartInstance,
  type ProfileSolid,
  type SlabSolid,
  type SolidSpec,
  type ValidationIssue,
} from '@dm/core';
import { partMass } from '@dm/geometry';
import { useActiveEntry, useAppDispatch, useAppState, useResolvedTheme } from '../state/store.js';
import { useStudioDerived } from '../state/derived.js';
import { Viewport } from '../components/Viewport.js';
import { EmptyState, ErrorNote, StatusChip } from '../components/ui.js';
import { NumberField, SelectField, TextField, ToggleField } from '../components/fields.js';
import {
  copyDesign,
  setPartFinish,
  setPartSpecies,
  setSolidDimension,
  uniqueDesignId,
  updatePart,
} from '../lib/designEdit.js';
import { formatKg, formatSize } from '../lib/format.js';
import { safely } from '../state/derived.js';

/* --------------------------- parts panel --------------------------- */

function PartsPanel({
  design,
  selectedPartId,
  onSelect,
}: {
  design: Design;
  selectedPartId: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <section aria-label="Parts">
      <h3 className="text-[13px] font-semibold mb-2">Parts</h3>
      <ul className="flex flex-col gap-1">
        {design.parts.map((p) => {
          const selected = p.id === selectedPartId;
          const species = MATERIAL_SPECIES[p.material.species];
          return (
            <li key={p.id}>
              <button
                type="button"
                className="w-full text-left px-2.5 py-1.5 rounded-md border text-[13px] transition-colors"
                style={{
                  borderColor: selected ? 'var(--accent)' : 'transparent',
                  background: selected
                    ? 'color-mix(in srgb, var(--accent) 8%, transparent)'
                    : 'transparent',
                }}
                aria-pressed={selected}
                onClick={() => onSelect(selected ? null : p.id)}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate">{p.name}</span>
                  {(p.qty ?? 1) > 1 ? <span className="mono text-muted">×{p.qty}</span> : null}
                </span>
                <span className="block text-[11.5px] text-muted truncate">
                  {species?.name ?? p.material.species}
                  {p.role ? `, ${p.role}` : ''}
                  {p.custom ? ', custom' : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* --------------------------- checks panel --------------------------- */

function IssueList({ issues }: { issues: ValidationIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5 mb-3">
      {issues.map((i, n) => (
        <li key={n} className="text-[12px] flex gap-2">
          <span
            className="status-dot mt-1.5"
            style={{ background: i.severity === 'error' ? 'var(--fail)' : 'var(--warn)' }}
            aria-hidden="true"
          />
          <span>
            <span className="text-muted">{i.severity === 'error' ? 'Error' : 'Warning'}</span>{' '}
            {i.message}
          </span>
        </li>
      ))}
    </ul>
  );
}

function CheckRow({ result }: { result: CheckResult }) {
  return (
    <li className="py-2 border-b border-line last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium">{result.name}</span>
        <StatusChip status={result.status} />
      </div>
      <p className="text-[12px] text-muted mt-0.5">{result.detail}</p>
      <p className="text-[11px] text-muted mt-0.5 mono">{result.basis}</p>
    </li>
  );
}

function ChecksPanel({ design }: { design: Design }) {
  const derived = useStudioDerived(design);
  if (!derived) return null;
  const { validation, jointIssues, checks } = derived;
  return (
    <section aria-label="Will it stand up" className="mt-5">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[13px] font-semibold">Will it stand up?</h3>
        {checks.ok ? <StatusChip status={checks.value.worst} /> : null}
      </div>
      <IssueList issues={validation.issues} />
      {jointIssues.ok ? (
        <IssueList issues={jointIssues.value} />
      ) : (
        <ErrorNote label="Joint validation" detail={jointIssues.error} />
      )}
      {checks.ok ? (
        checks.value.results.length === 0 ? (
          <p className="text-[12px] text-muted">
            No checks apply yet. Add loads or roles to the design to see structural checks.
          </p>
        ) : (
          <ul>
            {checks.value.results.map((r) => (
              <CheckRow key={r.id} result={r} />
            ))}
          </ul>
        )
      ) : (
        <ErrorNote label="Structural checks" detail={checks.error} />
      )}
    </section>
  );
}

/* ---------------------------- inspector ---------------------------- */

const SPECIES_OPTIONS = Object.values(MATERIAL_SPECIES).map((s) => ({
  id: s.id,
  label: `${s.name}${s.homeCenterCommon ? '' : ' (fabrication shop)'}`,
}));

const PROFILE_OPTIONS = (
  ['angle', 'flat-bar', 'square-tube', 'round-tube', 'channel'] as const
).map((p) => ({ id: p, label: p.replace('-', ' ') }));

const EDGE_OPTIONS = (['eased', 'bullnose', 'bevel', 'raw'] as const).map((e) => ({
  id: e,
  label: e,
}));

function dimensionFields(solid: SolidSpec): Array<{ key: string; label: string; value: number }> {
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      return [
        { key: 'length', label: 'Length', value: solid.length },
        { key: 'width', label: 'Width', value: solid.width },
        { key: 'thickness', label: 'Thickness', value: solid.thickness },
      ];
    case 'rod':
      return [
        { key: 'diameter', label: 'Diameter', value: solid.diameter },
        { key: 'length', label: 'Length', value: solid.length },
      ];
    case 'tube':
      return [
        { key: 'outerDiameter', label: 'Outer diameter', value: solid.outerDiameter },
        { key: 'wallThickness', label: 'Wall', value: solid.wallThickness },
        { key: 'length', label: 'Length', value: solid.length },
      ];
    case 'profile':
      return [
        { key: 'a', label: 'Section A', value: solid.a },
        { key: 'b', label: 'Section B', value: solid.b },
        ...(solid.wallThickness !== undefined
          ? [{ key: 'wallThickness', label: 'Wall', value: solid.wallThickness }]
          : []),
        { key: 'length', label: 'Length', value: solid.length },
      ];
    case 'turned':
      return [
        { key: 'length', label: 'Length (profile scales)', value: solid.length },
        ...(solid.boreDiameter !== undefined
          ? [{ key: 'boreDiameter', label: 'Cord bore', value: solid.boreDiameter }]
          : []),
      ];
    case 'extrusion':
      return [{ key: 'depth', label: 'Depth', value: solid.depth }];
  }
}

function Inspector({
  design,
  part,
  onChange,
}: {
  design: Design;
  part: PartInstance;
  onChange: (next: Design) => void;
}) {
  const mass = useMemo(() => safely('mass', () => partMass(part)), [part]);
  const speciesClass = MATERIAL_SPECIES[part.material.species]?.class ?? part.material.class;
  const finishOptions = Object.values(FINISHES)
    .filter((f) => f.appliesTo.includes(speciesClass))
    .map((f) => ({ id: f.id, label: f.name }));

  const edit = (update: (p: PartInstance) => PartInstance) =>
    onChange(updatePart(design, part.id, update));

  return (
    <div>
      <div className="mb-4">
        <TextField
          label="Part name"
          value={part.name}
          onChange={(name) => edit((p) => ({ ...p, name }))}
        />
        <p className="text-[12px] text-muted -mt-1">
          <span className="mono">{part.id}</span>
          {part.role ? `, ${part.role}` : ''}, {part.solid.kind}
          {(part.qty ?? 1) > 1 ? `, ${part.qty} copies` : ''}
        </p>
        <p className="text-[12px] text-muted mt-0.5">
          {mass.ok ? (
            <>
              Each copy weighs <span className="mono">{formatKg(mass.value)}</span>
            </>
          ) : (
            'Weight unavailable'
          )}
        </p>
      </div>

      <h4 className="text-[12px] font-semibold text-muted mb-2">Dimensions</h4>
      {dimensionFields(part.solid).map((f) => (
        <NumberField
          key={f.key}
          label={f.label}
          unit="mm"
          value={f.value}
          onCommit={(v) => edit((p) => ({ ...p, solid: setSolidDimension(p.solid, f.key, v) }))}
        />
      ))}
      {part.solid.kind === 'profile' ? (
        <SelectField
          label="Profile"
          value={part.solid.profile}
          options={PROFILE_OPTIONS}
          onChange={(profile) =>
            edit((p) =>
              p.solid.kind === 'profile'
                ? { ...p, solid: { ...p.solid, profile: profile as ProfileSolid['profile'] } }
                : p,
            )
          }
        />
      ) : null}
      {part.solid.kind === 'slab' ? (
        <SelectField
          label="Edge profile"
          value={part.solid.edgeProfile ?? 'eased'}
          options={EDGE_OPTIONS}
          onChange={(edge) =>
            edit((p) =>
              p.solid.kind === 'slab'
                ? {
                    ...p,
                    solid: {
                      ...p.solid,
                      edgeProfile: edge as NonNullable<SlabSolid['edgeProfile']>,
                    },
                  }
                : p,
            )
          }
        />
      ) : null}
      {part.solid.kind === 'extrusion' || part.solid.kind === 'turned' ? (
        <p className="text-[11.5px] text-muted mb-3">
          The {part.solid.kind === 'turned' ? 'turned profile' : 'outline'} itself comes from the
          wizard; dimensions here scale it.
        </p>
      ) : null}

      <h4 className="text-[12px] font-semibold text-muted mb-2 mt-4">Material & finish</h4>
      <SelectField
        label="Material"
        value={part.material.species}
        options={SPECIES_OPTIONS}
        onChange={(speciesId) => edit((p) => setPartSpecies(p, speciesId))}
      />
      <SelectField
        label="Finish"
        value={part.finish ?? 'none'}
        options={finishOptions}
        onChange={(finish) => edit((p) => setPartFinish(p, finish as FinishId))}
      />
      <ToggleField
        label="Custom fabrication part"
        value={part.custom === true}
        onChange={(custom) => edit((p) => ({ ...p, custom: custom ? true : undefined }))}
        help="Custom parts skip the cut list and go to the fabrication quote instead."
      />
    </div>
  );
}

/* ----------------------------- the view ----------------------------- */

export function StudioView() {
  const entry = useActiveEntry();
  const state = useAppState();
  const dispatch = useAppDispatch();
  const theme = useResolvedTheme();
  const derived = useStudioDerived(entry?.design ?? null);

  if (!entry) {
    return (
      <div className="pt-16 px-6">
        <EmptyState
          title="Nothing on the bench"
          body="Open a design from the library, or start one with the wizard, and it appears here in 3D."
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => dispatch({ type: 'set-view', view: 'library' })}
            >
              Go to library
            </button>
          }
        />
      </div>
    );
  }

  const design = entry.design;
  const selected = design.parts.find((p) => p.id === state.selectedPartId) ?? null;

  const saveCopy = () => {
    const taken = new Set(state.entries.map((e) => e.design.id));
    const id = uniqueDesignId(`${design.id}-copy`, taken);
    dispatch({ type: 'add-design', design: copyDesign(design, id, `${design.meta.name} (copy)`) });
  };

  return (
    <div className="h-full min-h-0 flex flex-col">
      <div className="flex items-center gap-3 px-4 pt-3 pb-2 flex-wrap">
        <h2 className="text-[15px] font-semibold tracking-tight">{design.meta.name}</h2>
        {derived?.bounds.ok ? (
          <span className="chip mono">
            {formatSize(
              derived.bounds.value.max.x - derived.bounds.value.min.x,
              derived.bounds.value.max.z - derived.bounds.value.min.z,
              derived.bounds.value.max.y - derived.bounds.value.min.y,
            )}
          </span>
        ) : null}
        {derived?.mass.ok ? (
          <span className="chip mono">{formatKg(derived.mass.value.totalKg)}</span>
        ) : null}
        {entry.source === 'example' ? (
          <span className="chip">{entry.dirty ? 'Example, edited this session' : 'Example'}</span>
        ) : null}
        <span className="flex-1" />
        {entry.source === 'example' ? (
          <button type="button" className="btn" onClick={saveCopy}>
            Save a copy to my library
          </button>
        ) : null}
      </div>

      <div className="flex-1 min-h-0 grid gap-3 px-4 pb-4 grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)_304px]">
        <div className="panel p-3 overflow-y-auto order-2 lg:order-1 max-h-[40vh] lg:max-h-none">
          <PartsPanel
            design={design}
            selectedPartId={state.selectedPartId}
            onSelect={(partId) => dispatch({ type: 'select-part', partId })}
          />
          <ChecksPanel design={design} />
        </div>

        <div className="panel overflow-hidden flex flex-col order-1 lg:order-2 min-h-[420px]">
          <div className="flex-1 min-h-0" style={{ background: 'var(--viewport)' }}>
            <Viewport
              design={design}
              selectedPartId={state.selectedPartId}
              explode={state.explode}
              theme={theme}
              onSelect={(partId) => dispatch({ type: 'select-part', partId })}
            />
          </div>
          <div className="flex items-center gap-3 px-4 py-2.5 border-t border-line">
            <label htmlFor="explode" className="text-[12px] text-muted flex-none">
              Exploded view
            </label>
            <input
              id="explode"
              type="range"
              min={0}
              max={100}
              value={Math.round(state.explode * 100)}
              onChange={(e) =>
                dispatch({ type: 'set-explode', value: Number(e.target.value) / 100 })
              }
              className="flex-1 min-w-0"
            />
            <span className="mono text-[12px] text-muted w-10 text-right">
              {Math.round(state.explode * 100)}%
            </span>
          </div>
        </div>

        <div className="panel p-4 overflow-y-auto order-3 max-h-[50vh] lg:max-h-none">
          {selected ? (
            <Inspector
              design={design}
              part={selected}
              onChange={(next) => dispatch({ type: 'update-design', design: next })}
            />
          ) : (
            <div className="text-[13px] text-muted pt-2">
              <p className="font-medium text-ink mb-1">Nothing selected</p>
              <p>
                Click a part in the 3D view or in the parts list to edit its dimensions, material
                and finish. Checks re-run on every change.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
