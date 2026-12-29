/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/accounts/firebase-provider.ts
 * Purpose: The accounts' real provider (H-1 B3, hosting_design §8): Identity
 *          Platform for who a person is, and `users/{uid}` in Firestore for
 *          what they chose, through Google's own library.
 * Description: The one file that imports Firebase, and so a chunk of its own:
 *              `account-session.ts` loads it only for someone who asks to sign
 *              in or has before, and `scripts/accounts-chunk.ts` fails a build
 *              that puts it anywhere else. It is a development dependency,
 *              because the npm package, whose notices list the others, never
 *              holds it.
 *
 *              Its settings come from the page's own address, where Firebase
 *              Hosting serves the project's, so no key is in the repository
 *              and one build serves every site. Sign-in runs on the page's
 *              own domain (§8.5): browsers that keep sites apart would lose it
 *              on `firebaseapp.com`. It is a pop-up, never a redirect, so the
 *              open project stays.
 *
 *              The smaller Firestore library is enough: one document, read and
 *              written when asked, and nothing kept in the browser.
 *
 * Exports:
 * - SETTINGS_PATH:   Where the settings are
 * - openProvider():  The provider, ready
 */

import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  deleteUser,
  getAdditionalUserInfo,
  GithubAuthProvider,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  type Auth,
  type AuthProvider,
  type User,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  setLogLevel,
  Timestamp,
  updateDoc,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore/lite';
import { TERMS_VERSION, type AccountProvider, type Answers, type Person, type Profile, type ProviderId } from './account-provider';

/** Where Firebase Hosting serves the project's public settings, on every site it hosts. */
export const SETTINGS_PATH = '/__/firebase/init.json';

/** After this, settings that have not come are not coming. */
const GIVE_UP_MS = 15_000;

/** The settings, as Hosting serves them; `emulators` only as the test build is given them. */
interface Settings {
  readonly apiKey: string;
  readonly projectId: string;
  readonly appId?: string;
  readonly emulators?: { readonly auth: string; readonly firestoreHost: string; readonly firestorePort: number };
}

/** Firebase's name for each provider. */
const PROVIDER_IDS: Readonly<Record<string, ProviderId>> = { 'github.com': 'github', 'google.com': 'google' };

/** @brief The provider, ready for a sign-in. @throws With the code `settings/…` when this site has no settings. */
export async function openProvider(): Promise<AccountProvider> {
  const settings = await readSettings();
  const app: FirebaseApp = initializeApp({
    apiKey: settings.apiKey,
    projectId: settings.projectId,
    ...(settings.appId === undefined ? {} : { appId: settings.appId }),
    authDomain: location.host,
  });
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence], popupRedirectResolver: browserPopupRedirectResolver });
  const store = getFirestore(app);
  // What fails is said on screen; the library's own log would add the request.
  setLogLevel('silent');
  if (__U8G2GL_TEST_HOOKS__ && settings.emulators !== undefined) {
    connectAuthEmulator(auth, settings.emulators.auth, { disableWarnings: true });
    connectFirestoreEmulator(store, settings.emulators.firestoreHost, settings.emulators.firestorePort);
  }
  return new FirebaseProvider(auth, store);
}

/** Identity Platform and Firestore, as the designer's accounts. */
class FirebaseProvider implements AccountProvider {
  private readonly auth: Auth;
  private readonly store: Firestore;

  constructor(auth: Auth, store: Firestore) {
    this.auth = auth;
    this.store = store;
  }

  async current(): Promise<Person | undefined> {
    await this.auth.authStateReady();
    return this.auth.currentUser === null ? undefined : personOf(this.auth.currentUser);
  }

  onChange(listener: (person: Person | undefined) => void): void {
    onAuthStateChanged(this.auth, (user) => listener(user === null ? undefined : personOf(user)));
  }

  async signIn(provider: ProviderId): Promise<{ readonly person: Person; readonly isNew: boolean }> {
    const credential = await signInWithPopup(this.auth, signInWith(provider));
    return { person: personOf(credential.user), isNew: getAdditionalUserInfo(credential)?.isNewUser === true };
  }

  async signInAgain(): Promise<void> {
    const user = this.user();
    await reauthenticateWithPopup(user, signInWith(personOf(user).providers[0] ?? 'google'));
  }

  async signInAge(): Promise<number> {
    // A new token, so both times in it are the service's and this computer's clock does not matter.
    const { claims } = await this.user().getIdTokenResult(true);
    return Number(claims.iat) - Number(claims.auth_time);
  }

