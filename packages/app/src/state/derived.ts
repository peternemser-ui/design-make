import { useMemo } from 'react';
import {
  validateDesign,
  type CheckReport,
  type CostReport,
  type CutPlan,
  type CutRequirement,
  type Design,
  type InstructionExport,
  type RfqPackage,
  type ShoppingList,
  type ValidationIssue,
  type ValidationReport,
  type Vec3,
} from '@dm/core';
import { assemblyBounds, assemblyMass } from '@dm/geometry';
import { runChecks } from '@dm/structure';
import { cutRequirements, planCuts, shoppingList } from '@dm/optimize';
import { assemblyOrder, hardwareBom, validateJoints } from '@dm/joinery';
import { costReport, instructionExport, rfqHtml, rfqPackage, shoppingListHtml } from '@dm/export';
import type { Safe } from '../api.js';

/**
 * Every derived pipeline is wrapped: a throw in a sibling package must show
 * up as a designed error state, never a blank studio.
 */
export function safely<T>(label: string, fn: () => T): Safe<T> {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `${label}: ${message}` };
  }
}

/* ----------------------------- studio ----------------------------- */

export interface StudioDerived {
  validation: ValidationReport;
  jointIssues: Safe<ValidationIssue[]>;
  checks: Safe<CheckReport>;
  mass: Safe<{ totalKg: number; centerOfMass: Vec3 }>;
  bounds: Safe<{ min: Vec3; max: Vec3 }>;
}

export function useStudioDerived(design: Design | null): StudioDerived | null {
  return useMemo(() => {
    if (!design) return null;
    return {
      validation: validateDesign(design),
      jointIssues: safely('joint validation', () => validateJoints(design)),
      checks: safely('structural checks', () => runChecks(design)),
      mass: safely('assembly mass', () => assemblyMass(design)),
      bounds: safely('assembly bounds', () => assemblyBounds(design)),
    };
  }, [design]);
}

/* ------------------------------ buy ------------------------------ */

export interface BuyDerived {
  cuts: Safe<{ cuts: CutRequirement[]; rfqCandidates: string[] }>;
  plan: Safe<CutPlan>;
  hardware: Safe<Array<{ catalogId: string; qty: number; forJoints: string[] }>>;
  shopping: Safe<ShoppingList>;
  cost: Safe<CostReport>;
  printableHtml: Safe<string>;
}

export function useBuyDerived(design: Design | null): BuyDerived | null {
  return useMemo(() => {
    if (!design) return null;
    const cuts = safely('cut requirements', () => cutRequirements(design));
    const plan: Safe<CutPlan> = cuts.ok
      ? safely('cut planning', () => planCuts(cuts.value.cuts))
      : { ok: false, error: cuts.error };
    const hardware = safely('hardware bill of materials', () => hardwareBom(design));
    const shopping: Safe<ShoppingList> =
      plan.ok && hardware.ok
        ? safely('shopping list', () =>
            shoppingList(
              plan.value,
              hardware.value.map((h) => ({ catalogId: h.catalogId, qty: h.qty })),
            ),
          )
        : { ok: false, error: !plan.ok ? plan.error : !hardware.ok ? hardware.error : '' };
    const cost: Safe<CostReport> =
      plan.ok && hardware.ok
        ? safely('cost report', () => costReport(design, plan.value, hardware.value))
        : { ok: false, error: !plan.ok ? plan.error : !hardware.ok ? hardware.error : '' };
    const printableHtml: Safe<string> = shopping.ok
      ? safely('printable list', () => shoppingListHtml(design, shopping.value))
      : { ok: false, error: shopping.ok ? '' : shopping.error };
    return { cuts, plan, hardware, shopping, cost, printableHtml };
  }, [design]);
}

/* ------------------------------ make ------------------------------ */

export interface MakeDerived {
  stages: Safe<string[][]>;
  rfq: Safe<RfqPackage>;
  rfqDocument: Safe<string>;
  instructions: Safe<InstructionExport>;
}

export function useMakeDerived(design: Design | null): MakeDerived | null {
  return useMemo(() => {
    if (!design) return null;
    const stages = safely('assembly order', () => assemblyOrder(design));
    const rfq = safely('fabrication package', () => rfqPackage(design));
    const rfqDocument: Safe<string> = rfq.ok
      ? safely('fabrication document', () => rfqHtml(rfq.value))
      : { ok: false, error: rfq.error };
    const instructions = safely('instruction kit', () => instructionExport(design));
    return { stages, rfq, rfqDocument, instructions };
  }, [design]);
}
