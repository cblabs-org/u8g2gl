/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/small-screen.tsx
 * Purpose: What the hosted demo shows on a phone (H-1 H9b): the shell's three
 *          columns leave no room for the canvas there, so a visitor following
 *          a link to a finished project would see everything but the project.
 *          This says the designer needs a larger screen, shows the finished
 *          screen as a picture, and still lets the visitor in.
 * Description: Shown before the workspace starts, so a phone fetches neither
 *              the framework Wasm nor Monaco unless the visitor asks for the
 *              designer. The size is read once, at the start: a window made
 *              narrow later belongs to someone already working in it.
 *
 * Exports:
 * - SMALL_SCREEN:         The media query for a screen too small for the shell
 * - isSmallScreen():      Whether this screen is one
 * - SmallScreenNotice:    The page itself
 */

import type { SampleEntry } from '../static/static-start';
import { SMALL_SCREEN_TEXT } from './demo-text';

/** Too narrow for the side bar, the canvas and Properties, or a phone on its side. */
export const SMALL_SCREEN = '(max-width: 767px), (max-height: 449px)';

/** @brief Whether the page's screen is too small for the designer's shell. */
export function isSmallScreen(): boolean {
  return window.matchMedia(SMALL_SCREEN).matches;
}

/**
 * @brief The page a small screen gets in place of the designer.
 *
 * @param sample The project the address asked for; undefined when it is not listed.
 * @param onOpen Opens the designer all the same.
 */
export function SmallScreenNotice({ sample, onOpen }: { readonly sample: SampleEntry | undefined; readonly onOpen: () => void }): React.JSX.Element {
  return (
    <main className="small-screen">
      <h1>{SMALL_SCREEN_TEXT.title}</h1>
      <p>{SMALL_SCREEN_TEXT.body}</p>
      {sample?.picture !== undefined ? (
        <figure>
          <img src={`./samples/${sample.picture}`} alt={`The finished screen of “${sample.name}”`} />
          <figcaption>{sample.name}</figcaption>
        </figure>
      ) : null}
      <button type="button" className="action" onClick={onOpen}>
        {SMALL_SCREEN_TEXT.open}
      </button>
    </main>
  );
}