  async readProfile(): Promise<Profile | undefined> {
    const data = (await reached(getDoc(this.profile()))).data();
    if (data === undefined) return undefined;
    const date = (value: unknown): Date | undefined => (value instanceof Timestamp ? value.toDate() : undefined);
    return {
      createdAt: date(data.createdAt) ?? new Date(0),
      termsVersion: String(data.termsVersion),
      termsAcceptedAt: date(data.termsAcceptedAt) ?? new Date(0),
      buildingOn: typeof data.buildingOn === 'string' ? data.buildingOn : '',
      emailConsent: data.emailConsent === true,
      emailConsentAt: date(data.emailConsentAt),
    };
  }

  async createProfile({ buildingOn, emailConsent }: Answers): Promise<void> {
    await reached(
      setDoc(this.profile(), {
        createdAt: serverTimestamp(),
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: serverTimestamp(),
        ...(buildingOn === '' ? {} : { buildingOn }),
        emailConsent,
        ...(emailConsent ? { emailConsentAt: serverTimestamp() } : {}),
      }),
    );
  }

  async updateProfile(before: Profile, { buildingOn, emailConsent }: Answers): Promise<void> {
    await reached(
      updateDoc(this.profile(), {
        buildingOn: buildingOn === '' ? deleteField() : buildingOn,
        // Consent keeps the time it was given, until it is withdrawn.
        ...(emailConsent === before.emailConsent ? {} : { emailConsent, emailConsentAt: emailConsent ? serverTimestamp() : deleteField() }),
      }),
    );
  }

  async agreeToTerms(emailConsent: boolean): Promise<void> {
    await reached(
      updateDoc(this.profile(), {
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: serverTimestamp(),
        emailConsent,
        emailConsentAt: emailConsent ? serverTimestamp() : deleteField(),
      }),
    );
  }

  async deleteProfile(): Promise<void> {
    await reached(deleteDoc(this.profile()));
  }

  async deleteAccount(): Promise<void> {
    await deleteUser(this.user());
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
  }

  // user
  // Who is signed in. Nobody, when another tab has just signed out.
  private user(): User {
    const user = this.auth.currentUser;
    if (user === null) throw failure('auth/invalid-user-token');
    return user;
  }

  // profile
  // The person's one document.
  private profile(): DocumentReference {
    return doc(this.store, 'users', this.user().uid);
  }
}

// readSettings
// The project's settings, from the page's own site.
async function readSettings(): Promise<Settings> {
  let response: Response;
  try {
    response = await fetch(SETTINGS_PATH, { credentials: 'omit', signal: AbortSignal.timeout(GIVE_UP_MS) });
  } catch {
    throw failure('settings/unreachable');
  }
  // A copy that Firebase does not host answers with a page, or nothing.
  const settings = (await response.json().catch(() => undefined)) as Partial<Settings> | undefined;
  if (!response.ok || typeof settings?.apiKey !== 'string' || typeof settings.projectId !== 'string') throw failure('settings/missing');
  return settings as Settings;
}

// signInWith
// Firebase's object for a provider, asking for no more than it gives by default.
function signInWith(provider: ProviderId): AuthProvider {
  if (provider === 'github') return new GithubAuthProvider();
  const google = new GoogleAuthProvider();
  // Otherwise someone with one Google account signed in is never asked which.
  google.setCustomParameters({ prompt: 'select_account' });
  return google;
}

// personOf
// A Firebase user, as the designer knows a person. GitHub may leave a name or
// an email out of the account and give it with the provider's own details.
function personOf(user: User): Person {
  const first = (pick: (from: { displayName: string | null; email: string | null }) => string | null): string =>
    [user, ...user.providerData].map(pick).find((value) => value !== null && value !== '') ?? '';
  return {
    uid: user.uid,
    name: first((from) => from.displayName),
    email: first((from) => from.email),
    providers: user.providerData.flatMap(({ providerId }) => PROVIDER_IDS[providerId] ?? []),
  };
}

// reached
// A Firestore request, whose library calls a request that never arrived `unknown`.
async function reached<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (cause) {
    throw (cause as { code?: unknown }).code === 'unknown' ? failure('unavailable') : cause;
  }
}

// failure
// An error with a code, as Firebase's own are.
function failure(code: string): Error {
  return Object.assign(new Error(code), { code });
}
