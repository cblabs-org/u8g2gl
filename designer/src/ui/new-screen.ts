/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/new-screen.ts
 * Purpose: What **New screen…** writes (ui_spec §7.1), worked out before
 *          anything is written: without it a second screen could only be
 *          started by writing XML by hand, against the owner's rule that the
 *          designer exposes everything. The pure half of
 *          `new-screen-form.tsx`, as `new-widget.ts` is of New widget…, so
 *          every refusal and the file's text are tested on text.
 * Description: The author types the screen's name, `home`, never the file's:
 *              the file is `screens/screen_<name>.xml` and its element is
 *              `<screen name="<name>">`, as `u8g2gl init` writes
 *              `screen_main.xml` with `name="main"`. The file holds an empty
 *              `<view>` in the house XML style, the smallest screen the
 *              validator accepts. Refused, naming the reason, before anything
 *              is written:
 *              - a name §13.4 forbids (`checkNameRule()`, the validator's own,
 *                so reserved prefixes and C++ keywords included);
 *              - a name a screen already has, read from each screen file's
 *                root, so a screen the parser cannot read (one with no
 *                `<view>`, say) still holds its name;
 *              - the file it would write, if it exists: New screen… never
 *                writes over a file.
 *
 * Exports:
 * - NewScreenPlan:    The file to write, or why not
 * - screenNamesOf():  The names the project's screen files give their screens
 * - planNewScreen():  The plan for a name
 */

import { parseCst } from '@u8g2gl/core/cst/index.js';
import { checkNameRule } from '@u8g2gl/core/validator/validate-identifiers.js';
import { classifyProjectFile } from '../project/project-model';

/** A new screen: its name, the file's path and its text, or why not. */
export type NewScreenPlan =
  | { readonly ok: true; readonly name: string; readonly path: string; readonly text: string }
  | { readonly ok: false; readonly reason: string };

/**
 * @brief The names the project's screen files give their screens, read from
 *        each one's root `<screen name="…">`.
 *
 * @param texts Every project document's current text, by path.
 */
export function screenNamesOf(texts: ReadonlyMap<string, string>): Set<string> {
  const names = new Set<string>();
  for (const [path, text] of texts) {
    if (classifyProjectFile(path) !== 'screen') continue;
    const root = parseCst(text, path).cst.root;
    const name = root?.name === 'screen' ? root.attributes.find((attribute) => attribute.name === 'name')?.value : undefined;
    if (name !== undefined && name !== '') names.add(name);
  }
  return names;
}

/**
 * @brief Plans a new screen.
 *
 * @param name    The name typed: the screen's, not its file's.
 * @param screens The names the project's screens already have (`screenNamesOf()`).
 * @param files   Every file the project lists.
 */
export function planNewScreen(name: string, screens: ReadonlySet<string>, files: readonly string[]): NewScreenPlan {
  // --- Step 1: The name: §13.4's rule, free among the screens ---
  const screen = name.trim();
  if (screen === '') return { ok: false, reason: 'A screen needs a name.' };
  const invalid = checkNameRule(screen, undefined, 'screen');
  if (invalid !== undefined) return { ok: false, reason: invalid.message };
  if (screens.has(screen)) return { ok: false, reason: `A screen is already named '${screen}'.` };

  // --- Step 2: Never over a file ---
  const path = `screens/screen_${screen}.xml`;
  if (files.includes(path)) return { ok: false, reason: `${path} already exists: New screen… never writes over a file.` };
  return { ok: true, name: screen, path, text: screenText(screen) };
}

// screenText
// The new screen: its name and an empty <view>, as `u8g2gl init` writes one.
//   name — the screen's name
function screenText(name: string): string {
  return ['<?xml version="1.0" encoding="UTF-8"?>', `<screen name="${name}">`, '    <view>', '    </view>', '</screen>', ''].join('\n');
}
