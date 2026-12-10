import type { RetailerId, StockItem } from '@dm/core';

/**
 * Hardware: fasteners, connectors, legs, lamp parts, and the small kits a
 * home build needs. `packQty` is how many units one purchase contains —
 * the hardware BOM divides by it to compute boxes to buy.
 *
 * ALL PRICES ARE INDICATIVE — synthetic seed data typical of late-2025 US
 * retail pricing, for planning only. User-editable, never live quotes.
 *
 * Metric length tags in the ids are the actual screw lengths
 * (1-1/4 in = 32 mm, 1-5/8 in = 41 mm, 2 in = 51 mm, 2-1/2 in = 64 mm).
 */

function hw(
  id: string,
  name: string,
  form: 'hardware' | 'kit',
  packQty: number,
  priceUsd: number,
  availability: RetailerId[],
  searchQuery: string,
): StockItem {
  return { id, name, form, packQty, priceUsd, availability, searchQuery };
}

const EVERYWHERE: RetailerId[] = ['home-depot', 'lowes', 'ace', 'amazon', 'local-hardware'];
const BIG_BOX_ONLINE: RetailerId[] = ['home-depot', 'lowes', 'amazon'];

export const HARDWARE_STOCK: StockItem[] = [
  // Wood screws, #8 flat-head, boxes of 100.
  hw('wood-screws-8-32mm', '#8 x 1-1/4 in flat-head wood screws (100-pack)', 'hardware', 100, 8.97, EVERYWHERE, '#8 x 1-1/4 in wood screws 100 pack'),
  hw('wood-screws-8-41mm', '#8 x 1-5/8 in flat-head wood screws (100-pack)', 'hardware', 100, 9.48, EVERYWHERE, '#8 x 1-5/8 in wood screws 100 pack'),
  hw('wood-screws-8-51mm', '#8 x 2 in flat-head wood screws (100-pack)', 'hardware', 100, 9.97, EVERYWHERE, '#8 x 2 in wood screws 100 pack'),
  hw('wood-screws-8-64mm', '#8 x 2-1/2 in flat-head wood screws (100-pack)', 'hardware', 100, 10.86, EVERYWHERE, '#8 x 2-1/2 in wood screws 100 pack'),

  // Pocket-hole screws: coarse thread for softwood/ply, fine for hardwood.
  hw('pocket-screws-coarse-32mm', 'Pocket-hole screws 1-1/4 in coarse (100-pack)', 'hardware', 100, 9.74, BIG_BOX_ONLINE, 'pocket hole screws 1-1/4 in coarse thread 100 pack'),
  hw('pocket-screws-fine-32mm', 'Pocket-hole screws 1-1/4 in fine (100-pack)', 'hardware', 100, 9.74, BIG_BOX_ONLINE, 'pocket hole screws 1-1/4 in fine thread 100 pack'),
  hw('pocket-screws-coarse-64mm', 'Pocket-hole screws 2-1/2 in coarse (50-pack)', 'hardware', 50, 9.22, BIG_BOX_ONLINE, 'pocket hole screws 2-1/2 in coarse thread 50 pack'),

  // Knock-down and threaded connections.
  hw('cam-lock-kit-20', 'Cam lock + dowel connector kit (20 sets)', 'kit', 20, 13.49, ['amazon'], 'cam lock furniture connector kit dowel 20 sets'),
  hw('threaded-inserts-m6-25', 'M6 threaded inserts for wood (25-pack)', 'hardware', 25, 11.38, ['amazon', 'home-depot'], 'M6 threaded insert wood 25 pack'),
  hw('threaded-inserts-m8-20', 'M8 threaded inserts for wood (20-pack)', 'hardware', 20, 12.57, ['amazon', 'home-depot'], 'M8 threaded insert wood 20 pack'),
  hw('hex-bolts-m6-50mm-10', 'M6 x 50 mm hex bolts with nuts + washers (10-pack)', 'hardware', 10, 9.47, ['home-depot', 'lowes', 'ace', 'local-hardware'], 'M6 x 50mm hex bolt nut washer 10 pack'),
  hw('hex-bolts-m8-60mm-10', 'M8 x 60 mm hex bolts with nuts + washers (10-pack)', 'hardware', 10, 12.62, ['home-depot', 'lowes', 'ace', 'local-hardware'], 'M8 x 60mm hex bolt nut washer 10 pack'),
  hw('corner-brackets-4', '2 in steel corner braces (4-pack)', 'hardware', 4, 7.38, EVERYWHERE, '2 in corner brace 4 pack'),
  hw('dowel-pins-10mm-100', 'Fluted wood dowel pins 3/8 x 1-1/2 in (100-pack)', 'hardware', 100, 8.49, BIG_BOX_ONLINE, '3/8 in x 1-1/2 in fluted dowel pins 100 pack'),
  hw('wood-glue-16oz', 'PVA wood glue, 16 oz', 'hardware', 1, 7.98, EVERYWHERE, 'wood glue 16 oz'),
  hw('threaded-rod-m10-36in', 'M10-1.5 threaded rod 36 in with nuts + washers', 'hardware', 1, 6.98, ['home-depot', 'lowes', 'ace', 'local-hardware', 'metal-supplier'], 'M10 threaded rod 36 in nuts washers'),

  // Legs and lamp parts.
  hw('hairpin-legs-16in-set4', 'Hairpin legs 16 in, 3-rod (set of 4)', 'kit', 4, 45.99, ['amazon'], 'hairpin legs 16 inch set of 4'),
  hw('lamp-kit-e26', 'Lamp wiring kit: E26 socket + 8 ft cord + harp', 'kit', 1, 17.48, ['home-depot', 'lowes', 'ace', 'amazon'], 'lamp making kit E26 socket cord harp'),
  hw('lamp-pipe-ips-12in', 'Threaded lamp pipe 3/8-IPS x 12 in', 'hardware', 1, 5.48, ['home-depot', 'ace', 'amazon'], '3/8 IPS x 12 in threaded lamp pipe nipple'),
  hw('shade-ring-set', 'Lamp shade ring + washer set (fits standard harp)', 'hardware', 1, 6.49, ['amazon'], 'lamp shade ring washer set'),

  // Protection, safety, leveling.
  hw('felt-pads-16', 'Self-stick felt pads, assorted (16-pack)', 'hardware', 16, 5.47, ['ace', 'amazon', 'local-hardware'], 'felt furniture pads 16 pack'),
  hw('anti-tip-kit', 'Furniture anti-tip wall anchor strap kit (2 straps)', 'kit', 2, 8.49, ['amazon', 'home-depot'], 'furniture anti tip wall anchor kit'),
  hw('furniture-levelers-4', 'M8 adjustable leveling feet (4-pack)', 'hardware', 4, 11.29, ['amazon', 'home-depot', 'ace'], 'M8 furniture leveling feet 4 pack'),
];
