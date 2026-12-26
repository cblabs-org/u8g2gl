/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-widget.ts
 * Purpose: What **New widget…** writes (ui_spec §7.2), worked out
 *          before anything is written: without it a widget could only be
 *          started outside the designer, against the owner's rule that the
 *          designer exposes everything. Kept a pure function of the name, the
 *          kind and the project so every refusal and every stub is tested on
 *          text.
 * Description: A widget is `widgets/<name>/<name>.xml`. Its kind decides
 *              what else is written, once, at creation (design_spec §6):
 *              - **Layout**: an empty `<api>` and `<view>`, the smallest
 *                manifest the validator accepts and the palette lists;
 *              - **Layout + C++** (the default): the same, `extends` its
 *                class's base, and `<name>.hpp` and `<name>.cpp` with a class
 *                deriving from the generated `<name>_view`, with empty
 *                `on_view_ready()` and `tick()`. The header includes the base
 *                by its path from the widget's folder to the project's output
 *                directory (`../../generated/<name>_view.hpp`), so it builds
 *                with no `-I`, as a sketch in the Arduino IDE must (A-1 WO3);
 *              - **C++**: an `<api>` and no `<view>`, `extends` `u8g2gl_obj`,
 *                and a class deriving from `u8g2gl_obj` with empty `tick()`
 *                and `render()`.
 *              Each stub builds and runs as written. Its header names the
 *              file and its purpose and nothing else: the project's licence
 *              and authorship are its author's, not the designer's. The stubs
 *              are the author's from then on; the designer never edits them.
 *
 *              A widget has no size to ask for: it opens on the free frame at
 *              the frame cap, which grows to fit what is laid out past its edge
 *              (ui_spec §7.2). Refused, naming the reason:
 *              - a name §13.4 forbids (`checkNameRule()`, the validator's own,
 *                so reserved prefixes and C++ keywords included);
 *              - a name an element already has, framework or project, since a
 *                tag names one element ([D-18]);
 *              - a file it would write that exists, named, since it never
 *                writes over one; and any other file under `widgets/<name>/`.
 *
 * Exports:
 * - NewWidgetKind:      Layout, layout + C++, or C++
 * - NEW_WIDGET_KINDS:   The kinds, in the order the form offers them, with their labels
 * - DEFAULT_NEW_WIDGET_KIND: The kind the form starts on
 * - NewWidgetFile:      One file to write
 * - NewWidgetPlan:      The files to write, or why not
 * - planNewWidget():    The plan for a name and a kind
 */

import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { checkNameRule } from '@u8g2gl/core/validator/validate-identifiers.js';
import { DEFAULT_OUTPUT_DIR, viewBaseIncludeFromClass } from '@u8g2gl/core/schema/project-layout.js';

/** How the widget is built: its `<view>`, its `<view>` and a class, or a class. */
export type NewWidgetKind = 'layout' | 'hybrid' | 'cpp';

/** The kinds, in the order the form offers them, each with its label. */
export const NEW_WIDGET_KINDS: readonly { readonly kind: NewWidgetKind; readonly label: string }[] = [
  { kind: 'layout', label: 'Layout' },
  { kind: 'hybrid', label: 'Layout + C++' },
  { kind: 'cpp', label: 'C++' },
];

/** The kind the form starts on: the canonical widget (design_spec §6). */
export const DEFAULT_NEW_WIDGET_KIND: NewWidgetKind = 'hybrid';

/** One file to write: its project path and its text. */
export interface NewWidgetFile {
  readonly path: string;
  readonly text: string;
}

/**
 * A new widget: its tag, the manifest's path, and every file to write — the
 * C++ first, so a build the manifest starts finds its class — or why not.
 */
export type NewWidgetPlan =
  | { readonly ok: true; readonly name: string; readonly path: string; readonly files: readonly NewWidgetFile[] }
  | { readonly ok: false; readonly reason: string };

/**
 * @brief Plans a new widget.
 *
 * @param name      The name typed.
 * @param manifests Every element the project knows, framework and project.
 * @param files     Every file the project lists.
 * @param kind      How it is built; Layout + C++ by default.
 * @param outputDir The project's output directory (`outputDirOf()`), which a
 *                  Layout + C++ class's include of its generated base is
 *                  relative to; `generated` by default.
 */
