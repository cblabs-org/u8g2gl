/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/accounts/load-chunk.ts
 * Purpose: Fetches one of the accounts' chunks (H-1 B3) so that "try again"
 *          means it. Safari remembers a script it failed to fetch, and fails
 *          every later import of it without asking the network, even after the
 *          page is reloaded: one dropped connection would leave no way to sign
 *          in but a new browser session.
 * Description: Fetching the same address afresh replaces what is remembered.
 *              The address, which has a hash in it, is read from the preload
 *              link Vite adds to the page for every chunk it imports.
 *
 * Exports:
 * - loadChunk():  Import a chunk, past an earlier failure
 */

/**
 * @brief Imports a chunk; if that fails, fetches it afresh and imports it again.
 *
 * @param name The chunk's name, as its file name starts.
 * @param load The import.
 * @throws What the import threw, when the chunk really cannot be had.
 */
export async function loadChunk<T>(name: string, load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (cause) {
    const link = document.querySelector<HTMLLinkElement>(`link[rel="modulepreload"][href*="/${name}-"]`);
    const fresh = link === null ? undefined : await fetch(link.href, { cache: 'reload' }).catch(() => undefined);
    if (fresh?.ok !== true) throw cause;
    // Read to the end, or it is not kept.
    await fresh.arrayBuffer();
    return load();
  }
}
