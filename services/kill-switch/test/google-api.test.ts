/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/test/google-api.test.ts
 * Purpose: Pins the exact REST calls the two actions make (URL, verb, body),
 *          against a fake transport, because a wrong body here would be a
 *          silent no-op or a wrong action in production, and the drill is the
 *          only other check.
 */

import { describe, expect, it } from 'vitest';
import { createBillingClient, createHostingClient, type HttpRequest } from '../src/google-api.js';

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
