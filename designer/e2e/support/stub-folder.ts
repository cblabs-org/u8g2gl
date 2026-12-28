/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/stub-folder.ts
 * Purpose: A folder for the browser tests to choose. The browser's picker
 *          cannot be driven, so it is stubbed to give a folder in the page's
 *          private storage (`navigator.storage`): a real handle on the real
 *          API, and never a real folder of anybody's.
 * Description: The handles' own calls refuse as Chromium's do once a test
 *              withdraws permission. "Another program" is the test, through
 *              handles of its own.
 *
 * Exports:
 * - StubWindow:   What a test can turn on the page
 * - stubPicker(): Put the picker in place, with a member signed in
 * - outside():    Another program writes or deletes files
 * - folder():     Every file in the folder
 */

import type { Page } from '@playwright/test';
import { ANN_IS_MEMBER, fakeAccounts } from './fake-accounts';

/** What the stub leaves on the page for a test to turn. */
export interface StubWindow {
  /** The picker fails as when the author closes it or refuses permission. */
  refusePicker: boolean;
  /** Every handle refuses, as when permission is withdrawn. */
  denied: boolean;
  /** The folder the picker gives, by name; made if it is not there. */
  picked: string;
  /** What asking again answers. */
  answer: PermissionState;
}

/**
 * @brief Gives every page of the test a picker that answers with a folder in
 *        private storage, and handles whose permission a test controls; and a
 *        member signed in, because a folder takes an account.
 * @param name The folder it answers with.
 */
export async function stubPicker(page: Page, name = 'sketch'): Promise<void> {
  await fakeAccounts(page, ANN_IS_MEMBER);
  await page.addInitScript((picked) => {
    const state = window as unknown as StubWindow & { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> };
    state.refusePicker = false;
    state.denied = false;
    state.answer = 'granted';
    state.picked = picked;
    state.showDirectoryPicker = async () => {
      if (state.refusePicker) throw new DOMException('The user aborted a request.', 'AbortError');
      return (await navigator.storage.getDirectory()).getDirectoryHandle(state.picked, { create: true });
    };
    const guard = (type: { prototype: object }, names: readonly string[]): void => {
      for (const name of names) {
        const methods = type.prototype as Record<string, (...args: unknown[]) => unknown>;
        const original = methods[name];
        if (original === undefined) throw new Error(`no ${name} to stub`);
        methods[name] = function (this: unknown, ...args: unknown[]) {
          // `entries` answers with an iterator, whose first step refuses.
          if (state.denied) {
            const refusal = new DOMException('The request is not allowed.', 'NotAllowedError');
            return name === 'entries' ? { [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(refusal) }) } : Promise.reject(refusal);
          }
          return original.apply(this, args);
        };
      }
    };
    guard(FileSystemFileHandle, ['getFile', 'createWritable']);
    guard(FileSystemDirectoryHandle, ['entries', 'getDirectoryHandle', 'getFileHandle', 'removeEntry']);
    Object.assign(FileSystemHandle.prototype, {
      queryPermission: async () => (state.denied ? 'prompt' : 'granted'),
      requestPermission: async () => {
        if (state.answer === 'granted') state.denied = false;
        return state.answer;
      },
    });
  }, name);
}

/** @brief Another program writes files in a folder, or deletes those given as null. */
export async function outside(page: Page, files: Readonly<Record<string, string | null>>, name = 'sketch'): Promise<void> {
  await page.evaluate(async ([entries, folderName]) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(folderName, { create: true });
    for (const [path, text] of Object.entries(entries)) {
      const parts = path.split('/');
      const name = parts.pop() ?? '';
      let directory = root;
      for (const part of parts) directory = await directory.getDirectoryHandle(part, { create: true });
      if (text === null) {
        await directory.removeEntry(name);
        continue;
      }
      const writable = await (await directory.getFileHandle(name, { create: true })).createWritable();
      await writable.write(text);
      await writable.close();
    }
  }, [files, name] as const);
}

/**
 * @brief Every file in a folder, read back through a handle of the test's own.
 *
 * The browser swaps a saved file into its place, so a file listed may be gone,
 * or no longer the one opened, when it is read: then all of it is read again.
 */
export async function folder(page: Page, name = 'sketch'): Promise<Record<string, string>> {
  return page.evaluate(async (folderName) => {
    let files: Record<string, string> = {};
    const walk = async (directory: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
      const entries = (directory as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries();
      for await (const [name, entry] of entries) {
        if (entry.kind === 'directory') await walk(entry as FileSystemDirectoryHandle, `${prefix}${name}/`);
        else files[prefix + name] = await (await (entry as FileSystemFileHandle).getFile()).text();
      }
    };
    for (let left = 20; ; left -= 1) {
      try {
        files = {};
        await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle(folderName), '');
        return files;
      } catch (cause) {
        const swapped = cause instanceof DOMException && (cause.name === 'NotFoundError' || cause.name === 'NotReadableError');
        if (left === 0 || !swapped) throw cause;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    }
  }, name);
}
