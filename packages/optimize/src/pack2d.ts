/**
 * 2D sheet nesting (guillotine shelf) and slab placement.
 *
 * Sheet coordinate system: x runs along the stock sheet's length (which is
 * also the grain direction of a sheet good), y across its width. A placed
 * cut occupies
 *
 *     x .. x + (rotated ? finalWidth : finalLength)   along the length, and
 *     y .. y + (rotated ? finalLength : finalWidth)   across the width.
 *
 * Shelf algorithm: cuts are sorted by height (finalLength) descending and
 * placed into full-width rows ("shelves"). Rows stack along x, kerf-spaced;
 * within a row, cuts sit side by side along y, kerf-spaced. The kerf is
 * only ever BETWEEN cuts/rows — never after the last one — so row and sheet
 * fit checks compare `nextFree + size` against the stock dimension, where
 * nextFree already includes the kerf that separates it from the previous
 * placement. First-fit: existing rows of each open sheet in order, then a
 * new row in that sheet, then the next open sheet, then a new sheet (the
 * cheapest SKU that can hold the cut at all). A final shrink pass re-buys
 * each sheet as the cheapest SKU that still contains every placement.
 *
 * Rotation (90° in the sheet plane) is considered only when the cut's
 * grainAlongLength is falsy AND opts.allowRotation is 'auto'. The unrotated
 * orientation is preferred where both fit; for a fresh row/sheet the
 * orientation with the smaller height wins (shorter shelves waste less).
 *
 * Slabs: stone is bought one slab per cut — the cheapest catalog slab that
 * contains the cut in either orientation (90° allowed under the same rule;
 * slab requirements normally carry no grain, so rotation is available).
 */
import type { CutRequirement, PlacedCut, StockItem } from '@dm/core';
import { byCutOrder, cmpStr, type GroupPackResult, type PackedPiece } from './pack1d.js';

const EPS_MM = 1e-6;
const EPS_USD = 1e-9;

interface Orientation {
  /** Extent along the sheet length (x). */
  h: number;
  /** Extent across the sheet width (y). */
  w: number;
  rotated: boolean;
}

function orientationsOf(cut: CutRequirement, w: number, allowRotation: 'auto' | 'never'): Orientation[] {
  const l = cut.finalLength;
  const out: Orientation[] = [{ h: l, w, rotated: false }];
  if (allowRotation === 'auto' && !cut.grainAlongLength && l !== w) {
    out.push({ h: w, w: l, rotated: true });
  }
  return out;
}

/** Of the orientations that fit, the one with the smallest height (ties → unrotated, which comes first). */
function bestNewRowOrientation(opts: Orientation[], L: number, W: number, atX: number): Orientation | undefined {
  let best: Orientation | undefined;
  for (const o of opts) {
    if (atX + o.h <= L + EPS_MM && o.w <= W + EPS_MM) {
      if (!best || o.h < best.h - EPS_MM) best = o;
    }
  }
  return best;
}

interface Row {
  x: number;
  height: number;
  /** Next free y — already includes the kerf after the previous cut. */
  nextY: number;
  cuts: PlacedCut[];
}

interface OpenSheet {
  stock: StockItem;
  rows: Row[];
  /** Next free x for a new row — already includes the kerf after the last row. */
  nextX: number;
}

/**
 * Pack one material + thickness group of sheet cuts onto candidate sheet
 * stock (already material/thickness-matched by source.ts).
 */
