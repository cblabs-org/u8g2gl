/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/folder-guide-link.tsx
 * Purpose: The way to the guide, "Work in your own folder", from each place
 *          the designer explains folders: the sign-in box and the two pages
 *          that ask for one.
 * Description: A link in a new tab, so a project open here is not lost, with
 *              `noopener noreferrer`. The guide's own quotes from the designer
 *              are held to it by test/unit/hosted-folder-guide.test.ts.
 *
 * Exports:
 * - FolderGuideLink: The link
 */

import { FOLDER_GUIDE } from './folder-text';

/** @brief The link to the guide. */
export function FolderGuideLink(): React.JSX.Element {
  return (
    <a href={FOLDER_GUIDE.href} target="_blank" rel="noopener noreferrer">
      {FOLDER_GUIDE.name}
      <span className="visually-hidden"> {FOLDER_GUIDE.newTab}</span>
    </a>
  );
}
