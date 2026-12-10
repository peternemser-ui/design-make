/**
 * Runs the five structural checks and folds their results into a report.
 * Each check always emits at least one result (an explanatory n/a when its
 * inputs are absent), so a report is never empty and the UI can show every
 * check's state. worst = max severity with n/a < pass < warn < fail.
 */
import type { CheckReport, CheckStatus } from '@dm/core';
import type { RunChecksFn } from './api.js';
import { STATUS_RANK } from './checks/common.js';
import { checkShelfSag } from './checks/shelf-sag.js';
import { checkTipping } from './checks/tipping.js';
import { checkLegBuckling } from './checks/leg-buckling.js';
import { checkStoneSpan } from './checks/stone-span.js';
import { checkJointLoad } from './checks/joint-load.js';

export const runChecks: RunChecksFn = (design): CheckReport => {
  const results = [
    ...checkShelfSag(design),
    ...checkTipping(design),
    ...checkLegBuckling(design),
    ...checkStoneSpan(design),
    ...checkJointLoad(design),
  ];

  let worst: CheckStatus = 'n/a';
  for (const r of results) {
    if (STATUS_RANK[r.status] > STATUS_RANK[worst]) worst = r.status;
  }

  return { results, worst };
};
