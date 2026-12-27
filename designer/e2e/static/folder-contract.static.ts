/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/static/folder-contract.static.ts
 * Purpose: The `ProjectFileSystem` contract on a browser's own folder handles
 *          (H-1 B1): the suite `cli/test/project-fs/directory.test.ts` runs on
 *          a disk of its own making is held here to the real API, with the
 *          browser's `FileSystemObserver` and without it.
 * Description: Chromium only, as only it opens folders. The folder is in the
 *              page's private storage (`navigator.storage`), never a real one.
 *              The class is bundled by Vite and runs in a blank page of the
 *              suite's origin; the contract runs here, in Node, through a
 *              thin `ProjectFileSystem` that passes each call to the page and
 *              its events back. Each test has a browser context, so an empty
 *              storage, of its own.
 *
 * Exports: none; Playwright tests.
 */

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';
import { runProjectFsContract, type ContractRunner, type ProjectFsFixture } from '../../../cli/test/project-fs/contract.js';
import type { DirectoryProjectFileSystem } from '../../../cli/src/core/project-fs/directory-project-file-system.js';
import type { ProjectFileSystem, ProjectFsEvent } from '../../../cli/src/core/project-fs/project-file-system.js';

const CORE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'cli', 'src', 'core', 'project-fs', 'directory-project-file-system.ts');

/** What the page holds for a test: the bundle, the file system and its folder. */
interface ContractWindow {
  readonly Folder: { readonly DirectoryProjectFileSystem: typeof DirectoryProjectFileSystem };
  fs: DirectoryProjectFileSystem;
  /** Writes a file as another program would, or deletes it when there are no bytes. */
  outside: (path: string, bytes: readonly number[] | undefined) => Promise<void>;
  onFsEvent: (event: ProjectFsEvent) => Promise<void>;
}

/** The class as a script the page can run. */
let script = '';
let page: Page;

test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium opens folders');

test.beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'error',
    build: { write: false, minify: false, lib: { entry: CORE, formats: ['iife'], name: 'Folder' } },
  });
  const chunk = (Array.isArray(output) ? output : [output]).flatMap((result) => ('output' in result ? result.output : [])).find((part) => part.type === 'chunk');
  if (chunk?.type !== 'chunk') throw new Error('Vite made no script of the class');
  // An iife's `var` is the script's own; the page needs it on the window.
  script = `${chunk.code}\nwindow.Folder = Folder;`;
});

test.beforeEach(async ({ page: own }) => {
  page = own;
  await page.route('**/blank.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>blank</title>' }));
  await page.goto('./blank.html');
  await page.addScriptTag({ content: script });
});

// inPage
// The file system in the page, as a ProjectFileSystem here.
//   listeners — whom its events go to
function inPage(listeners: Set<(event: ProjectFsEvent) => void>): ProjectFileSystem {
  return {
    read: (path) => page.evaluate((p) => (window as unknown as ContractWindow).fs.read(p), path),
    readBytes: async (path) => {
      const result = await page.evaluate(async (p) => {
        const read = await (window as unknown as ContractWindow).fs.readBytes(p);
        return read.ok ? { ...read, bytes: [...read.bytes] } : read;
      }, path);
      return result.ok ? { ...result, bytes: Uint8Array.from(result.bytes) } : result;
    },
    write: (path, text, options) => page.evaluate(([p, t, o]) => (window as unknown as ContractWindow).fs.write(p, t, o), [path, text, options] as const),
    writeBytes: (path, bytes, options) =>
      page.evaluate(([p, b, o]) => (window as unknown as ContractWindow).fs.writeBytes(p, Uint8Array.from(b), o), [path, [...bytes], options] as const),
    list: () => page.evaluate(() => (window as unknown as ContractWindow).fs.list()),
    watch: (listener) => {
      const entry = (event: ProjectFsEvent): void => listener(event);
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
  };
}

// fixture
// A folder in private storage holding `files`, and the class on it.
//   files    — path to text
//   observed — with the browser's observer; else scanned after each outside change
async function fixture(files: Readonly<Record<string, string>>, observed: boolean): Promise<ProjectFsFixture> {
  const listeners = new Set<(event: ProjectFsEvent) => void>();
  await page.exposeFunction('onFsEvent', (event: ProjectFsEvent) => {
    for (const listener of [...listeners]) listener(event);
  });
  const observing = await page.evaluate(
    async ([seed, observe]) => {
      const own = window as unknown as ContractWindow;
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('project', { create: true });
      own.outside = async (path, bytes) => {
        const parts = path.split('/');
        const name = parts.pop() ?? '';
        let directory = root;
        for (const part of parts) directory = await directory.getDirectoryHandle(part, { create: true });
        if (bytes === undefined) return directory.removeEntry(name);
        const writable = await (await directory.getFileHandle(name, { create: true })).createWritable();
        await writable.write(Uint8Array.from(bytes));
        await writable.close();
      };
      for (const [path, text] of Object.entries(seed)) await own.outside(path, [...new TextEncoder().encode(text)]);
      const handle = root as unknown as ConstructorParameters<typeof DirectoryProjectFileSystem>[0];
      own.fs = new own.Folder.DirectoryProjectFileSystem(handle, observe ? {} : { createObserver: () => undefined });
      const opened = await own.fs.open();
      if (!opened.ok) throw new Error(opened.message);
      own.fs.watch((event) => void own.onFsEvent(event));
      return own.fs.follow();
    },
    [files, observed] as const,
  );
  expect(observing, "the browser's observer is running").toBe(observed);
  const outside = async (path: string, bytes: readonly number[] | undefined): Promise<void> => {
    await page.evaluate(
      async ([p, b, scan]) => {
        const own = window as unknown as ContractWindow;
        await own.outside(p, b);
        if (scan) await own.fs.rescan();
      },
      [path, bytes, !observed] as const,
    );
  };
  return {
    fs: inPage(listeners),
    externalWrite: (path, content) => outside(path, [...(typeof content === 'string' ? new TextEncoder().encode(content) : content)]),
    externalRemove: (path) => outside(path, undefined),
    dispose: async () => {
      await page.evaluate(() => (window as unknown as ContractWindow).fs.stop());
    },
  };
}

const runner: ContractRunner = {
  describe: (title, body) => test.describe(title, body),
  it: (title, body) => test(title, () => body()),
  afterEach: (body) => test.afterEach(() => body()),
  // Playwright's expect has every matcher the contract uses; only its types differ.
  expect: expect as unknown as ContractRunner['expect'],
};

runProjectFsContract(runner, "a browser's folder, observed", (files) => fixture(files, true), { eventTimeoutMs: 5000, quietMs: 400 });
runProjectFsContract(runner, "a browser's folder, scanned when asked", (files) => fixture(files, false), { eventTimeoutMs: 2000, quietMs: 100 });
