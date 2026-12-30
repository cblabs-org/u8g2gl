/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/save-download.ts
 * Purpose: Hands a file made in the page to the browser as a download: the
 *          online designer's project and sketch ZIPs, and a screen's picture.
 * Description: One function.
 *
 * Exports:
 * - saveDownload():  Download some bytes under a file name
 */

/**
 * @brief Hands a download to the browser under its file name.
 * @param fileName What it is saved as.
 * @param bytes    Its contents.
 * @param type     Its media type.
 */
export function saveDownload(fileName: string, bytes: Uint8Array, type = 'application/zip'): void {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Well after the click has handed the URL to the download: a browser that
  // starts it asynchronously (Firefox) fails if it is revoked at once.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
