/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/src/google-api.ts
 * Purpose: The only code that talks to Google. The two actions the kill switch
 *          can take (disable one Hosting site, unlink one project's billing)
 *          are each a REST call, made directly so the service needs no SDK
 *          beyond google-auth-library. Keeping them behind two small interfaces
 *          lets every test fake Google entirely.
 *
 * Description: HostingClient and BillingClient, and their REST implementations.
 *              Each action first reads the current state so that a repeated
 *              message does nothing more (idempotence is a read, not a memory).
 *
 * Exports:
 * - HttpRequest, HttpRequester: The one-call transport the clients are built on
 * - HostingClient, BillingClient: What the handler needs from Google
 * - createHostingClient(), createBillingClient(): REST implementations
 * - createAuthRequester(): HttpRequester backed by Application Default Credentials
 */

import { GoogleAuth } from 'google-auth-library';

/** One REST call. */
export interface HttpRequest {
  readonly method: 'GET' | 'POST' | 'PUT';
  readonly url: string;
  readonly body?: unknown;
}

/** Sends a call and returns the parsed JSON, or the status for an error. */
export type HttpRequester = (request: HttpRequest) => Promise<{ readonly status: number; readonly data: unknown }>;

export interface HostingClient {
  /** True when the designer site's newest release is already a SITE_DISABLE. */
  isSiteDisabled(projectId: string, siteId: string): Promise<boolean>;
  /** Publish a SITE_DISABLE release of the site. */
  disableSite(projectId: string, siteId: string, message: string): Promise<void>;
}

export interface BillingClient {
  /** True when the project has a billing account attached and enabled. */
  isBillingEnabled(projectId: string): Promise<boolean>;
  /** Detach the project's billing account. */
  unlinkBilling(projectId: string): Promise<void>;
}

const HOSTING = 'https://firebasehosting.googleapis.com/v1beta1';
const BILLING = 'https://cloudbilling.googleapis.com/v1';

/** Throw on an unexpected status; the handler turns it into a retry. */
function expectOk(what: string, status: number): void {
  if (status < 200 || status >= 300) throw new Error(`${what} failed with HTTP ${status}`);
}

function field(data: unknown, name: string): unknown {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>)[name] : undefined;
}

/** Hosting REST client. */
export function createHostingClient(send: HttpRequester): HostingClient {
  return {
    async isSiteDisabled(projectId, siteId) {
      // Releases list newest first, so the first is what the site is serving.
      const res = await send({ method: 'GET', url: `${HOSTING}/projects/${projectId}/sites/${siteId}/releases?pageSize=1` });
      // A site that has never been released has nothing to disable: not disabled.
      if (res.status === 404) return false;
      expectOk('Listing releases', res.status);
      const releases = field(res.data, 'releases');
      return Array.isArray(releases) && field(releases[0], 'type') === 'SITE_DISABLE';
    },
    async disableSite(projectId, siteId, message) {
      // A SITE_DISABLE release takes no versionName (Firebase Hosting REST reference).
      const res = await send({
        method: 'POST',
        url: `${HOSTING}/projects/${projectId}/sites/${siteId}/releases`,
        body: { type: 'SITE_DISABLE', message: message.slice(0, 512) },
      });
      expectOk('Disabling the site', res.status);
    },
  };
}

/** Cloud Billing REST client. */
export function createBillingClient(send: HttpRequester): BillingClient {
  return {
    async isBillingEnabled(projectId) {
      const res = await send({ method: 'GET', url: `${BILLING}/projects/${projectId}/billingInfo` });
      expectOk('Reading billing info', res.status);
      const account = field(res.data, 'billingAccountName');
      return field(res.data, 'billingEnabled') === true && typeof account === 'string' && account !== '';
    },
    async unlinkBilling(projectId) {
      // An empty billingAccountName disassociates the account (Cloud Billing REST reference).
      const res = await send({
        method: 'PUT',
        url: `${BILLING}/projects/${projectId}/billingInfo`,
        body: { billingAccountName: '' },
      });
      expectOk('Unlinking billing', res.status);
    },
  };
}

/** An HttpRequester using the function's own service account (Application Default Credentials). */
export function createAuthRequester(): HttpRequester {
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
  return async ({ method, url, body }) => {
    const res = await auth.request({ method, url, data: body, validateStatus: () => true });
    return { status: res.status, data: res.data };
  };
}
