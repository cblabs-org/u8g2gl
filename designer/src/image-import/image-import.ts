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
 *              never after Cancel. It also holds the one question or message
 *              the ways in put to the author (`image-question.tsx`), and the
 *              names of the event a file dropped on the canvas is sent as.
 *              No DOM.
 *
 * Exports:
 * - ImportSource:  A picture, pasted C, or an image to adjust
 * - ImportRequest: The source, the display, the names taken and the callback
 * - ImportResult:  The name, the image and, when kept, the original
 * - NOT_LOADED, LOAD_AGAIN: Said when the window's script cannot be fetched
 * - ImageImport:   Whether the window is open, for what, and any question
 * - ImageQuestion: A question or message, and the files it lists
 * - FILES_DROPPED: The event the canvas sends for dropped files
 * - FilesDropped:  Those files and where they were dropped
 */

import type { XbmImage } from '@u8g2gl/core/images/index.js';
import { Observable } from '../state/observable';
import type { DisplaySize } from './guess';
import type { SettingsFile } from './import-settings';

/** Said when a part of the import that is loaded on first use cannot be. */
export const NOT_LOADED = 'The import window could not be loaded';

/** What to do about it. */
export const LOAD_AGAIN = 'Check your connection and try again. If that fails, save your work and reload the page.';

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
  /** Said in the window: what was passed over to get here. */
  readonly note?: string;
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

/** The event the canvas dispatches, bubbling, when files are dropped on the display. */
export const FILES_DROPPED = 'u8g2gl-files-dropped';

/** What {@link FILES_DROPPED} carries. */
export interface FilesDropped {
  /** The files, in the order the browser gives them. */
  readonly files: readonly File[];
  /** Where they were dropped, in device pixels. */
  readonly x: number;
  readonly y: number;
}

/** A question for the author, or, with no `confirm`, a message. */
export interface ImageQuestion {
  /** The box's heading. */
  readonly title: string;
  /** Its paragraphs. */
  readonly lines: readonly string[];
  /** Files that will change, each with its elements. */
  readonly files?: ReadonlyArray<{ readonly file: string; readonly elements: readonly string[] }>;
  /** The button that goes ahead; absent for a message, which only closes. */
  readonly confirm?: string;
  /** Called once: true for the confirm button. */
  readonly answer: (ok: boolean) => void;
}

/** Whether the import window is open. */
export class ImageImport {
  /** The open request, or undefined while the window is closed. */
  readonly request = new Observable<ImportRequest | undefined>(undefined);

  /** The question or message showing, or undefined. */
  readonly question = new Observable<ImageQuestion | undefined>(undefined);

  /**
   * @brief Asks the author, replacing any question still showing, which is
   *        answered no.
   *
   * @return True if they chose the confirm button.
   */
  ask(question: Omit<ImageQuestion, 'answer'>): Promise<boolean> {
    this.question.get()?.answer(false);
    return new Promise((resolve) => {
      this.question.set({
        ...question,
        answer: (ok) => {
          this.question.set(undefined);
          resolve(ok);
        },
      });
    });
  }

  /** @brief Shows a message with only a Close button. */
  tell(title: string, ...lines: string[]): void {
    void this.ask({ title, lines });
  }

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
