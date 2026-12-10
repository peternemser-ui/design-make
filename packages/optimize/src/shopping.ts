/**
 * Purchased stock + hardware → a retailer-grouped shopping list.
 *
 * Aggregation: each CutPlan line contributes its stock SKU with qty = pieces
 * bought; hardware needs are rounded UP to whole purchasable packs via
 * packQty (250 screws from boxes of 100 → 3 boxes). `qty` on a shopping
 * line is therefore always "units to put in the cart", never raw fastener
 * counts.
 *
 * Retailer assignment (contract: fewest distinct retailers first, lowest
 * total second): every item carries an availability set over the nine known
 * retailers, so we exhaustively enumerate retailer subsets in (size,
 * lexicographic) order — at most 2⁹ = 512 — and keep the cheapest feasible
 * subset of the smallest feasible size. Catalog prices do not vary by
 * retailer today, so the cost comparison degenerates to "first feasible
 * subset wins"; it is still computed so per-retailer pricing can slot in
 * without changing the search. Within the chosen subset each item goes to
 * its first available retailer in id order — deterministic, and provably
 * every chosen retailer receives at least one item (otherwise a smaller
 * subset would have been feasible).
 *
 * searchUrl comes from @dm/catalog's searchUrl (retailer template + the
 * item's searchQuery); retailers without a template (local / fabrication)
 * yield undefined, which the exporters render as "visit your local ...".
 *
 * Prices are the catalog's INDICATIVE synthetic seed prices, user-editable —
 * never live quotes.
 */
import type { CutPlan, RetailerId, ShoppingList, StockItem } from '@dm/core';
import { RETAILERS, searchUrl, STOCK_CATALOG } from '@dm/catalog';
import { cmpStr } from './pack1d.js';

const EPS_USD = 1e-9;

/** All k-element subsets of `arr`, in lexicographic order of positions. */
function combinations<T>(arr: T[], k: number): T[][] {
  const out: T[][] = [];
  const pick: T[] = [];
  const rec = (start: number): void => {
    if (pick.length === k) {
      out.push(pick.slice());
      return;
    }
    for (let i = start; i <= arr.length - (k - pick.length); i++) {
      pick.push(arr[i]!);
      rec(i + 1);
      pick.pop();
    }
  };
  rec(0);
  return out;
}

export function shoppingList(
  plan: CutPlan,
  hardware: Array<{ catalogId: string; qty: number }>,
  opts?: { catalog?: StockItem[] },
): ShoppingList {
  const catalog = opts?.catalog ?? STOCK_CATALOG;

  // ---- aggregate purchase units by stock id
  const byId = new Map<string, { stock: StockItem; qty: number }>();
  const add = (stock: StockItem, qty: number): void => {
    if (qty <= 0) return;
    const cur = byId.get(stock.id);
    if (cur) cur.qty += qty;
    else byId.set(stock.id, { stock, qty });
  };
  for (const line of plan.lines) add(line.stock, line.pieces.length);
  for (const h of hardware) {
    const item = catalog.find((s) => s.id === h.catalogId);
    if (!item) {
      throw new Error(`shoppingList: unknown hardware catalog id "${h.catalogId}"`);
    }
    add(item, Math.ceil(h.qty / Math.max(1, item.packQty ?? 1)));
  }

  const items = [...byId.values()].sort((a, b) => cmpStr(a.stock.id, b.stock.id));
  if (items.length === 0) return { byRetailer: [], totalUsd: 0 };

  for (const it of items) {
    if (it.stock.availability.length === 0) {
      throw new Error(`shoppingList: "${it.stock.id}" is not available at any retailer`);
    }
  }

  // ---- smallest retailer subset covering every item, cheapest on ties
  const universe = [...new Set(items.flatMap((i) => i.stock.availability))].sort(cmpStr);
  let chosen: RetailerId[] | undefined;
  for (let size = 1; size <= universe.length && !chosen; size++) {
    let bestOfSize: { combo: RetailerId[]; cost: number } | undefined;
    for (const combo of combinations(universe, size)) {
      const feasible = items.every((i) => i.stock.availability.some((r) => combo.includes(r)));
      if (!feasible) continue;
      // Price is retailer-independent today; kept for the contract's ordering.
      const cost = items.reduce((s, i) => s + i.stock.priceUsd * i.qty, 0);
      if (!bestOfSize || cost < bestOfSize.cost - EPS_USD) bestOfSize = { combo, cost };
    }
    if (bestOfSize) chosen = bestOfSize.combo;
  }
  if (!chosen) {
    // Unreachable: the universe itself covers every item.
    throw new Error('shoppingList: no retailer subset covers every item');
  }
  const picked = chosen;

  // ---- assign items and build the grouped list (retailers in id order)
  const byRetailer = picked
    .map((rid) => {
      const retailer = RETAILERS[rid];
      const rows = items
        .filter((i) => picked.find((r) => i.stock.availability.includes(r)) === rid)
        .map((i) => ({
          stock: i.stock,
          qty: i.qty,
          lineTotalUsd: i.stock.priceUsd * i.qty,
          searchUrl: searchUrl(i.stock, rid),
        }));
      const subtotalUsd = rows.reduce((s, r) => s + r.lineTotalUsd, 0);
      return { retailer, items: rows, subtotalUsd };
    })
    .filter((g) => g.items.length > 0);

  const totalUsd = byRetailer.reduce((s, g) => s + g.subtotalUsd, 0);
  return { byRetailer, totalUsd };
}
