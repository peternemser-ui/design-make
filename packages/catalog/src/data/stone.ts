import type { StockItem } from '@dm/core';

/**
 * Stone slab remnants — the offcuts stone yards and countertop fabricators
 * sell from larger jobs. Always a local/fabrication purchase (no national
 * retailer carries slab stone), and downstream the fab shop usually cuts,
 * bores and edge-profiles the piece per the RFQ drawings.
 *
 * ALL PRICES ARE INDICATIVE — synthetic seed data typical of late-2025 US
 * remnant pricing, for planning only. User-editable, never live quotes.
 *
 * Sizes in mm from the trade callouts: 12 x 24 in = 305 x 610, 24 x 48 in =
 * 610 x 1220, 26 x 96 in = 660 x 2438. Thicknesses are the industry's two
 * standards: 2 cm (3/4 in nominal) and 3 cm (1-1/4 in nominal) — here the
 * metric number IS the actual dimension.
 */

function slab(
  id: string,
  name: string,
  species: 'marble' | 'granite' | 'soapstone',
  thicknessMm: number,
  widthMm: number,
  lengthMm: number,
  priceUsd: number,
  searchQuery: string,
): StockItem {
  return {
    id,
    name,
    form: 'slab',
    material: { class: 'stone', species },
    lengthMm,
    widthMm,
    thicknessMm,
    priceUsd,
    availability: ['stone-yard', 'fab-shop'],
    searchQuery,
  };
}

export const STONE_SLABS: StockItem[] = [
  slab('marble-remnant-12x24-20mm', 'Marble remnant 12 x 24 in, 2 cm', 'marble', 20, 305, 610, 65, 'marble remnant 12 x 24 in 3/4 in'),
  slab('marble-remnant-24x48-20mm', 'Marble remnant 24 x 48 in, 2 cm', 'marble', 20, 610, 1220, 240, 'marble remnant 24 x 48 in 3/4 in'),
  slab('marble-remnant-24x48-30mm', 'Marble remnant 24 x 48 in, 3 cm', 'marble', 30, 610, 1220, 310, 'marble remnant 24 x 48 in 1-1/4 in'),
  slab('marble-remnant-26x96-20mm', 'Marble remnant 26 x 96 in, 2 cm', 'marble', 20, 660, 2438, 495, 'marble remnant 26 x 96 in 3/4 in'),

  slab('granite-remnant-12x24-20mm', 'Granite remnant 12 x 24 in, 2 cm', 'granite', 20, 305, 610, 48, 'granite remnant 12 x 24 in 3/4 in'),
  slab('granite-remnant-24x48-20mm', 'Granite remnant 24 x 48 in, 2 cm', 'granite', 20, 610, 1220, 195, 'granite remnant 24 x 48 in 3/4 in'),
  slab('granite-remnant-24x48-30mm', 'Granite remnant 24 x 48 in, 3 cm', 'granite', 30, 610, 1220, 255, 'granite remnant 24 x 48 in 1-1/4 in'),
  slab('granite-remnant-26x96-30mm', 'Granite remnant 26 x 96 in, 3 cm', 'granite', 30, 660, 2438, 430, 'granite remnant 26 x 96 in 1-1/4 in'),

  slab('soapstone-remnant-12x24-30mm', 'Soapstone remnant 12 x 24 in, 3 cm', 'soapstone', 30, 305, 610, 85, 'soapstone remnant 12 x 24 in 1-1/4 in'),
  slab('soapstone-remnant-24x48-20mm', 'Soapstone remnant 24 x 48 in, 2 cm', 'soapstone', 20, 610, 1220, 265, 'soapstone remnant 24 x 48 in 3/4 in'),
  slab('soapstone-remnant-26x96-30mm', 'Soapstone remnant 26 x 96 in, 3 cm', 'soapstone', 30, 660, 2438, 560, 'soapstone remnant 26 x 96 in 1-1/4 in'),
];
