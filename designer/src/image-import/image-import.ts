/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/image-import.ts
 * Purpose: The way in to the import window: what it is asked to import, what it
 *          hands back, and whether it is open. The window writes nothing; the
 *          caller does what it likes with the result.
 * Description: The workspace holds one `ImageImport`; the window shows while it
 *              has a request. `onResult` is called once, on Add or Save, and
 *              never after Cancel. No DOM.
 *
 * Exports:
 * - ImportSource:  A picture, pasted C, or an image to adjust
 * - ImportRequest: The source, the display, the names taken and the callback
 * - ImportResult:  The name, the image and, when kept, the original
 * - ImageImport:   Whether the window is open, and for what
 */

import type { XbmImage } from '@u8g2gl/core/images/index.js';
import { Observable } from '../state/observable';
import type { DisplaySize } from './guess';
import type { SettingsFile } from './import-settings';

/** What is to be imported. */
export type ImportSource =
  /** A PNG, JPEG, BMP or GIF. `fileName` names the image; absent for a pasted picture. */
  | { readonly kind: 'picture'; readonly file: Blob; readonly fileName?: string }
  /** C that may hold byte arrays. */
  | { readonly kind: 'text'; readonly text: string }
  /** An image made before: its name, its kept PNG and its settings. */
  | { readonly kind: 'adjust'; readonly name: string; readonly original: Uint8Array; readonly settings: SettingsFile };

/** One opening of the window. */
export interface ImportRequest {
  /** What to import. */
  readonly source: ImportSource;
  /** The display the image is for. */
  readonly display: DisplaySize;
  /** Names already declared for images; not consulted when adjusting. */
  readonly takenNames: readonly string[];
  /** Called once if the person presses Add or Save. */
  readonly onResult: (result: ImportResult) => void;
}

/** What Add or Save hands back. */
export interface ImportResult {
  /** The image's declared name. */
  readonly name: string;
  /** The finished image. */
  readonly image: XbmImage;
  /** The working copy and its settings, when the original is to be kept. */
  readonly original?: {
    /** PNG bytes, to be written under `settings.original`. */
    readonly png: Uint8Array;
    /** For `writeSettings()`. */
    readonly settings: SettingsFile;
  };
}

/** Whether the import window is open. */
export class ImageImport {
  /** The open request, or undefined while the window is closed. */
  readonly request = new Observable<ImportRequest | undefined>(undefined);

  /**
   * @brief Opens the window.
   * @return False, changing nothing, when it is already open.
   */
  open(request: ImportRequest): boolean {
    if (this.request.get() !== undefined) return false;
    this.request.set(request);
    return true;
  }

  /** @brief Closes the window, handing nothing back. */
  close(): void {
    this.request.set(undefined);
  }
}
