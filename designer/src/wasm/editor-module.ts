/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/wasm/editor-module.ts
 * Purpose: Fetches and starts an editor Wasm ([UD-4]) in the page: the
 *          framework one bundled with the designer, or a project's own from
 *          the design server's build. What it returns is core's `EditorModule`
 *          (`cli/src/core/canvas/editor-module.ts`) either way, so the canvas
 *          does not know which it is drawing with.
 * Description: Both builds are ES modules (`-sEXPORT_ES6`, wasm/CMakeLists.txt)
 *              whose default export is the factory, so a loaded factory is
 *              only ever a module's export, never a page global: a project
 *              build can never replace the framework's. `loadEditorModule`
 *              imports the loader and fetches the module, and instantiates it
 *              from the fetched bytes. Nothing is evaluated with `eval` or
 *              `new Function`, which the hosted designer's policy forbids
 *              (hosting_design §11.1 allows 'wasm-unsafe-eval' only).
 *
 * Exports:
 * - ModuleImporter:       How a loader module is imported (tests replace it)
 * - loadEditorModule():   Fetch and instantiate one
 */

import { wrapEditorModule, type EditorModule, type ModuleFactory } from '@u8g2gl/core/canvas/editor-module.js';

/** The factory's name (`wasm/CMakeLists.txt`'s EXPORT_NAME), for messages only: it is imported as the default export. */
const EXPORT_NAME = 'createU8g2glEditor';

/** What importing an EXPORT_ES6 loader gives: its factory as the default export. */
interface LoaderModule {
  readonly default?: unknown;
}

/**
 * How a loader module is imported: the platform's `import()` in the
 * application. A parameter so a test in Node, which cannot import `blob:`
 * URLs, can stand in for it.
 */
export type ModuleImporter = (url: string) => Promise<LoaderModule>;

// importModule
// The platform's dynamic import, of a URL only known at run time, which the
// bundler must leave alone.
//   url — an absolute URL
const importModule: ModuleImporter = (url) => import(/* @vite-ignore */ url) as Promise<LoaderModule>;

/** Object URLs, so a test in Node can watch them being made and revoked. */
export interface ObjectUrls {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

/**
 * @brief Fetches and instantiates an editor Wasm.
 *
 * @param loaderUrl `u8g2gl_editor.js`'s URL.
 * @param wasmUrl   `u8g2gl_editor.wasm`'s URL.
 * @param headers   Sent with both requests (the session token, for a project build).
 * @param platform  The importer and object URLs; the page's own when omitted.
 * @return The module, ready for `applyScene`.
 * @throws Error if either file cannot be fetched or the module will not start.
 */
export async function loadEditorModule(
  loaderUrl: string,
  wasmUrl: string,
  headers: Readonly<Record<string, string>> = {},
  platform: { readonly importer: ModuleImporter; readonly urls: ObjectUrls } = { importer: importModule, urls: URL },
): Promise<EditorModule> {
  // --- Step 1: Fetch the module's bytes, and import its loader ---
  // Absolute, against the page: import() would resolve a relative URL against
  // this bundle chunk's own URL under assets/, not the page's. Resolved first,
  // so a URL that cannot be leaves no request behind with nobody awaiting it.
  const absoluteLoader = new URL(loaderUrl, globalThis.document?.baseURI).href;
  const [response, factory] = await Promise.all([fetch(wasmUrl, { headers }), importLoader(absoluteLoader, headers, platform)]);
  if (!response.ok) {
    throw new Error(`could not fetch the editor Wasm (${response.status})`);
  }

  // --- Step 2: Start the module from the fetched bytes ---
  // locateFile, though the bytes are given: the EXPORT_ES6 glue still names
  // its binary, as `new URL('u8g2gl_editor.wasm', import.meta.url)` unless
  // told, and a `blob:` module's URL cannot resolve a relative one. It is
  // only a name; nothing is fetched from it.
  const absoluteWasm = new URL(wasmUrl, globalThis.document?.baseURI).href;
  const module = await factory({ wasmBinary: await response.arrayBuffer(), locateFile: () => absoluteWasm });
  return wrapEditorModule(module);
}

// importLoader
// The loader's factory, imported as a module. Two paths, by whether the
// request needs headers:
// - none (the framework build, which sits beside the page, under
//   `/app/<token>/` when served): `import()` of its same-origin URL. This is
//   the only path the static designer takes, and it runs under §11.1's
//   `script-src 'self'`.
// - headers (a served project build, from the design server's build
//   route): `import()` cannot send a header, and the session token must never be put in a URL.
//   So the source is fetched with the header and imported from a `blob:` URL,
//   revoked once the import settles. Only the served designer takes this
//   path, and it sends no policy; the static designer never loads a project
//   build. The source is this session's own token-gated server's build of
//   the user's project: nothing from a third party is ever imported.
// Either way the factory is the module's default export, held only by the
// caller, so a project build can never replace the framework's.
//   url      — the loader's absolute URL
//   headers  — sent with the fetch; none for a same-origin file
//   platform — the importer and object URLs
async function importLoader(
  url: string,
  headers: Readonly<Record<string, string>>,
  platform: { readonly importer: ModuleImporter; readonly urls: ObjectUrls },
): Promise<ModuleFactory> {
  let imported: LoaderModule;
  if (Object.keys(headers).length === 0) {
    imported = await platform.importer(url);
  } else {
    const response = await fetch(url, { headers });
    if (!response.ok) {
      throw new Error(`could not fetch the editor Wasm's loader (${response.status})`);
    }
    const blobUrl = platform.urls.createObjectURL(new Blob([await response.text()], { type: 'text/javascript' }));
    try {
      imported = await platform.importer(blobUrl);
    } finally {
      platform.urls.revokeObjectURL(blobUrl);
    }
  }
  if (typeof imported.default !== 'function') {
    throw new Error(`the editor Wasm's loader exports no ${EXPORT_NAME} factory`);
  }
  return imported.default as ModuleFactory;
}
