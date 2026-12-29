/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/accounts/accounts.emulator.ts
 * Purpose: The real sign-in library, as shipped, against Google's Auth and
 *          Firestore emulators with the deployed rules (H-1 B3): what the
 *          pretend accounts of accounts.static.ts cannot show. That the rules
 *          accept every write; that deleting leaves nothing; that the
 *          library's own errors become words; and which origins it uses, under
 *          the very policy the site sends.
 * Description: Every page response carries the designer's headers with
 *              accounts, as `generate-firebase-json.mjs` writes them, plus the
 *              two emulators' addresses. An emulator's address names the real
 *              host in its path, so the hosts the library would contact are
 *              read from the requests. What the emulators do not do (sign-ups
 *              turned off) is answered by the test, in the service's own words.
 *              The account gate is the real one but for its check of a token's
 *              signature, because an emulator signs nothing.
 *              Nobody's account is involved: the emulator's page invents one.
 *
 * Exports: none; Playwright tests.
 */

import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readList } from '../../../services/account-gate/src/allow-list';
import { createGateServer } from '../../../services/account-gate/src/server';
import { signInOf } from '../../../services/account-gate/src/token';
import { TERMS_VERSION } from '../../src/accounts/account-provider';

const PROJECT = 'demo-u8g2gl-accounts';
/** scripts/accounts-emulators.mjs starts them here. */
const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = 'http://127.0.0.1:8089';
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'hosting', 'generate-firebase-json.mjs');

/** One Hosting header rule, as the script writes it. */
interface HeaderRule {
  readonly source: string;
  readonly headers: ReadonlyArray<{ readonly key: string; readonly value: string }>;
}

/** What the page did, per test. */
let hosts = new Set<string>();
let violations: string[] = [];

const bar = (page: Page): Locator => page.getByRole('region', { name: 'Demo' });
const signIn = (page: Page): Locator => bar(page).getByRole('button', { name: 'Sign in', exact: true });
const me = (page: Page): Locator => bar(page).getByRole('button', { name: /^Your account/ });
const box = (page: Page, name: string): Locator => page.getByRole('dialog', { name, exact: true });

// realHost
// The host a request would go to with no emulator.
function realHost(address: string): string {
  const url = new URL(address);
  if (url.origin === AUTH) return /^\/([a-z]+\.googleapis\.com)\//.exec(url.pathname)?.[1] ?? 'the page’s own /__/auth/';
  return url.origin === FIRESTORE ? 'firestore.googleapis.com' : url.host;
}

test.beforeEach(async ({ page, baseURL, browserName, request }) => {
  // --- Empty emulators ---
  await request.delete(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { headers: { authorization: 'Bearer owner' } });
  await request.delete(`${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`);

  // --- The page as Hosting sends it, with the project's settings where Hosting serves them ---
  const { designerHeaders } = (await import(pathToFileURL(SCRIPT).href)) as { designerHeaders(options: { accounts: boolean }): readonly HeaderRule[] };
  const headers = Object.fromEntries((designerHeaders({ accounts: true }).find((rule) => rule.source === '**')?.headers ?? []).map(({ key, value }) => [key, value]));
  let policy = (headers['Content-Security-Policy'] ?? '')
    .replace("connect-src 'self'", `connect-src 'self' ${AUTH} ${FIRESTORE}`)
    .replace("frame-src 'self'", `frame-src 'self' ${AUTH}`);
  // WebKit would fetch loopback over HTTPS (e2e/static/policy.static.ts).
  if (browserName === 'webkit') policy = policy.replace(/; upgrade-insecure-requests$/, '');
  const own = new URL(baseURL ?? '').origin;
  await page.route(
    (url) => url.origin === own,
    async (route) => {
      if (new URL(route.request().url()).pathname === '/__/firebase/init.json') {
        return route.fulfill({ json: { apiKey: 'not-a-key', projectId: PROJECT, authDomain: 'wrong.example.com', emulators: { auth: AUTH, firestoreHost: '127.0.0.1', firestorePort: 8089 } } });
      }
      const response = await route.fetch();
      return route.fulfill({ response, headers: { ...response.headers(), ...headers, 'Content-Security-Policy': policy } });
    },
  );
  // Chromium takes a page the test answers for one from the internet, which may
  // not reach this computer without leave. The site's own frame is on the site.
  if (browserName === 'chromium') await page.context().grantPermissions(['local-network-access']);
  // The emulator's own page is dressed from two sites the real one never uses.
  await page.context().route(/^https:\/\/(unpkg\.com|fonts\.googleapis\.com)\//, (route) => route.abort());

  hosts = new Set();
  violations = [];
  page.on('request', (sent) => {
    const url = new URL(sent.url());
    if (url.origin !== own && url.protocol.startsWith('http')) hosts.add(realHost(sent.url()));
  });
  await page.exposeFunction('testViolation', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    const report = (globalThis as unknown as { testViolation?: (text: string) => void }).testViolation;
    document.addEventListener('securitypolicyviolation', (event) => report?.(`${event.violatedDirective} ${event.blockedURI}`));
  });
  await page.goto('./?sample=smoke');
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
  expect([...hosts], 'nobody is contacted before the box is opened').toEqual([]);
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  // Google's loader tries a usage ping on a sample of visits. It is refused on purpose, and signing in goes on.
  const needed = violations.filter((text) => !text.startsWith('connect-src https://apis.google.com/js/gen_204'));
  expect(needed, 'the policy refuses nothing the library needs').toEqual([]);
});

