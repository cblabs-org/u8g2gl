/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: infra/workload/tests/firestore-rules/firestore-rules.test.mjs
 * Purpose: Emulator tests for infra/workload/firestore.rules (B2).
 *          Verifies default deny, owner-only CRUD on users/{uid}, no listing,
 *          fixed fields and sizes, immutable createdAt, and emailConsentAt
 *          matching emailConsent.
 *
 * Run via:
 *   scripts/hosting/deploy-tools/node_modules/.bin/firebase emulators:exec \
 *     --only firestore --project demo-u8g2gl-rules \
 *     --config infra/workload/firebase.firestore-test.json \
 *     "node --test infra/workload/tests/firestore-rules/firestore-rules.test.mjs"
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';

const here = dirname(fileURLToPath(import.meta.url));
const rules = readFileSync(join(here, '..', '..', 'firestore.rules'), 'utf8');

let testEnv;

function validCreateProfile(overrides = {}) {
  return {
    createdAt: serverTimestamp(),
    termsVersion: '2026-12-28',
    termsAcceptedAt: Timestamp.fromMillis(1798454400000),
    emailConsent: false,
    ...overrides,
  };
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-u8g2gl-rules',
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8088,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv.cleanup();
});

test('owner can create, get, update, and delete their own profile (no email consent)', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const ref = doc(aliceDb, 'users', 'alice');

  await assertSucceeds(setDoc(ref, validCreateProfile()));
  const snap = await assertSucceeds(getDoc(ref));
  assert.equal(snap.exists(), true);
  assert.equal(snap.data().termsVersion, '2026-12-28');
  assert.equal(snap.data().emailConsent, false);

  await assertSucceeds(
    updateDoc(ref, {
      buildingOn: 'ESP32-S3 with SSD1322 256x64',
    }),
  );

  await assertSucceeds(
    updateDoc(ref, {
      emailConsent: true,
      emailConsentAt: Timestamp.fromMillis(1798454500000),
    }),
  );

  await assertSucceeds(
    updateDoc(ref, {
      emailConsent: false,
      emailConsentAt: deleteField(),
    }),
  );

  await assertSucceeds(deleteDoc(ref));
});

test('owner can create with emailConsent=true and emailConsentAt, and max-length buildingOn', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const ref = doc(aliceDb, 'users', 'alice');

  await assertSucceeds(
    setDoc(
      ref,
      validCreateProfile({
        buildingOn: 'x'.repeat(200),
        emailConsent: true,
        emailConsentAt: Timestamp.fromMillis(1798454400000),
      }),
    ),
  );
});

test('another user cannot get, create, update, or delete alice profile', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', 'alice'), {
      createdAt: Timestamp.fromMillis(1798454400000),
      termsVersion: '2026-12-28',
      termsAcceptedAt: Timestamp.fromMillis(1798454400000),
      emailConsent: false,
    });
  });

  const bobDb = testEnv.authenticatedContext('bob').firestore();
  const aliceRef = doc(bobDb, 'users', 'alice');

  await assertFails(getDoc(aliceRef));
  await assertFails(updateDoc(aliceRef, { buildingOn: 'tampered' }));
  await assertFails(deleteDoc(aliceRef));
  await assertFails(setDoc(doc(bobDb, 'users', 'charlie'), validCreateProfile()));
});

test('signed-out caller cannot read, list, create, update, or delete', async () => {
  const anonDb = testEnv.unauthenticatedContext().firestore();
  const ref = doc(anonDb, 'users', 'alice');

  await assertFails(getDoc(ref));
  await assertFails(getDocs(collection(anonDb, 'users')));
  await assertFails(setDoc(ref, validCreateProfile()));
  await assertFails(updateDoc(ref, { buildingOn: 'nope' }));
  await assertFails(deleteDoc(ref));
});

test('listing users collection is denied even when signed in', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  await assertFails(getDocs(collection(aliceDb, 'users')));
});

test('other collections are denied', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  await assertFails(getDoc(doc(aliceDb, 'projects', 'alice')));
  await assertFails(setDoc(doc(aliceDb, 'projects', 'alice'), { name: 'demo' }));
  await assertFails(setDoc(doc(aliceDb, 'other', 'doc'), { a: 1 }));
});

test('extra fields are rejected on create and update', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const ref = doc(aliceDb, 'users', 'alice');

  await assertFails(setDoc(ref, validCreateProfile({ role: 'admin' })));
  await assertSucceeds(setDoc(ref, validCreateProfile()));
  await assertFails(updateDoc(ref, { role: 'admin' }));
});

test('oversized or empty termsVersion and oversized buildingOn are rejected', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const ref = doc(aliceDb, 'users', 'alice');

  await assertFails(setDoc(ref, validCreateProfile({ termsVersion: '' })));
  await assertFails(setDoc(ref, validCreateProfile({ termsVersion: 'v'.repeat(21) })));
  await assertFails(setDoc(ref, validCreateProfile({ buildingOn: 'b'.repeat(201) })));
});

test('wrong field types are rejected', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const ref = doc(aliceDb, 'users', 'alice');

  await assertFails(setDoc(ref, validCreateProfile({ termsVersion: 123 })));
  await assertFails(setDoc(ref, validCreateProfile({ termsAcceptedAt: '2026-12-28' })));
  await assertFails(setDoc(ref, validCreateProfile({ buildingOn: 42 })));
  await assertFails(setDoc(ref, validCreateProfile({ emailConsent: 'false' })));
  await assertFails(
    setDoc(ref, validCreateProfile({ emailConsent: true, emailConsentAt: '2026-12-28' })),
  );
});

test('createdAt must equal request.time on create and cannot change on update', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const ref = doc(aliceDb, 'users', 'alice');

  await assertFails(
    setDoc(ref, validCreateProfile({ createdAt: Timestamp.fromMillis(1000) })),
  );

  await assertSucceeds(setDoc(ref, validCreateProfile()));
  await assertFails(updateDoc(ref, { createdAt: Timestamp.fromMillis(1000) }));
});

test('emailConsentAt is allowed only when emailConsent is true', async () => {
  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const ref = doc(aliceDb, 'users', 'alice');

  await assertFails(
    setDoc(
      ref,
      validCreateProfile({
        emailConsent: false,
        emailConsentAt: Timestamp.fromMillis(1798454400000),
      }),
    ),
  );
  await assertFails(setDoc(ref, validCreateProfile({ emailConsent: true })));
});
