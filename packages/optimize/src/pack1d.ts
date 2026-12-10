/**
 * 1D stick packing: which cuts share which purchased sticks, and which SKU
 * each stick is bought as.
 *
 * Model. A "piece" is one purchased stick. A set of cuts fits a stick when
 *
 *     Σ(cut lengths) + kerf × (cuts − 1)  ≤  stick length
 *
 * — the saw kerf is lost between adjacent cuts only, never after the last
 * one. Any SKU at least as long as a piece's used length can carry it, so
 * the SKU choice decouples from the grouping decision: a piece is simply
 * bought as the CHEAPEST SKU whose length covers its used length, and
 * cost(partition) = Σ cheapest-covering-SKU over its pieces. The whole
 * problem is therefore a search over partitions of the group's cut set.
 *
 * Search strategy (per material + cross-section group):
 *   - exact, when the group has ≤12 cuts and ≤4 stock options: depth-first
 *     over "which open piece does the next cut join (or start a new one)",
 *     cuts taken in descending length order. The cheapest-covering price of
 *     a piece is monotone non-decreasing in its used length, so the running
 *     partial cost never decreases — pruning on `cost ≥ best` is sound.
 *     Identical open-piece states (same used length) are branched only once.
 *     The search is seeded with the greedy incumbent below and capped by a
 *     fixed node budget so a pathological group stays bounded; the budget is
 *     far beyond anything the ≤12-cut gate can generate after pruning.
 *   - greedy, beyond those limits: first-fit-decreasing at each candidate
 *     SKU length (keeping the cheapest outcome), then an improvement pass —
 *     single-cut moves and pairwise swaps between pieces, accepting only
 *     strictly cost-reducing changes until a fixed point. Cost strictly
 *     decreases on every acceptance over a finite partition space, so the
 *     pass terminates (a generous iteration guard backstops it).
 *
 * Everything here is deterministic: cuts are ordered (length desc, partId,
 * copyIndex), SKU options are ordered (price, length, id), and output pieces
 * are ordered by their longest cut.
 */
import type { CutRequirement, PlacedCut, StockItem } from '@dm/core';

/** mm comparisons tolerate accumulated kerf float error. */
const EPS_MM = 1e-6;
/** USD comparisons: only strictly better costs count as improvements. */
const EPS_USD = 1e-9;
/** Hard cap on exact-search nodes; see the header comment. */
const EXACT_NODE_BUDGET = 250_000;

/** One purchased unit of stock with the cuts placed on it. */
export interface PackedPiece {
  stock: StockItem;
  cuts: PlacedCut[];
  wasteFraction: number;
}

export interface GroupPackResult {
  pieces: PackedPiece[];
  unplaceable: CutRequirement[];
  /** Σ required quantity priced at the group's best per-unit stock rate. */
  lowerBoundUsd: number;
}

/** Locale-independent string compare (localeCompare is not deterministic across environments). */
export function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Deterministic packing order: longest first ("height" for sheets), then widest, then ids. */
export function byCutOrder(a: CutRequirement, b: CutRequirement): number {
  return (
    b.finalLength - a.finalLength ||
    (b.finalWidth ?? 0) - (a.finalWidth ?? 0) ||
    cmpStr(a.partId, b.partId) ||
    a.copyIndex - b.copyIndex
  );
}

interface SkuOption {
  item: StockItem;
  len: number;
  price: number;
}

/**
 * Pack one material + cross-section group of linear cuts onto the candidate
 * stock, minimizing total purchase cost. Candidates must already be
 * section/material-matched (see source.ts); items without a usable length
 * are ignored.
 */
