/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/folder-switch.ts
 * Purpose: Whether this page offers to open a folder (H-1 B1). Until the beta
 *          has a sign-in, only the development site and a local copy do; the
 *          public demo shows no sign of it. One function, so the sign-in (B3)
 *          has one thing to replace.
 * Description: By host name alone. It is not a protection: a folder opens only
 *              when its owner picks it, and nothing in it is sent anywhere.
 *
 * Exports:
 * - foldersOffered(): Whether a page on a host offers folders
 */

/** The hosts that offer folders: this computer, and the development site. */
const FOLDER_HOSTS: readonly string[] = ['localhost', '127.0.0.1', 'design.dev.u8g2gl.com'];

/**
 * @brief Whether a page on this host offers to open a folder.
 * @param hostname `location.hostname`, with no port.
 */
export function foldersOffered(hostname: string): boolean {
  return FOLDER_HOSTS.includes(hostname);
}
