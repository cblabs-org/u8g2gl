/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/project-openings.ts
 * Purpose: Opening another project from the static designer: a sample, the
 *          empty project, a zip or a folder. The demo and a project in a
 *          folder offer the same ones, so they are made in one place.
 * Description: Each goes to an address (`static-start.ts`), so the URL names
 *              what is open, and the browser's own leave-page prompt, which
 *              the page arms while work would be lost, guards every one.
 *
 * Exports:
 * - projectOpenings():  The openings, on this page
 */

import type { Openings } from '../ui/project-menu';
import { CHOSEN } from './demo-usage';
import { foldersOffered } from './folder-switch';
import { openFolderUrl, openZipUrl, sampleUrl, type SampleEntry } from './static-start';

/**
 * @brief The openings, on this page.
 * @param samples  What the build bundles, the empty project last.
 * @param recorded Whether this page's visits are recorded: a choice is then
 *                 marked, to tell it from an arrival (demo-usage.ts).
 */
export function projectOpenings(samples: ReadonlyArray<Pick<SampleEntry, 'id' | 'name'>>, recorded: boolean): Openings {
  return {
    samples,
    openSample: (id) => {
      const url = sampleUrl(location.href, id);
      // Opening what is open already starts it afresh. The mark would make
      // that a jump within the page, which loads nothing.
      location.assign(recorded && url !== location.href ? url + CHOSEN : url);
    },
    openZip: () => location.assign(openZipUrl(location.href)),
    // The build's own test first, so the local designer carries no hosted name.
    openFolder: __U8G2GL_STATIC__ && foldersOffered(location.hostname) ? () => location.assign(openFolderUrl(location.href)) : undefined,
  };
}
