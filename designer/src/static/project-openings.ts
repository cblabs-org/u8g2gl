/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/project-openings.ts
 * Purpose: Opening another project from the static designer: a sample, the
 *          empty project, a zip, a folder, or a new project in one. The demo and
 *          a project in a folder offer the same ones, so they are made in one
 *          place.
 * Description: Each goes to an address (`static-start.ts`), so the URL names
 *              what is open, and the browser's own leave-page prompt, which
 *              the page arms while work would be lost, guards every one.
 *
 * Exports:
 * - projectOpenings():  The openings, on this page
 */

import type { AccountSession } from '../accounts/account-session';
import type { Openings } from '../ui/project-menu';
import { CHOSEN } from './demo-usage';
import { newFolderUrl, openFolderUrl, openZipUrl, sampleUrl, type SampleEntry } from './static-start';

/**
 * @brief The openings, on this page.
 * @param samples  What the build bundles, the empty project last.
 * @param recorded Whether this page's visits are recorded: a choice is then
 *                 marked, to tell it from an arrival (demo-usage.ts).
 * @param account  The page's account, which a folder needs; undefined where
 *                 there are none, and then no folder is offered.
 */
export function projectOpenings(samples: ReadonlyArray<Pick<SampleEntry, 'id' | 'name'>>, recorded: boolean, account: AccountSession | undefined): Openings {
  // toFolder
  // Goes to one of the pages that ask for a folder, an account first.
  const toFolder = (address: (href: string) => string) => (account === undefined ? undefined : () => account.forFolder(() => location.assign(address(location.href))));
  return {
    samples,
    openSample: (id) => {
      const url = sampleUrl(location.href, id);
      // Opening what is open already starts it afresh. The mark would make
      // that a jump within the page, which loads nothing.
      location.assign(recorded && url !== location.href ? url + CHOSEN : url);
    },
    openZip: () => location.assign(openZipUrl(location.href)),
    openFolder: toFolder(openFolderUrl),
    newFolder: toFolder(newFolderUrl),
  };
}
