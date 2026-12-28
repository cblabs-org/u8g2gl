/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/test/google-api.test.ts
 * Purpose: Pins the exact REST calls the actions make (URL, verb, body),
 *          against a fake transport, because a wrong body here would be a
 *          silent no-op or a wrong action in production, and the drill is the
 *          only other check.
 */

import { describe, expect, it } from 'vitest';
import { createBillingClient, createHostingClient, createRulesClient, LOCKED_RULES, type HttpRequest } from '../src/google-api.js';

function transport(status: number, data: unknown = {}) {
  const sent: HttpRequest[] = [];
  return { sent, send: async (r: HttpRequest) => { sent.push(r); return { status, data }; } };
}

describe('Hosting', () => {
  it('publishes a SITE_DISABLE release with no versionName', async () => {
    const t = transport(200);
    await createHostingClient(t.send).disableSite('p', 's', 'why');
    expect(t.sent).toEqual([{
      method: 'POST',
      url: 'https://firebasehosting.googleapis.com/v1beta1/sites/s/releases',
      body: { type: 'SITE_DISABLE', message: 'why' },
    }]);
  });

  it('reads the newest release to see whether the site is disabled', async () => {
    const t = transport(200, { releases: [{ type: 'SITE_DISABLE' }] });
    expect(await createHostingClient(t.send).isSiteDisabled('p', 's')).toBe(true);
    expect(t.sent).toEqual([{
      method: 'GET',
      url: 'https://firebasehosting.googleapis.com/v1beta1/sites/s/releases?pageSize=1',
    }]);
    expect(await createHostingClient(transport(200, { releases: [{ type: 'DEPLOY' }] }).send).isSiteDisabled('p', 's')).toBe(false);
    expect(await createHostingClient(transport(200, {}).send).isSiteDisabled('p', 's')).toBe(false);
  });

  it('throws on 404 and server errors so bad URLs or faults are not swallowed', async () => {
    await expect(createHostingClient(transport(404).send).isSiteDisabled('p', 's')).rejects.toThrow('HTTP 404');
    await expect(createHostingClient(transport(500).send).disableSite('p', 's', 'x')).rejects.toThrow('HTTP 500');
  });
});

/** A transport that answers each call in turn. */
function script(...replies: { status: number; data?: unknown }[]) {
  const sent: HttpRequest[] = [];
  return { sent, send: async (r: HttpRequest) => { sent.push(r); const { status, data = {} } = replies[sent.length - 1]!; return { status, data }; } };
}

describe('Firestore rules', () => {
  const API = 'https://firebaserules.googleapis.com/v1';
  const release = { status: 200, data: { name: 'projects/p/releases/cloud.firestore', rulesetName: 'projects/p/rulesets/old' } };
  const holding = (content: string) => ({ status: 200, data: { source: { files: [{ name: 'firestore.rules', content }] } } });

  it('uploads the locked rules, then releases exactly that ruleset', async () => {
    const t = script({ status: 200, data: { name: 'projects/p/rulesets/new' } }, { status: 200 });
    await createRulesClient(t.send).lockFirestore('p');
    expect(t.sent).toEqual([
      { method: 'POST', url: `${API}/projects/p/rulesets`, body: { source: { files: [{ name: 'firestore.rules', content: LOCKED_RULES }] } } },
      { method: 'PATCH', url: `${API}/projects/p/releases/cloud.firestore`, body: { release: { name: 'projects/p/releases/cloud.firestore', rulesetName: 'projects/p/rulesets/new' } } },
    ]);
  });

  it('the locked rules allow nothing', () => {
    expect(LOCKED_RULES.match(/allow [^;]*;/g)).toEqual(['allow read, write: if false;']);
  });

  it('knows its own rules from any others by what they say', async () => {
    const t = script(release, holding(LOCKED_RULES));
    expect(await createRulesClient(t.send).isFirestoreLocked('p')).toBe(true);
    expect(t.sent.map((r) => r.url)).toEqual([`${API}/projects/p/releases/cloud.firestore`, `${API}/projects/p/rulesets/old`]);
    expect(await createRulesClient(script(release, holding('allow read: if true;')).send).isFirestoreLocked('p')).toBe(false);
  });

  it('has nothing to lock where no rules were released', async () => {
    expect(await createRulesClient(script({ status: 404 }).send).isFirestoreLocked('p')).toBe(true);
  });

  it('throws on any other error, and never releases a ruleset it was not given', async () => {
    await expect(createRulesClient(script({ status: 403 }).send).isFirestoreLocked('p')).rejects.toThrow('HTTP 403');
    await expect(createRulesClient(script(release, { status: 500 }).send).isFirestoreLocked('p')).rejects.toThrow('HTTP 500');
    const t = script({ status: 200, data: {} });
    await expect(createRulesClient(t.send).lockFirestore('p')).rejects.toThrow('no ruleset name');
    expect(t.sent).toHaveLength(1);
  });
});

describe('Billing', () => {
  it('unlinks with an empty billingAccountName', async () => {
    const t = transport(200);
    await createBillingClient(t.send).unlinkBilling('p');
    expect(t.sent).toEqual([{ method: 'PUT', url: 'https://cloudbilling.googleapis.com/v1/projects/p/billingInfo', body: { billingAccountName: '' } }]);
  });

  it('reads billing state', async () => {
    const on = { billingEnabled: true, billingAccountName: 'billingAccounts/X' };
    expect(await createBillingClient(transport(200, on).send).isBillingEnabled('p')).toBe(true);
    expect(await createBillingClient(transport(200, { billingEnabled: false }).send).isBillingEnabled('p')).toBe(false);
    expect(await createBillingClient(transport(200, { billingEnabled: true, billingAccountName: '' }).send).isBillingEnabled('p')).toBe(false);
  });
});
