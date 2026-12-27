/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/project-fs/directory-handles.ts
 * Purpose: The part of the browser's File System Access API that
 *          `DirectoryProjectFileSystem` uses, as types. TypeScript's DOM
 *          library has only some of it (no permission calls, no observer), and
 *          a test needs an implementation of its own to make a disk fail on
 *          demand, which no real one does.
 * Description: Structural types a browser's own handles satisfy. Each method
 *              fails as the browser's does, with a `DOMException` told apart by
 *              name; `directory-project-file-system.ts` says which matter.
 *
 * Exports:
 * - FileLike:            A file as it was when asked for
 * - WritableLike:        A write in progress, into a file of its own until closed
 * - FileHandleLike:      A file in the folder
 * - DirectoryHandleLike: A folder in it, or the folder itself
 * - ObserverRecordLike:  One change an observer reports
 * - FolderObserver:      A `FileSystemObserver`
 * - CreateObserver:      Makes one, where the browser has them
 */

/** A `File`: its size and time are known without reading it. */
export interface FileLike {
  readonly size: number;
  /** Milliseconds since the epoch. */
  readonly lastModified: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * A `FileSystemWritableFileStream`. What is written goes to a separate file
 * that replaces the real one on `close()`, so until then the real one is whole.
 */
export interface WritableLike {
  write(data: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

/** A `FileSystemFileHandle`. */
export interface FileHandleLike {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<FileLike>;
  /** `mode: 'exclusive'` fails while anything else in this browser is writing the file. */
  createWritable(options?: { readonly keepExistingData?: boolean; readonly mode?: 'exclusive' | 'siloed' }): Promise<WritableLike>;
}

/** A `FileSystemDirectoryHandle`. */
export interface DirectoryHandleLike {
  readonly kind: 'directory';
  readonly name: string;
  entries(): AsyncIterable<[string, FileHandleLike | DirectoryHandleLike]>;
  getDirectoryHandle(name: string, options?: { readonly create?: boolean }): Promise<DirectoryHandleLike>;
  getFileHandle(name: string, options?: { readonly create?: boolean }): Promise<FileHandleLike>;
  /** Without `recursive`, which is never passed, a folder that is not empty is refused. */
  removeEntry(name: string): Promise<void>;
  /** Absent from a browser without the permission calls, where access is not asked for again. */
  queryPermission?(descriptor: { readonly mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission?(descriptor: { readonly mode: 'read' | 'readwrite' }): Promise<PermissionState>;
}

/** One `FileSystemChangeRecord`. */
export interface ObserverRecordLike {
  /** `appeared`, `modified` and so on; `unknown` when some were missed, `errored` when it has stopped. */
  readonly type: string;
  /** The path below the folder observed. */
  readonly relativePathComponents: readonly string[];
}

/** A `FileSystemObserver`. */
export interface FolderObserver {
  observe(handle: DirectoryHandleLike, options: { readonly recursive: boolean }): Promise<void>;
  disconnect(): void;
}

/** Makes an observer that calls back with each batch of changes; undefined where there is none. */
export type CreateObserver = (onRecords: (records: readonly ObserverRecordLike[]) => void) => FolderObserver | undefined;
