/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/project-fs/watcher-live.ts
 * Purpose: Lets a test that writes to a design server's project, and waits for
 *          the event, start only once the server's watcher is really
 *          watching. On macOS `fs.watch` returns before the file-event stream
 *          behind it is running, and a write in that gap is never reported at
 *          all — no deadline catches it. Every test that makes an external
 *          change soon after starting a server needs this.
 * Description: `untilWatcherLive` writes a probe file at the project root
 *              until its `added` event comes back through the connected
 *              `ServedProjectFileSystem`, then removes it and waits for the
 *              `removed` event, so the project holds exactly the files the test
 *              asked for. Measured on the raw `fs.watch`: about 1 in 150 writes
 *              made straight after start were lost, and none of 300 made 50 ms
 *              later. A fixed pause would only shrink the window; an event seen
 *              closes it.
 *
 * Exports:
 * - WATCH_PROBE:          The file the probe writes and removes
 * - untilWatcherLive():   Resolves once the watcher has reported a change
 */

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectFsEvent, ServedProjectFileSystem } from '../../src/core/project-fs/index.js';
import { writeFiles } from '../node/design/temp-project.js';

/** The file `untilWatcherLive` writes and removes; no test names it otherwise. */
export const WATCH_PROBE = 'served-watch-probe.txt';

/** How long to wait for one probe write's event before writing again. */
const PROBE_RETRY_MS = 100;

/** How long the watcher may take to come up before the probe gives up. */
const PROBE_DEADLINE_MS = 3000;

// until
// Polls `condition` until it holds or `timeoutMs` passes.
//   condition — checked every 10 ms
//   timeoutMs — how long to keep checking
// Returns whether the condition held.
async function until(condition: () => boolean, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() >= end) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return true;
}

/**
 * @brief Resolves once the design server's watcher has been seen to report a
 *        change, leaving the project as it was.
 *
 * Writing the probe again after a quiet interval is not a retry of anything
 * under test: it is the handshake, because a write lost in the gap leaves no
 * trace to wait for. A lost write leaves the file unknown to the watcher, so
 * the first write it does see is still reported as `added`.
 *
 * @param fs   A connected file system on the server.
 * @param root The server's project directory.
 * @throws Error if the watcher reports nothing within the deadline.
 */
export async function untilWatcherLive(fs: ServedProjectFileSystem, root: string): Promise<void> {
  const seen: ProjectFsEvent['kind'][] = [];
  const unsubscribe = fs.watch((event) => {
    if (event.path === WATCH_PROBE) {
      seen.push(event.kind);
    }
  });
  try {
    // --- Step 1: Write the probe until its event comes back ---
    const end = Date.now() + PROBE_DEADLINE_MS;
    for (let attempt = 0; !seen.includes('added'); attempt++) {
      if (Date.now() >= end) {
        throw new Error(`the design server's watcher reported nothing within ${PROBE_DEADLINE_MS} ms`);
      }
      writeFiles(root, { [WATCH_PROBE]: `${attempt}\n` });
      await until(() => seen.includes('added'), PROBE_RETRY_MS);
    }

    // --- Step 2: Remove it, so the project holds exactly the files asked for ---
    rmSync(join(root, WATCH_PROBE));
    if (!(await until(() => seen.includes('removed'), PROBE_DEADLINE_MS))) {
      throw new Error("the design server's watcher did not report the probe's removal");
    }
  } finally {
    unsubscribe();
  }
}
