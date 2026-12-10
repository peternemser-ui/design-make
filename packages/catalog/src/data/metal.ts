import type { RetailerId, StockItem } from '@dm/core';

/**
 * Metal stock: steel and aluminum rod, square tube, angle, flat bar and
 * round tube, in the 36 in sticks big-box stores rack and the 6 ft sticks a
 * metal supplier sells.
 *
 * ALL PRICES ARE INDICATIVE — synthetic seed data typical of late-2025 US
 * retail / metal-supplier pricing, for planning only. User-editable, never
 * live quotes.
 *
 * Dimensions are actual, in mm: 36 in = 914 mm, 72 in = 1829 mm,
 * 1 in = 25.4 mm, 1-1/2 in = 38.1 mm, 1/8 in = 3.2 mm, 0.065 in = 1.65 mm.
 *
 * Cross-section conventions (mirrors core's CutRequirement notes; shared
 * with data/lumber.ts — see find.ts):
 *   round rod                       sectionA = sectionB = thicknessMm = diameter
 *   square tube / angle (profiles)  sectionA = a, sectionB = b (outside legs),
 *                                   thicknessMm = wall / leg thickness
 *   flat bar                        sectionA = width, sectionB = thicknessMm = thickness
 *   round tube (TubeSolid)          sectionA = outer diameter, sectionB =
 *                                   thicknessMm = wall ("tube OD/wall" per core)
 */

function metal(
  id: string,
  name: string,
  species: 'mild-steel' | 'aluminum-6061',
  lengthMm: number,
  sectionA: number,
  sectionB: number,
  thicknessMm: number,
  priceUsd: number,
  availability: RetailerId[],
  searchQuery: string,
): StockItem {
  return {
    id,
    name,
    form: 'linear',
    material: { class: species === 'mild-steel' ? 'metal-steel' : 'metal-aluminum', species },
    lengthMm,
    sectionA,
    sectionB,
    thicknessMm,
    priceUsd,
    availability,
    searchQuery,
  };
}

/** Big-box racks stock 36 in sticks; the metal supplier sells 6 ft sticks. */
const BIG_BOX_36: RetailerId[] = ['home-depot', 'lowes', 'ace', 'metal-supplier'];
const STEEL_72: RetailerId[] = ['metal-supplier'];
const ALUM_72: RetailerId[] = ['home-depot', 'lowes', 'metal-supplier'];

