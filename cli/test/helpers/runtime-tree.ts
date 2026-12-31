/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/helpers/runtime-tree.ts
 * Purpose: How the CLI's tests reach the runtime's files on disk. The runtime
 *          is laid out by area, each header and manifest beside its source
 *          ([D-23]), so a test that listed one folder would quietly test
 *          nothing the day a file moved. Every test that reads the runtime
 *          finds files here, by name, wherever they are in src/.
 * Description: Walks the runtime's src/ and finds files by extension or by
 *              name. Manifests come back as ManifestText, in the bundler's
 *              order, so a test can parse them exactly as the bundle is
 *              parsed.
 *
 * Exports:
 * - RUNTIME_SRC:             The runtime's src/ directory
 * - runtimeFiles():          Every file under src/ with an extension, as absolute paths
 * - runtimeFile():           One file by name (u8g2gl_label.h), or undefined
 * - runtimeManifestTexts():  Every manifest as { path, xml }, in the bundle's order
 * - runtimeCode():           A runtime file's text with its comments blanked
 * - runtimeBase():           The class a runtime class derives from, from its header
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { ManifestText } from '../../src/core/manifest/index.js';

/** The runtime's src/ directory. */
export const RUNTIME_SRC = resolve(__dirname, '../../../src');

// walk
// Every file under a directory, recursively, as absolute paths.
//   dir — the directory
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

/**
 * @brief Every file under src/ with the given extension, sorted.
 *
 * @param extension For example '.h' or '.cpp'.
 * @return Absolute paths.
 */
export function runtimeFiles(extension: string): string[] {
  return walk(RUNTIME_SRC)
    .filter((path) => path.endsWith(extension))
    .sort();
}

/**
 * @brief One runtime file by name, wherever it sits in src/.
 *
 * @param name A file name such as 'u8g2gl_label.h'. Names are unique in the
 *             runtime, because each carries its class's name.
 * @return Its absolute path, or undefined if there is no such file.
 */
export function runtimeFile(name: string): string | undefined {
  return walk(RUNTIME_SRC).find((path) => path.endsWith(`${sep}${name}`));
}

/**
 * @brief Every manifest as the bundler reads it.
 *
 * @return `{ path, xml }` per manifest, `path` relative to src/ with `/`
 *         separators, in code-unit order of file name (as build-manifests.ts).
 */
export function runtimeManifestTexts(): ManifestText[] {
  return runtimeFiles('.xml')
    .map((file) => relative(RUNTIME_SRC, file).split(sep).join('/'))
    .sort((a, b) => {
      const [x, y] = [a.slice(a.lastIndexOf('/') + 1), b.slice(b.lastIndexOf('/') + 1)];
      return x < y ? -1 : x > y ? 1 : 0;
    })
    .map((path) => ({ path, xml: readFileSync(join(RUNTIME_SRC, path), 'utf8') }));
}

/**
 * @brief A runtime file's text with every comment replaced by spaces.
 *
 * A test that scans source for calls or declarations must not read comments:
 * a header's export list and a `.cpp`'s `Implements:` summary name every
 * symbol, so a scan of the raw text finds each one twice, once in prose.
 * Newlines are kept, so line numbers still match the file. String literals
 * are copied whole, so a "//" inside one is not taken for a comment.
 *
 * @param path An absolute path, as runtimeFiles() and runtimeFile() return.
 * @return The text, comments blanked.
 */
export function runtimeCode(path: string): string {
  const text = readFileSync(path, 'utf8');
  let out = '';
  let i = 0;
  while (i < text.length) {
    const two = text.slice(i, i + 2);
    const char = text[i] ?? '';
    if (two === '//' || two === '/*') {
      // --- A comment: blank it to its end, keeping newlines ---
      const close = two === '//' ? text.indexOf('\n', i) : text.indexOf('*/', i + 2);
      const stop = close < 0 ? text.length : two === '//' ? close : close + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else if (char === '"' || (char === "'" && !/\w/.test(text[i - 1] ?? ''))) {
      // --- A literal: copy it to its closing quote (a quote after a word character is a digit separator) ---
      let j = i + 1;
      while (j < text.length && text[j] !== char && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else {
      out += char;
      i += 1;
    }
  }
  return out;
}

/**
 * @brief The class a runtime class derives from, from its own header.
 *
 * Two elements may share a base that is no element of its own, as the slider
 * and the number stepper share u8g2gl_range_control: no manifest names it, so
 * a test that asks what an element's class has must ask here.
 *
 * @param cls A runtime class, which names its header.
 * @return Its base class, or undefined if it has no header or no base.
 */
export function runtimeBase(cls: string): string | undefined {
  const header = runtimeFile(`${cls}.h`);
  return header === undefined ? undefined : new RegExp(`\\bclass ${cls}[^{;:]*:\\s*public (\\w+)`).exec(runtimeCode(header))?.[1];
}
