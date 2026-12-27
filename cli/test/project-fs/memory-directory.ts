/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/project-fs/memory-directory.ts
 * Purpose: A folder handle whose disk a test controls: it can be edited by
 *          "another program" between any two steps of a write, run out of
 *          space, lose its permission or vanish. Those are the moments a
 *          user's file is at risk, and no real disk provides them on demand.
 * Description: Behaves as Chromium's handles were measured to (156, private
 *              storage): a handle is a path, looked up at each call; making a
 *              file leaves an empty one at once; a write goes to
 *              `<name>.crswap`, which is listed beside the file, until
 *              `close()` replaces it; a second exclusive write is refused; a
 *              folder that is not empty cannot be removed; and each failure is
 *              the `DOMException` the browser throws. The same contract suite
 *              runs on the browser's own handles in `designer/e2e/static/`.
 *
 * Exports:
 * - DiskOperation:      The steps a test can fail or act before
 * - MemoryDisk:         The disk
 *
 *     - root():               The handle a browser would give
 *     - write() / remove():   Another program's changes
 *     - removeRoot():         The folder itself goes
 *     - text() / paths():     What is on the disk
 *     - fail():               Make a step fail
 *     - before():             Run something just before a step
 *     - createObserver:       A FileSystemObserver on this disk
 *     - permission:           What the browser would answer
 */

import type { CreateObserver, DirectoryHandleLike, FileHandleLike, ObserverRecordLike } from '../../src/core/project-fs/index.js';

/** A step of the browser's API. `read` is the content, `file` its size and time. */
export type DiskOperation = 'entries' | 'directory' | 'makeDirectory' | 'handle' | 'makeFile' | 'file' | 'read' | 'writable' | 'write' | 'close' | 'remove';

/** One file: its bytes and its time. */
interface Stored {
  readonly bytes: Uint8Array;
  readonly lastModified: number;
}

// thrown
// The browser's exception of one name.
function thrown(name: string): DOMException {
  return new DOMException(`${name} from the test disk`, name);
}

/** A disk in memory, with one folder a browser gave the page. */
export class MemoryDisk {
  /** What the browser answers when asked; anything but `granted` refuses every step. */
  permission: PermissionState = 'granted';

  private readonly files = new Map<string, Stored>();
  private readonly directories = new Set<string>(['']);
  private readonly open = new Set<string>();
  private gone = false;
  private clock = 1000;
  private readonly faults = new Map<string, string>();
  private readonly actions = new Map<string, () => void>();
  private readonly observers = new Set<(records: readonly ObserverRecordLike[]) => void>();

  /** @param files What the folder starts with. */
  constructor(files: Readonly<Record<string, string | Uint8Array>> = {}) {
    for (const [path, content] of Object.entries(files)) this.write(path, content);
  }

  /** @brief Writes a file as another program would, folders and all. */
  write(path: string, content: string | Uint8Array): void {
    const existed = this.files.has(path);
    const parts = path.split('/').slice(0, -1);
    parts.forEach((_, i) => this.directories.add(parts.slice(0, i + 1).join('/')));
    this.files.set(path, { bytes: typeof content === 'string' ? new TextEncoder().encode(content) : content.slice(), lastModified: ++this.clock });
    this.notify(existed ? 'modified' : 'appeared', path);
  }

  /** @brief Deletes a file as another program would. */
  remove(path: string): void {
    this.files.delete(path);
    this.notify('disappeared', path);
  }

  /** @brief Makes an empty folder. */
  makeDirectory(path: string): void {
    this.directories.add(path);
  }

  /** @brief The chosen folder goes (or comes back), with what is in it. */
  removeRoot(gone = true): void {
    this.gone = gone;
    if (gone) this.notify('errored', '');
  }

  /** @brief A file's text; undefined when it is not there. */
  text(path: string): string | undefined {
    const stored = this.files.get(path);
    return stored === undefined ? undefined : new TextDecoder('utf-8', { ignoreBOM: true }).decode(stored.bytes);
  }

  /** @brief Every file, sorted. */
  paths(): string[] {
    return [...this.files.keys()].sort();
  }

  /** @brief Every folder but the root, sorted. */
  folders(): string[] {
    return [...this.directories].filter((path) => path !== '').sort();
  }

  /** @brief A file's time, to tell a rewrite with the same bytes. */
  modified(path: string): number | undefined {
    return this.files.get(path)?.lastModified;
  }

  /** @brief Makes every later step of one kind on one path fail; no name mends it. */
  fail(operation: DiskOperation, path: string, name: string | undefined): void {
    if (name === undefined) this.faults.delete(`${operation} ${path}`);
    else this.faults.set(`${operation} ${path}`, name);
  }

  /** @brief Runs `action` once, just before the next step of one kind on one path. */
  before(operation: DiskOperation, path: string, action: () => void): void {
    this.actions.set(`${operation} ${path}`, action);
  }

  /** @brief The handle a browser would give for the folder. */
  root(name = 'sketch'): DirectoryHandleLike {
    return this.directory('', name);
  }

  /** The browser's observer, on this disk. */
  readonly createObserver: CreateObserver = (onRecords) => {
    return {
      observe: async () => {
        this.observers.add(onRecords);
      },
      disconnect: () => {
        this.observers.delete(onRecords);
      },
    };
  };

