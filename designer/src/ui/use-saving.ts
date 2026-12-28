/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/use-saving.ts
 * Purpose: What a Save button does where the project is. In a folder or the
 *          local designer a save reaches the author's disk, and that is all.
 *          In the demo it reaches only the tab, so the box that offers the
 *          download follows, and the button stays live until the changes are
 *          downloaded, not until they are saved.
 * Description: One hook, so the toolbar's and the status bar's Save agree. The
 *              keyboard's is app.tsx's, and the menu's is the demo bar's; all
 *              four go through `DemoSession.save()`.
 *
 * Exports:
 * - Saving:       What a Save button needs
 * - useSaving():  It, for the project on screen
 */

import { Observable } from '../state/observable';
import { useDemo } from './demo-bar';
import { useObservable } from './use-observable';

/** Stands in for a demo's changes where there is no demo. */
const NOTHING_EDITED = new Observable(false);

/** What a Save button needs. */
export interface Saving {
  /** In the demo, whether changes are not downloaded; undefined elsewhere. */
  readonly demo: { readonly edited: boolean } | undefined;
  /** Runs a save, and what follows it here. */
  readonly run: (save: () => Promise<unknown>) => void;
}

/** @brief How a Save button behaves for the project on screen. */
export function useSaving(): Saving {
  const demo = useDemo();
  const edited = useObservable(demo?.edited ?? NOTHING_EDITED);
  return {
    demo: demo && { edited },
    run: (save) => void (demo === undefined ? save() : demo.save(save)),
  };
}
