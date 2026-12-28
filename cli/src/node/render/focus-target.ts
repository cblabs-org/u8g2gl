/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/render/focus-target.ts
 * Purpose: Which screen `u8g2gl render --focus <element>` draws, or why there
 *          is none.
 * Description: Only what the project says is judged here: which focus rings
 *              hold the name, and what the name is when none does. Whether the
 *              element can take the focus with the data being drawn is the
 *              runtime's answer, found while drawing (`draw-screens.ts`).
 *
 * Exports:
 * - FocusTarget:       The screen to draw, or a refusal
 * - findFocusTarget(): Find it
 */

import { findClosest } from '../../core/catalogue/edit-distance.js';
import type { ProjectModel } from '../../core/generator/check-project.js';
import { isDrawingElement } from '../../core/manifest/index.js';
import type { RealisedScreen } from '../../core/realise/index.js';

/** The screen to draw, or why there is none; `ambiguous` when several would do. */
export type FocusTarget = { readonly screen: string } | { readonly refusal: string; readonly ambiguous: boolean };

/**
 * @brief Finds the screen whose focus ring holds an element.
 *
 * @param model    The project.
 * @param realised Its realised screens, which know the elements inside widgets.
 * @param focus    The element's name, as typed.
 * @param screen   The one screen to look on; every screen when undefined.
 */
export function findFocusTarget(model: ProjectModel, realised: readonly RealisedScreen[], focus: string, screen: string | undefined): FocusTarget {
  // --- Step 1: The screens whose ring holds it ---
  const holders = model.screens.filter(({ view }) => view.focusRing?.entries.some((entry) => entry.name === focus)).map(({ name }) => name);
  const [only] = screen === undefined ? holders : holders.filter((name) => name === screen);
  if (only !== undefined && (screen !== undefined || holders.length === 1)) return { screen: only };
  if (only !== undefined) {
    return { refusal: `The focus ring of ${holders.length} screens has '${focus}': ${holders.join(', ')}. Add --screen <name> to say which to draw.`, ambiguous: true };
  }

  // --- Step 2: An element there is, that no ring in question holds ---
  const looked = model.screens.flatMap(({ name, view }, i) => (screen === undefined || name === screen ? [{ name, ring: view.focusRing, steps: realised[i]?.drawOrder ?? [] }] : []));
  for (const { name, ring, steps } of looked) {
    const found = steps.find(({ element }) => element.element.instantiation.length === 0 && element.element.name === focus);
    if (found === undefined) continue;
    const { tag } = found.element.element.node;
    if (isDrawingElement(model.manifests.get(tag)?.declared)) return refused(`'${focus}' on screen '${name}' is a <${tag}>, a shape, which cannot have the focus.`);
    const add = ring === undefined ? 'Add a <focus_ring> to its <view>' : 'Add it to the <focus_ring>';
    return refused(`'${focus}' is not in the focus ring of screen '${name}', so it never has the focus. ${add}, with <focus name="${focus}" />.`);
  }
  for (const { name, steps } of looked) {
    const widget = steps.find(({ element }) => element.element.instantiation.length > 0 && element.element.name === focus)?.element.element.instantiation[0];
    if (widget !== undefined) {
      return refused(
        `'${focus}' is inside the widget '${widget.name}' on screen '${name}'. A focus ring holds only elements written in the screen, so give the focus to '${widget.name}', with a focus_style that has a border.`,
      );
    }
  }

  // --- Step 3: A name that is nowhere in question ---
  if (holders.length > 0) return refused(`Screen '${screen}' has no element '${focus}'. It is in the focus ring of: ${holders.join(', ')}.`);
  const names = [...new Set(looked.flatMap(({ ring }) => (ring?.entries ?? []).map((entry) => entry.name)))];
  const where = screen === undefined ? 'the project' : `screen '${screen}'`;
  if (names.length === 0) {
    return refused(`Nothing can have the focus, because ${where} has no focus ring. Add a <focus_ring> to a screen's <view>, listing the elements the buttons move through.`);
  }
  const [nearest] = findClosest(focus, names);
  const suggestion = nearest === undefined ? '' : ` Did you mean: ${nearest}?`;
  return refused(`Unknown element '${focus}'.${suggestion} The focus ring of ${where} has: ${names.join(', ')}.`);
}

// refused
// A refusal for a name that no screen in question can focus.
//   refusal — what is wrong, and what to do
function refused(refusal: string): FocusTarget {
  return { refusal, ambiguous: false };
}
