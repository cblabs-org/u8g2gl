/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/last-folder.ts
 * Purpose: "Reopen <folder>": the last folder the author opened, kept in this
 *          browser until they forget it (H-1 B1, hosting_design §7).
 * Description: IndexedDB, because a folder's handle can be kept nowhere else.
 *              What is kept is the handle alone: a name and a claim the
 *              browser checks again, never a file or a file's name. The
 *              browser asks for permission again when it is used. A browser
 *              that refuses storage (a private window) only loses the
 *              shortcut, so keeping and finding never fail; forgetting does,
 *              because the author asked for something that must have happened.
 *
 * Exports:
 * - rememberFolder():   Keep a folder as the last one
 * - rememberedFolder(): The last one, if any
 * - forgetFolder():     Delete it, and the database with it
 */

import type { DirectoryHandleLike } from '@u8g2gl/core/project-fs/directory-handles.js';

const DATABASE = 'u8g2gl-last-folder';
const STORE = 'folder';
const KEY = 'last';

/**
 * @brief Keeps a folder as the last one opened.
 * @param folder The folder the author chose.
 */
export async function rememberFolder(folder: DirectoryHandleLike): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.put(folder, KEY));
  } catch {
    // Only the shortcut is lost.
  }
}

/** @brief The last folder opened and not forgotten; undefined when there is none. */
export async function rememberedFolder(): Promise<DirectoryHandleLike | undefined> {
  try {
    // Asked first, so looking does not make a database.
    const databases = await indexedDB.databases();
    if (!databases.some((database) => database.name === DATABASE)) return undefined;
    return (await withStore('readonly', (store) => store.get(KEY))) as DirectoryHandleLike | undefined;
  } catch {
    return undefined;
  }
}

/**
 * @brief Forgets the folder. Nothing of it stays in the browser's storage.
 * @throws When the browser could not delete it.
 */
export function forgetFolder(): Promise<void> {
  // Every use closes its connection, so another tab does not hold this up for long.
  return settled(indexedDB.deleteDatabase(DATABASE)).then(() => undefined);
}

// withStore
// Runs one request in a transaction of its own, and closes the database.
//   mode    — reading or writing
//   request — what to ask of the store
async function withStore<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  const database = await settled(opening);
  try {
    const transaction = database.transaction(STORE, mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error('the browser refused storage'));
    });
    const [result] = await Promise.all([settled(request(transaction.objectStore(STORE))), done]);
    return result;
  } finally {
    database.close();
  }
}

// settled
// A request as a promise.
function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('the browser refused storage'));
  });
}