export function planNewWidget(
  name: string,
  manifests: ManifestRegistry,
  files: readonly string[],
  kind: NewWidgetKind = DEFAULT_NEW_WIDGET_KIND,
  outputDir: string = DEFAULT_OUTPUT_DIR,
): NewWidgetPlan {
  // --- Step 1: The name: §13.4's rule, free as a tag ---
  const tag = name.trim();
  if (tag === '') return { ok: false, reason: 'A widget needs a name.' };
  const invalid = checkNameRule(tag, undefined, 'widget');
  if (invalid !== undefined) return { ok: false, reason: invalid.message };
  if (manifests.has(tag)) return { ok: false, reason: `<${tag}> is already an element of this project: a tag names one element.` };

  // --- Step 2: The files, C++ first ---
  const directory = `widgets/${tag}/`;
  const path = `${directory}${tag}.xml`;
  const planned: NewWidgetFile[] = kind === 'layout' ? [] : [
    { path: `${directory}${tag}.hpp`, text: headerStub(tag, kind, viewBaseIncludeFromClass(outputDir, tag, path)) },
    { path: `${directory}${tag}.cpp`, text: sourceStub(tag, kind) },
  ];
  planned.push({ path, text: manifest(tag, kind) });

  // --- Step 3: Never over a file: one it would write is named, then the folder ---
  const existing = planned.find((file) => files.includes(file.path));
  if (existing !== undefined) return { ok: false, reason: `${existing.path} already exists: New widget… never writes over a file.` };
  if (files.some((file) => file.startsWith(directory) || file === `widgets/${tag}.xml`)) {
    return { ok: false, reason: `${directory} already exists.` };
  }
  return { ok: true, name: tag, path, files: planned };
}

// manifest
// The manifest: an empty <api>, and an empty <view> unless the class draws it
// all. A class's widget extends the base its class derives from at the root.
//   tag  — the widget's name
//   kind — how it is built
function manifest(tag: string, kind: NewWidgetKind): string {
  const extendsBase = kind === 'layout' ? '' : ' extends="u8g2gl_obj"';
  const view = kind === 'cpp' ? [] : ['    <view>', '    </view>'];
  return ['<?xml version="1.0" encoding="UTF-8"?>', `<widget name="${tag}"${extendsBase}>`, '    <api>', '    </api>', ...view, '</widget>', ''].join('\n');
}

// headerStub
// The class's header: the base it derives from and its empty hooks.
//   tag      — the widget's name, which is its class's
//   kind     — 'hybrid' or 'cpp'
//   viewBase — the generated base's path from the widget's folder
function headerStub(tag: string, kind: NewWidgetKind, viewBase: string): string {
  const guard = `${tag.toUpperCase()}_HPP`;
  const hybrid = kind === 'hybrid';
  return [
    '/*',
    ` * File: widgets/${tag}/${tag}.hpp`,
    hybrid
      ? ` * Purpose: ${tag}'s class: what it does at run time with the layout in`
      : ` * Purpose: ${tag}'s class: it draws ${tag} and keeps its state.`,
    ...(hybrid ? [` *          ${tag}.xml, whose named elements are its members (${tag}_view).`] : []),
    ' */',
    `#ifndef ${guard}`,
    `#define ${guard}`,
    '',
    hybrid ? `#include "${viewBase}"` : '#include "core/u8g2gl_obj.h"',
    '',
    `class ${tag} : public ${hybrid ? `${tag}_view` : 'u8g2gl_obj'} {`,
    'public:',
    ...(hybrid
      ? [
          '    // Runs once, when init has built every element of the <view>: use the members from here.',
          '    void on_view_ready() override;',
          '',
        ]
      : []),
    '    // Runs every frame before drawing; returns the ms until it next needs to run, or U8G2GL_IDLE.',
    '    uint32_t tick(uint32_t now_ms) override;',
    ...(hybrid
      ? []
      : [
          '',
          '    // Runs every frame while visible, clipped to its own box, to draw it.',
          '    void render(U8G2& display) override;',
        ]),
    '};',
    '',
    `#endif  // ${guard}`,
    '',
  ].join('\n');
}

// sourceStub
// The class's definitions: each hook empty, so the widget builds and runs as
// written. A class that draws includes U8G2, which the runtime's header only
// declares: without it the first drawing call added would not compile.
//   tag  — the widget's name, which is its class's
//   kind — 'hybrid' or 'cpp'
function sourceStub(tag: string, kind: NewWidgetKind): string {
  const hybrid = kind === 'hybrid';
  return [
    '/*',
    ` * File: widgets/${tag}/${tag}.cpp`,
    ` * Purpose: ${tag}'s behaviour.`,
    ' */',
    ...(hybrid ? [] : ['#include <U8g2lib.h>  // for the drawing calls in render()']),
    `#include "${tag}.hpp"`,
    '',
    ...(hybrid ? [`void ${tag}::on_view_ready() {`, '}', ''] : []),
    `uint32_t ${tag}::tick(uint32_t /*now_ms*/) {`,
    '    return U8G2GL_IDLE;',
    '}',
    ...(hybrid ? [] : ['', `void ${tag}::render(U8G2& /*display*/) {`, '}']),
    '',
  ].join('\n');
}
