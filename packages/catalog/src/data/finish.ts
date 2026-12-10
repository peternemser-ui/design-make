import type { RetailerId, StockItem } from '@dm/core';

/**
 * Finishes: the consumables that close out a build, plus powder coating as a
 * fabrication-shop service (it needs an oven, not a brush — so it routes to
 * the fab shop like any other outsourced process).
 *
 * ALL PRICES ARE INDICATIVE — synthetic seed data typical of late-2025 US
 * retail pricing, for planning only. User-editable, never live quotes.
 *
 * Ids line up with core's FinishId values where one exists (danish-oil,
 * polyurethane → wipe-on poly, paint, stone-sealer, wax, clear-coat,
 * powder-coat) so the exporters can map part.finish → a purchasable item.
 */

function fin(
  id: string,
  name: string,
  priceUsd: number,
  availability: RetailerId[],
  searchQuery: string,
): StockItem {
  return { id, name, form: 'finish', priceUsd, availability, searchQuery };
}

export const FINISH_STOCK: StockItem[] = [
  fin('danish-oil-qt', 'Danish oil, quart', 16.48, ['home-depot', 'ace', 'amazon'], 'danish oil quart'),
  fin('wipe-on-poly-qt', 'Wipe-on polyurethane, clear satin, quart', 18.97, ['home-depot', 'lowes', 'ace', 'amazon'], 'wipe on polyurethane quart satin'),
  fin('paint-interior-qt', 'Interior acrylic paint, quart (tint to order)', 21.48, ['home-depot', 'lowes', 'ace'], 'interior paint quart'),
  fin('stone-sealer-qt', 'Penetrating stone sealer, quart', 24.97, ['home-depot', 'lowes', 'amazon'], 'stone countertop sealer quart'),
  fin('paste-wax-16oz', 'Furniture paste wax, 16 oz', 13.48, ['home-depot', 'ace', 'amazon'], 'paste wax 16 oz furniture'),
  fin('clear-coat-spray', 'Clear gloss enamel spray for metal, 12 oz', 8.98, ['home-depot', 'lowes', 'ace'], 'clear enamel spray paint metal'),
  fin('powder-coat-service', 'Powder coating service (per small furniture frame, one color)', 85.0, ['fab-shop'], 'powder coating service furniture frame'),
];
