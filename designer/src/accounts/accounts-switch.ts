/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/accounts/accounts-switch.ts
 * Purpose: Whether this page has accounts, and so folders, which need one
 *          (H-1 B3): the hosted designer, its development site and a local
 *          copy do. A copy anywhere else has no sign-in service behind it, so
 *          there the page is the demo alone, as if neither existed.
 * Description: By host name alone. It is not a protection: a folder opens only
 *              when its owner picks it, and nothing in it is sent anywhere;
 *              an account is guarded by the service that holds it.
 *
 * Exports:
 * - accountsOffered():  Whether a page on a host has accounts
 * - landingSite():      The landing site beside a host, which has the terms and the privacy notice
 * - foldersSupported(): Whether this browser can open a folder at all
 */

/** This computer: a local copy of the static designer. */
const LOCAL_HOSTS: readonly string[] = ['localhost', '127.0.0.1'];

/** The hosted designer. */
const LIVE_HOST = 'design.u8g2gl.com';

/** The development site. */
const DEV_HOST = 'design.dev.u8g2gl.com';

/**
 * @brief Whether a page on this host has accounts and folders.
 * @param hostname `location.hostname`, with no port.
 */
export function accountsOffered(hostname: string): boolean {
  return hostname === LIVE_HOST || hostname === DEV_HOST || LOCAL_HOSTS.includes(hostname);
}

/**
 * @brief The landing site that goes with a host, with no trailing slash: the
 *        development one for the development site and a local copy.
 * @param hostname `location.hostname`, with no port.
 */
export function landingSite(hostname: string): string {
  return hostname === DEV_HOST || LOCAL_HOSTS.includes(hostname) ? 'https://dev.u8g2gl.com' : 'https://u8g2gl.com';
}

/** @brief Whether this browser can open a folder: today, Chrome and Edge on a computer. */
export function foldersSupported(): boolean {
  return 'showDirectoryPicker' in window;
}
