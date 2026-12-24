/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/src/config.ts
 * Purpose: The allow-list. The kill switch holds the power to disable a site and
 *          unlink billing, so which projects it may touch is data fixed at
 *          deploy time (from Terraform), never something a message can widen
 *          (hosting_design.md 11.2, 14). This module parses and validates that
 *          data once, and refuses a configuration that names the ops project.
 *
 * Description: Strict parse of the KILL_SWITCH_CONFIG JSON into a typed,
 *              immutable KillSwitchConfig. A bad configuration throws at cold
 *              start: a kill switch that silently runs with a broken allow-list
 *              is worse than one that does not start.
 *
 * Exports:
 * - KillSwitchTarget:  One workload project the function may act on
 * - KillSwitchConfig:  The allow-list, the ops project and the two ratios
 * - parseConfig():     Validate raw JSON text into a KillSwitchConfig
 * - loadConfig():      parseConfig() on the KILL_SWITCH_CONFIG environment variable
 * - findTargetByBudget(), findTargetByProject(): Look a target up
 */

/** One workload project the function is allowed to act on. */
export interface KillSwitchTarget {
  /** Environment name, for logs: prod or dev. */
  readonly env: string;
  /** The workload project ID. */
  readonly projectId: string;
  /** Firebase Hosting site ID of the designer site; the landing site is never touched. */
  readonly designerSiteId: string;
  /** Display name of this project's budget, which is how a budget message names its project. */
  readonly budgetName: string;
  /** When true the function logs what it would do and does nothing. */
  readonly dryRun: boolean;
}

/** The whole configuration. */
export interface KillSwitchConfig {
  /** The ops project, which is never a target whatever a message says. */
  readonly opsProjectId: string;
  readonly targets: readonly KillSwitchTarget[];
  /** Cost over budget at which step 2 fires (1.2 = 120%). */
  readonly stepTwoRatio: number;
  /** Cost over budget at which step 3 fires (2.0 = 200%). */
  readonly stepThreeRatio: number;
}

const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

function fail(message: string): never {
  throw new Error(`Invalid KILL_SWITCH_CONFIG: ${message}`);
}

function str(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) fail(`${field} must be a non-empty string`);
  return value;
}

function projectId(value: unknown, field: string): string {
  const id = str(value, field);
  if (!PROJECT_ID.test(id)) fail(`${field} is not a project ID`);
  return id;
}

/**
 * Validate raw JSON text into a configuration.
 *
 * @throws Error naming the first problem; never returns a partial config.
 */
export function parseConfig(text: string | undefined): KillSwitchConfig {
  if (text === undefined || text === '') fail('it is not set');

  // Step 1: parse, and require an object.
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('it is not JSON');
  }
  if (typeof raw !== 'object' || raw === null) return fail('it must be an object');
  const obj = raw as Record<string, unknown>;

  // Step 2: the ops project and the ratios.
  const opsProjectId = projectId(obj['opsProjectId'], 'opsProjectId');
  const stepTwoRatio = obj['stepTwoRatio'] ?? 1.2;
  const stepThreeRatio = obj['stepThreeRatio'] ?? 2.0;
  if (typeof stepTwoRatio !== 'number' || typeof stepThreeRatio !== 'number'
    || !(stepTwoRatio > 1) || !(stepThreeRatio > stepTwoRatio)) {
    fail('stepTwoRatio must exceed 1 and stepThreeRatio must exceed stepTwoRatio');
  }

  // Step 3: each target, refusing the ops project and any duplicate.
  const rawTargets = obj['targets'];
  if (!Array.isArray(rawTargets) || rawTargets.length === 0) fail('targets must be a non-empty array');
  const targets: KillSwitchTarget[] = [];
  for (const [i, t] of rawTargets.entries()) {
    if (typeof t !== 'object' || t === null) return fail(`targets[${i}] must be an object`);
    const o = t as Record<string, unknown>;
    const target: KillSwitchTarget = {
      env: str(o['env'], `targets[${i}].env`),
      projectId: projectId(o['projectId'], `targets[${i}].projectId`),
      designerSiteId: str(o['designerSiteId'], `targets[${i}].designerSiteId`),
      budgetName: str(o['budgetName'], `targets[${i}].budgetName`),
      // Anything but an explicit false is a dry run: the safe reading of a typo.
      dryRun: o['dryRun'] !== false,
    };
    if (target.projectId === opsProjectId) fail(`targets[${i}] is the ops project, which is never a target`);
    if (targets.some((x) => x.projectId === target.projectId || x.budgetName === target.budgetName)) {
      fail(`targets[${i}] duplicates another target`);
    }
    targets.push(target);
  }
  return { opsProjectId, targets, stepTwoRatio, stepThreeRatio };
}

/** parseConfig() on the KILL_SWITCH_CONFIG environment variable. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): KillSwitchConfig {
  return parseConfig(env['KILL_SWITCH_CONFIG']);
}

/** The target whose budget has this display name, if any. */
export function findTargetByBudget(config: KillSwitchConfig, budgetName: string): KillSwitchTarget | undefined {
  return config.targets.find((t) => t.budgetName === budgetName);
}

/** The target for this project ID, if it is on the allow-list. */
export function findTargetByProject(config: KillSwitchConfig, id: string): KillSwitchTarget | undefined {
  return config.targets.find((t) => t.projectId === id);
}
