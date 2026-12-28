/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/src/handler.ts
 * Purpose: The decision and the ladder (hosting_design.md 14). Given one
 *          message it works out which workload project it concerns, how far
 *          past budget that project is, and which actions follow: step 2
 *          (disable the designer site and lock Firestore) at 120% of budget or
 *          on a usage alert, step 3 (unlink billing) at 200%. It is the single place that
 *          enforces "never the ops project, never outside the allow-list".
 *
 * Description: handleMessage() is pure orchestration over injected clients and
 *              a logger, so it is tested without Google. A malformed or
 *              unrecognised message is logged and dropped (returns, never
 *              throws). An action that fails against Google does throw, after
 *              the remaining actions were tried, so the platform redelivers:
 *              every action reads its state first, so a redelivery is safe.
 *
 * Exports:
 * - Logger, Deps:      What handleMessage needs injected
 * - Outcome:           What happened, for tests and the log
 * - handleMessage():   Process one Pub/Sub message
 */

import { findTargetByBudget, findTargetByProject, type KillSwitchConfig, type KillSwitchTarget } from './config.js';
import type { BillingClient, HostingClient, RulesClient } from './google-api.js';
import { parseMessage, type Trigger } from './messages.js';

export interface Logger {
  log(severity: 'INFO' | 'WARNING' | 'ERROR', message: string, fields?: Record<string, unknown>): void;
}

export interface Deps {
  readonly config: KillSwitchConfig;
  readonly hosting: HostingClient;
  readonly rules: RulesClient;
  readonly billing: BillingClient;
  readonly logger: Logger;
}

type Step = 'disable-site' | 'lock-firestore' | 'unlink-billing';

/** Step 2 of the ladder: the site goes dark, and nobody still holding a sign-in can use Firestore directly. */
const STEP_TWO: readonly Step[] = ['disable-site', 'lock-firestore'];

/** What handleMessage did. */
export type Outcome =
  | { readonly result: 'dropped'; readonly reason: string }
  | { readonly result: 'below-threshold'; readonly projectId: string }
  | { readonly result: 'done'; readonly projectId: string; readonly steps: readonly { step: Step; status: 'done' | 'already' | 'dry-run' | 'failed' }[] };

/** Resolve a trigger to an allow-listed target, or say why not. */
function resolveTarget(trigger: Trigger, config: KillSwitchConfig): KillSwitchTarget | string {
  if (trigger.kind === 'budget') {
    return findTargetByBudget(config, trigger.budgetName) ?? `budget "${trigger.budgetName}" is not an allow-listed target`;
  }
  // The ops project is refused by name even though config validation already
  // keeps it off the list: this is the last line, and it costs one comparison.
  if (trigger.projectId === config.opsProjectId) return 'refusing to act on the ops project';
  return findTargetByProject(config, trigger.projectId) ?? `project "${trigger.projectId}" is not an allow-listed target`;
}

/** The steps a trigger calls for, in order. Step 3 is always preceded by step 2. */
function stepsFor(trigger: Trigger, config: KillSwitchConfig): Step[] {
  if (trigger.kind === 'usage') return [...STEP_TWO];
  if (trigger.ratio >= config.stepThreeRatio) return [...STEP_TWO, 'unlink-billing'];
  if (trigger.ratio >= config.stepTwoRatio) return [...STEP_TWO];
  return [];
}

/** Whether Google already shows a step as done. */
async function isDone(step: Step, target: KillSwitchTarget, deps: Deps): Promise<boolean> {
  switch (step) {
    case 'disable-site': return deps.hosting.isSiteDisabled(target.projectId, target.designerSiteId);
    case 'lock-firestore': return deps.rules.isFirestoreLocked(target.projectId);
    case 'unlink-billing': return !(await deps.billing.isBillingEnabled(target.projectId));
  }
}

/** Do one step. */
async function act(step: Step, target: KillSwitchTarget, reason: string, deps: Deps): Promise<void> {
  switch (step) {
    case 'disable-site': return deps.hosting.disableSite(target.projectId, target.designerSiteId, `Disabled by the kill switch: ${reason}`);
    case 'lock-firestore': return deps.rules.lockFirestore(target.projectId);
    case 'unlink-billing': return deps.billing.unlinkBilling(target.projectId);
  }
}

/**
 * Process one Pub/Sub message.
 *
 * @param base64Data `message.data` of the Pub/Sub message.
 * @throws Error only when a real action failed against Google, so the message is redelivered.
 */
export async function handleMessage(base64Data: string | undefined, deps: Deps): Promise<Outcome> {
  const { config, logger } = deps;

  // Step 1: parse. A bad message is dropped here and never retried.
  const trigger = parseMessage(base64Data);
  if (trigger.kind === 'rejected') {
    logger.log('WARNING', 'message dropped', { reason: trigger.reason });
    return { result: 'dropped', reason: trigger.reason };
  }

  // Step 2: the allow-list. Nothing outside it is ever acted on.
  const target = resolveTarget(trigger, config);
  if (typeof target === 'string') {
    logger.log('WARNING', 'message refused', { reason: target });
    return { result: 'dropped', reason: target };
  }

  // Step 3: how far past budget, and which steps follow.
  const steps = stepsFor(trigger, config);
  const reason = trigger.kind === 'budget'
    ? `budget at ${(trigger.ratio * 100).toFixed(0)}% of its limit`
    : `usage alert ${trigger.policy} (${trigger.condition})`;
  if (steps.length === 0) {
    logger.log('INFO', 'below the first action threshold', { projectId: target.projectId, reason });
    return { result: 'below-threshold', projectId: target.projectId };
  }

  // Step 4: act, each step reading its state first so a repeat does nothing.
  const results: { step: Step; status: 'done' | 'already' | 'dry-run' | 'failed' }[] = [];
  let failure: unknown;
  for (const step of steps) {
    const fields = { projectId: target.projectId, step, reason };
    try {
      if (await isDone(step, target, deps)) {
        logger.log('INFO', 'already done, nothing to do', fields);
        results.push({ step, status: 'already' });
      } else if (target.dryRun) {
        logger.log('WARNING', 'DRY RUN: would act', fields);
        results.push({ step, status: 'dry-run' });
      } else {
        await act(step, target, reason, deps);
        logger.log('WARNING', 'ACTED', fields);
        results.push({ step, status: 'done' });
      }
    } catch (err) {
      // Keep going: one failed action must not stop the ones after it.
      failure = err;
      logger.log('ERROR', 'step failed', { ...fields, error: err instanceof Error ? err.message : String(err) });
      results.push({ step, status: 'failed' });
    }
  }

  // Step 5: surface a real failure so the platform redelivers, unless step 3
  // confirmed billing is already unlinked (in which case an error from the
  // others is expected and retrying would loop on every budget notification).
  const unlinkResult = results.find((r) => r.step === 'unlink-billing');
  if (failure !== undefined && unlinkResult?.status === 'already') {
    logger.log('WARNING', 'skipping retry: billing is already unlinked', { projectId: target.projectId, reason });
    return { result: 'done', projectId: target.projectId, steps: results };
  }
  if (failure !== undefined) throw failure instanceof Error ? failure : new Error(String(failure));
  return { result: 'done', projectId: target.projectId, steps: results };
}