// openWindow
// Presses a provider, and gives the window that opens.
async function openWindow(page: Page, provider: 'GitHub' | 'Google'): Promise<Page> {
  const button = box(page, 'Sign in').getByRole('button', { name: `Continue with ${provider}` });
  await expect(button).toHaveAttribute('aria-disabled', 'false');
  const [popup] = await Promise.all([page.waitForEvent('popup'), button.click()]);
  return popup;
}

// asAnn
// In the emulator's window: makes an account the first time, chooses it after.
async function asAnn(popup: Page, isNew: boolean): Promise<void> {
  if (!isNew) return popup.locator('.js-reuse-account').first().click();
  await popup.locator('#add-account-button').click();
  await popup.locator('#email-input').fill('ann@example.com');
  await popup.locator('#display-name-input').fill('Ann Example');
  await popup.locator('#sign-in').click();
}

// becomeMember
// From the demo to a member.
async function becomeMember(page: Page, answers: { buildingOn?: string; emails?: boolean } = {}): Promise<void> {
  await signIn(page).click();
  await asAnn(await openWindow(page, 'GitHub'), true);
  const step = box(page, 'Create your account');
  await expect(step).toContainText('Ann Example');
  if (answers.buildingOn !== undefined) await step.getByRole('textbox').fill(answers.buildingOn);
  if (answers.emails === true) await step.getByRole('checkbox', { name: 'Email me occasional news about U8G2GL' }).check();
  await step.getByRole('checkbox', { name: /^I agree/ }).check();
  await step.getByRole('button', { name: 'Create account' }).click();
  await expect(me(page)).toHaveText('A');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

// profiles
// Every profile in the emulator, as Firestore keeps it, past the rules.
async function profiles(page: Page): Promise<Array<Record<string, Record<string, unknown>>>> {
  const response = await page.request.get(`${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents/users`, { headers: { authorization: 'Bearer owner' } });
  const { documents = [] } = (await response.json()) as { documents?: Array<{ fields: Record<string, Record<string, unknown>> }> };
  return documents.map(({ fields }) => fields);
}

// accounts
// How many accounts the emulator has.
async function accounts(page: Page): Promise<number> {
  const response = await page.request.post(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:query`, { headers: { authorization: 'Bearer owner' }, data: {} });
  return ((await response.json()) as { userInfo?: unknown[] }).userInfo?.length ?? 0;
}

test('a whole life: join, known after a reload, change, sign out, in again, delete; by the rules and the policy', async ({ page }) => {
  await becomeMember(page, { buildingOn: 'a clock', emails: true });
  const [made] = await profiles(page);
  expect(Object.keys(made ?? {}).sort()).toEqual(['buildingOn', 'createdAt', 'emailConsent', 'emailConsentAt', 'termsAcceptedAt', 'termsVersion']);
  expect(made).toMatchObject({ termsVersion: { stringValue: TERMS_VERSION }, buildingOn: { stringValue: 'a clock' }, emailConsent: { booleanValue: true } });

  // --- The designer sets no cookies, as its privacy notice says ---
  expect(await page.context().cookies(), 'cookies while signed in').toEqual([]);

  // --- The session is the browser's, not the page's ---
  await page.reload();
  await expect(me(page)).toHaveText('A');

  // --- Consent withdrawn takes its date with it, and an answer emptied is gone ---
  await me(page).click();
  const panel = box(page, 'Your account');
  for (const held of ['Ann Example', 'ann@example.com', 'GitHub', `version ${TERMS_VERSION}`]) await expect(panel).toContainText(held);
  await panel.getByRole('textbox').fill('');
  await panel.getByRole('checkbox').uncheck();
  await panel.getByRole('button', { name: 'Save changes' }).click();
  await expect(panel.getByRole('status')).toHaveText('Saved');
  const [changed] = await profiles(page);
  expect(Object.keys(changed ?? {}).sort()).toEqual(['createdAt', 'emailConsent', 'termsAcceptedAt', 'termsVersion']);
  expect(changed?.createdAt).toEqual(made?.createdAt);

  // --- Out, and in again with no first-time step ---
  await panel.getByRole('button', { name: 'Sign out' }).click();
  await expect(signIn(page)).toBeVisible();
  await signIn(page).click();
  await asAnn(await openWindow(page, 'GitHub'), false);
  await expect(me(page)).toHaveText('A');

  // --- Deleted: the profile and the account ---
  await me(page).click();
  await panel.getByRole('button', { name: 'Delete my account…' }).click();
  await box(page, 'Delete your account?').getByRole('button', { name: 'Delete my account', exact: true }).click();
  await expect(signIn(page)).toBeVisible();
  expect([await accounts(page), (await profiles(page)).length]).toEqual([0, 0]);

  // --- Whom the page contacted, by their real names ---
  expect([...hosts].sort()).toEqual(['apis.google.com', 'firestore.googleapis.com', 'identitytoolkit.googleapis.com', 'securetoken.googleapis.com', 'the page’s own /__/auth/']);
});

// asIfAgreedTo
// Changes the terms the one profile agreed to, past the rules, as a new version of them would.
async function asIfAgreedTo(page: Page, version: string): Promise<void> {
  const collection = `${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents/users`;
  const headers = { authorization: 'Bearer owner' };
  const { documents = [] } = (await (await page.request.get(collection, { headers })).json()) as { documents?: Array<{ name: string }> };
  const response = await page.request.patch(`${FIRESTORE}/v1/${documents[0]?.name}?updateMask.fieldPaths=termsVersion`, {
    headers,
    data: { fields: { termsVersion: { stringValue: version } } },
  });
  expect(response.ok()).toBe(true);
}

test('terms that have changed: the rules let a member agree, and answer about emails again; one who does not still has an account', async ({ page }) => {
  await becomeMember(page, { buildingOn: 'a clock', emails: true });
  await asIfAgreedTo(page, 'draft-1');
  const [before] = await profiles(page);
  await page.reload();
  const step = box(page, 'The terms have changed');
  await expect(step).toBeVisible();

  // --- Not agreed: signed out, with everything kept ---
  await step.getByRole('button', { name: 'Sign out' }).click();
  await expect(signIn(page)).toBeVisible();
  expect(await accounts(page)).toBe(1);
  expect(await profiles(page)).toEqual([before]);

  // --- In again, and agreed ---
  await signIn(page).click();
  await asAnn(await openWindow(page, 'GitHub'), false);
  await step.getByRole('checkbox', { name: /^I agree/ }).check();
  await step.getByRole('button', { name: 'Agree', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(me(page)).toHaveText('A');
  const [after] = await profiles(page);
  // The yes given with the older terms is gone, with its date, as the box was left unticked.
  const { emailConsentAt: _, ...kept } = before ?? {};
  expect(after).toEqual({ ...kept, emailConsent: { booleanValue: false }, termsVersion: { stringValue: TERMS_VERSION }, termsAcceptedAt: after?.termsAcceptedAt });
  expect(after?.termsAcceptedAt).not.toEqual(before?.termsAcceptedAt);
  await page.reload();
  await expect(me(page)).toHaveText('A');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // --- And with a yes, which the rules take with a date of its own ---
  await asIfAgreedTo(page, 'draft-1');
  await page.reload();
  await step.getByRole('checkbox', { name: /^I agree/ }).check();
  await step.getByRole('checkbox', { name: 'Email me occasional news about U8G2GL' }).check();
  await step.getByRole('button', { name: 'Agree', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const [yes] = await profiles(page);
  expect(yes).toMatchObject({ emailConsent: { booleanValue: true }, termsVersion: { stringValue: TERMS_VERSION } });
  expect(yes?.emailConsentAt).toEqual(yes?.termsAcceptedAt);
});

test('not joining leaves no account', async ({ page }) => {
  await signIn(page).click();
  await asAnn(await openWindow(page, 'Google'), true);
  await expect(box(page, 'Create your account')).toBeVisible();
  expect(await accounts(page)).toBe(1);
  await box(page, 'Create your account').getByRole('button', { name: 'Don’t create it' }).click();
  await expect(signIn(page)).toBeVisible();
  expect([await accounts(page), (await profiles(page)).length]).toEqual([0, 0]);
});

test('deleting long after signing in signs in again first', async ({ page }) => {
  await page.clock.install();
  await becomeMember(page);
  await me(page).click();
  await box(page, 'Your account').getByRole('button', { name: 'Delete my account…' }).click();
  const go = box(page, 'Delete your account?').getByRole('button', { name: 'Delete my account', exact: true });
  await expect(go).toHaveAttribute('aria-disabled', 'false');
  await page.clock.fastForward('10:00');
  const [popup] = await Promise.all([page.waitForEvent('popup'), go.click()]);
  expect((await profiles(page)).length, 'nothing is deleted before the sign-in').toBe(1);
  await asAnn(popup, false);
  await expect(signIn(page)).toBeVisible({ timeout: 20_000 });
  expect([await accounts(page), (await profiles(page)).length]).toEqual([0, 0]);
});

test('the library’s own refusals become words: closed window, blocked window, closed sign-ups, no connection', async ({ page }) => {
  await signIn(page).click();
  const open = box(page, 'Sign in');
  const alert = open.getByRole('alert');

  // --- Closed by the person: silence, once the library notices ---
  await (await openWindow(page, 'GitHub')).close();
  await expect(open.getByRole('status')).toContainText('New here?', { timeout: 20_000 });
  await expect(alert).toHaveCount(0);

  // --- Sign-ups closed, in the service's own answer ---
  const answer = /identitytoolkit\.googleapis\.com\/v1\/accounts:signInWithIdp/;
  await page.route(answer, (route) =>
    route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { error: { code: 400, message: 'ADMIN_ONLY_OPERATION', errors: [{ message: 'ADMIN_ONLY_OPERATION' }] } } }),
  );
  await asAnn(await openWindow(page, 'GitHub'), true);
  await expect(alert).toContainText('New sign-ups are closed');
  await page.unroute(answer);

  // --- The browser's own blocker ---
  await page.evaluate(() => {
    window.open = () => null;
  });
  await open.getByRole('button', { name: 'Continue with GitHub' }).click();
  await expect(alert).toContainText('Allow pop-ups');
});

// throughGate
// Runs a test's work with the account gate in front of the emulator, and takes it away after.
//   work — given a way to change who is listed
async function throughGate(page: Page, listed: string, work: (list: (text: string) => Promise<void>) => Promise<void>): Promise<string[]> {
  const asked: string[] = [];
  const deps = {
    list: readList(listed),
    log: () => undefined,
    verify: async (token: string) => {
      const signIn = signInOf(JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>);
      asked.push(signIn.event);
      return signIn;
    },
  };
  let gate = createGateServer(deps);
  await new Promise<void>((resolve) => gate.listen(0, '127.0.0.1', resolve));
  const { port } = gate.address() as AddressInfo;
  const triggers = async (functionUri: string | undefined): Promise<void> => {
    const response = await page.request.patch(`${AUTH}/identitytoolkit.googleapis.com/v2/projects/${PROJECT}/config?updateMask=blockingFunctions`, {
      headers: { authorization: 'Bearer owner' },
      data: { blockingFunctions: functionUri === undefined ? {} : { triggers: { beforeCreate: { functionUri }, beforeSignIn: { functionUri } } } },
    });
    expect(response.ok()).toBe(true);
  };
  await triggers(`http://127.0.0.1:${port}/`);
  const stop = (): Promise<void> => new Promise((resolve) => {
    gate.close(() => resolve());
    gate.closeAllConnections();
  });
  try {
    // A new list is a new start of the service, as it is when deployed.
    await work(async (text) => {
      await stop();
      gate = createGateServer({ ...deps, list: readList(text) });
      await new Promise<void>((resolve) => gate.listen(port, '127.0.0.1', resolve));
    });
  } finally {
    await triggers(undefined);
    await stop();
  }
  return asked;
}

test('the account gate: a stranger is told and has no account; a listed person joins; taken off the list, they cannot sign in again', async ({ page }) => {
  const asked = await throughGate(page, 'bob@example.com', async (list) => {
    // --- Not listed: told, signed out, and no account made ---
    await signIn(page).click();
    await asAnn(await openWindow(page, 'Google'), true);
    const alert = box(page, 'Sign in').getByRole('alert');
    await expect(alert).toContainText('Accounts here are for invited people');
    await expect(alert).toContainText('design.u8g2gl.com');
    expect(await accounts(page)).toBe(0);
    await page.reload();
    await expect(signIn(page)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // --- Listed ---
    await list('ann@example.com');
    await signIn(page).click();
    await asAnn(await openWindow(page, 'Google'), true);
    const step = box(page, 'Create your account');
    await step.getByRole('checkbox', { name: /^I agree/ }).check();
    await step.getByRole('button', { name: 'Create account' }).click();
    await expect(me(page)).toHaveText('A');

    // --- Taken off: still signed in, as a session is not a sign-in, and refused the next one ---
    await list('bob@example.com');
    await page.reload();
    await expect(me(page)).toHaveText('A');
    await me(page).click();
    await box(page, 'Your account').getByRole('button', { name: 'Sign out' }).click();
    await signIn(page).click();
    await asAnn(await openWindow(page, 'Google'), false);
    await expect(alert).toContainText('Accounts here are for invited people');
    await expect(signIn(page)).toBeVisible();
    expect([await accounts(page), (await profiles(page)).length], 'their account is still there, for its keeper to delete').toEqual([1, 1]);
  });
  expect(asked).toEqual(['beforeCreate', 'beforeCreate', 'beforeSignIn', 'beforeSignIn']);
});

test('the account gate: a GitHub account is let in by its ID, and Google is not by the same number', async ({ page }) => {
  const id = '5'.repeat(40);
  // The emulator's window makes up a provider's ID from random digits: these ones, here.
  const withId = async (popup: Page): Promise<Page> => {
    await popup.evaluate(() => void (Math.random = () => 0.5));
    return popup;
  };
  const asked = await throughGate(page, 'github:1001', async (list) => {
    const alert = box(page, 'Sign in').getByRole('alert');
    await signIn(page).click();
    await asAnn(await withId(await openWindow(page, 'GitHub')), true);
    await expect(alert).toContainText('Accounts here are for invited people');
    expect(await accounts(page)).toBe(0);

    await list(`github:${id}`);
    await asAnn(await withId(await openWindow(page, 'Google')), true);
    await expect(box(page, 'Sign in').getByRole('status')).toContainText('New here?');
    await expect(alert).toContainText('Accounts here are for invited people');
    expect(await accounts(page)).toBe(0);

    // --- By GitHub: made, out, and in again ---
    await asAnn(await withId(await openWindow(page, 'GitHub')), true);
    const step = box(page, 'Create your account');
    await step.getByRole('checkbox', { name: /^I agree/ }).check();
    await step.getByRole('button', { name: 'Create account' }).click();
    await me(page).click();
    await box(page, 'Your account').getByRole('button', { name: 'Sign out' }).click();
    await signIn(page).click();
    await asAnn(await openWindow(page, 'GitHub'), false);
    await expect(me(page)).toHaveText('A');
  });
  expect(asked).toEqual(['beforeCreate', 'beforeCreate', 'beforeCreate', 'beforeSignIn', 'beforeSignIn']);
});

test('with Google’s loader blocked, as an ad blocker may, the box says what is blocked', async ({ page }) => {
  await page.route('https://apis.google.com/**', (route) => route.abort());
  await signIn(page).click();
  const button = box(page, 'Sign in').getByRole('button', { name: 'Continue with GitHub' });
  await expect(button).toHaveAttribute('aria-disabled', 'false');
  await button.click();
  await expect(box(page, 'Sign in').getByRole('alert')).toContainText('apis.google.com', { timeout: 30_000 });
});

test('a profile that cannot be reached is said, in words, and read on the next try', async ({ page }) => {
  await becomeMember(page);
  await page.route(`${FIRESTORE}/**`, (route) => route.abort());
  await page.reload();
  await me(page).click();
  const panel = box(page, 'Your account');
  await expect(panel.getByRole('alert')).toContainText('Check your connection', { timeout: 20_000 });
  await page.unroute(`${FIRESTORE}/**`);
  await panel.getByRole('button', { name: 'Try again' }).click();
  await expect(panel).toContainText('ann@example.com');
});
