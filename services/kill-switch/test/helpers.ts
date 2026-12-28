/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/test/helpers.ts
 * Purpose: Fakes shared by the tests: in-memory Google clients that
 *          keep real state (so idempotence is exercised, not assumed), a
 *          recording logger, a standard configuration and message builders.
 *
 * Exports:
 * - makeConfig(), budgetMessage(), usageMessage(), rawMessage(): fixtures
 * - FakeGoogle: in-memory Hosting, Firestore rules and Billing with a call log
 * - makeDeps(): Deps wired to a FakeGoogle
 */

import type { KillSwitchConfig } from '../src/config.js';
import type { BillingClient, HostingClient, RulesClient } from '../src/google-api.js';
import type { Deps, Logger } from '../src/handler.js';

export function makeConfig(over: { prodDryRun?: boolean; devDryRun?: boolean } = {}): KillSwitchConfig {
  return {
    opsProjectId: 'u8g2gl-ops',
    stepTwoRatio: 1.2,
    stepThreeRatio: 2.0,
    targets: [
      { env: 'prod', projectId: 'u8g2gl-prod', designerSiteId: 'u8g2gl-prod-designer', budgetName: 'u8g2gl-prod monthly budget', dryRun: over.prodDryRun ?? false },
      { env: 'dev', projectId: 'u8g2gl-dev', designerSiteId: 'u8g2gl-dev-designer', budgetName: 'u8g2gl-dev monthly budget', dryRun: over.devDryRun ?? true },
    ],
  };
}

export function rawMessage(payload: unknown): string {
  return Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload)).toString('base64');
}

/** A budget notification at `percent` of the budget. */
export function budgetMessage(name: string, percent: number, budget = 50): string {
  return rawMessage({ budgetDisplayName: name, costAmount: (budget * percent) / 100, budgetAmount: budget, currencyCode: 'USD' });
}

/** A Monitoring incident from a usage alert policy. */
export function usageMessage(project: string, state = 'open'): string {
  return rawMessage({
    version: '1.2',
    incident: { state, policy_name: 'Hosting bytes sent', condition_name: 'over threshold', policy_user_labels: { u8g2gl_project: project } },
  });
}

/** In-memory Google with real state and a call log. */
export class FakeGoogle implements HostingClient, RulesClient, BillingClient {
  readonly calls: string[] = [];
  readonly disabledSites = new Set<string>();
  readonly locked = new Set<string>();
  readonly unlinked = new Set<string>();
  failNext: 'hosting' | 'rules' | 'billing' | undefined;

  async isSiteDisabled(projectId: string, siteId: string): Promise<boolean> {
    return this.disabledSites.has(`${projectId}/${siteId}`);
  }
  async disableSite(projectId: string, siteId: string): Promise<void> {
    if (this.failNext === 'hosting') { this.failNext = undefined; throw new Error('hosting down'); }
    this.calls.push(`disable ${projectId}/${siteId}`);
    this.disabledSites.add(`${projectId}/${siteId}`);
  }
  async isFirestoreLocked(projectId: string): Promise<boolean> {
    return this.locked.has(projectId);
  }
  async lockFirestore(projectId: string): Promise<void> {
    if (this.failNext === 'rules') { this.failNext = undefined; throw new Error('rules down'); }
    this.calls.push(`lock ${projectId}`);
    this.locked.add(projectId);
  }
  async isBillingEnabled(projectId: string): Promise<boolean> {
    return !this.unlinked.has(projectId);
  }
  async unlinkBilling(projectId: string): Promise<void> {
    if (this.failNext === 'billing') { this.failNext = undefined; throw new Error('billing down'); }
    this.calls.push(`unlink ${projectId}`);
    this.unlinked.add(projectId);
  }
}

export function makeDeps(google: FakeGoogle, config = makeConfig()): Deps & { logs: { severity: string; message: string }[] } {
  const logs: { severity: string; message: string }[] = [];
  const logger: Logger = { log: (severity, message) => { logs.push({ severity, message }); } };
  return { config, hosting: google, rules: google, billing: google, logger, logs };
}