export const METAL_STOCK: StockItem[] = [
  // ---- Mild steel ----
  metal('rod-steel-6mm-36', 'Steel round rod 1/4 in x 36 in (6.35 mm)', 'mild-steel', 914, 6.35, 6.35, 6.35, 7.48, BIG_BOX_36, '1/4 in x 36 in plain steel round rod'),
  metal('rod-steel-10mm-36', 'Steel round rod 3/8 in x 36 in (9.5 mm)', 'mild-steel', 914, 9.5, 9.5, 9.5, 10.52, BIG_BOX_36, '3/8 in x 36 in plain steel round rod'),
  metal('rod-steel-13mm-36', 'Steel round rod 1/2 in x 36 in (12.7 mm)', 'mild-steel', 914, 12.7, 12.7, 12.7, 14.78, BIG_BOX_36, '1/2 in x 36 in plain steel round rod'),
  metal('rod-steel-6mm-72', 'Steel round rod 1/4 in x 72 in (6.35 mm)', 'mild-steel', 1829, 6.35, 6.35, 6.35, 10.9, STEEL_72, '1/4 in x 6 ft steel round rod'),
  metal('rod-steel-13mm-72', 'Steel round rod 1/2 in x 72 in (12.7 mm)', 'mild-steel', 1829, 12.7, 12.7, 12.7, 21.4, STEEL_72, '1/2 in x 6 ft steel round rod'),

  metal('sqtube-steel-1in-36', 'Steel square tube 1 in x 0.065 in wall x 36 in (25.4 mm)', 'mild-steel', 914, 25.4, 25.4, 1.65, 19.62, BIG_BOX_36, '1 in x 1 in x 0.065 in x 36 in steel square tube'),
  metal('sqtube-steel-1in-72', 'Steel square tube 1 in x 0.065 in wall x 72 in (25.4 mm)', 'mild-steel', 1829, 25.4, 25.4, 1.65, 28.8, STEEL_72, '1 in steel square tube 6 ft'),
  metal('sqtube-steel-15in-36', 'Steel square tube 1-1/2 in x 0.065 in wall x 36 in (38.1 mm)', 'mild-steel', 914, 38.1, 38.1, 1.65, 26.4, BIG_BOX_36, '1-1/2 in x 1-1/2 in x 0.065 in x 36 in steel square tube'),
  metal('sqtube-steel-15in-72', 'Steel square tube 1-1/2 in x 0.065 in wall x 72 in (38.1 mm)', 'mild-steel', 1829, 38.1, 38.1, 1.65, 40.9, STEEL_72, '1-1/2 in steel square tube 6 ft'),

  metal('angle-steel-15in-36', 'Steel angle 1-1/2 in x 1/8 in x 36 in (38.1 x 3.2 mm)', 'mild-steel', 914, 38.1, 38.1, 3.2, 15.3, BIG_BOX_36, '1-1/2 in x 1/8 in x 36 in steel angle'),
  metal('angle-steel-15in-72', 'Steel angle 1-1/2 in x 1/8 in x 72 in (38.1 x 3.2 mm)', 'mild-steel', 1829, 38.1, 38.1, 3.2, 23.8, STEEL_72, '1-1/2 in x 1/8 in steel angle 6 ft'),

  metal('flatbar-steel-1in-36', 'Steel flat bar 1 in x 1/8 in x 36 in (25.4 x 3.2 mm)', 'mild-steel', 914, 25.4, 3.2, 3.2, 9.84, BIG_BOX_36, '1 in x 1/8 in x 36 in steel flat bar'),
  metal('flatbar-steel-15in-36', 'Steel flat bar 1-1/2 in x 1/8 in x 36 in (38.1 x 3.2 mm)', 'mild-steel', 914, 38.1, 3.2, 3.2, 13.42, BIG_BOX_36, '1-1/2 in x 1/8 in x 36 in steel flat bar'),
  metal('flatbar-steel-2in-72', 'Steel flat bar 2 in x 3/16 in x 72 in (50.8 x 4.8 mm)', 'mild-steel', 1829, 50.8, 4.8, 4.8, 25.9, STEEL_72, '2 in x 3/16 in steel flat bar 6 ft'),

  metal('rndtube-steel-1in-36', 'Steel round tube 1 in OD x 0.065 in wall x 36 in (25.4 mm)', 'mild-steel', 914, 25.4, 1.65, 1.65, 17.36, BIG_BOX_36, '1 in OD x 0.065 in x 36 in steel round tube'),
  metal('rndtube-steel-1in-72', 'Steel round tube 1 in OD x 0.065 in wall x 72 in (25.4 mm)', 'mild-steel', 1829, 25.4, 1.65, 1.65, 26.7, STEEL_72, '1 in OD steel round tube 6 ft'),

  // ---- Aluminum 6061 (1/16 in = 1.6 mm walls on tube) ----
  metal('rod-alum-6mm-36', 'Aluminum round rod 1/4 in x 36 in (6.35 mm)', 'aluminum-6061', 914, 6.35, 6.35, 6.35, 8.52, BIG_BOX_36, '1/4 in x 36 in aluminum round rod'),
  metal('rod-alum-13mm-36', 'Aluminum round rod 1/2 in x 36 in (12.7 mm)', 'aluminum-6061', 914, 12.7, 12.7, 12.7, 15.47, BIG_BOX_36, '1/2 in x 36 in aluminum round rod'),
  metal('rod-alum-13mm-72', 'Aluminum round rod 1/2 in x 72 in (12.7 mm)', 'aluminum-6061', 1829, 12.7, 12.7, 12.7, 23.9, ALUM_72, '1/2 in aluminum round rod 6 ft'),

  metal('sqtube-alum-1in-36', 'Aluminum square tube 1 in x 1/16 in wall x 36 in (25.4 mm)', 'aluminum-6061', 914, 25.4, 25.4, 1.6, 16.58, BIG_BOX_36, '1 in x 1 in x 1/16 in x 36 in aluminum square tube'),
  metal('sqtube-alum-1in-72', 'Aluminum square tube 1 in x 1/16 in wall x 72 in (25.4 mm)', 'aluminum-6061', 1829, 25.4, 25.4, 1.6, 25.8, ALUM_72, '1 in aluminum square tube 6 ft'),

  metal('angle-alum-15in-36', 'Aluminum angle 1-1/2 in x 1/8 in x 36 in (38.1 x 3.2 mm)', 'aluminum-6061', 914, 38.1, 38.1, 3.2, 13.94, BIG_BOX_36, '1-1/2 in x 1/8 in x 36 in aluminum angle'),
  metal('angle-alum-15in-72', 'Aluminum angle 1-1/2 in x 1/8 in x 72 in (38.1 x 3.2 mm)', 'aluminum-6061', 1829, 38.1, 38.1, 3.2, 21.9, ALUM_72, '1-1/2 in x 1/8 in aluminum angle 6 ft'),

  metal('flatbar-alum-1in-36', 'Aluminum flat bar 1 in x 1/8 in x 36 in (25.4 x 3.2 mm)', 'aluminum-6061', 914, 25.4, 3.2, 3.2, 8.92, BIG_BOX_36, '1 in x 1/8 in x 36 in aluminum flat bar'),
  metal('flatbar-alum-1in-72', 'Aluminum flat bar 1 in x 1/8 in x 72 in (25.4 x 3.2 mm)', 'aluminum-6061', 1829, 25.4, 3.2, 3.2, 15.6, ALUM_72, '1 in x 1/8 in aluminum flat bar 6 ft'),

  metal('rndtube-alum-1in-36', 'Aluminum round tube 1 in OD x 1/16 in wall x 36 in (25.4 mm)', 'aluminum-6061', 914, 25.4, 1.6, 1.6, 14.47, BIG_BOX_36, '1 in OD x 1/16 in x 36 in aluminum round tube'),
  metal('rndtube-alum-1in-72', 'Aluminum round tube 1 in OD x 1/16 in wall x 72 in (25.4 mm)', 'aluminum-6061', 1829, 25.4, 1.6, 1.6, 22.8, ALUM_72, '1 in OD aluminum round tube 6 ft'),
];
