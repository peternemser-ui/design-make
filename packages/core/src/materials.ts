/**
 * Material taxonomy. A MaterialRef names what a part is made OF; purchasable
 * shapes of a material live in the stock catalog (@dm/catalog). Engineering
 * properties used by the structural checks live in @dm/structure, keyed by
 * the ids defined here, so the taxonomy stays dependency-free.
 */
export type MaterialClass =
  | 'solid-wood'
  | 'sheet-good'
  | 'metal-steel'
  | 'metal-aluminum'
  | 'stone'
  | 'acrylic'
  | 'other';

export interface MaterialRef {
  class: MaterialClass;
  /** Species / grade id from MATERIAL_SPECIES, e.g. "pine-select", "baltic-birch-ply", "mild-steel", "marble". */
  species: string;
}

export interface SpeciesInfo {
  id: string;
  class: MaterialClass;
  name: string;
  /** kg/m³ — drives weight and shipping-reality numbers. */
  densityKgM3: number;
  /** Rough cost tier 1 (cheap) .. 5 (premium) for wizard guidance; real prices come from the catalog. */
  costTier: 1 | 2 | 3 | 4 | 5;
  /** True when home-center stock commonly exists; false → likely a fabrication-shop material. */
  homeCenterCommon: boolean;
}

export const MATERIAL_SPECIES: Record<string, SpeciesInfo> = {
  'pine-stud': { id: 'pine-stud', class: 'solid-wood', name: 'Framing pine (stud grade)', densityKgM3: 460, costTier: 1, homeCenterCommon: true },
  'pine-select': { id: 'pine-select', class: 'solid-wood', name: 'Select pine', densityKgM3: 480, costTier: 2, homeCenterCommon: true },
  'red-oak': { id: 'red-oak', class: 'solid-wood', name: 'Red oak', densityKgM3: 700, costTier: 3, homeCenterCommon: true },
  'maple': { id: 'maple', class: 'solid-wood', name: 'Hard maple', densityKgM3: 705, costTier: 4, homeCenterCommon: false },
  'walnut': { id: 'walnut', class: 'solid-wood', name: 'Black walnut', densityKgM3: 610, costTier: 5, homeCenterCommon: false },
  'poplar': { id: 'poplar', class: 'solid-wood', name: 'Poplar', densityKgM3: 455, costTier: 2, homeCenterCommon: true },
  'baltic-birch-ply': { id: 'baltic-birch-ply', class: 'sheet-good', name: 'Baltic birch plywood', densityKgM3: 680, costTier: 3, homeCenterCommon: true },
  'sande-ply': { id: 'sande-ply', class: 'sheet-good', name: 'Sande plywood', densityKgM3: 560, costTier: 2, homeCenterCommon: true },
  'mdf': { id: 'mdf', class: 'sheet-good', name: 'MDF', densityKgM3: 750, costTier: 1, homeCenterCommon: true },
  'melamine': { id: 'melamine', class: 'sheet-good', name: 'Melamine-faced board', densityKgM3: 760, costTier: 2, homeCenterCommon: true },
  'mild-steel': { id: 'mild-steel', class: 'metal-steel', name: 'Mild steel', densityKgM3: 7850, costTier: 2, homeCenterCommon: true },
  'stainless-steel': { id: 'stainless-steel', class: 'metal-steel', name: 'Stainless steel', densityKgM3: 8000, costTier: 4, homeCenterCommon: false },
  'aluminum-6061': { id: 'aluminum-6061', class: 'metal-aluminum', name: 'Aluminum 6061', densityKgM3: 2700, costTier: 3, homeCenterCommon: true },
  'marble': { id: 'marble', class: 'stone', name: 'Marble', densityKgM3: 2700, costTier: 5, homeCenterCommon: false },
  'granite': { id: 'granite', class: 'stone', name: 'Granite', densityKgM3: 2750, costTier: 4, homeCenterCommon: false },
  'soapstone': { id: 'soapstone', class: 'stone', name: 'Soapstone', densityKgM3: 2980, costTier: 4, homeCenterCommon: false },
  'acrylic-clear': { id: 'acrylic-clear', class: 'acrylic', name: 'Clear acrylic', densityKgM3: 1190, costTier: 3, homeCenterCommon: true },
};

export function speciesInfo(ref: MaterialRef): SpeciesInfo | undefined {
  const s = MATERIAL_SPECIES[ref.species];
  return s && s.class === ref.class ? s : undefined;
}

export type FinishId =
  | 'none' | 'danish-oil' | 'polyurethane' | 'paint' | 'wax'
  | 'powder-coat' | 'clear-coat' | 'stone-sealer';

export interface FinishInfo {
  id: FinishId;
  name: string;
  appliesTo: MaterialClass[];
}

export const FINISHES: Record<FinishId, FinishInfo> = {
  'none': { id: 'none', name: 'Unfinished', appliesTo: ['solid-wood', 'sheet-good', 'metal-steel', 'metal-aluminum', 'stone', 'acrylic', 'other'] },
  'danish-oil': { id: 'danish-oil', name: 'Danish oil', appliesTo: ['solid-wood'] },
  'polyurethane': { id: 'polyurethane', name: 'Polyurethane', appliesTo: ['solid-wood', 'sheet-good'] },
  'paint': { id: 'paint', name: 'Paint', appliesTo: ['solid-wood', 'sheet-good', 'metal-steel'] },
  'wax': { id: 'wax', name: 'Paste wax', appliesTo: ['solid-wood', 'stone'] },
  'powder-coat': { id: 'powder-coat', name: 'Powder coat', appliesTo: ['metal-steel', 'metal-aluminum'] },
  'clear-coat': { id: 'clear-coat', name: 'Clear coat', appliesTo: ['metal-steel', 'metal-aluminum'] },
  'stone-sealer': { id: 'stone-sealer', name: 'Stone sealer', appliesTo: ['stone'] },
};
