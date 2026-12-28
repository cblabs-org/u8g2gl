/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/test/handler.test.ts
 * Purpose: Proves the ladder of hosting_design.md 14: each threshold leads to
 *          exactly the right action, the ops project and unknown projects are
 *          refused, repeats do nothing, bad messages are dropped without
 *          throwing, and a dry run acts on nothing.
 */

import { describe, expect, it } from 'vitest';
import { handleMessage } from '../src/handler.js';
import { budgetMessage, FakeGoogle, makeConfig, makeDeps, rawMessage, usageMessage } from './helpers.js';

const PROD_BUDGET = 'u8g2gl-prod monthly budget';
const DEV_BUDGET = 'u8g2gl-dev monthly budget';

describe('thresholds', () => {
  it.each([50, 90, 100, 119])('does nothing at %i%% of budget (step 1 is email only)', async (pct) => {
    const g = new FakeGoogle();
    const out = await handleMessage(budgetMessage(PROD_BUDGET, pct), makeDeps(g));
    expect(out.result).toBe('below-threshold');
    expect(g.calls).toEqual([]);
  });

  it('step 2 at 120%: disables the designer site and locks Firestore, billing stays', async () => {
    const g = new FakeGoogle();
    await handleMessage(budgetMessage(PROD_BUDGET, 120), makeDeps(g));
    expect(g.calls).toEqual(['disable u8g2gl-prod/u8g2gl-prod-designer', 'lock u8g2gl-prod']);
  });

  it('step 2 stays step 2 at 199%', async () => {
    const g = new FakeGoogle();
    await handleMessage(budgetMessage(PROD_BUDGET, 199), makeDeps(g));
    expect(g.calls).toEqual(['disable u8g2gl-prod/u8g2gl-prod-designer', 'lock u8g2gl-prod']);
  });

  it('step 3 at 200%: disables the site, locks Firestore, then unlinks billing, for that project only', async () => {
    const g = new FakeGoogle();
    await handleMessage(budgetMessage(PROD_BUDGET, 200), makeDeps(g));
    expect(g.calls).toEqual(['disable u8g2gl-prod/u8g2gl-prod-designer', 'lock u8g2gl-prod', 'unlink u8g2gl-prod']);
    expect(g.unlinked.has('u8g2gl-dev')).toBe(false);
  });

  it('a usage alert is step 2, never step 3', async () => {
    const g = new FakeGoogle();
    await handleMessage(usageMessage('u8g2gl-prod'), makeDeps(g));
    expect(g.calls).toEqual(['disable u8g2gl-prod/u8g2gl-prod-designer', 'lock u8g2gl-prod']);
  });

  it('a closed incident does nothing', async () => {
    const g = new FakeGoogle();
    const out = await handleMessage(usageMessage('u8g2gl-prod', 'closed'), makeDeps(g));
    expect(out.result).toBe('dropped');
    expect(g.calls).toEqual([]);
  });

  it('step 3 still unlinks if step 2 failed', async () => {
    const g = new FakeGoogle();
    g.failNext = 'hosting';
    await expect(handleMessage(budgetMessage(PROD_BUDGET, 250), makeDeps(g))).rejects.toThrow('hosting down');
    expect(g.calls).toEqual(['lock u8g2gl-prod', 'unlink u8g2gl-prod']);
  });

  it('a failed lock stops neither the site nor billing, and is retried', async () => {
    const g = new FakeGoogle();
    const deps = makeDeps(g);
    g.failNext = 'rules';
    await expect(handleMessage(budgetMessage(PROD_BUDGET, 250), deps)).rejects.toThrow('rules down');
    expect(g.calls).toEqual(['disable u8g2gl-prod/u8g2gl-prod-designer', 'unlink u8g2gl-prod']);
  });

  it('a failed lock at step 2 succeeds when the message comes again', async () => {
    const g = new FakeGoogle();
    const deps = makeDeps(g);
    g.failNext = 'rules';
    await expect(handleMessage(usageMessage('u8g2gl-prod'), deps)).rejects.toThrow('rules down');
    await handleMessage(usageMessage('u8g2gl-prod'), deps);
    expect(g.calls).toEqual(['disable u8g2gl-prod/u8g2gl-prod-designer', 'lock u8g2gl-prod']);
  });
});

describe('the allow-list', () => {
  it('refuses a usage alert for the ops project', async () => {
    const g = new FakeGoogle();
    const out = await handleMessage(usageMessage('u8g2gl-ops'), makeDeps(g));
    expect(out).toEqual({ result: 'dropped', reason: 'refusing to act on the ops project' });
    expect(g.calls).toEqual([]);
  });

  it('refuses a project that is not a target', async () => {
    const g = new FakeGoogle();
    const out = await handleMessage(usageMessage('somebody-elses-project'), makeDeps(g));
    expect(out.result).toBe('dropped');
    expect(g.calls).toEqual([]);
  });

  it('refuses a budget the config does not name, however far over', async () => {
    const g = new FakeGoogle();
    const out = await handleMessage(budgetMessage('u8g2gl-ops monthly budget', 900), makeDeps(g));
    expect(out.result).toBe('dropped');
    expect(g.calls).toEqual([]);
  });

  it('a message cannot name the project to unlink: the budget decides', async () => {
    const g = new FakeGoogle();
    await handleMessage(rawMessage({ budgetDisplayName: PROD_BUDGET, costAmount: 200, budgetAmount: 50, projectId: 'u8g2gl-dev' }), makeDeps(g));
    expect(g.calls.every((c) => c.includes('u8g2gl-prod'))).toBe(true);
  });
});

