/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/helpers/small-project.ts
 * Purpose: One way for a test to ask what the validator says of a few lines of
 *          XML, against the real framework manifests, without a project folder.
 * Description: A 128x64 project with one screen, `home`, holding the elements
 *              given; the globals and widgets are the caller's. Every file is
 *              parsed by its own parser, and what the parsers report is part of
 *              the answer, as it is for `u8g2gl validate`.
 *
 * Exports:
 * - SmallProject:      What to put in it
 * - checkSmall():      Its diagnostics
 * - problemsOf():      The same, each as "CODE: message"
 */

import { parseGlobalsFile, parseProjectFile, parseScreenFile, parseWidgetManifestFile, staticChildNamesOf } from '../../src/core/parser/index.js';
import type { Diagnostic } from '../../src/core/schema/diagnostic.js';
import { validate, type ValidateInput } from '../../src/core/validator/index.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from './manifest-registry.js';

/** The parts of a small project; each absent one is empty. */
export interface SmallProject {
  /** What `<view>` holds. */
  readonly view?: string;
  /** What `<globals>` holds. */
  readonly globals?: string;
  /** Whole widget manifests. */
  readonly widgets?: readonly string[];
  /** The screen's name; `home` when absent. */
  readonly screen?: string;
  /** The schema version the project declares; 1.0 when absent. */
  readonly schema?: string;
  /** Further input the validator takes. */
  readonly input?: Partial<ValidateInput>;
}

/** @brief What the parsers and the validator report of a small project, in order. */
export function checkSmall(parts: SmallProject): readonly Diagnostic[] {
  const project = parseProjectFile(
    `<u8g2gl schema="${parts.schema ?? '1.0'}" name="small" version="1.0.0"><targets><target name="main">` +
      '<display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target></targets></u8g2gl>',
    'u8g2gl.xml',
  );
  const globals = parseGlobalsFile(`<globals>${parts.globals ?? ''}</globals>`, 'globals.xml');
  const widgets = (parts.widgets ?? []).map((xml, index) => parseWidgetManifestFile(xml, `widgets/w${index}/w${index}.xml`));
  // Which tags are a widget's static children is its manifest's to say.
  const staticChildren = staticChildNamesOf(widgets.flatMap((widget) => (widget.value === undefined ? [] : [widget.value])));
  const screen = parseScreenFile(
    `<screen name="${parts.screen ?? 'home'}"><view>${parts.view ?? ''}</view></screen>`,
    'screens/screen_home.xml',
    { staticChildren },
  );
  const parsed = [project, globals, screen, ...widgets].flatMap((result) => [...result.diagnostics]);
  if (project.value === undefined || globals.value === undefined || screen.value === undefined) return parsed;
  const { diagnostics } = validate({
    project: project.value,
    globals: globals.value,
    screens: [screen.value],
    manifests: frameworkRegistry(widgets.flatMap((widget) => (widget.value === undefined ? [] : [widget.value]))),
    catalogue: CATALOGUE,
    ...parts.input,
  });
  return [...parsed, ...diagnostics];
}

/** @brief {@link checkSmall}, each diagnostic as `CODE: message`, the prefix `U8G2GL_` left off. */
export function problemsOf(parts: SmallProject): readonly string[] {
  return checkSmall(parts).map((d) => `${d.code.replace('U8G2GL_', '')}: ${d.message}`);
}
