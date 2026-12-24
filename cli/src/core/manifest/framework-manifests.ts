/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/manifest/framework-manifests.ts
 * Purpose: Turns the bundled framework manifest texts into parsed manifests
 *          through the same parser a project's own widgets/ go through, so a
 *          built-in element and a custom one are handled identically ([D-17]).
 *          Kept in core, not node, because the designer needs it in a browser.
 * Description: Parses each text under a stable display path
 *              (`u8g2gl/src/<path>`, the file's place in an installed library)
 *              so a diagnostic naming a framework manifest points somewhere
 *              real. A manifest sits beside the header of the class it
 *              declares ([D-23]), so that same path also says where the class's
 *              header is: frameworkHeader() reads it.
 *
 * Exports:
 * - ManifestText:              One manifest's path under src/ and raw XML
 * - FRAMEWORK_MANIFEST_PATH:   Display path prefix for framework manifest files
 * - parseFrameworkManifests(): Parse bundled texts into manifests plus diagnostics
 * - frameworkHeader():         The header a framework element's class is declared in
 */

import type { Diagnostic } from '../schema/diagnostic.js';
import type { WidgetManifest } from '../schema/widget-manifest.js';
import { parseWidgetManifestFile } from '../parser/parse-widget-manifest.js';

/**
 * One manifest as bundled: its path and its XML text, unparsed.
 */
export interface ManifestText {
  /** Path relative to the runtime's src/, e.g. "widgets/label/u8g2gl_label.xml". */
  readonly path: string;
  /** Complete, unmodified XML text of the manifest. */
  readonly xml: string;
}

/**
 * Path prefix under which framework manifests are reported in diagnostics: the
 * library's own folder and its src/, which is where an installed user finds the
 * file (a PlatformIO project has it at `.pio/libdeps/<env>/u8g2gl/src/...`).
 */
export const FRAMEWORK_MANIFEST_PATH = 'u8g2gl/src';

/**
 * Parses bundled framework manifest texts.
 *
 * A text that fails to parse contributes diagnostics and no manifest. A clean
 * bundle yields no diagnostics; any that appear mean the shipped manifests are
 * broken, which is a framework defect the author cannot fix — reported rather
 * than swallowed so it is never silent.
 *
 * @param texts Manifest texts, typically FRAMEWORK_MANIFESTS.
 * @return Parsed manifests in input order, and every parse diagnostic.
 */
export function parseFrameworkManifests(texts: readonly ManifestText[]): {
  readonly manifests: readonly WidgetManifest[];
  readonly diagnostics: readonly Diagnostic[];
} {
  const manifests: WidgetManifest[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const text of texts) {
    const result = parseWidgetManifestFile(text.xml, `${FRAMEWORK_MANIFEST_PATH}/${text.path}`, { mayDeclareVariants: () => true });
    diagnostics.push(...result.diagnostics);
    if (result.value) {
      manifests.push(result.value);
    }
  }
  return { manifests, diagnostics };
}

/**
 * The header a framework element's C++ class is declared in, as generated code
 * includes it: relative to the runtime's src/, which is the include root
 * ([D-23]). It is read from where the element's manifest sits, because a
 * framework manifest lives beside its class's header, so this is data, not a
 * naming rule ([D-17]): moving a widget's folder needs no generator change.
 *
 * Only meaningful for an element realised as a class. A drawing element
 * ([D-18]) is a free function in draw/u8g2gl_draw.h and has no header of its
 * own, so callers must not ask for one.
 *
 * @param manifest  A framework element's manifest, as parsed from the bundle.
 * @param className The class, when it is not the element's own: a `<variant>`'s,
 *                  whose header sits in the same folder.
 * @return For example "widgets/label/u8g2gl_label.h".
 * @throws Error when the manifest was not parsed from the bundle, so it has no
 *         place to read. That is a defect in whoever built the manifest, and
 *         guessing a path would only move the failure to the C++ compiler.
 */
export function frameworkHeader(manifest: WidgetManifest, className: string = manifest.name): string {
  const file = manifest.loc?.file;
  const prefix = `${FRAMEWORK_MANIFEST_PATH}/`;
  if (file === undefined || !file.startsWith(prefix)) {
    throw new Error(
      `framework element ${manifest.name} was not parsed from the bundle (its file is ${file ?? 'unknown'}), so its header cannot be placed`,
    );
  }
  const folder = file.slice(prefix.length).split('/').slice(0, -1);
  return [...folder, `${className}.h`].join('/');
}
