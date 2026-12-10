/**
 * @dm/structure — public contract.
 *
 * Copied verbatim from the design-make spine (cross-package contracts):
 *
 *   ### @dm/structure  (may import @dm/geometry)
 *   ```ts
 *   export interface EngineeringProps { speciesId: string; modulusMPa: number; bendingAllowMPa: number; source: string; }
 *   export const ENGINEERING: Record<string, EngineeringProps>;   // every MATERIAL_SPECIES id; cite typical published values (wood handbook figures, steel/aluminum standard moduli, stone conservative values) in `source`
 *   export type RunChecksFn = (design: Design) => CheckReport;
 *   ```
 *   Checks (each CheckResult.basis names its formula): shelf-sag (5wL⁴/384EI
 *   vs span/360 and visible-sag threshold, for role 'shelf'|'top' board/panel
 *   parts with loads.shelfLoadKg/topLoadKg), tipping (overturning moment from
 *   loads.tipPullKg at top height vs restoring moment from AssemblyMassFn CoM
 *   over FootprintFn edge), leg-buckling (Euler Pcr = π²EI/L² with K=1, vs
 *   share of load, role 'leg'|'stem' axial solids), stone-span (slab
 *   span/thickness ratio rule with conservative limit, warn-level),
 *   joint-load (strength class vs part mass it carries, heuristic,
 *   warn-level). n/a status when inputs absent — never guess loads.
 *
 * `ENGINEERING` is a value, so the const itself is implemented in
 * ./engineering.ts, typed exactly as declared above; this module carries the
 * contract's types.
 */
import type { CheckReport, Design } from '@dm/core';

export interface EngineeringProps {
  speciesId: string;
  modulusMPa: number;
  bendingAllowMPa: number;
  source: string;
}

export type RunChecksFn = (design: Design) => CheckReport;
