import type { RetailerId, StockItem } from '@dm/core';

/**
 * Solid-wood stock: framing studs, select boards, hardwood lumber, dowels.
 *
 * ALL PRICES ARE INDICATIVE — synthetic seed data typical of late-2025 US
 * big-box / lumber-yard pricing, provided only so planning and optimization
 * produce believable economics. They are user-editable and never live quotes.
 *
 * Dimensions are ACTUAL surfaced sizes in millimetres, never the nominal
 * callout: a "2x4" is 38 × 89 mm (1-1/2 × 3-1/2 in), a "1x6" is 19 × 140 mm.
 * The nominal name survives only in ids, display names and search queries.
 * The cut optimizer nests against these actual numbers, so they must be
 * right — a part drawn 89 mm wide fits a 2x4; one drawn 102 mm does not.
 *
 * Linear-stock field conventions (shared with data/metal.ts; see find.ts):
 *   sectionA     = cross-section width (mm) — the larger face dimension
 *   sectionB     = cross-section thickness (mm)
 *   thicknessMm  = duplicate of the thickness-like dimension, so queries
 *                  keyed on thickness match linear stock too
 *   widthMm      = reserved for sheet/slab stock (unset on linear stock)
 * Round stock (dowels, rods): sectionA = sectionB = thicknessMm = diameter.
 */

function board(
  id: string,
  name: string,
  species: string,
  thickness: number,
  width: number,
  length: number,
  priceUsd: number,
  availability: RetailerId[],
  searchQuery: string,
): StockItem {
  return {
    id,
    name,
    form: 'linear',
    material: { class: 'solid-wood', species },
    lengthMm: length,
    sectionA: width,
    sectionB: thickness,
    thicknessMm: thickness,
    priceUsd,
    availability,
    searchQuery,
  };
}

const BOARD_RETAIL: RetailerId[] = ['home-depot', 'lowes', 'lumber-yard'];
const STUD_RETAIL: RetailerId[] = ['home-depot', 'lowes', 'ace', 'lumber-yard'];
const DOWEL_RETAIL: RetailerId[] = ['home-depot', 'lowes', 'ace', 'amazon'];
const YARD_ONLY: RetailerId[] = ['lumber-yard'];

/** Common stocked lengths: 4 ft = 1219 mm, 6 ft = 1829 mm, 8 ft = 2438 mm. */
const LENGTHS = [
  { tag: '48', mm: 1219, label: '4 ft' },
  { tag: '72', mm: 1829, label: '6 ft' },
  { tag: '96', mm: 2438, label: '8 ft' },
] as const;

/** 1-by boards are actually 19 mm (3/4 in) thick. Widths per nominal size. */
const ONE_BY_THICKNESS = 19;

interface OneByRow {
  nom: string;
  nomQ: string;
  widthMm: number;
  /** Indicative prices for 4 / 6 / 8 ft. */
  prices: [number, number, number];
}

interface BoardFamily {
  prefix: string;
  species: string;
  label: string;
  rows: OneByRow[];
}

