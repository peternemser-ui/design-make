import { useMemo } from 'react';
import type { Design } from '@dm/core';
import { JOINT_RULES, TOOL_INFO } from '@dm/joinery';
import { useActiveEntry, useAppDispatch } from '../state/store.js';
import { useMakeDerived } from '../state/derived.js';
import { EmptyState, ErrorNote, SectionHeader } from '../components/ui.js';
import { downloadFile } from '../lib/download.js';

/** Tools used by the joints that involve any part of a stage. */
function stageTools(design: Design, stageParts: string[]): string[] {
  const inStage = new Set(stageParts);
  const toolIds = new Set<string>();
  for (const joint of design.joints) {
    if (inStage.has(joint.a.partId) || inStage.has(joint.b.partId)) {
      const rule = JOINT_RULES[joint.kind];
      for (const t of rule.tools) toolIds.add(t);
    }
  }
  return [...toolIds].sort().map((id) => TOOL_INFO[id]?.name ?? id);
}

export function MakeView() {
  const entry = useActiveEntry();
  const dispatch = useAppDispatch();
  const derived = useMakeDerived(entry?.design ?? null);

  const partById = useMemo(() => {
    const map = new Map<string, { name: string; qty: number }>();
    for (const p of entry?.design.parts ?? []) {
      map.set(p.id, { name: p.name, qty: p.qty ?? 1 });
    }
    return map;
  }, [entry?.design]);

  if (!entry || !derived) {
    return (
      <div className="pt-16 px-6">
        <EmptyState
          title="Nothing to build yet"
          body="Open a design first — this is where it becomes assembly steps, a printable instruction kit and fabrication quotes."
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
  const { stages, rfq, rfqDocument, instructions } = derived;

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <SectionHeader
        title={`Making ${design.meta.name}`}
        aside={
          <div className="flex gap-2">
            {instructions.ok ? (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  downloadFile(
                    `${design.id}-instructions.json`,
                    'application/json',
                    JSON.stringify(instructions.value, null, 2),
                  )
                }
              >
                Instruction kit (JSON)
              </button>
            ) : null}
            {rfqDocument.ok && rfq.ok && rfq.value.items.length > 0 ? (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  downloadFile(`${design.id}-rfq.html`, 'text/html;charset=utf-8', rfqDocument.value)
                }
              >
                Quote request (HTML)
              </button>
            ) : null}
          </div>
        }
      />

      {instructions.ok ? (
        <div className="flex flex-wrap gap-2 mb-8 text-[12.5px] text-muted">
          <span className="chip">
            {instructions.value.steps.length} step
            {instructions.value.steps.length === 1 ? '' : 's'}
          </span>
          {instructions.value.meta.durationMin ? (
            <span className="chip mono">~{instructions.value.meta.durationMin} min</span>
          ) : null}
          {instructions.value.meta.people === 2 ? (
            <span className="chip">two people</span>
          ) : null}
          {instructions.value.meta.difficulty ? (
            <span className="chip">difficulty {instructions.value.meta.difficulty}/5</span>
          ) : null}
          <span className="chip">
            {instructions.value.tools.length} tool
            {instructions.value.tools.length === 1 ? '' : 's'}
          </span>
        </div>
      ) : (
        <div className="mb-8">
          <ErrorNote label="Instruction kit" detail={instructions.error} />
        </div>
      )}

      {instructions.ok && instructions.value.warnings.length > 0 ? (
        <section className="mb-10">
          <h3 className="text-[13px] font-semibold mb-2">Before you start</h3>
          <ul className="flex flex-col gap-2">
            {instructions.value.warnings.map((w) => (
              <li
                key={w.id}
                className="panel px-4 py-2.5 text-[13px]"
                style={{
                  borderColor:
                    w.level === 'danger'
                      ? 'color-mix(in srgb, var(--fail) 50%, transparent)'
                      : w.level === 'caution'
                        ? 'color-mix(in srgb, var(--warn) 50%, transparent)'
                        : undefined,
                }}
              >
                <span className="text-muted mr-2">
                  {w.level === 'danger' ? 'Danger' : w.level === 'caution' ? 'Caution' : 'Note'}
                </span>
                {w.text['en'] ?? Object.values(w.text)[0] ?? ''}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mb-10">
        <h3 className="text-[13px] font-semibold mb-3">Assembly, stage by stage</h3>
        {stages.ok ? (
          stages.value.length === 0 ? (
            <p className="text-muted text-[13px]">
              No assembly order could be derived — the design may have no joints yet.
            </p>
          ) : (
            <ol className="flex flex-col gap-3">
              {stages.value.map((stageParts, i) => {
                const tools = stageTools(design, stageParts);
                return (
                  <li key={i} className="panel px-4 py-3 flex gap-4">
                    <span
                      className="mono flex-none text-[15px] font-semibold"
                      style={{ color: 'var(--accent)' }}
                      aria-label={`Stage ${i + 1}`}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px]">
                        {stageParts.map((pid, n) => {
                          const info = partById.get(pid);
                          return (
                            <span key={pid}>
                              {n > 0 ? ', ' : ''}
                              <span className="font-medium">{info?.name ?? pid}</span>
                              {info && info.qty > 1 ? (
                                <span className="mono text-muted"> ×{info.qty}</span>
                              ) : null}
                            </span>
                          );
                        })}
                      </p>
                      {tools.length > 0 ? (
                        <p className="text-[12px] text-muted mt-1">Tools: {tools.join(', ')}</p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )
        ) : (
          <ErrorNote label="Assembly order" detail={stages.error} />
        )}
      </section>

      <section>
        <h3 className="text-[13px] font-semibold mb-1">Fabrication quotes</h3>
        {rfq.ok ? (
          rfq.value.items.length === 0 ? (
            <p className="text-muted text-[13px] mb-4">
              Nothing here needs a shop — every part comes off home-center stock with basic tools.
            </p>
          ) : (
            <>
              <p className="text-[12px] text-muted mb-4">
                These parts need a fabrication shop (CNC, lathe, welding or stone work). Download
                the quote request and send it to a local shop or an online service.
              </p>
              <div className="overflow-x-auto panel mb-5">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Part</th>
                      <th>Process</th>
                      <th>Material</th>
                      <th className="num">Qty</th>
                      <th className="num">Tolerance</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rfq.value.items.map((item) => (
                      <tr key={item.partId}>
                        <td>{item.name}</td>
                        <td>{item.process}</td>
                        <td>{item.material.species}</td>
                        <td className="num">{item.qty}</td>
                        <td className="num">±{item.toleranceMm} mm</td>
                        <td className="text-muted">{item.notes ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {rfq.value.items.map((item) => {
                  const svg = rfq.value.drawings[item.partId];
                  if (!svg) return null;
                  return (
                    <figure key={item.partId} className="panel p-3">
                      <figcaption className="text-[12px] text-muted mb-2">
                        {item.name} — shop drawing
                      </figcaption>
                      {/* Drawings are SVG strings generated by the drawing
                          module from the design itself. */}
                      <div className="drawing-frame" dangerouslySetInnerHTML={{ __html: svg }} />
                    </figure>
                  );
                })}
              </div>
            </>
          )
        ) : (
          <ErrorNote label="Fabrication package" detail={rfq.error} />
        )}
      </section>
    </div>
  );
}
