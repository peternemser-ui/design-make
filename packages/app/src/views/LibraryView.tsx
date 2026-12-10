import { useMemo } from 'react';
import { WIZARDS, type ArchetypeId } from '@dm/wizard';
import type { WizardField } from '@dm/wizard';
import { assemblyBounds } from '@dm/geometry';
import type { Design } from '@dm/core';
import { useAppDispatch, useAppState } from '../state/store.js';
import type { LibraryEntry } from '../api.js';
import { EmptyState, SectionHeader } from '../components/ui.js';
import { formatSize } from '../lib/format.js';
import { WizardView } from './WizardView.js';

function defaultsFor(fields: WizardField[]): Record<string, number | string | boolean> {
  const answers: Record<string, number | string | boolean> = {};
  for (const f of fields) answers[f.id] = f.default;
  return answers;
}

function designSize(design: Design): string | null {
  try {
    const b = assemblyBounds(design);
    return formatSize(b.max.x - b.min.x, b.max.z - b.min.z, b.max.y - b.min.y);
  } catch {
    return null;
  }
}

function DesignCard({ entry }: { entry: LibraryEntry }) {
  const dispatch = useAppDispatch();
  const { design } = entry;
  const size = useMemo(() => designSize(design), [design]);
  const partCount = design.parts.reduce((n, p) => n + (p.qty ?? 1), 0);
  return (
    <div className="panel p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-[14px] leading-tight">{design.meta.name}</h3>
        <span className="chip flex-none">
          {entry.source === 'example' ? (entry.dirty ? 'Example, edited' : 'Example') : 'Yours'}
        </span>
      </div>
      {design.meta.description ? (
        <p className="text-muted text-[12.5px] line-clamp-2">{design.meta.description}</p>
      ) : null}
      <p className="text-[12px] text-muted">
        {partCount} parts{size ? <>, <span className="mono">{size}</span></> : null}
      </p>
      <div className="mt-auto flex gap-2 pt-1">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => dispatch({ type: 'open-design', id: design.id })}
        >
          Open in studio
        </button>
        {entry.source === 'user' ? (
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => dispatch({ type: 'delete-design', id: design.id })}
          >
            Delete
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function LibraryView() {
  const state = useAppState();
  const dispatch = useAppDispatch();

  if (state.wizard) return <WizardView session={state.wizard} />;

  const archetypes = Object.values(WIZARDS);

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <section className="mb-10">
        <SectionHeader title="Start a design" />
        <p className="text-muted text-[13px] mb-4 max-w-xl">
          Pick what you want to build. The wizard asks the questions a good shop assistant would,
          then hands you a 3D model you can reshape, check and price.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {archetypes.map((schema) => (
            <div key={schema.archetype} className="panel p-4 flex flex-col gap-2">
              <h3 className="font-semibold text-[14px]">{schema.title}</h3>
              <p className="text-muted text-[12.5px] flex-1">{schema.intro}</p>
              <button
                type="button"
                className="btn self-start"
                onClick={() =>
                  dispatch({
                    type: 'wizard-start',
                    archetype: schema.archetype as ArchetypeId,
                    answers: defaultsFor(schema.fields),
                  })
                }
              >
                Design a {schema.title.toLowerCase()}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionHeader title="Library" />
        {state.entries.length === 0 ? (
          <EmptyState
            title="No designs yet"
            body="The example designs could not be loaded and nothing is saved locally. Start a design above — it will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.entries.map((entry) => (
              <DesignCard key={entry.design.id} entry={entry} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
