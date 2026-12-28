/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/canvas/inject-assets.ts
 * Purpose: Gives an editor Wasm the fonts and images a project declares. It
 *          compiles in none of them (design_spec §9), so whoever draws a scene
 *          injects their bytes by name first: the designer before each run
 *          that needs it, `u8g2gl render` once.
 * Description: The bytes are exactly the firmware's: a `<bdf>` and every image
 *              as `compileProjectAssets()` produced them, a `<builtin>` from
 *              the packaged `u8g2_fonts.c`, which the caller looks up. A font
 *              nobody has bytes for is left out: the bridge then draws it in
 *              its fallback and says so (`lastError()`).
 *
 * Exports:
 * - InjectedFont, InjectedImage: One asset, as a module takes it
 * - projectFonts():   The declared fonts there are bytes for
 * - injectAssets():   Make a module hold exactly these fonts and images
 */

import type { CompileProjectAssetsResult } from '../assets/index.js';
import type { Globals } from '../schema/globals.js';
import type { EditorModule } from './editor-module.js';

/** A font's name and its U8G2 table. */
export type InjectedFont = readonly [name: string, bytes: Uint8Array];
/** An image's name, size and XBM bytes. */
export type InjectedImage = readonly [name: string, width: number, height: number, bytes: Uint8Array];

/**
 * @brief The declared fonts there are bytes for, in declaration order.
 *
 * @param globals  The project's declarations.
 * @param compiled The compiled `<bdf>` fonts; undefined before the first compile.
 * @param builtin  A built-in font's bytes by its U8G2 name; undefined for one that cannot be had.
 */
export function projectFonts(
  globals: Globals,
  compiled: Pick<CompileProjectAssetsResult, 'fonts'> | undefined,
  builtin: (name: string) => Uint8Array | undefined,
): InjectedFont[] {
  return (globals.fonts ?? []).flatMap((font): InjectedFont[] => {
    const bytes = font.kind === 'builtin' ? builtin(font.name) : compiled?.fonts.get(font.name)?.bytes;
    return bytes === undefined ? [] : [[font.name, bytes]];
  });
}

/**
 * @brief Makes a module hold exactly these fonts and images, forgetting any it held.
 *
 * @return A line for each one the module refused, saying why.
 */
export function injectAssets(module: EditorModule, fonts: readonly InjectedFont[], images: readonly InjectedImage[]): string[] {
  const refusals: string[] = [];
  module.clearInjected();
  for (const [name, bytes] of fonts) {
    if (!module.injectFont(name, bytes)) refusals.push(`fonts: the editor Wasm refused '${name}': ${module.lastError()}`);
  }
  for (const [name, width, height, bytes] of images) {
    if (!module.injectImage(name, width, height, bytes)) refusals.push(`images: the editor Wasm refused '${name}': ${module.lastError()}`);
  }
  return refusals;
}