describe('idempotence', () => {
  it('a repeated 200% message does nothing more', async () => {
    const g = new FakeGoogle();
    const deps = makeDeps(g);
    await handleMessage(budgetMessage(PROD_BUDGET, 200), deps);
    const out = await handleMessage(budgetMessage(PROD_BUDGET, 210), deps);
    expect(g.calls).toHaveLength(3);
    expect(out).toMatchObject({ result: 'done', steps: [{ status: 'already' }, { status: 'already' }, { status: 'already' }] });
  });

  it('a usage alert after the site is already disabled does nothing', async () => {
    const g = new FakeGoogle();
    const deps = makeDeps(g);
    await handleMessage(usageMessage('u8g2gl-prod'), deps);
    await handleMessage(usageMessage('u8g2gl-prod'), deps);
    expect(g.calls).toHaveLength(2);
  });
});

describe('malformed messages', () => {
  it.each([
    ['undefined', undefined],
    ['empty', ''],
    ['not base64 JSON', 'bm90IGpzb24='],
    ['a JSON array', rawMessage([1, 2])],
    ['no budget name', rawMessage({ costAmount: 1, budgetAmount: 1 })],
    ['non-numeric cost', rawMessage({ budgetDisplayName: PROD_BUDGET, costAmount: 'lots', budgetAmount: 50 })],
    ['zero budget', rawMessage({ budgetDisplayName: PROD_BUDGET, costAmount: 5, budgetAmount: 0 })],
    ['negative cost', rawMessage({ budgetDisplayName: PROD_BUDGET, costAmount: -5, budgetAmount: 50 })],
    ['incident without the label', rawMessage({ incident: { state: 'open' } })],
  ])('drops %s without throwing or acting', async (_label, data) => {
    const g = new FakeGoogle();
    const deps = makeDeps(g);
    const out = await handleMessage(data, deps);
    expect(out.result).toBe('dropped');
    expect(g.calls).toEqual([]);
    expect(deps.logs.some((l) => l.severity === 'WARNING')).toBe(true);
  });
});

describe('dry run', () => {
  it('acts on nothing and says so, at every step', async () => {
    const g = new FakeGoogle();
    const deps = makeDeps(g);
    const out = await handleMessage(budgetMessage(DEV_BUDGET, 500, 10), deps);
    expect(g.calls).toEqual([]);
    expect(out).toMatchObject({ steps: [{ status: 'dry-run' }, { status: 'dry-run' }, { status: 'dry-run' }] });
    expect(deps.logs.some((l) => l.message.startsWith('DRY RUN'))).toBe(true);
  });

  it('is per target: dev dry, prod live', async () => {
    const g = new FakeGoogle();
    await handleMessage(usageMessage('u8g2gl-dev'), makeDeps(g, makeConfig()));
    await handleMessage(usageMessage('u8g2gl-prod'), makeDeps(g, makeConfig()));
    expect(g.calls).toEqual(['disable u8g2gl-prod/u8g2gl-prod-designer', 'lock u8g2gl-prod']);
  });
});

describe('failures', () => {
  it('throws on a real API failure so the platform redelivers, and the retry then succeeds', async () => {
    const g = new FakeGoogle();
    const deps = makeDeps(g);
    g.failNext = 'billing';
    await expect(handleMessage(budgetMessage(PROD_BUDGET, 200), deps)).rejects.toThrow('billing down');
    await handleMessage(budgetMessage(PROD_BUDGET, 200), deps);
    expect(g.unlinked.has('u8g2gl-prod')).toBe(true);
    expect(g.calls.filter((c) => c.startsWith('disable'))).toHaveLength(1);
  });

  it('does not retry when disable-site fails after billing is already unlinked', async () => {
    const g = new FakeGoogle();
    g.unlinked.add('u8g2gl-prod');
    g.failNext = 'hosting';
    const deps = makeDeps(g);
    const out = await handleMessage(budgetMessage(PROD_BUDGET, 250), deps);
    expect(out).toMatchObject({ result: 'done', steps: [{ step: 'disable-site', status: 'failed' }, { step: 'lock-firestore', status: 'done' }, { step: 'unlink-billing', status: 'already' }] });
    expect(deps.logs.some((l) => l.message === 'skipping retry: billing is already unlinked')).toBe(true);
  });
});
