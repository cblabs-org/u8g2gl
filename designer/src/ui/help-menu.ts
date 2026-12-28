/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/help-menu.ts
 * Purpose: What the side bar's Help holds (ui_spec §6): the manual's pages an
 *          author looks for from the designer, and where to report a problem.
 * Description: Links, each to a new tab (`context-menu.tsx` gives them
 *              `noopener noreferrer`), so nothing is contacted until one is
 *              chosen and the page it opens is told nothing of this one.
 *              "Messages explained" is the address each problem's "Learn more"
 *              goes to.
 *
 * Exports:
 * - HELP_MENU:  The entries
 */

import { HELP_PAGE_URL } from '@u8g2gl/core/schema/problem-codes.js';
import type { MenuItem } from './menu-item';

/** The repository, whose docs/ is the manual. */
const REPOSITORY = 'https://github.com/cblabs-org/u8g2gl';
/** The manual's pages, as last released. */
const DOCS = `${REPOSITORY}/blob/main/docs`;

/** Help's entries, top to bottom. */
export const HELP_MENU: readonly MenuItem[] = [
  { id: 'quickstart', label: 'Quickstart', href: `${DOCS}/quickstart.md` },
  { id: 'tutorials', label: 'Tutorials', href: `${DOCS}/README.md#use-u8g2gl` },
  { id: 'reference', label: 'Reference', href: `${DOCS}/reference/README.md` },
  { id: 'messages', label: 'Messages explained', href: HELP_PAGE_URL },
  { id: 'report', label: 'Report a problem', href: `${REPOSITORY}/issues`, startsGroup: true },
];