  // notify
  // Tells every observer of a change, later, as a browser does.
  private notify(type: string, path: string): void {
    for (const observer of this.observers) {
      setTimeout(() => {
        if (this.observers.has(observer)) observer([{ type, relativePathComponents: path === '' ? [] : path.split('/') }]);
      }, 0);
    }
  }

  // step
  // What every call does first: a moment passes, whatever the test arranged
  // happens, and the call fails if it is to.
  private async step(operation: DiskOperation, path: string): Promise<void> {
    await Promise.resolve();
    const key = `${operation} ${path}`;
    const action = this.actions.get(key);
    this.actions.delete(key);
    action?.();
    if (this.permission !== 'granted') throw thrown('NotAllowedError');
    const fault = this.faults.get(key);
    if (fault !== undefined) throw thrown(fault);
    if (this.gone) throw thrown('NotFoundError');
  }

  // directory
  // A folder's handle. It holds only a path, as the browser's does.
  private directory(path: string, name: string): DirectoryHandleLike {
    const at = (child: string): string => (path === '' ? child : `${path}/${child}`);
    const requireHere = (): void => {
      if (!this.directories.has(path)) throw thrown('NotFoundError');
    };
    return {
      kind: 'directory',
      name,
      queryPermission: async () => this.permission,
      requestPermission: async () => this.permission,
      entries: () => this.entriesOf(path),
      getDirectoryHandle: async (child, options) => {
        const target = at(child);
        await this.step('directory', target);
        requireHere();
        if (this.files.has(target)) throw thrown('TypeMismatchError');
        if (!this.directories.has(target)) {
          if (options?.create !== true) throw thrown('NotFoundError');
          await this.step('makeDirectory', target);
          this.directories.add(target);
        }
        return this.directory(target, child);
      },
      getFileHandle: async (child, options) => {
        const target = at(child);
        await this.step('handle', target);
        requireHere();
        if (this.directories.has(target)) throw thrown('TypeMismatchError');
        if (!this.files.has(target)) {
          if (options?.create !== true) throw thrown('NotFoundError');
          await this.step('makeFile', target);
          if (!this.files.has(target)) this.files.set(target, { bytes: new Uint8Array(), lastModified: ++this.clock });
        }
        return this.file(target, child);
      },
      removeEntry: async (child) => {
        const target = at(child);
        await this.step('remove', target);
        if (this.files.delete(target)) return this.notify('disappeared', target);
        if (!this.directories.has(target)) throw thrown('NotFoundError');
        const inside = [...this.files.keys(), ...this.directories].some((other) => other.startsWith(`${target}/`));
        if (inside) throw thrown('InvalidModificationError');
        this.directories.delete(target);
      },
    };
  }

  // entriesOf
  // A folder's entries, a write's temporary file among them.
  private async *entriesOf(path: string): AsyncGenerator<[string, FileHandleLike | DirectoryHandleLike]> {
    await this.step('entries', path);
    const prefix = path === '' ? '' : `${path}/`;
    const child = (other: string): string | undefined => {
      const rest = other.startsWith(prefix) ? other.slice(prefix.length) : '';
      return rest === '' || rest.includes('/') ? undefined : rest;
    };
    for (const other of [...this.directories]) {
      const name = child(other);
      if (name !== undefined) yield [name, this.directory(other, name)];
    }
    for (const other of [...this.files.keys()]) {
      const name = child(other);
      if (name !== undefined) yield [name, this.file(other, name)];
    }
    for (const other of [...this.open]) {
      const name = child(`${other}.crswap`);
      if (name !== undefined) yield [name, this.file(`${other}.crswap`, name)];
    }
  }

  // file
  // A file's handle.
  private file(path: string, name: string): FileHandleLike {
    return {
      kind: 'file',
      name,
      getFile: async () => {
        await this.step('file', path);
        const stored = this.files.get(path) ?? (this.open.has(path.replace(/\.crswap$/, '')) ? { bytes: new Uint8Array(), lastModified: 0 } : undefined);
        if (stored === undefined) throw thrown('NotFoundError');
        return {
          size: stored.bytes.length,
          lastModified: stored.lastModified,
          arrayBuffer: async () => {
            await this.step('read', path);
            // A browser refuses to read a file replaced since it was asked for.
            if (this.files.has(path) && this.files.get(path) !== stored) throw thrown('NotReadableError');
            return stored.bytes.slice().buffer as ArrayBuffer;
          },
        };
      },
      createWritable: async (options) => {
        await this.step('writable', path);
        if (!this.files.has(path)) throw thrown('NotFoundError');
        if (options?.mode === 'exclusive' && this.open.has(path)) throw thrown('NoModificationAllowedError');
        this.open.add(path);
        let pending = new Uint8Array();
        let ended = false;
        return {
          write: async (data) => {
            await this.step('write', path);
            pending = new Uint8Array([...pending, ...data]);
          },
          close: async () => {
            await this.step('close', path);
            ended = true;
            this.open.delete(path);
            this.write(path, pending);
          },
          abort: async () => {
            if (ended) throw new TypeError('the stream is closed');
            ended = true;
            this.open.delete(path);
          },
        };
      },
    };
  }
}