const FAMILIES: BoardFamily[] = [
  {
    prefix: 'pine-select',
    species: 'pine-select',
    label: 'Select pine',
    rows: [
      { nom: '1x2', nomQ: '1 in x 2 in', widthMm: 38, prices: [3.18, 4.57, 5.92] },
      { nom: '1x3', nomQ: '1 in x 3 in', widthMm: 64, prices: [4.28, 6.12, 7.84] },
      { nom: '1x4', nomQ: '1 in x 4 in', widthMm: 89, prices: [5.38, 7.72, 9.94] },
      { nom: '1x6', nomQ: '1 in x 6 in', widthMm: 140, prices: [8.22, 11.87, 15.38] },
      { nom: '1x8', nomQ: '1 in x 8 in', widthMm: 184, prices: [11.58, 16.84, 21.92] },
      { nom: '1x12', nomQ: '1 in x 12 in', widthMm: 286, prices: [19.84, 28.93, 37.48] },
    ],
  },
  {
    prefix: 'oak',
    species: 'red-oak',
    label: 'Red oak',
    rows: [
      { nom: '1x2', nomQ: '1 in x 2 in', widthMm: 38, prices: [6.92, 9.84, 12.58] },
      { nom: '1x3', nomQ: '1 in x 3 in', widthMm: 64, prices: [9.12, 12.97, 16.74] },
      { nom: '1x4', nomQ: '1 in x 4 in', widthMm: 89, prices: [11.48, 16.42, 21.18] },
      { nom: '1x6', nomQ: '1 in x 6 in', widthMm: 140, prices: [17.52, 25.28, 32.84] },
      { nom: '1x8', nomQ: '1 in x 8 in', widthMm: 184, prices: [24.63, 35.58, 46.37] },
      { nom: '1x12', nomQ: '1 in x 12 in', widthMm: 286, prices: [41.97, 61.24, 79.52] },
    ],
  },
  {
    prefix: 'poplar',
    species: 'poplar',
    label: 'Poplar',
    rows: [
      { nom: '1x2', nomQ: '1 in x 2 in', widthMm: 38, prices: [3.98, 5.78, 7.42] },
      { nom: '1x3', nomQ: '1 in x 3 in', widthMm: 64, prices: [5.42, 7.74, 9.83] },
      { nom: '1x4', nomQ: '1 in x 4 in', widthMm: 89, prices: [6.78, 9.68, 12.44] },
      { nom: '1x6', nomQ: '1 in x 6 in', widthMm: 140, prices: [10.28, 14.87, 19.32] },
      { nom: '1x8', nomQ: '1 in x 8 in', widthMm: 184, prices: [14.52, 20.98, 27.38] },
      { nom: '1x12', nomQ: '1 in x 12 in', widthMm: 286, prices: [24.84, 36.12, 46.88] },
    ],
  },
];

function familyBoards(f: BoardFamily): StockItem[] {
  const out: StockItem[] = [];
  for (const r of f.rows) {
    // Pair each stocked length with its indicative price (tuple indices keep
    // noUncheckedIndexedAccess happy without non-null assertions).
    const priced = [
      [LENGTHS[0], r.prices[0]],
      [LENGTHS[1], r.prices[1]],
      [LENGTHS[2], r.prices[2]],
    ] as const;
    for (const [len, price] of priced) {
      out.push(
        board(
          `${f.prefix}-${r.nom}-${len.tag}`,
          `${f.label} ${r.nom} x ${len.label} (${ONE_BY_THICKNESS} x ${r.widthMm} mm)`,
          f.species,
          ONE_BY_THICKNESS,
          r.widthMm,
          len.mm,
          price,
          BOARD_RETAIL,
          `${r.nomQ} x ${len.label} ${f.label.toLowerCase()} board`,
        ),
      );
    }
  }
  return out;
}

