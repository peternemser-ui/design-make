import type { ShoppingList } from '@dm/core';
import { useActiveEntry, useAppDispatch } from '../state/store.js';
import { useBuyDerived } from '../state/derived.js';
import { EmptyState, ErrorNote, SectionHeader, Stat } from '../components/ui.js';
import { CostBars } from '../components/CostBars.js';
import { NestingPiece } from '../components/NestingDiagram.js';
import { downloadFile } from '../lib/download.js';
import { shoppingListCsv } from '../lib/csv.js';
import { formatKg, formatPct, formatUsd } from '../lib/format.js';

function RetailerGroup({ group }: { group: ShoppingList['byRetailer'][number] }) {
  return (
    <div className="panel overflow-hidden mb-4">
      <div className="flex items-baseline justify-between px-4 py-2.5 border-b border-line">
        <h4 className="font-semibold text-[13.5px]">{group.retailer.name}</h4>
        <span className="text-[12px] text-muted">
          {group.retailer.kind === 'national'
            ? 'order online'
            : group.retailer.kind === 'fabrication'
              ? 'get a quote'
              : 'buy in person'}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Item</th>
              <th className="num">Qty</th>
              <th className="num">Each</th>
              <th className="num">Total</th>
              <th>Find it</th>
            </tr>
          </thead>
          <tbody>
            {group.items.map((item, i) => (
              <tr key={`${item.stock.id}-${i}`}>
                <td>{item.stock.name}</td>
                <td className="num">{item.qty}</td>
                <td className="num">{formatUsd(item.stock.priceUsd)}</td>
                <td className="num">{formatUsd(item.lineTotalUsd)}</td>
                <td>
                  {item.searchUrl ? (
                    <a className="link" href={item.searchUrl} target="_blank" rel="noopener noreferrer">
                      Search at {group.retailer.name}
                    </a>
                  ) : (
                    <span className="text-muted text-[12px]">ask at the counter</span>
                  )}
                </td>
              </tr>
            ))}
            <tr>
              <td className="font-medium">Subtotal</td>
              <td />
              <td />
              <td className="num font-medium">{formatUsd(group.subtotalUsd)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BuyView() {
  const entry = useActiveEntry();
  const dispatch = useAppDispatch();
  const derived = useBuyDerived(entry?.design ?? null);

  if (!entry || !derived) {
    return (
      <div className="pt-16 px-6">
        <EmptyState
          title="Nothing to price yet"
          body="Open a design first — this is where it becomes a cut plan, a shopping list and a cost breakdown."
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
  const { cuts, plan, shopping, cost, printableHtml } = derived;
  const retailerCount = shopping.ok ? shopping.value.byRetailer.length : 0;
  const fabricationIds = cuts.ok ? cuts.value.rfqCandidates : [];

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <SectionHeader
        title={`Buying ${design.meta.name}`}
        aside={
          <div className="flex gap-2">
            {shopping.ok ? (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  downloadFile(
                    `${design.id}-shopping-list.csv`,
                    'text/csv;charset=utf-8',
                    shoppingListCsv(shopping.value),
                  )
                }
              >
                Download CSV
              </button>
            ) : null}
            {printableHtml.ok ? (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  downloadFile(
                    `${design.id}-shopping-list.html`,
                    'text/html;charset=utf-8',
                    printableHtml.value,
                  )
                }
              >
                Printable list
              </button>
            ) : null}
          </div>
        }
      />

      {!cuts.ok ? <ErrorNote label="Cut planning" detail={cuts.error} /> : null}
      {cuts.ok && !plan.ok ? <ErrorNote label="Cut planning" detail={plan.error} /> : null}

      {cost.ok ? (
        <div className="flex flex-wrap gap-3 mb-8">
          <Stat label="Everything, bought" value={formatUsd(cost.value.totalUsd)} hint="indicative prices" />
          <Stat label="Materials" value={formatUsd(cost.value.materialsUsd)} />
          <Stat label="Hardware" value={formatUsd(cost.value.hardwareUsd)} />
          {cost.value.fabricationEstimateUsd > 0 ? (
            <Stat
              label="Fabrication estimate"
              value={formatUsd(cost.value.fabricationEstimateUsd)}
              hint="shop quote will vary"
            />
          ) : null}
          <Stat label="Finished weight" value={formatKg(cost.value.weightKg)} />
          {plan.ok ? (
            <Stat label="Offcut waste" value={formatPct(plan.value.stats.totalWasteFraction)} />
          ) : null}
        </div>
      ) : cuts.ok && plan.ok ? (
        <div className="mb-8">
          <ErrorNote label="Cost report" detail={cost.error} />
        </div>
      ) : null}

      {cost.ok && cost.value.breakdown.length > 0 ? (
        <section className="mb-10">
          <h3 className="text-[13px] font-semibold mb-3">Where the money goes</h3>
          <div className="panel p-4">
            <CostBars rows={cost.value.breakdown} />
          </div>
        </section>
      ) : null}

      <section className="mb-10">
        <h3 className="text-[13px] font-semibold mb-1">
          Shopping list{retailerCount > 0 ? ` — ${retailerCount} stop${retailerCount > 1 ? 's' : ''}` : ''}
        </h3>
        <p className="text-[12px] text-muted mb-4">
          Prices are indicative planning numbers, not live quotes — check them against the links
          before you drive anywhere.
        </p>
        {shopping.ok ? (
          shopping.value.byRetailer.length === 0 ? (
            <EmptyState
              title="Nothing to buy"
              body="Every part of this design is custom-fabricated. The Make view handles the quotes."
            />
          ) : (
            <>
              {shopping.value.byRetailer.map((group) => (
                <RetailerGroup key={group.retailer.id} group={group} />
              ))}
              <p className="text-right text-[14px] mt-2">
                Grand total <span className="mono font-semibold">{formatUsd(shopping.value.totalUsd)}</span>
              </p>
            </>
          )
        ) : cuts.ok && plan.ok ? (
          <ErrorNote label="Shopping list" detail={shopping.error} />
        ) : null}
      </section>

      {plan.ok && plan.value.lines.length > 0 ? (
        <section className="mb-10">
          <h3 className="text-[13px] font-semibold mb-1">Cut maps</h3>
          <p className="text-[12px] text-muted mb-4">
            Each purchased stick or sheet, with your cuts laid out to minimize waste. Hatched area
            is offcut.
          </p>
          {plan.value.lines.map((line, li) => (
            <div key={`${line.stock.id}-${li}`}>
              {line.pieces.map((piece, pi) => (
                <NestingPiece
                  key={pi}
                  stock={line.stock}
                  cuts={piece.cuts}
                  wasteFraction={piece.wasteFraction}
                  pieceIndex={pi}
                  pieceCount={line.pieces.length}
                />
              ))}
            </div>
          ))}
        </section>
      ) : null}

      {plan.ok && plan.value.unplaceable.length > 0 ? (
        <section className="mb-10">
          <div className="panel px-4 py-3" style={{ borderColor: 'color-mix(in srgb, var(--warn) 50%, transparent)' }}>
            <p className="text-[13px] font-medium" style={{ color: 'var(--warn)' }}>
              {plan.value.unplaceable.length} piece{plan.value.unplaceable.length > 1 ? 's' : ''} fit
              no catalog stock
            </p>
            <p className="text-[12.5px] text-muted mt-0.5">
              {plan.value.unplaceable.map((u) => u.partId).join(', ')} — they join the fabrication
              quote in the Make view.
            </p>
          </div>
        </section>
      ) : null}

      {fabricationIds.length > 0 ? (
        <section>
          <div className="panel px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-[13px] font-medium">
                {fabricationIds.length} part{fabricationIds.length > 1 ? 's' : ''} need a
                fabrication shop
              </p>
              <p className="text-[12.5px] text-muted mt-0.5 mono">{fabricationIds.join(', ')}</p>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'set-view', view: 'make' })}
            >
              Open the quote package
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
