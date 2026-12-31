/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/accounts.static.ts
 * Purpose: Accounts as a person meets them (H-1 B3), in all three engines:
 *          joining, coming back, terms that have changed, not joining, every refusal in words, changing
 *          and seeing what is held, signing out, deleting, and what an account
 *          is for, a folder; with the open project untouched throughout. And
 *          the live designer's own address, before its sign-in is set up, and
 *          a copy at any other, where there is no sign of any of it.
 * Description: Against `dist-static/`, with pretend accounts in place of the
 *              sign-in library's chunk (`support/fake-accounts.ts`). One test
 *              loads the real library, to be told this copy has no settings.
 *              A folder's own side of signing out is in folder.static.ts.
 *
 * Exports: none; Playwright tests.
 */

import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { NOT_INVITED } from '../../src/accounts/account-problem';
import { TERMS_CHANGE, TERMS_VERSION } from '../../src/accounts/account-provider';
import { ANN, ANN_AGREED_BEFORE, ANN_IS_MEMBER, fakeAccounts, setWorld, world } from '../support/fake-accounts';
import { openScreen, select, setField } from '../support/scenario-steps';
import { chooseFrom, openMenu } from '../support/menu-bar';
import { generateButton } from '../support/side-bar';

const bar = (page: Page): Locator => page.getByRole('region', { name: 'Demo' });
const signIn = (page: Page): Locator => bar(page).getByRole('button', { name: 'Sign in', exact: true });
const me = (page: Page): Locator => bar(page).getByRole('button', { name: /^Your account/ });
const box = (page: Page, name: string): Locator => page.getByRole('dialog', { name, exact: true });
const signInBox = (page: Page): Locator => box(page, 'Sign in');
const firstTime = (page: Page): Locator => box(page, 'Create your account');
const changedTerms = (page: Page): Locator => box(page, 'The terms have changed');
const panel = (page: Page): Locator => box(page, 'Your account');

/** What a site whose sign-in is not set up says, and that the demo goes on. */
const NOT_SET_UP = 'Sign-in isn’t set up on this site. The demo still works without it: you can edit, and open and download zips.';