export const LUMBER: StockItem[] = [
  // Framing studs: 2x actual thickness is 38 mm (1-1/2 in).
  board('stud-2x4-96', 'Pine stud 2x4 x 8 ft (38 x 89 mm)', 'pine-stud', 38, 89, 2438, 3.85, STUD_RETAIL, '2x4x96 pine stud'),
  board('stud-2x6-96', 'Pine stud 2x6 x 8 ft (38 x 140 mm)', 'pine-stud', 38, 140, 2438, 5.98, STUD_RETAIL, '2x6x96 pine stud'),

  ...FAMILIES.flatMap(familyBoards),

  // Hardwood lumber, surfaced four sides, via the lumber yard.
  // 4/4 surfaces to 19 mm (3/4 in); 8/4 surfaces to 44 mm (1-3/4 in).
  board('maple-19x140-96', 'Hard maple 3/4 in x 5-1/2 in x 8 ft (19 x 140 mm)', 'maple', 19, 140, 2438, 62.0, YARD_ONLY, 'hard maple lumber 3/4 in x 6 in x 8 ft'),
  board('maple-19x184-96', 'Hard maple 3/4 in x 7-1/4 in x 8 ft (19 x 184 mm)', 'maple', 19, 184, 2438, 84.0, YARD_ONLY, 'hard maple lumber 3/4 in x 8 in x 8 ft'),
  board('maple-44x140-96', 'Hard maple 8/4 x 5-1/2 in x 8 ft (44 x 140 mm)', 'maple', 44, 140, 2438, 128.0, YARD_ONLY, 'hard maple 8/4 lumber 6 in x 8 ft'),
  board('walnut-19x140-96', 'Black walnut 3/4 in x 5-1/2 in x 8 ft (19 x 140 mm)', 'walnut', 19, 140, 2438, 115.0, YARD_ONLY, 'black walnut lumber 3/4 in x 6 in x 8 ft'),
  board('walnut-19x184-96', 'Black walnut 3/4 in x 7-1/4 in x 8 ft (19 x 184 mm)', 'walnut', 19, 184, 2438, 155.0, YARD_ONLY, 'black walnut lumber 3/4 in x 8 in x 8 ft'),
  board('walnut-44x140-96', 'Black walnut 8/4 x 5-1/2 in x 8 ft (44 x 140 mm)', 'walnut', 44, 140, 2438, 238.0, YARD_ONLY, 'black walnut 8/4 lumber 6 in x 8 ft'),
  board('oak-44x140-96', 'Red oak 8/4 x 5-1/2 in x 8 ft (44 x 140 mm)', 'red-oak', 44, 140, 2438, 96.0, YARD_ONLY, 'red oak 8/4 lumber 6 in x 8 ft'),

  // Square leg/turning blanks (table legs, lamp stems) — yard stock.
  board('oak-leg-blank-70x914', 'Red oak leg blank 2-3/4 in sq x 36 in (70 x 70 mm)', 'red-oak', 70, 70, 914, 24.0, YARD_ONLY, 'red oak table leg blank 2-3/4 in square 36 in'),
  board('maple-leg-blank-70x914', 'Hard maple leg blank 2-3/4 in sq x 36 in (70 x 70 mm)', 'maple', 70, 70, 914, 28.0, YARD_ONLY, 'hard maple table leg blank 2-3/4 in square 36 in'),
  board('walnut-leg-blank-70x914', 'Black walnut leg blank 2-3/4 in sq x 36 in (70 x 70 mm)', 'walnut', 70, 70, 914, 52.0, YARD_ONLY, 'black walnut table leg blank 2-3/4 in square 36 in'),

  // Wood dowels (round: sectionA = sectionB = thicknessMm = diameter).
  board('dowel-poplar-6mm-48', 'Poplar dowel 1/4 in x 48 in (6.35 mm)', 'poplar', 6.35, 6.35, 1219, 2.78, DOWEL_RETAIL, 'poplar dowel 1/4 in x 48 in'),
  board('dowel-poplar-10mm-48', 'Poplar dowel 3/8 in x 48 in (9.5 mm)', 'poplar', 9.5, 9.5, 1219, 3.87, DOWEL_RETAIL, 'poplar dowel 3/8 in x 48 in'),
  board('dowel-poplar-13mm-48', 'Poplar dowel 1/2 in x 48 in (12.7 mm)', 'poplar', 12.7, 12.7, 1219, 5.43, DOWEL_RETAIL, 'poplar dowel 1/2 in x 48 in'),
  board('dowel-oak-19mm-48', 'Oak dowel 3/4 in x 48 in (19.1 mm)', 'red-oak', 19.1, 19.1, 1219, 8.92, DOWEL_RETAIL, 'oak dowel 3/4 in x 48 in'),
  board('dowel-oak-25mm-48', 'Oak dowel 1 in x 48 in (25.4 mm)', 'red-oak', 25.4, 25.4, 1219, 12.86, DOWEL_RETAIL, 'oak dowel 1 in x 48 in'),
];