export function packLinearGroup(
  cuts: CutRequirement[],
  candidates: StockItem[],
  kerfMm: number,
): GroupPackResult {
  const sorted = cuts.slice().sort(byCutOrder);
  const options: SkuOption[] = candidates
    .filter((s) => typeof s.lengthMm === 'number' && s.lengthMm > 0)
    .map((s) => ({ item: s, len: s.lengthMm as number, price: s.priceUsd }))
    .sort((a, b) => a.price - b.price || a.len - b.len || cmpStr(a.item.id, b.item.id));

  if (options.length === 0) {
    return { pieces: [], unplaceable: sorted, lowerBoundUsd: 0 };
  }

  const maxLen = options.reduce((m, o) => Math.max(m, o.len), 0);
  const placeable: CutRequirement[] = [];
  const unplaceable: CutRequirement[] = [];
  for (const c of sorted) {
    (c.finalLength <= maxLen + EPS_MM ? placeable : unplaceable).push(c);
  }
  const lengths = placeable.map((c) => c.finalLength);

  // Cheapest SKU able to carry a piece of `used` length. Options are sorted
  // (price, length, id), so the first fit is the deterministic cheapest pick.
  const skuFor = (used: number): SkuOption => {
    for (const o of options) {
      if (o.len + EPS_MM >= used) return o;
    }
    // Unreachable: every piece's used length is kept ≤ maxLen by construction.
    throw new Error('packLinearGroup: no stock long enough — packer invariant broken');
  };
  const priceFor = (used: number): number => skuFor(used).price;

  let partition: number[][] = [];
  if (lengths.length > 0) {
    const greedy = improvePartition(
      greedyPartition(lengths, options, kerfMm, priceFor),
      lengths,
      kerfMm,
      maxLen,
      priceFor,
    );
    partition =
      lengths.length <= 12 && options.length <= 4
        ? exactPartition(lengths, kerfMm, maxLen, priceFor, greedy, costOf(greedy, lengths, kerfMm, priceFor))
        : greedy;
  }

  // Deterministic output order: pieces sorted by their longest (= first) cut.
  partition.sort((a, b) => a[0]! - b[0]!);

  const pieces: PackedPiece[] = partition.map((block) => {
    const used = usedOf(block, lengths, kerfMm);
    const sku = skuFor(used);
    let x = 0;
    const placed: PlacedCut[] = block.map((idx) => {
      const req = placeable[idx]!;
      const pc: PlacedCut = { requirement: req, x };
      x += req.finalLength + kerfMm;
      return pc;
    });
    // waste = stock − cuts − kerfs; clamp the float dust so waste ≥ 0 holds.
    const waste = Math.max(0, sku.len - used);
    return { stock: sku.item, cuts: placed, wasteFraction: waste / sku.len };
  });

  // Lower bound: required length priced at the best $/mm rate in the group.
  // Valid because every purchased stick costs ≥ bestRate × its length ≥
  // bestRate × its used length; unplaceable cuts are excluded.
  const bestRate = options.reduce((m, o) => Math.min(m, o.price / o.len), Infinity);
  const totalRequired = lengths.reduce((s, l) => s + l, 0);
  const lowerBoundUsd = Number.isFinite(bestRate) ? bestRate * totalRequired : 0;

  return { pieces, unplaceable, lowerBoundUsd };
}

/** Used length of a block of cut indices: Σ lengths + kerf between adjacent cuts. */
function usedOf(block: number[], lengths: number[], kerf: number): number {
  let sum = 0;
  for (const i of block) sum += lengths[i]!;
  return sum + kerf * (block.length - 1);
}

function costOf(
  partition: number[][],
  lengths: number[],
  kerf: number,
  priceFor: (used: number) => number,
): number {
  let c = 0;
  for (const b of partition) {
    if (b.length > 0) c += priceFor(usedOf(b, lengths, kerf));
  }
  return c;
}

/**
 * First-fit-decreasing at a fixed capacity. Lengths must be sorted
 * descending; returns undefined when some cut exceeds the capacity.
 */
function ffdAtCapacity(lengths: number[], cap: number, kerf: number): number[][] | undefined {
  const pieces: Array<{ used: number; cuts: number[] }> = [];
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    const target = pieces.find((p) => p.used + kerf + len <= cap + EPS_MM);
    if (target) {
      target.used += kerf + len;
      target.cuts.push(i);
    } else {
      if (len > cap + EPS_MM) return undefined;
      pieces.push({ used: len, cuts: [i] });
    }
  }
  return pieces.map((p) => p.cuts);
}

/**
 * FFD at every candidate SKU length, keeping the cheapest result after each
 * piece is re-bought as its cheapest covering SKU.
 */
function greedyPartition(
  lengths: number[],
  options: SkuOption[],
  kerf: number,
  priceFor: (used: number) => number,
): number[][] {
  let best: number[][] | undefined;
  let bestCost = Infinity;
  const caps = [...new Set(options.map((o) => o.len))].sort((a, b) => a - b);
  for (const cap of caps) {
    const part = ffdAtCapacity(lengths, cap, kerf);
    if (!part) continue;
    const cost = costOf(part, lengths, kerf, priceFor);
    if (cost < bestCost - EPS_USD) {
      best = part;
      bestCost = cost;
    }
  }
  // The max capacity always succeeds: callers pre-filter cuts to ≤ maxLen.
  return best!;
}

