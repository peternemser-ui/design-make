/**
 * Shared synthetic fixtures for the @dm/optimize tests.
 *
 * Every stock item built here is test-local seed data injected through
 * opts.catalog (or the cutRequirements catalog parameter) — the tests never
 * depend on the real @dm/catalog contents, only on its types, so catalog
 * data edits cannot break the optimizer's guarantees.
 */
import type { CutRequirement, MaterialRef, StockItem } from '@dm/core';

export const PINE: MaterialRef = { class: 'solid-wood', species: 'pine-select' };
export const PLY: MaterialRef = { class: 'sheet-good', species: 'baltic-birch-ply' };
export const MARBLE: MaterialRef = { class: 'stone', species: 'marble' };

/** Linear pine stock, 89×19 section unless overridden. */
export function stick(
  id: string,
  lengthMm: number,
  priceUsd: number,
  over: Partial<StockItem> = {},
): StockItem {
  return {
    id,
    name: `test stick ${id}`,
    form: 'linear',
    material: PINE,
    lengthMm,
    sectionA: 89,
    sectionB: 19,
    priceUsd,
    availability: ['home-depot'],
    searchQuery: `pine board ${id}`,
    ...over,
  };
}

/** Sheet stock, 18 mm baltic birch unless overridden. */
export function sheet(
  id: string,
  lengthMm: number,
  widthMm: number,
  priceUsd: number,
  over: Partial<StockItem> = {},
): StockItem {
  return {
    id,
    name: `test sheet ${id}`,
    form: 'sheet',
    material: PLY,
    lengthMm,
    widthMm,
    thicknessMm: 18,
    priceUsd,
    availability: ['home-depot'],
    searchQuery: `plywood ${id}`,
    ...over,
  };
}

/** Slab stock, 30 mm marble unless overridden. */
export function slab(
  id: string,
  lengthMm: number,
  widthMm: number,
  priceUsd: number,
  over: Partial<StockItem> = {},
): StockItem {
  return {
    id,
    name: `test slab ${id}`,
    form: 'slab',
    material: MARBLE,
    lengthMm,
    widthMm,
    thicknessMm: 30,
    priceUsd,
    availability: ['stone-yard'],
    searchQuery: `marble slab ${id}`,
    ...over,
  };
}

/** Linear pine cut requirement matching stick()'s 89×19 section. */
export function lin(
  partId: string,
  finalLength: number,
  over: Partial<CutRequirement> = {},
): CutRequirement {
  return {
    partId,
    copyIndex: 0,
    material: PINE,
    form: 'linear',
    finalLength,
    thickness: 19,
    sectionA: 89,
    sectionB: 19,
    grainAlongLength: true,
    ...over,
  };
}

/** Sheet cut requirement matching sheet()'s material/thickness. */
export function sheetCut(
  partId: string,
  finalLength: number,
  finalWidth: number,
  over: Partial<CutRequirement> = {},
): CutRequirement {
  return {
    partId,
    copyIndex: 0,
    material: PLY,
    form: 'sheet',
    finalLength,
    finalWidth,
    thickness: 18,
    ...over,
  };
}

/** Slab cut requirement matching slab()'s material/thickness. */
export function slabCut(
  partId: string,
  finalLength: number,
  finalWidth: number,
  over: Partial<CutRequirement> = {},
): CutRequirement {
  return {
    partId,
    copyIndex: 0,
    material: MARBLE,
    form: 'slab',
    finalLength,
    finalWidth,
    thickness: 30,
    ...over,
  };
}

/**
 * Deterministic LCG in [0, 1) — library code AND tests must avoid
 * Math.random, so randomized sweeps use this with a fixed seed.
 */
export function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
