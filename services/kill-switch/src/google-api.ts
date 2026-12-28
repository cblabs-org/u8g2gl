/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/src/google-api.ts
 * Purpose: The only code that talks to Google. The three actions the kill
 *          switch can take (disable one Hosting site, lock one project's
 *          Firestore, unlink one project's billing) are REST calls, made
 *          directly so the service needs no SDK beyond google-auth-library.
 *          Keeping them behind small interfaces lets every test fake Google
 *          entirely.
 *
 * Description: HostingClient, RulesClient and BillingClient, and their REST implementations.
 *              Each action first reads the current state so that a repeated
 *              message does nothing more (idempotence is a read, not a memory).
 *
 * Exports:
 * - HttpRequest, HttpRequester: The one-call transport the clients are built on
 * - HostingClient, RulesClient, BillingClient: What the handler needs from Google
 * - LOCKED_RULES: The Firestore rules that refuse every client
 * - createHostingClient(), createRulesClient(), createBillingClient(): REST implementations
 * - createAuthRequester(): HttpRequester backed by Application Default Credentials
 */

import { GoogleAuth } from 'google-auth-library';

/** One REST call. */
export interface HttpRequest {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH';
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

export interface RulesClient {
  /** True when no client can reach the project's Firestore: locked already, or no rules were ever released. */
  isFirestoreLocked(projectId: string): Promise<boolean>;
  /** Replace the project's Firestore rules with ones that refuse every client. */
  lockFirestore(projectId: string): Promise<void>;
}

export interface BillingClient {
  /** True when the project has a billing account attached and enabled. */
  isBillingEnabled(projectId: string): Promise<boolean>;
  /** Detach the project's billing account. */
  unlinkBilling(projectId: string): Promise<void>;
}

const HOSTING = 'https://firebasehosting.googleapis.com/v1beta1';
const BILLING = 'https://cloudbilling.googleapis.com/v1';
const RULES = 'https://firebaserules.googleapis.com/v1';

/** The rules that refuse every client. Data is untouched, and restoring is releasing the old rules again. */
export const LOCKED_RULES = `rules_version = '2';
// Released by the U8G2GL kill switch: every client is refused. No data is changed.
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
`;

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
    async isSiteDisabled(_projectId, siteId) {
      // Releases list newest first, so the first is what the site is serving.
      // Hosting site IDs are globally unique; sites.releases lives at /v1beta1/sites/{siteId}/releases.
      const res = await send({ method: 'GET', url: `${HOSTING}/sites/${siteId}/releases?pageSize=1` });
      expectOk('Listing releases', res.status);
      const releases = field(res.data, 'releases');
      return Array.isArray(releases) && field(releases[0], 'type') === 'SITE_DISABLE';
    },
    async disableSite(_projectId, siteId, message) {
      // A SITE_DISABLE release takes no versionName (Firebase Hosting REST reference).
      const res = await send({
        method: 'POST',
        url: `${HOSTING}/sites/${siteId}/releases`,
        body: { type: 'SITE_DISABLE', message: message.slice(0, 512) },
      });
      expectOk('Disabling the site', res.status);
    },
  };
}

/** Firebase Rules REST client, for the one release Firestore obeys. */
export function createRulesClient(send: HttpRequester): RulesClient {
  const releaseName = (projectId: string): string => `projects/${projectId}/releases/cloud.firestore`;
  return {
    async isFirestoreLocked(projectId) {
      // With no release there is nothing to lock: Firestore refuses clients until rules are released.
      const release = await send({ method: 'GET', url: `${RULES}/${releaseName(projectId)}` });
      if (release.status === 404) return true;
      expectOk('Reading the Firestore rules release', release.status);
      // Compared by content, not by name: a ruleset's name says nothing about what it allows.
      const ruleset = await send({ method: 'GET', url: `${RULES}/${rulesetName(release.data, 'rulesetName')}` });
      expectOk('Reading the Firestore rules', ruleset.status);
      const files = field(field(ruleset.data, 'source'), 'files');
      return Array.isArray(files) && files.length === 1 && field(files[0], 'content') === LOCKED_RULES;
    },
    async lockFirestore(projectId) {
      // Rules can't be edited in place: upload a ruleset, then point the release at it.
      const created = await send({
        method: 'POST',
        url: `${RULES}/projects/${projectId}/rulesets`,
        body: { source: { files: [{ name: 'firestore.rules', content: LOCKED_RULES }] } },
      });
      expectOk('Uploading the locked Firestore rules', created.status);
      const name = releaseName(projectId);
      const released = await send({
        method: 'PATCH',
        url: `${RULES}/${name}`,
        body: { release: { name, rulesetName: rulesetName(created.data, 'name') } },
      });
      expectOk('Releasing the locked Firestore rules', released.status);
    },
  };
}

/** A ruleset's resource name from a reply, or a failure: without it the next call would go astray. */
function rulesetName(data: unknown, from: string): string {
  const name = field(data, from);
  if (typeof name !== 'string' || !/^projects\/[^/]+\/rulesets\/[^/]+$/.test(name)) throw new Error('Google returned no ruleset name');
  return name;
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
