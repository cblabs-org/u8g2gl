/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/help-menu.ts
 * Purpose: What the menu bar's Help holds (ui_spec §6): the manual's pages an
 *          author looks for from the designer, the keys, a bug to report or a
 *          feature to suggest (`feedback-menu.ts`), and which build this is.
 * Description: The pages are links, each to a new tab (`context-menu.tsx` gives them
 *              `noopener noreferrer`), so nothing is contacted until one is
 *              chosen and the page it opens is told nothing of this one.
 *              "Messages explained" is the address each problem's "Learn more"
 *              goes to.
 *
 * Exports:
 * - helpMenu():  The entries
 */

import { HELP_PAGE_URL } from '@u8g2gl/core/schema/problem-codes.js';
import type { BuildFact } from '../host/build-facts';
import { feedbackMenu, REPOSITORY } from './feedback-menu';
import type { MenuItem } from './menu-item';

/** The manual's pages, as last released. */
const DOCS = `${REPOSITORY}/blob/main/docs`;

/**
 * @brief Help's entries, top to bottom.
 * @param facts     The build's facts, which a report carries.
 * @param openAbout Opens the box that says which build this is.
 */
export const helpMenu = (facts: readonly BuildFact[], openAbout: () => void): readonly MenuItem[] => [
  { id: 'quickstart', label: 'Quickstart', href: `${DOCS}/quickstart.md` },
  { id: 'tutorials', label: 'Tutorials', href: `${DOCS}/README.md#use-u8g2gl` },
  { id: 'reference', label: 'Reference', href: `${DOCS}/reference/README.md` },
  { id: 'messages', label: 'Messages explained', href: HELP_PAGE_URL },
  { id: 'keys', label: 'Keyboard shortcuts', href: `${DOCS}/reference/designer-keys.md` },
  ...feedbackMenu(facts).map((item, index) => (index === 0 ? { ...item, startsGroup: true } : item)),
  { id: 'about', label: 'About U8G2GL', onSelect: openAbout, startsGroup: true },
];
