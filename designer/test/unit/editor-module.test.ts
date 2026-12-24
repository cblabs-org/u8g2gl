/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/editor-module.test.ts
 * Purpose: The editor Wasm loader (H-1 H4): the framework build is imported
 *          from its own same-origin URL; a served project build is fetched with
 *          the session header and imported from a `blob:` URL that is revoked
 *          afterwards, so the token is in no URL; and loading a project build
 *          never replaces the framework's factory or makes either a global.
 * Description: Two fake EXPORT_ES6 loaders, each declaring a top-level
 *              `createU8g2glEditor` as Emscripten's does, stand in for the real
 *              ones. Node cannot import `blob:` URLs, so the test's importer
 *              resolves its own object URLs to the blob's text, imported as a
 *              `data:` URL: what is imported is exactly what was fetched.
 *              `fetch` is replaced, and put back after each test.
 */

import { expect, test } from '@playwright/test';
import { loadEditorModule, type ModuleImporter, type ObjectUrls } from '../../src/wasm/editor-module';

/** The real fetch, put back after each test. */
const realFetch = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

const TOKEN = 'b'.repeat(64);
const FRAMEWORK_LOADER = 'http://127.0.0.1:5450/framework-wasm/u8g2gl_editor.js';
const PROJECT_LOADER = 'http://127.0.0.1:5450/api/editor-wasm/7/u8g2gl_editor.js';

// fakeLoader
// An EXPORT_ES6 loader's source: a top-level factory, exported as default,
// whose module reports `hash` as its build hash (none for the framework).
//   hash — the build hash, or undefined for a framework build
function fakeLoader(hash: string | undefined): string {
  const buildHash = hash === undefined ? '' : `_getBuildHash: () => 1,`;
  return [
    'async function createU8g2glEditor(options) {',
    // As Emscripten's EXPORT_ES6 glue names its binary: relative to the
    // module's own URL unless locateFile is given, which a data: or blob:
    // module's URL cannot resolve.
    "  void (options.locateFile ? options.locateFile('u8g2gl_editor.wasm') : new URL('u8g2gl_editor.wasm', import.meta.url).href);",
    `  return { wasmBinary: options.wasmBinary, ${buildHash} UTF8ToString: () => ${JSON.stringify(hash ?? '')} };`,
    '}',
    'export default createU8g2glEditor;',
  ].join('\n');
}

/** What the fakes recorded. */
interface Recorded {
  readonly fetched: Array<{ url: string; headers: Record<string, string> }>;
  readonly imported: string[];
  readonly made: string[];
  readonly revoked: string[];
}

// fakePlatform
// Serves the two loaders and a module's bytes, imports `data:` and the
// test's own `blob:` URLs, and records every call.
function fakePlatform(): { recorded: Recorded; importer: ModuleImporter; urls: ObjectUrls } {
  const recorded: Recorded = { fetched: [], imported: [], made: [], revoked: [] };
  const blobs = new Map<string, Blob>();
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    recorded.fetched.push({ url, headers: { ...(init?.headers as Record<string, string>) } });
    if (url === PROJECT_LOADER) return new Response(fakeLoader('project-hash'), { status: 200 });
    if (url.endsWith('.wasm')) return new Response(new Uint8Array([0, 0x61, 0x73, 0x6d]), { status: 200 });
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
  const importer: ModuleImporter = async (url) => {
    recorded.imported.push(url);
    const source = url === FRAMEWORK_LOADER ? fakeLoader(undefined) : await blobs.get(url)?.text();
    if (source === undefined) throw new Error(`cannot import ${url}`);
    return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  };
  const urls: ObjectUrls = {
    createObjectURL(blob) {
      const url = `blob:http://127.0.0.1:5450/${recorded.made.length + 1}`;
      blobs.set(url, blob);
      recorded.made.push(url);
      return url;
    },
    revokeObjectURL(url) {
      recorded.revoked.push(url);
    },
  };
  return { recorded, importer, urls };
}

test('the framework build is imported from its own URL, with no blob and no header', async () => {
  const { recorded, importer, urls } = fakePlatform();
  const framework = await loadEditorModule(FRAMEWORK_LOADER, FRAMEWORK_LOADER.replace(/\.js$/, '.wasm'), {}, { importer, urls });
  expect(framework.buildHash()).toBeUndefined();
  expect(recorded.imported).toEqual([FRAMEWORK_LOADER]);
  expect(recorded.made).toEqual([]);
  // The loader is imported, never fetched: only the module's bytes are.
  expect(recorded.fetched.map((f) => f.url)).toEqual([FRAMEWORK_LOADER.replace(/\.js$/, '.wasm')]);
});

test('a project build is fetched with the session header, imported from a revoked blob URL, and the token is in no URL', async () => {
  const { recorded, importer, urls } = fakePlatform();
  const headers = { Authorization: `Bearer ${TOKEN}` };
  const project = await loadEditorModule(PROJECT_LOADER, PROJECT_LOADER.replace(/\.js$/, '.wasm'), headers, { importer, urls });
  expect(project.buildHash()).toBe('project-hash');
  expect(recorded.fetched.every((f) => f.headers.Authorization === headers.Authorization)).toBe(true);
  expect(recorded.made).toHaveLength(1);
  expect(recorded.imported).toEqual(recorded.made);
  expect(recorded.revoked).toEqual(recorded.made);
  for (const url of [...recorded.imported, ...recorded.fetched.map((f) => f.url)]) expect(url).not.toContain(TOKEN);
});

test('loading a project build never replaces the framework factory, and neither factory is a global', async () => {
  const { importer, urls } = fakePlatform();
  const framework = await loadEditorModule(FRAMEWORK_LOADER, FRAMEWORK_LOADER.replace(/\.js$/, '.wasm'), {}, { importer, urls });
  const project = await loadEditorModule(PROJECT_LOADER, PROJECT_LOADER.replace(/\.js$/, '.wasm'), { Authorization: `Bearer ${TOKEN}` }, { importer, urls });
  // A framework module loaded after the project build is still the framework's.
  const again = await loadEditorModule(FRAMEWORK_LOADER, FRAMEWORK_LOADER.replace(/\.js$/, '.wasm'), {}, { importer, urls });
  expect(framework.buildHash()).toBeUndefined();
  expect(project.buildHash()).toBe('project-hash');
  expect(again.buildHash()).toBeUndefined();
  expect('createU8g2glEditor' in globalThis).toBe(false);
});

test('the module is told where its binary is, so a blob: module can name it', async () => {
  const { importer, urls } = fakePlatform();
  let located: string | undefined;
  const spying: ModuleImporter = async (url) => {
    const loaded = (await importer(url)) as { default: (options: { locateFile(path: string): string }) => Promise<unknown> };
    return { default: (options: { locateFile(path: string): string }) => ((located = options.locateFile('u8g2gl_editor.wasm')), loaded.default(options)) };
  };
  const wasm = PROJECT_LOADER.replace(/\.js$/, '.wasm');
  await loadEditorModule(PROJECT_LOADER, wasm, { Authorization: `Bearer ${TOKEN}` }, { importer: spying, urls });
  expect(located).toBe(wasm);
});

test('a loader that exports no factory is refused with a sentence', async () => {
  const { urls } = fakePlatform();
  const importer: ModuleImporter = async () => ({});
  await expect(loadEditorModule(FRAMEWORK_LOADER, FRAMEWORK_LOADER.replace(/\.js$/, '.wasm'), {}, { importer, urls })).rejects.toThrow(
    /exports no createU8g2glEditor factory/,
  );
});
