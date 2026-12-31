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

import { documentUrl } from '@u8g2gl/core/version/documents.js';
import type { BuildFact } from '../host/build-facts';
import { feedbackMenu } from './feedback-menu';
import type { MenuItem } from './menu-item';

/**
 * @brief Help's entries, top to bottom.
 * @param facts     The build's facts, which a report carries.
 * @param ref       Where the build's own documents are (`documentsRef()`).
 * @param openAbout Opens the box that says which build this is.
 */
export const helpMenu = (facts: readonly BuildFact[], ref: string, openAbout: () => void): readonly MenuItem[] => [
  { id: 'quickstart', label: 'Quickstart', href: documentUrl('docs/quickstart.md', ref) },
  { id: 'tutorials', label: 'Tutorials', href: documentUrl('docs/README.md#use-u8g2gl', ref) },
  { id: 'reference', label: 'Reference', href: documentUrl('docs/reference/README.md', ref) },
  { id: 'messages', label: 'Messages explained', href: documentUrl('docs/reference/messages.md', ref) },
  { id: 'keys', label: 'Keyboard shortcuts', href: documentUrl('docs/reference/designer-keys.md', ref) },
  ...feedbackMenu(facts).map((item, index) => (index === 0 ? { ...item, startsGroup: true } : item)),
  { id: 'about', label: 'About U8G2GL', onSelect: openAbout, startsGroup: true },
];
