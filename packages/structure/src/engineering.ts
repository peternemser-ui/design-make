/**
 * Engineering properties per material species: Young's modulus (stiffness —
 * drives deflection and buckling) and an allowable bending stress (strength —
 * a *design* value, i.e. ultimate strength already divided by a safety
 * factor, never the raw modulus of rupture).
 *
 * Values are typical published handbook figures, rounded, chosen
 * deliberately toward the conservative end of each published range:
 * - Wood: USDA Wood Handbook (FPL-GTR-190) Table 5-3a clear-wood moduli at
 *   12% MC; allowable bending follows NDS-style design values, far below MOR.
 * - Metals: standard moduli (steel 200 GPa, aluminum 69 GPa); allowable
 *   bending ~0.6·Fy per customary allowable-stress practice.
 * - Stone: brittle, flaw/vein-governed. Conservative engineering practice:
 *   published flexural minima (ASTM C615/C880 class values) divided by a
 *   large (≥6) safety factor.
 * - Panels (MDF/ply/melamine): typical manufacturer panel datasheets.
 *
 * Every id in MATERIAL_SPECIES (@dm/core) has an entry; the checks treat a
 * missing entry as "cannot evaluate" (n/a), never as zero strength.
 */
import type { EngineeringProps } from './api.js';

export const ENGINEERING: Record<string, EngineeringProps> = {
  'pine-stud': {
    speciesId: 'pine-stud',
    modulusMPa: 8300,
    bendingAllowMPa: 5.2,
    source: 'Wood Handbook FPL-GTR-190 Table 5-3a (spruce-pine-fir range); NDS stud-grade design bending value',
  },
  'pine-select': {
    speciesId: 'pine-select',
    modulusMPa: 9700,
    bendingAllowMPa: 7.0,
    source: 'Wood Handbook FPL-GTR-190 Table 5-3a (eastern white/select pine, 12% MC); NDS select-grade design bending value',
  },
  'red-oak': {
    speciesId: 'red-oak',
    modulusMPa: 12300,
    bendingAllowMPa: 10.0,
    source: 'Wood Handbook FPL-GTR-190 Table 5-3a (northern red oak, 12% MC); NDS hardwood design bending value',
  },
  maple: {
    speciesId: 'maple',
    modulusMPa: 12600,
    bendingAllowMPa: 11.0,
    source: 'Wood Handbook FPL-GTR-190 Table 5-3a (sugar/hard maple, 12% MC); NDS hardwood design bending value',
  },
  walnut: {
    speciesId: 'walnut',
    modulusMPa: 11600,
    bendingAllowMPa: 10.0,
    source: 'Wood Handbook FPL-GTR-190 Table 5-3a (black walnut, 12% MC); NDS hardwood design bending value',
  },
  poplar: {
    speciesId: 'poplar',
    modulusMPa: 10900,
    bendingAllowMPa: 8.0,
    source: 'Wood Handbook FPL-GTR-190 Table 5-3a (yellow-poplar, 12% MC); NDS hardwood design bending value',
  },
  'baltic-birch-ply': {
    speciesId: 'baltic-birch-ply',
    modulusMPa: 9500,
    bendingAllowMPa: 12.0,
    source: 'Typical Baltic birch plywood manufacturer panel data, face-grain bending (e.g. Handbook of Finnish Plywood figures)',
  },
  'sande-ply': {
    speciesId: 'sande-ply',
    modulusMPa: 8000,
    bendingAllowMPa: 9.0,
    source: 'Typical hardwood-plywood panel datasheet, face-grain bending (APA panel design capacities range)',
  },
  mdf: {
    speciesId: 'mdf',
    modulusMPa: 3000,
    bendingAllowMPa: 7.0,
    source: 'Typical MDF panel datasheet (ANSI A208.2 grade values: MOE ~3 GPa, MOR ~22 MPa with safety factor ~3)',
  },
  melamine: {
    speciesId: 'melamine',
    modulusMPa: 2500,
    bendingAllowMPa: 4.0,
    source: 'Typical melamine-faced particleboard datasheet (ANSI A208.1 M-2 grade values with safety factor ~3)',
  },
  'mild-steel': {
    speciesId: 'mild-steel',
    modulusMPa: 200000,
    bendingAllowMPa: 150,
    source: 'Standard structural steel modulus 200 GPa; allowable bending 0.6·Fy for A36 (Fy = 250 MPa)',
  },
  'stainless-steel': {
    speciesId: 'stainless-steel',
    modulusMPa: 193000,
    bendingAllowMPa: 125,
    source: 'Type 304 stainless typical modulus 193 GPa; allowable bending ~0.6·Fy (Fy ≈ 205 MPa)',
  },
  'aluminum-6061': {
    speciesId: 'aluminum-6061',
    modulusMPa: 69000,
    bendingAllowMPa: 130,
    source: 'Standard aluminum modulus 69 GPa; 6061-T6 allowable bending ~0.55·Fy (Fy ≈ 240 MPa, Aluminum Design Manual range)',
  },
  marble: {
    speciesId: 'marble',
    modulusMPa: 50000,
    bendingAllowMPa: 1.2,
    source: 'Conservative engineering practice: ASTM C880 marble flexural minima (~7 MPa) with safety factor ≥6 — veining and flaws govern',
  },
  granite: {
    speciesId: 'granite',
    modulusMPa: 50000,
    bendingAllowMPa: 1.7,
    source: 'Conservative engineering practice: ASTM C615 granite modulus-of-rupture minimum (~10.3 MPa) with safety factor ≥6',
  },
  soapstone: {
    speciesId: 'soapstone',
    modulusMPa: 15000,
    bendingAllowMPa: 1.0,
    source: 'Conservative engineering practice: published soapstone flexural range (8–14 MPa) with large safety factor — soft, talc-rich stone',
  },
  'acrylic-clear': {
    speciesId: 'acrylic-clear',
    modulusMPa: 3100,
    bendingAllowMPa: 10.0,
    source: 'Typical cast PMMA datasheet (flexural modulus ~3.1 GPa; flexural strength ~110 MPa derated ~10× for creep and crazing)',
  },
};

/** Lookup that keeps the "never guess" discipline explicit at call sites. */
export function engineeringFor(speciesId: string): EngineeringProps | undefined {
  return ENGINEERING[speciesId];
}
