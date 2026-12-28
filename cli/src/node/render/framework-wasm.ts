/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/render/framework-wasm.ts
 * Purpose: Finds and starts the framework's editor Wasm in Node: the module
 *          the designer's canvas draws with, which `u8g2gl render` draws with
 *          too.
 * Description: An installed package carries it in its staged designer
 *              (`designer/framework-wasm/`), trusted only when the stamp names
 *              this CLI's version, as every staged copy is. A checkout has the
 *              one its own build makes, `build-wasm/wasm/`. With neither there
 *              is nothing to draw with, and the error says how to get one.
 *
 * Exports:
 * - BrokenInstallError:       Something this CLI ships with is missing
 * - locateFrameworkWasm():    The directory holding the module
 * - loadFrameworkWasm():      The module, started
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { wrapEditorModule, type EditorModule, type ModuleFactory } from '../../core/canvas/editor-module.js';
import { locateSourceTree } from '../design/build/framework-sources.js';
import { locateStagedCopy, type StagedCopyLookup } from '../design/package-copy.js';

/** The loader and the module, side by side in either directory. */
const LOADER = 'u8g2gl_editor.js';
const WASM = 'u8g2gl_editor.wasm';
/** Where the staged designer keeps them. */
const STAGED_DIR = 'framework-wasm';

/** Something this CLI ships with is missing or unusable: no project is at fault. */
export class BrokenInstallError extends Error {}

/** Overrides for tests; this CLI's own places otherwise. */
export interface FrameworkWasmLookup extends StagedCopyLookup {
  /** The source tree to fall back on; the one this CLI is in when omitted, none when null. */
  readonly sourceTree?: string | null;
}

/**
 * @brief The directory holding the framework's editor Wasm.
 *
 * @throws BrokenInstallError, saying what to do, when there is none.
 */
export function locateFrameworkWasm(lookup: FrameworkWasmLookup = {}): string {
  const staged = locateStagedCopy('designer', join(STAGED_DIR, WASM), lookup);
  if (staged.kind === 'staged') return join(staged.dir, STAGED_DIR);

  const tree = lookup.sourceTree === undefined ? locateSourceTree() : (lookup.sourceTree ?? undefined);
  if (tree === undefined) {
    throw new BrokenInstallError("This copy of u8g2gl is missing the module that draws screens. Install it again: npm install u8g2gl.");
  }
  const built = join(tree, 'build-wasm', 'wasm');
  if (!existsSync(join(built, WASM)) || !existsSync(join(built, LOADER))) {
    throw new BrokenInstallError("The module that draws screens has not been built in this checkout. Build it with 'npm run build:wasm' at the top of the repository.");
  }
  return built;
}

/**
 * @brief Starts the framework's editor Wasm.
 *
 * @param dir From {@link locateFrameworkWasm}.
 */
export async function loadFrameworkWasm(dir: string): Promise<EditorModule> {
  const loader = (await import(pathToFileURL(join(dir, LOADER)).href)) as { readonly default: ModuleFactory };
  const bytes = new Uint8Array(readFileSync(join(dir, WASM)));
  return wrapEditorModule(await loader.default({ wasmBinary: bytes.buffer, locateFile: (path) => join(dir, path) }));
}
