import type { RetailerId, StockItem } from '@dm/core';

/**
 * Sheet goods (plywood, MDF, melamine) and acrylic sheet.
 *
 * ALL PRICES ARE INDICATIVE — synthetic seed data typical of late-2025 US
 * retail pricing, for planning only. User-editable, never live quotes.
 *
 * Thicknesses are ACTUAL, not nominal — this is where nominal vs actual
 * bites hardest and the optimizer depends on it:
 *   "3/4 in" plywood  = 23/32 in = 18.3 mm
 *   "1/2 in" plywood  = 15/32 in = 11.9 mm
 *   "1/4 in" plywood  = 5.2 mm  (big-box sande/birch underlayment panels)
 *   Baltic birch      = true metric 12 / 18 mm, sold as 5 x 5 ft (1525 mm sq)
 *   MDF "1/2 in"      = 12.7 mm; MDF "3/4 in" = 19.0 mm (MDF runs full size)
 *   Melamine "5/8 in" = 15.9 mm; "3/4 in" = 19.0 mm
 *   Acrylic "1/8 in"  = 0.118 in = 3.0 mm; "1/4 in" = 0.220 in = 5.6 mm
 * Sheet sizes use the metric callout: 4 x 8 ft = 1220 x 2440 mm.
 *
 * Note: the 4 x 8 ft birch plywood items use the 'baltic-birch-ply' species
 * id — the closest entry in the core material taxonomy for cabinet-grade
 * birch plywood; the true 5 x 5 ft Baltic sheets share it.
 */

function sheet(
  id: string,
  name: string,
  species: 'sande-ply' | 'baltic-birch-ply' | 'mdf' | 'melamine' | 'acrylic-clear',
  thicknessMm: number,
  widthMm: number,
  lengthMm: number,
  priceUsd: number,
  availability: RetailerId[],
  searchQuery: string,
): StockItem {
  return {
    id,
    name,
    form: 'sheet',
    material: { class: species === 'acrylic-clear' ? 'acrylic' : 'sheet-good', species },
    lengthMm,
    widthMm,
    thicknessMm,
    priceUsd,
    availability,
    searchQuery,
  };
}

const BIG_BOX: RetailerId[] = ['home-depot', 'lowes'];
const BALTIC: RetailerId[] = ['lumber-yard', 'amazon'];
const ACRYLIC: RetailerId[] = ['home-depot', 'lowes', 'amazon'];

export const SHEET_GOODS: StockItem[] = [
  sheet('sande-ply-5mm-4x8', 'Sande plywood 1/4 in nominal (5.2 mm) 4 x 8 ft', 'sande-ply', 5.2, 1220, 2440, 33.95, BIG_BOX, '1/4 in sande plywood 4 ft x 8 ft'),
  sheet('sande-ply-12mm-4x8', 'Sande plywood 1/2 in nominal (11.9 mm) 4 x 8 ft', 'sande-ply', 11.9, 1220, 2440, 45.98, BIG_BOX, '1/2 in sande plywood 4 ft x 8 ft'),
  sheet('sande-ply-18mm-4x8', 'Sande plywood 3/4 in nominal (18.3 mm) 4 x 8 ft', 'sande-ply', 18.3, 1220, 2440, 56.98, BIG_BOX, '3/4 in sande plywood 4 ft x 8 ft'),

  sheet('birch-ply-5mm-4x8', 'Birch plywood 1/4 in nominal (5.2 mm) 4 x 8 ft', 'baltic-birch-ply', 5.2, 1220, 2440, 43.97, BIG_BOX, '1/4 in birch plywood 4 ft x 8 ft'),
  sheet('birch-ply-12mm-4x8', 'Birch plywood 1/2 in nominal (11.9 mm) 4 x 8 ft', 'baltic-birch-ply', 11.9, 1220, 2440, 61.97, BIG_BOX, '1/2 in birch plywood 4 ft x 8 ft'),
  sheet('birch-ply-18mm-4x8', 'Birch plywood 3/4 in nominal (18.3 mm) 4 x 8 ft', 'baltic-birch-ply', 18.3, 1220, 2440, 73.95, BIG_BOX, '3/4 in birch plywood 4 ft x 8 ft'),

  sheet('baltic-birch-12mm-5x5', 'Baltic birch plywood 12 mm, 5 x 5 ft', 'baltic-birch-ply', 12, 1525, 1525, 57.5, BALTIC, '1/2 in baltic birch plywood 5 ft x 5 ft'),
  sheet('baltic-birch-18mm-5x5', 'Baltic birch plywood 18 mm, 5 x 5 ft', 'baltic-birch-ply', 18, 1525, 1525, 78.5, BALTIC, '3/4 in baltic birch plywood 5 ft x 5 ft'),

  sheet('mdf-12mm-4x8', 'MDF 1/2 in (12.7 mm) 4 x 8 ft', 'mdf', 12.7, 1220, 2440, 32.98, BIG_BOX, '1/2 in MDF panel 4 ft x 8 ft'),
  sheet('mdf-19mm-4x8', 'MDF 3/4 in (19 mm) 4 x 8 ft', 'mdf', 19, 1220, 2440, 42.97, BIG_BOX, '3/4 in MDF panel 4 ft x 8 ft'),

  sheet('melamine-16mm-4x8', 'White melamine panel 5/8 in (15.9 mm) 4 x 8 ft', 'melamine', 15.9, 1220, 2440, 46.98, BIG_BOX, '5/8 in white melamine panel 4 ft x 8 ft'),
  sheet('melamine-19mm-4x8', 'White melamine panel 3/4 in (19 mm) 4 x 8 ft', 'melamine', 19, 1220, 2440, 53.98, BIG_BOX, '3/4 in white melamine panel 4 ft x 8 ft'),

  sheet('acrylic-eighth-18x24', 'Clear acrylic sheet 1/8 in nominal (3.0 mm) 18 x 24 in', 'acrylic-clear', 3.0, 457, 610, 23.98, ACRYLIC, '1/8 in clear acrylic sheet 18 x 24'),
  sheet('acrylic-eighth-24x48', 'Clear acrylic sheet 1/8 in nominal (3.0 mm) 24 x 48 in', 'acrylic-clear', 3.0, 610, 1220, 51.97, ACRYLIC, '1/8 in clear acrylic sheet 24 x 48'),
  sheet('acrylic-quarter-24x48', 'Clear acrylic sheet 1/4 in nominal (5.6 mm) 24 x 48 in', 'acrylic-clear', 5.6, 610, 1220, 97.97, ACRYLIC, '1/4 in clear acrylic sheet 24 x 48'),
];