/** Requests that left the page's origin, per test. */
let offOrigin: string[] = [];
/** The other address a test opened the page at, whose own requests are not outside ones, however late they come. */
let visited: string | undefined;
test.beforeEach(({ page, baseURL }) => {
  offOrigin = [];
  visited = undefined;
  const own = new URL(baseURL ?? '').origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol !== 'data:' && url.protocol !== 'blob:' && url.origin !== own) offOrigin.push(request.url());
  });
});
test.afterEach(async ({ page }) => {
  expect(offOrigin.filter((url) => new URL(url).host !== visited), 'nothing leaves the page').toEqual([]);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

// openDemo
// Loads the demo and waits for its first live frame.
async function openDemo(page: Page, address = './?sample=smoke'): Promise<void> {
  await page.goto(address);
  await expect(page.locator('.canvas-frame')).toHaveAttribute('data-stale', 'false', { timeout: 20_000 });
}

// edited
// An edit, and what shows that it is still there.
async function edit(page: Page): Promise<void> {
  await openScreen(page, 'main');
  await select(page, 'label_1');
  await setField(page, 'y', '3');
}
async function stillEdited(page: Page): Promise<void> {
  await expect(page.getByRole('complementary', { name: 'Properties' }).getByRole('textbox', { name: 'y', exact: true })).toHaveValue('3');
  await expect(bar(page).locator('.project-state')).toHaveText('Changes not downloaded');
}

// press
// One of the box's providers, once it can be pressed.
async function press(page: Page, provider: 'GitHub' | 'Google'): Promise<void> {
  const button = signInBox(page).getByRole('button', { name: `Continue with ${provider}` });
  await expect(button).toHaveAttribute('aria-disabled', 'false');
  await button.click();
}

test('joining by keyboard: the box, the first-time step, and a member, with the open project as it was @cross-browser', async ({ page }) => {
  await fakeAccounts(page);
  await openDemo(page);
  await edit(page);
  expect((await world(page)).calls, 'nothing of sign-in is loaded before it is asked for').toEqual([]);

  // --- The box: focus in, round, out by Escape and back ---
  await signIn(page).focus();
  await page.keyboard.press('Enter');
  const github = signInBox(page).getByRole('button', { name: 'Continue with GitHub' });
  await expect(github).toBeFocused();
  await expect(github).toHaveAttribute('aria-disabled', 'false');
  await expect(signInBox(page)).toContainText('Your project stays on your computer');
  await expect(signInBox(page)).not.toContainText(/email link/i);
  for (const [name, href] of [['Privacy notice', 'privacy'], ['Terms of service', 'terms']] as const) {
    const link = signInBox(page).getByRole('link', { name });
    await expect(link).toHaveAttribute('href', `https://dev.u8g2gl.com/${href}.html`);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener');
  }
  await page.keyboard.press('Shift+Tab');
  await expect(signInBox(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(github).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(signIn(page)).toBeFocused();

  // --- In, and the first-time step ---
  await page.keyboard.press('Enter');
  await expect(github).toBeFocused();
  await expect(github).toHaveAttribute('aria-disabled', 'false');
  await page.keyboard.press('Enter');
  const answer = firstTime(page).getByRole('textbox', { name: 'What are you building on?' });
  await expect(answer).toBeFocused();
  await expect(firstTime(page)).toContainText('Ann Example');
  await expect(answer).toHaveAttribute('maxlength', '200');
  const emails = firstTime(page).getByRole('checkbox', { name: 'Email me occasional news about U8G2GL' });
  const agree = firstTime(page).getByRole('checkbox', { name: /^I agree to the terms of service/ });
  await expect(emails).not.toBeChecked();
  await expect(agree).not.toBeChecked();
  await expect(firstTime(page).getByRole('link', { name: 'terms of service' })).toHaveAttribute('href', 'https://dev.u8g2gl.com/terms.html');
  await page.keyboard.type('  an ESP32 clock ');

  // --- Not without agreeing ---
  await firstTime(page).getByRole('button', { name: 'Create account' }).click();
  await expect(firstTime(page).getByRole('alert')).toContainText('agree to the terms of service');
  await expect(agree).toBeFocused();
  expect((await world(page)).calls).not.toContain('createProfile');
  await page.keyboard.press('Space');
  await expect(agree).toBeChecked();
  await page.keyboard.press('Enter');

  // --- A member: the initial, the focus on it, and nothing of theirs moved ---
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(me(page)).toHaveText('A');
  await expect(me(page)).toBeFocused();
  await stillEdited(page);
  await expect(page).toHaveURL(/\?sample=smoke$/);
  const { profile } = (await world(page)).accounts.ann ?? {};
  expect(profile).toMatchObject({ buildingOn: 'an ESP32 clock', emailConsent: false, termsVersion: TERMS_VERSION });
  expect(profile).not.toHaveProperty('emailConsentAt');
  expect(await page.evaluate(() => localStorage.getItem('u8g2gl.signed-in'))).toBe('1');
});

test('coming back: known on the next visit with nothing asked, and one press after signing out @cross-browser', async ({ page }) => {
  await fakeAccounts(page, ANN_IS_MEMBER);
  await openDemo(page);
  await expect(me(page)).toHaveText('A');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await me(page).click();
  await panel(page).getByRole('button', { name: 'Sign out' }).click();
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('u8g2gl.signed-in'))).toBeNull();
  expect((await world(page)).accounts.ann?.profile, 'signing out deletes nothing').toBeDefined();

  await signIn(page).click();
  await press(page, 'Google');
  await expect(me(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // --- And signed out, the next visit loads nothing ---
  await me(page).click();
  await panel(page).getByRole('button', { name: 'Sign out' }).click();
  await expect(signIn(page)).toBeVisible();
  await setWorld(page, { calls: [] });
  await page.reload();
  await expect(signIn(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect((await world(page)).calls).toEqual([]);
});

test('not joining, by the button or by Escape, keeps nobody; and a tab closed at that step finds it again @cross-browser', async ({ page }) => {
  await fakeAccounts(page);
  await openDemo(page);
  for (const leave of [() => firstTime(page).getByRole('button', { name: 'Don’t create it' }).click(), () => page.keyboard.press('Escape')]) {
    await signIn(page).click();
    await press(page, 'GitHub');
    await expect(firstTime(page)).toBeVisible();
    expect(Object.keys((await world(page)).accounts)).toEqual(['ann']);
    await leave();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(signIn(page)).toBeVisible();
    expect((await world(page)).accounts).toEqual({});
  }

  await signIn(page).click();
  await press(page, 'GitHub');
  await expect(firstTime(page)).toBeVisible();
  await page.reload();
  await expect(firstTime(page)).toBeVisible();

  // --- A failure to delete is said, and the step stays ---
  await setWorld(page, { faults: { deleteAccount: 'auth/network-request-failed' } });
  await firstTime(page).getByRole('button', { name: 'Don’t create it' }).click();
  await expect(firstTime(page).getByRole('alert')).toContainText('Check your connection');
  await firstTime(page).getByRole('button', { name: 'Don’t create it' }).click();
  await expect(signIn(page)).toBeVisible();
  expect((await world(page)).accounts).toEqual({});
});

test('terms that have changed: asked on the next visit, by keyboard, and about emails again; what else was answered and the project stay @cross-browser', async ({ page }) => {
  await fakeAccounts(page, ANN_AGREED_BEFORE);
  await openDemo(page);
  const agree = changedTerms(page).getByRole('checkbox', { name: /^I agree to the terms of service/ });
  await expect(agree).toBeFocused();
  await expect(agree).not.toBeChecked();
  const emails = changedTerms(page).getByRole('checkbox', { name: 'Email me occasional news about U8G2GL' });
  await expect(emails, 'a yes to emails about the beta is not a yes to these').not.toBeChecked();
  await expect(changedTerms(page).getByRole('checkbox'), 'nothing else is asked').toHaveCount(2);
  await expect(changedTerms(page).getByRole('textbox')).toHaveCount(0);
  await expect(changedTerms(page)).toContainText(TERMS_CHANGE.whatChanged);
  await expect(changedTerms(page).getByRole('link', { name: 'terms of service' })).toHaveAttribute('href', 'https://dev.u8g2gl.com/terms.html');
  await expect(changedTerms(page).getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', 'https://dev.u8g2gl.com/privacy.html');

  // --- Tab goes round inside; Escape changes nothing, and the demo goes on ---
  const go = changedTerms(page).getByRole('button', { name: 'Agree', exact: true });
  await page.keyboard.press('Shift+Tab');
  await expect(go).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(agree).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const { accounts } = ANN_AGREED_BEFORE;
  expect((await world(page)).accounts).toEqual(accounts);
  await edit(page);

  // --- Pressed: asked again, and not without the tick ---
  await me(page).focus();
  await page.keyboard.press('Enter');
  await expect(agree).toBeFocused();
  await go.click();
  await expect(changedTerms(page).getByRole('alert')).toHaveText('To go on, agree to the terms of service.');
  await expect(agree).toBeFocused();
  expect((await world(page)).calls).not.toContain('agreeToTerms');
  await page.keyboard.press('Space');

  // --- Not saved: said, with the tick still there ---
  await setWorld(page, { faults: { agreeToTerms: 'unavailable' } });
  await page.keyboard.press('Enter');
  await expect(changedTerms(page).getByRole('alert')).toContainText('Check your connection');
  await expect(agree).toBeChecked();
  expect((await world(page)).accounts).toEqual(accounts);
  await expect(go).toHaveAttribute('aria-disabled', 'false');
  await agree.press('Enter');

  // --- A member, with the rest of the profile as it was ---
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(me(page)).toBeFocused();
  await stillEdited(page);
  const { termsVersion, termsAcceptedAt, ...rest } = (await world(page)).accounts.ann?.profile ?? {};
  const { createdAt, termsAcceptedAt: before } = accounts?.ann?.profile ?? {};
  expect([termsVersion, rest], 'left unticked, so no emails').toEqual([TERMS_VERSION, { buildingOn: 'a clock', createdAt, emailConsent: false }]);
  expect(termsAcceptedAt).not.toBe(before);
  await page.reload();
  await expect(me(page)).toHaveText('A');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('terms that have changed, with a yes to emails: it is dated now, and the panel shows it @cross-browser', async ({ page }) => {
  await fakeAccounts(page, ANN_AGREED_BEFORE);
  await openDemo(page);
  await changedTerms(page).getByRole('checkbox', { name: /^I agree/ }).check();
  await changedTerms(page).getByRole('checkbox', { name: 'Email me occasional news about U8G2GL' }).check();
  await changedTerms(page).getByRole('button', { name: 'Agree', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const { profile } = (await world(page)).accounts.ann ?? {};
  expect(profile).toMatchObject({ buildingOn: 'a clock', emailConsent: true, termsVersion: TERMS_VERSION });
  expect(profile?.emailConsentAt).toBe(profile?.termsAcceptedAt);
  await me(page).click();
  await expect(panel(page).getByRole('checkbox')).toBeChecked();
  await expect(panel(page)).toContainText('Emails agreed');
});

test('terms that have changed, not agreed: signing out keeps the account, and deleting it asks as ever @cross-browser', async ({ page }) => {
  await fakeAccounts(page, ANN_AGREED_BEFORE);
  await openDemo(page);
  await changedTerms(page).getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(changedTerms(page), 'the next visit asks').toContainText('Your account is kept');
  await changedTerms(page).getByRole('button', { name: 'Sign out' }).click();
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await world(page)).accounts).toEqual(ANN_AGREED_BEFORE.accounts);

  // --- Signing in asks; deleting is asked about, and can be thought better of ---
  await signIn(page).click();
  await press(page, 'GitHub');
  await changedTerms(page).getByRole('button', { name: 'Delete my account…' }).click();
  const ask = box(page, 'Delete your account?');
  await ask.getByRole('button', { name: 'Keep my account' }).click();
  await expect(changedTerms(page)).toBeVisible();
  await changedTerms(page).getByRole('button', { name: 'Delete my account…' }).click();
  await ask.getByRole('button', { name: 'Delete my account', exact: true }).click();
  await expect(signIn(page)).toBeVisible();
  expect((await world(page)).accounts).toEqual({});
});

test('terms that have changed: a folder waits for them, from Generate and by its address, and agreeing leads on to it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium opens folders');
  await fakeAccounts(page, ANN_AGREED_BEFORE);
  const choose = page.getByRole('button', { name: 'Choose a folder…' });
  for (const arrive of [
    async () => {
      await openDemo(page);
      await changedTerms(page).getByRole('button', { name: 'Not now' }).click();
      await generateButton(page).click();
      await box(page, 'Generate').getByRole('button', { name: 'Open a folder…' }).click();
    },
    async () => {
      await setWorld(page, ANN_AGREED_BEFORE);
      await openDemo(page, './?open=folder');
    },
  ]) {
    await arrive();
    await expect(changedTerms(page)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(choose).toHaveCount(0);
    await changedTerms(page).getByRole('checkbox', { name: /^I agree/ }).check();
    await changedTerms(page).getByRole('button', { name: 'Agree', exact: true }).click();
    await expect(choose).toBeVisible();
    await expect(page).toHaveURL(/open=folder/);
  }
});

test('every refusal is said in words, and the next press can still work @cross-browser', async ({ page }) => {
  await fakeAccounts(page);
  await openDemo(page);
  await signIn(page).click();
  const alert = signInBox(page).getByRole('alert');
  for (const [provider, code, words] of [
    ['GitHub', 'auth/popup-blocked', 'Allow pop-ups for this page'],
    ['GitHub', 'auth/network-request-failed', 'Check your connection'],
    ['GitHub', 'auth/admin-restricted-operation', 'New sign-ups are closed'],
    ['GitHub', `auth/internal-error ${NOT_INVITED}`, 'Accounts here are for invited people'],
    ['GitHub', 'auth/internal-error', 'Sign-in couldn’t start'],
    ['GitHub', 'auth/account-exists-with-different-credential', 'Choose Continue with Google'],
    ['Google', 'auth/account-exists-with-different-credential', 'Choose Continue with GitHub'],
  ] as const) {
    await setWorld(page, { faults: { [`signIn ${provider.toLowerCase()}`]: code } });
    await press(page, provider);
    await expect(alert, code).toContainText(words);
    await expect(alert, code).not.toContainText('auth/');
  }

  // --- A window the person closed: nothing said, and what was said before is gone ---
  await setWorld(page, { faults: { 'signIn github': 'auth/popup-closed-by-user' } });
  await press(page, 'GitHub');
  await expect(alert).toHaveCount(0);
  await expect(signInBox(page).getByRole('status')).toContainText('New here?');
  await press(page, 'GitHub');
  await expect(firstTime(page)).toBeVisible();
});

test('someone not invited is told so, and where to go instead; they are not signed in, then or after a reload @cross-browser', async ({ page }) => {
  await fakeAccounts(page, { faults: { 'signIn google': `auth/internal-error ${NOT_INVITED}` } });
  await openDemo(page);
  await signIn(page).click();
  await press(page, 'Google');
  const alert = signInBox(page).getByRole('alert');
  for (const words of ['for invited people', 'The demo still works', 'The live designer is open to everyone, at design.u8g2gl.com.']) await expect(alert).toContainText(words);
  await expect(alert, 'nothing is said to be broken').not.toContainText(/couldn’t|wrong|blocker|auth\//);
  expect(await signInBox(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);

  // --- Nobody is signed in, and the browser keeps no sign that anybody was ---
  expect(await world(page)).toMatchObject({ accounts: {}, current: null });
  expect(await page.evaluate(() => localStorage.getItem('u8g2gl.signed-in'))).toBeNull();
  await page.reload();
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the panel shows what is held, changes the answers, and turns emails on and off @cross-browser', async ({ page }) => {
  await fakeAccounts(page, ANN_IS_MEMBER);
  await openDemo(page);
  await me(page).click();
  await expect(panel(page).getByRole('button', { name: 'Close' })).toBeFocused();
  for (const held of ['Ann Example', 'ann@example.com', 'GitHub', '2026', `version ${TERMS_VERSION}`]) await expect(panel(page)).toContainText(held);
  await expect(panel(page).locator('img'), 'no picture from anywhere').toHaveCount(0);
  const answer = panel(page).getByRole('textbox', { name: 'What are you building on?' });
  const emails = panel(page).getByRole('checkbox', { name: 'Email me occasional news about U8G2GL' });
  const save = panel(page).getByRole('button', { name: 'Save changes' });
  await expect(answer).toHaveValue('a clock');
  await expect(save).toHaveAttribute('aria-disabled', 'true');

  await answer.fill('a lamp');
  await emails.check();
  await save.click();
  await expect(panel(page).getByRole('status')).toHaveText('Saved');
  await expect(panel(page)).toContainText('Emails agreed');
  expect((await world(page)).accounts.ann?.profile).toMatchObject({ buildingOn: 'a lamp', emailConsent: true, emailConsentAt: expect.any(String) });

  await emails.uncheck();
  await save.click();
  await expect(panel(page)).not.toContainText('Emails agreed');
  expect((await world(page)).accounts.ann?.profile).not.toHaveProperty('emailConsentAt');

  // --- Not saved: said, and the change is still there to save ---
  await setWorld(page, { faults: { updateProfile: 'unavailable' } });
  await answer.fill('a door');
  await save.click();
  await expect(panel(page).getByRole('alert')).toContainText('Check your connection');
  await expect(answer).toHaveValue('a door');
  await expect(save).toHaveAttribute('aria-disabled', 'false');
});

test('deleting asks, signs in again when it is long ago, and says what is left when it stops part-way @cross-browser', async ({ page }) => {
  await fakeAccounts(page, { ...ANN_IS_MEMBER, age: 9000 });
  await openDemo(page);
  await edit(page);
  await me(page).click();
  await panel(page).getByRole('button', { name: 'Delete my account…' }).click();
  const ask = box(page, 'Delete your account?');
  await expect(ask.getByRole('button', { name: 'Keep my account' })).toBeFocused();
  await expect(ask).toContainText('sign in once more');

  // --- Escape goes back to the panel, with nothing deleted ---
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: 'Delete my account…' }).click();

  // --- Stopped after the answers ---
  await setWorld(page, { faults: { deleteAccount: 'auth/network-request-failed' }, calls: [] });
  await ask.getByRole('button', { name: 'Sign in and delete my account' }).click();
  const half = box(page, 'Your account is not fully deleted');
  await expect(half).toContainText('Your answers are deleted. Your name, email and sign-in are not, yet.');
  await expect(half.getByRole('alert')).toContainText('Check your connection');
  expect((await world(page)).calls.filter((call) => call !== 'readProfile')).toEqual(['signInAgain', 'deleteProfile', 'deleteAccount']);

  // --- Closed, found again, and finished ---
  await half.getByRole('button', { name: 'Close' }).click();
  await me(page).click();
  await half.getByRole('button', { name: 'Finish deleting' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(signIn(page)).toBeVisible();
  expect((await world(page)).accounts).toEqual({});
  await stillEdited(page);
});

test('Generate, Save and Keep offer an account, which opens the same box; to a member they offer a folder @cross-browser', async ({ page }) => {
  await fakeAccounts(page);
  await openDemo(page);
  await edit(page);
  const ways: ReadonlyArray<readonly [string, () => Promise<void>]> = [
    ['Generate', () => generateButton(page).click()],
    ['Save your project', () => page.keyboard.press('ControlOrMeta+s')],
    ['Keep this project', () => bar(page).getByRole('button', { name: 'Keep this project' }).click()],
  ];
  for (const [name, open] of ways) {
    await open();
    await expect(box(page, name)).toContainText('With a free account');
    await box(page, name).getByRole('button', { name: 'Create a free account', exact: true }).click();
    await expect(signInBox(page)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    // The save shortcut opens nothing over it.
    await page.keyboard.press('ControlOrMeta+s');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await stillEdited(page);

  await setWorld(page, ANN_IS_MEMBER);
  await signIn(page).click();
  await expect(panel(page), 'signed in in another tab').toBeVisible();
  await page.keyboard.press('Escape');
  await generateButton(page).click();
  await expect(box(page, 'Generate').getByRole('button', { name: 'Create a free account' })).toHaveCount(0);
  await expect(box(page, 'Generate').getByRole('button', { name: 'Open a folder…' })).toBeVisible();
});

test('a folder takes an account: asked for signed out, it opens once joined; a browser without folders says so first @cross-browser', async ({ page, browserName }) => {
  await fakeAccounts(page);
  await openDemo(page);
  if (browserName !== 'chromium') {
    // Nobody signs up to learn that their browser cannot do it.
    await signIn(page).click();
    await expect(signInBox(page)).toContainText('This browser can’t open a folder');
    await page.keyboard.press('Escape');
    for (const [entry, heading] of [['Open a folder…', 'Open a folder'], ['New project in a folder…', 'New project in a folder']] as const) {
      await openDemo(page);
      await chooseFrom(page, 'File', entry);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await expect(page.locator('main')).toContainText('Chrome and Edge can');
      await expect(page.getByRole('button')).toHaveCount(0);
    }
    return;
  }
  await chooseFrom(page, 'File', 'Open a folder…');
  await expect(signInBox(page)).toBeVisible();
  await expect(signInBox(page)).not.toContainText('can’t open a folder');
  await press(page, 'GitHub');
  await firstTime(page).getByRole('checkbox', { name: /^I agree/ }).check();
  await firstTime(page).getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/open=folder/);
  await expect(page.getByRole('button', { name: 'Choose a folder…' })).toBeVisible();

  // --- The folder's own address, signed out: the demo, and the box ---
  await setWorld(page, { current: null });
  await page.goto('./?open=folder');
  await expect(bar(page)).toBeVisible();
  await expect(signInBox(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose a folder…' })).toHaveCount(0);
  await press(page, 'GitHub');
  await expect(page.getByRole('button', { name: 'Choose a folder…' })).toBeVisible();
});

test('a new project in a folder takes an account too, from the menu and by its address, and signing in leads on to it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium opens folders');
  await fakeAccounts(page, { ...ANN_IS_MEMBER, current: null });
  const heading = page.getByRole('heading', { name: 'New project in a folder' });
  for (const arrive of [
    async () => {
      await openDemo(page);
      await chooseFrom(page, 'File', 'New project in a folder…');
    },
    async () => {
      await setWorld(page, { current: null });
      await openDemo(page, './?open=new-folder');
    },
  ]) {
    await arrive();
    await expect(signInBox(page)).toBeVisible();
    await expect(heading).toHaveCount(0);
    await press(page, 'GitHub');
    await expect(heading).toBeVisible();
    await expect(page).toHaveURL(/open=new-folder/);
  }
});

test('an account that cannot be read says so, and can be tried again @cross-browser', async ({ page }) => {
  await fakeAccounts(page, { ...ANN_IS_MEMBER, faults: { readProfile: 'unavailable' } });
  await openDemo(page);
  await expect(me(page)).toBeVisible();
  await me(page).click();
  await expect(panel(page)).toContainText('couldn’t be read');
  await expect(panel(page).getByRole('alert')).toContainText('Check your connection');
  await panel(page).getByRole('button', { name: 'Try again' }).click();
  await expect(panel(page)).toContainText('ann@example.com');
});

test('with the box or the library not to be had, the page says so and works on; once it is, the next press works @cross-browser', async ({ page }) => {
  await fakeAccounts(page);
  await openDemo(page);
  await edit(page);
  const refuse = (route: Route): Promise<void> => route.abort();
  const [chunkOfBox, chunkOfLibrary] = [/\/assets\/account-box-[^/]*\.js$/, /\/assets\/firebase-provider-[^/]*\.js$/];
  await page.route(chunkOfBox, refuse);
  await page.route(chunkOfLibrary, refuse);
  await signIn(page).click();
  await expect(bar(page).getByRole('alert')).toContainText('Sign-in couldn’t be loaded');
  await stillEdited(page);

  // --- The box, but not the library: the box says it ---
  await page.unroute(chunkOfBox, refuse);
  await signIn(page).click();
  await expect(signInBox(page).getByRole('alert')).toContainText('couldn’t be loaded');
  await expect(bar(page).getByRole('alert')).toHaveCount(0);

  // --- Both, with no reload: Safari would remember the failures (load-chunk.ts) ---
  await page.unroute(chunkOfLibrary, refuse);
  await press(page, 'GitHub');
  await expect(firstTime(page)).toBeVisible();
});

test('the real library, on a copy with no settings, says so in words @cross-browser', async ({ page }) => {
  await openDemo(page);
  await signIn(page).click();
  await expect(signInBox(page).getByRole('alert')).toHaveText(NOT_SET_UP);
});

test('at 1024 by 768, with wide fonts, a long name and a refusal, Sign in is in view, and every box fits @cross-browser', async ({ page }) => {
  await fakeAccounts(page, { next: { ...ANN, name: 'Annabel Wilhelmina Featherstonehaugh-Example', email: `${'long'.repeat(14)}@example.com` } });
  await page.setViewportSize({ width: 1024, height: 768 });
  await openDemo(page, './?sample=empty').catch(() => undefined);
  await expect(bar(page)).toBeVisible();
  // Letter spacing widens every font alike, so this does not depend on which are installed.
  await page.addStyleTag({ content: '* { letter-spacing: 1px !important; }' });
  await expect(signIn(page)).toBeInViewport({ ratio: 1 });
  await bar(page).getByRole('button', { name: 'Download .zip with generated code' }).click();
  await expect(bar(page).getByRole('alert')).toBeVisible();
  await expect(signIn(page)).toBeInViewport({ ratio: 1 });
  const right = async (button: Locator): Promise<number> => {
    const at = await button.boundingBox();
    return 1024 - (at?.x ?? 0) - (at?.width ?? 0);
  };
  expect(await right(signIn(page)), 'at the far right').toBeLessThan(16);

  const fits = async (dialog: Locator): Promise<void> => {
    await expect(dialog).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  };
  await signIn(page).click();
  await fits(signInBox(page));
  await press(page, 'GitHub');
  await fits(firstTime(page));
  await firstTime(page).getByRole('checkbox', { name: /^I agree/ }).check();
  await firstTime(page).getByRole('button', { name: 'Create account' }).click();
  await expect(me(page)).toBeInViewport({ ratio: 1 });
  expect(await right(me(page))).toBeLessThan(16);
  await me(page).click();
  await fits(panel(page));
});

// atHost
// Answers one https address from the static server, contacting nobody, and
// refuses every other. The page's own origin is then that address.
//   host — its host name
// Gives every address asked for, in order.
async function atHost(page: Page, baseURL: string | undefined, host: string): Promise<string[]> {
  const asked: string[] = [];
  const local = new URL(baseURL ?? '');
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    asked.push(url.href);
    if (url.host !== host) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 204 });
    // As Hosting answers for a project with no sign-in set up.
    if (url.pathname.startsWith('/__/')) return route.fulfill({ status: 404, contentType: 'text/html', body: '<title>Page Not Found</title>' });
    const response = await route.fetch({ url: `${local.origin}${url.pathname}${url.search}`, headers: { ...route.request().headers(), host: local.host } });
    return route.fulfill({ response });
  });
  return asked;
}

// leaveHost
// Ends a test at another address: nothing left it, and afterEach allows that address.
async function leaveHost(page: Page, asked: readonly string[], host: string): Promise<void> {
  expect(asked.filter((url) => new URL(url).host !== host), 'nothing leaves the page').toEqual([]);
  visited = host;
  await page.context().unrouteAll({ behavior: 'ignoreErrors' });
}

test('the live designer offers accounts and fetches nothing of them unasked; with sign-in not set up it says so, and the demo works on @cross-browser', async ({ page, baseURL }) => {
  const host = 'design.u8g2gl.com';
  const asked = await atHost(page, baseURL, host);
  const ofSignIn = (): string[] => asked.filter((url) => /firebase|account-box|\/__\//.test(url));
  await openDemo(page, `https://${host}/?sample=smoke`);
  await expect(signIn(page)).toBeVisible();
  await expect((await openMenu(page, 'File')).getByRole('menuitem', { name: /folder/ })).toHaveText(['New project in a folder…', 'Open a folder…']);
  await page.keyboard.press('Escape');
  await edit(page);
  await page.waitForLoadState('networkidle');
  expect(ofSignIn(), 'nothing of sign-in is fetched before it is asked for').toEqual([]);

  // --- Create a free account: the box, the live site's own terms, and what still works ---
  await generateButton(page).click();
  await box(page, 'Generate').getByRole('button', { name: 'Create a free account', exact: true }).click();
  await expect(signInBox(page).getByRole('link', { name: 'Terms of service' })).toHaveAttribute('href', 'https://u8g2gl.com/terms.html');
  await expect(signInBox(page).getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', 'https://u8g2gl.com/privacy.html');
  await expect(signInBox(page).getByRole('link', { name: 'How to work in your own folder' })).toHaveAttribute('href', /\/docs\/hosted-folder\.md$/);
  await expect(signInBox(page).getByRole('alert')).toHaveText(NOT_SET_UP);
  expect(ofSignIn().filter((url) => url.endsWith('/__/firebase/init.json')), 'the settings are asked for, and are not there').toHaveLength(1);
  // Pressing a provider says the same, and opens no window.
  await press(page, 'GitHub');
  await expect(signInBox(page).getByRole('alert')).toHaveText(NOT_SET_UP);
  expect(page.context().pages()).toHaveLength(1);
  await page.keyboard.press('Escape');

  // --- The demo, as before ---
  await stillEdited(page);
  await generateButton(page).click();
  const sketch = page.waitForEvent('download');
  await box(page, 'Generate').getByRole('button', { name: 'Download Arduino sketch' }).click();
  expect((await sketch).suggestedFilename()).toBe('smoke-arduino.zip');
  await leaveHost(page, asked, host);
});

test('a copy at any other address is the demo alone: no sign of accounts or folders, even for someone signed in elsewhere @cross-browser', async ({ page, baseURL }) => {
  // One that looks like the live designer, and is not.
  const host = 'design.u8g2gl.com.example.org';
  await page.addInitScript(() => localStorage.setItem('u8g2gl.signed-in', '1'));
  const asked = await atHost(page, baseURL, host);
  await openDemo(page, `https://${host}/?open=folder`);
  await expect(page.getByRole('button', { name: /sign in|your account/i })).toHaveCount(0);
  await expect((await openMenu(page, 'File')).getByRole('menuitem', { name: /folder/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  const ways: ReadonlyArray<readonly [string, () => Promise<void>]> = [
    ['Keep this project', () => bar(page).getByRole('button', { name: 'Keep this project' }).click()],
    ['Generate', () => generateButton(page).click()],
  ];
  for (const [name, open] of ways) {
    await open();
    await expect(box(page, name)).toContainText('npx u8g2gl design');
    await expect(box(page, name)).not.toContainText(/beta|account|folder here/i);
    await expect(box(page, name).getByRole('button', { name: /beta|folder/i })).toHaveCount(0);
    if (name !== 'Generate') await page.keyboard.press('Escape');
  }
  // The sketch needs neither a folder nor an account.
  const sketch = page.waitForEvent('download');
  await box(page, 'Generate').getByRole('button', { name: 'Download Arduino sketch' }).click();
  expect((await sketch).suggestedFilename()).toBe('smoke-arduino.zip');
  await page.goto(`https://${host}/?open=new-folder`);
  await expect(bar(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  expect(asked.filter((url) => /firebase|account|__\//.test(url)), 'nothing of sign-in is fetched').toEqual([]);
  await leaveHost(page, asked, host);
});