/** Insert a cut index keeping the block's ascending-index (= descending length) order. */
function insertSorted(block: number[], cut: number): number[] {
  const out = block.slice();
  let k = 0;
  while (k < out.length && out[k]! < cut) k++;
  out.splice(k, 0, cut);
  return out;
}

/**
 * Improvement pass: single-cut moves between pieces, then pairwise swaps,
 * restarting after each strictly cost-reducing acceptance.
 */
function improvePartition(
  partition: number[][],
  lengths: number[],
  kerf: number,
  maxLen: number,
  priceFor: (used: number) => number,
): number[][] {
  let pieces = partition.filter((b) => b.length > 0).map((b) => b.slice());
  const used = (b: number[]): number => usedOf(b, lengths, kerf);
  const price = (b: number[]): number => (b.length === 0 ? 0 : priceFor(used(b)));

  let improved = true;
  let guard = 0;
  while (improved && guard++ < 200) {
    improved = false;

    // Move pass: relocate one cut when that strictly reduces total cost
    // (possibly freeing its old piece entirely).
    moves: for (let i = 0; i < pieces.length; i++) {
      const from = pieces[i]!;
      for (const cut of from) {
        for (let j = 0; j < pieces.length; j++) {
          if (j === i) continue;
          const to = pieces[j]!;
          const newTo = insertSorted(to, cut);
          if (used(newTo) > maxLen + EPS_MM) continue;
          const newFrom = from.filter((x) => x !== cut);
          const delta = price(newFrom) + price(newTo) - price(from) - price(to);
          if (delta < -EPS_USD) {
            pieces[i] = newFrom;
            pieces[j] = newTo;
            improved = true;
            break moves;
          }
        }
      }
    }

    if (!improved) {
      // Swap pass: exchange one cut from each of two pieces.
      swaps: for (let i = 0; i < pieces.length; i++) {
        for (let j = i + 1; j < pieces.length; j++) {
          const a = pieces[i]!;
          const b = pieces[j]!;
          for (const ca of a) {
            for (const cb of b) {
              if (lengths[ca] === lengths[cb]) continue; // no-op swap
              const na = insertSorted(a.filter((x) => x !== ca), cb);
              const nb = insertSorted(b.filter((x) => x !== cb), ca);
              if (used(na) > maxLen + EPS_MM || used(nb) > maxLen + EPS_MM) continue;
              const delta = price(na) + price(nb) - price(a) - price(b);
              if (delta < -EPS_USD) {
                pieces[i] = na;
                pieces[j] = nb;
                improved = true;
                break swaps;
              }
            }
          }
        }
      }
    }

    pieces = pieces.filter((b) => b.length > 0);
  }
  return pieces;
}

/**
 * Exact branch-and-bound over partitions (see header). `incumbent` seeds the
 * upper bound, and is returned unchanged when nothing strictly cheaper
 * exists — which also keeps the result deterministic among cost ties.
 */
function exactPartition(
  lengths: number[],
  kerf: number,
  maxLen: number,
  priceFor: (used: number) => number,
  incumbent: number[][],
  incumbentCost: number,
): number[][] {
  let best = incumbent.map((b) => b.slice());
  let bestCost = incumbentCost;
  const open: Array<{ used: number; cuts: number[] }> = [];
  let nodes = 0;

  const rec = (i: number, cost: number): void => {
    if (nodes++ > EXACT_NODE_BUDGET) return;
    if (cost >= bestCost - EPS_USD) return; // partial cost is monotone — sound prune
    if (i === lengths.length) {
      bestCost = cost;
      best = open.map((p) => p.cuts.slice());
      return;
    }
    const len = lengths[i]!;
    const tried = new Set<number>();
    for (const p of open) {
      if (tried.has(p.used)) continue; // identical open pieces are symmetric
      tried.add(p.used);
      const nu = p.used + kerf + len;
      if (nu > maxLen + EPS_MM) continue;
      const delta = priceFor(nu) - priceFor(p.used);
      p.cuts.push(i);
      const prev = p.used;
      p.used = nu;
      rec(i + 1, cost + delta);
      p.used = prev;
      p.cuts.pop();
    }
    // ... or start a new piece with this cut.
    open.push({ used: len, cuts: [i] });
    rec(i + 1, cost + priceFor(len));
    open.pop();
  };

  rec(0, 0);
  return best;
}