export function packSheetGroup(
  cuts: CutRequirement[],
  candidates: StockItem[],
  kerfMm: number,
  allowRotation: 'auto' | 'never',
): GroupPackResult {
  const sheets = candidates
    .filter(
      (s) =>
        typeof s.lengthMm === 'number' && s.lengthMm > 0 && typeof s.widthMm === 'number' && s.widthMm > 0,
    )
    .sort(
      (a, b) =>
        a.priceUsd - b.priceUsd ||
        a.lengthMm! * a.widthMm! - b.lengthMm! * b.widthMm! ||
        cmpStr(a.id, b.id),
    );

  const sorted = cuts.slice().sort(byCutOrder);
  const open: OpenSheet[] = [];
  const unplaceable: CutRequirement[] = [];

  for (const cut of sorted) {
    const w = cut.finalWidth;
    if (sheets.length === 0 || w === undefined || !(w > 0)) {
      unplaceable.push(cut);
      continue;
    }
    const orientations = orientationsOf(cut, w, allowRotation);
    let placed = false;

    sheetLoop: for (const sh of open) {
      const L = sh.stock.lengthMm!;
      const W = sh.stock.widthMm!;
      // Existing rows first (first fit; unrotated orientation preferred).
      for (const row of sh.rows) {
        for (const o of orientations) {
          if (o.h <= row.height + EPS_MM && row.nextY + o.w <= W + EPS_MM) {
            const pc: PlacedCut = { requirement: cut, x: row.x, y: row.nextY };
            if (o.rotated) pc.rotated = true;
            row.cuts.push(pc);
            row.nextY += o.w + kerfMm;
            placed = true;
            break sheetLoop;
          }
        }
      }
      // Then a fresh row in this sheet.
      const o = bestNewRowOrientation(orientations, L, W, sh.nextX);
      if (o) {
        const pc: PlacedCut = { requirement: cut, x: sh.nextX, y: 0 };
        if (o.rotated) pc.rotated = true;
        sh.rows.push({ x: sh.nextX, height: o.h, nextY: o.w + kerfMm, cuts: [pc] });
        sh.nextX += o.h + kerfMm;
        placed = true;
        break sheetLoop;
      }
    }

    if (!placed) {
      // Open the cheapest sheet SKU that can hold the cut at all.
      for (const cand of sheets) {
        const o = bestNewRowOrientation(orientations, cand.lengthMm!, cand.widthMm!, 0);
        if (!o) continue;
        const pc: PlacedCut = { requirement: cut, x: 0, y: 0 };
        if (o.rotated) pc.rotated = true;
        open.push({
          stock: cand,
          rows: [{ x: 0, height: o.h, nextY: o.w + kerfMm, cuts: [pc] }],
          nextX: o.h + kerfMm,
        });
        placed = true;
        break;
      }
      if (!placed) unplaceable.push(cut);
    }
  }

  // Shrink pass: re-buy each sheet as the cheapest SKU that still contains
  // every placement. Extents exclude any trailing kerf (kerf sits only
  // between cuts), so a snug smaller sheet is legal.
  const pieces: PackedPiece[] = open.map((sh) => {
    const all = sh.rows.flatMap((r) => r.cuts);
    let maxX = 0;
    let maxY = 0;
    let cutArea = 0;
    for (const pc of all) {
      const req = pc.requirement;
      const alongX = pc.rotated ? req.finalWidth! : req.finalLength;
      const alongY = pc.rotated ? req.finalLength : req.finalWidth!;
      maxX = Math.max(maxX, pc.x + alongX);
      maxY = Math.max(maxY, (pc.y ?? 0) + alongY);
      cutArea += req.finalLength * req.finalWidth!;
    }
    let stock = sh.stock;
    for (const cand of sheets) {
      // sheets are price-sorted: the first container found is the cheapest.
      if (
        cand.lengthMm! + EPS_MM >= maxX &&
        cand.widthMm! + EPS_MM >= maxY &&
        cand.priceUsd < stock.priceUsd - EPS_USD
      ) {
        stock = cand;
        break;
      }
    }
    const area = stock.lengthMm! * stock.widthMm!;
    return { stock, cuts: all, wasteFraction: Math.max(0, 1 - cutArea / area) };
  });

  // Lower bound: required area priced at the best $/mm² sheet rate.
  let lowerBoundUsd = 0;
  if (sheets.length > 0 && pieces.length > 0) {
    const bestRate = sheets.reduce(
      (m, s) => Math.min(m, s.priceUsd / (s.lengthMm! * s.widthMm!)),
      Infinity,
    );
    const placedArea = pieces.reduce(
      (s, p) => s + p.cuts.reduce((a, pc) => a + pc.requirement.finalLength * pc.requirement.finalWidth!, 0),
      0,
    );
    lowerBoundUsd = bestRate * placedArea;
  }

  return { pieces, unplaceable, lowerBoundUsd };
}

/**
 * Place one material + thickness group of slab cuts: the cheapest containing
 * slab per cut, one purchased slab per piece.
 */
export function placeSlabCuts(
  cuts: CutRequirement[],
  candidates: StockItem[],
  allowRotation: 'auto' | 'never',
): GroupPackResult {
  const slabs = candidates
    .filter(
      (s) =>
        typeof s.lengthMm === 'number' && s.lengthMm > 0 && typeof s.widthMm === 'number' && s.widthMm > 0,
    )
    .sort(
      (a, b) =>
        a.priceUsd - b.priceUsd ||
        a.lengthMm! * a.widthMm! - b.lengthMm! * b.widthMm! ||
        cmpStr(a.id, b.id),
    );

  const sorted = cuts.slice().sort(byCutOrder);
  const pieces: PackedPiece[] = [];
  const unplaceable: CutRequirement[] = [];
  let placedArea = 0;

  for (const cut of sorted) {
    const w = cut.finalWidth;
    if (w === undefined || !(w > 0)) {
      unplaceable.push(cut);
      continue;
    }
    const l = cut.finalLength;
    const rotatable = allowRotation === 'auto' && !cut.grainAlongLength;
    let done = false;
    for (const slab of slabs) {
      // slabs are price-sorted: the first containing slab is the cheapest.
      const L = slab.lengthMm!;
      const W = slab.widthMm!;
      let pc: PlacedCut | undefined;
      if (l <= L + EPS_MM && w <= W + EPS_MM) {
        pc = { requirement: cut, x: 0, y: 0 };
      } else if (rotatable && w <= L + EPS_MM && l <= W + EPS_MM) {
        pc = { requirement: cut, x: 0, y: 0, rotated: true };
      }
      if (pc) {
        pieces.push({
          stock: slab,
          cuts: [pc],
          wasteFraction: Math.max(0, 1 - (l * w) / (L * W)),
        });
        placedArea += l * w;
        done = true;
        break;
      }
    }
    if (!done) unplaceable.push(cut);
  }

  const bestRate = slabs.reduce(
    (m, s) => Math.min(m, s.priceUsd / (s.lengthMm! * s.widthMm!)),
    Infinity,
  );
  const lowerBoundUsd = Number.isFinite(bestRate) ? bestRate * placedArea : 0;

  return { pieces, unplaceable, lowerBoundUsd };
}
