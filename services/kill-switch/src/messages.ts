/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/src/messages.ts
 * Purpose: Turns the two kinds of Pub/Sub payload that reach the topic (a Cloud
 *          Billing budget notification, a Cloud Monitoring incident) into one
 *          small typed Trigger, or says plainly why the payload is unusable.
 *          Everything past this module works on Triggers and never sees raw
 *          JSON, so a malformed message can only ever be dropped here.
 *
 * Description: Pure parsing, no I/O. A message that is not valid is a
 *              Rejection with a reason for the log; it is never an exception,
 *              because an exception makes Pub/Sub redeliver the same bad
 *              message forever.
 *
 * Exports:
 * - Trigger:        What a usable message asks about
 * - Rejection:      Why a message cannot be used
 * - parseMessage(): Base64 Pub/Sub data to a Trigger or a Rejection
 */

/** A budget notification: which budget, and how far past it spending is. */
export interface BudgetTrigger {
  readonly kind: 'budget';
  readonly budgetName: string;
  /** costAmount / budgetAmount, so 1.2 is 120% of the budget. */
  readonly ratio: number;
}

/** An open Cloud Monitoring incident from a usage alert policy. */
export interface UsageTrigger {
  readonly kind: 'usage';
  /** The workload project named by the policy's u8g2gl_project label. */
  readonly projectId: string;
  readonly policy: string;
  readonly condition: string;
}

export type Trigger = BudgetTrigger | UsageTrigger;

/** A message that cannot be acted on, with the reason to log. */
export interface Rejection {
  readonly kind: 'rejected';
  readonly reason: string;
}

/** Narrow unknown to a plain object. */
function asObject(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Budget amounts arrive as numbers; accept numeric strings too, nothing else. */
function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

/**
 * Parse the base64 data of a Pub/Sub message.
 *
 * @param base64Data `message.data` of the Pub/Sub message, or undefined if absent.
 * @returns A Trigger, or a Rejection saying why not.
 */
export function parseMessage(base64Data: string | undefined): Trigger | Rejection {
  // Step 1: decode and parse JSON.
  if (typeof base64Data !== 'string' || base64Data === '') return { kind: 'rejected', reason: 'empty message' };
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(base64Data, 'base64').toString('utf8'));
  } catch {
    return { kind: 'rejected', reason: 'message is not JSON' };
  }
  const body = asObject(json);
  if (body === undefined) return { kind: 'rejected', reason: 'message is not an object' };

  // Step 2: a Monitoring notification carries an incident.
  const incident = asObject(body['incident']);
  if (incident !== undefined) {
    const labels = asObject(incident['policy_user_labels']);
    const project = labels?.['u8g2gl_project'];
    if (typeof project !== 'string' || project === '') {
      return { kind: 'rejected', reason: 'incident has no u8g2gl_project policy label' };
    }
    if (incident['state'] !== 'open') {
      return { kind: 'rejected', reason: `incident state is ${String(incident['state'])}, not open` };
    }
    return {
      kind: 'usage',
      projectId: project,
      policy: String(incident['policy_name'] ?? ''),
      condition: String(incident['condition_name'] ?? ''),
    };
  }

  // Step 3: otherwise it must be a budget notification.
  const name = body['budgetDisplayName'];
  const cost = asNumber(body['costAmount']);
  const budget = asNumber(body['budgetAmount']);
  if (typeof name !== 'string' || name === '') return { kind: 'rejected', reason: 'no budgetDisplayName' };
  if (cost === undefined || budget === undefined) return { kind: 'rejected', reason: 'costAmount or budgetAmount is not a number' };
  if (budget <= 0 || cost < 0) return { kind: 'rejected', reason: 'budgetAmount must be positive and costAmount not negative' };
  return { kind: 'budget', budgetName: name, ratio: cost / budget };
}
