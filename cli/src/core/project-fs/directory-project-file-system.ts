/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/project-fs/directory-project-file-system.ts
 * Purpose: The author's own folder as a `ProjectFileSystem`, through the
 *          handle a browser gives when they choose it (hosting_design §7). The
 *          files are real work, beside an IDE and git that write them too, so
 *          the rule above all others is that nothing here loses or silently
 *          replaces one: a write names the version it replaces and is checked
 *          again at the last moment, a failed write leaves the old file whole,
 *          and a file that cannot be read is an error, never "not there".
 * Description: A handle reaches only what is beneath it, and every path passes
 *              `checkProjectPath` and is walked one name at a time from the
 *              root, so nothing outside the folder can be named.
 *
 *              A write goes to the browser's own temporary file and replaces
 *              the real one on `close()`. The version is compared before
 *              anything is touched and again just before that `close()`. The
 *              temporary file is opened exclusively, so two tabs cannot both
 *              pass the check. (Another program writing in the instant between
 *              the last check and the replacement can still race it; no
 *              browser offers compare-and-swap.) Everything that writes,
 *              lists or scans runs one at a time, so a scan never sees a
 *              write of ours half done.
 *
 *              Changes by other programs are found by scanning: each file's
 *              size and time against what was last seen, and its content only
 *              when those moved. A `FileSystemObserver` says when to scan
 *              where the browser has one; elsewhere the caller does, by
 *              `rescan()`. A scan that cannot finish reports nothing, so a
 *              folder that went away never looks like every file deleted.
 *
 *              A project with a newer schema is never written (Q12): its
 *              `u8g2gl.xml` is read before each write, not once at opening,
 *              because git can bring a newer one at any time.
 *
 *              Three things are deleted, and no other: a sample set, on
 *              request; generated files the write plan calls stale; and what
 *              an attempt to start a project wrote, when it fails part-way.
 *
 * Exports:
 * - SAMPLE_SET_PATH:              `samples/<set>.json`, the one file an author can delete
 * - FolderProblem:                Why the whole folder cannot be used
 * - OutputOutcome:                What writing generated files did
 * - CreateOutcome:                What starting a project did
 * - DirectoryProjectFsOptions:    How to make an observer
 * - DirectoryProjectFileSystem:   The implementation
 *
 *     ProjectFileSystem:
 *     - read / readBytes / write / writeBytes / list / watch
 *
 *     Following the folder:
 *     - open():                   Record every file as it is now
 *     - follow():                 Start the observer, and catch up
 *     - observing:                Whether an observer is running
 *     - rescan():                 Look for changes now
 *     - stop():                   Stop following
 *
 *     Beyond the contract:
 *     - removeSampleSet():        Delete a sample set at the version last read
 *     - writeOutput():            Write generated files as `u8g2gl generate` does
 *     - createFiles():            Write a new project's files, all of them or none
 *     - readOnlyReason():         Why nothing may be written, if so
 *     - problem:                  Why the folder cannot be used, while it cannot
 *     - onProblemChange():        Subscribe to that; returns the unsubscribe
 */

import type { GeneratedFile } from '../generator/generate.js';
import {
  allAgreed,
  authorFilesRefusal,
  authorFilesReplaced,
  editedFiles,
  editedFilesRefusal,
  emptiedCandidates,
  planOutput,
  requireOutputPath,
  type EditedFile,
  type FileChange,
} from '../generator/write-plan.js';
import { compareCodeUnits } from '../order.js';
import { contentVersion } from './content-version.js';
import type { CreateObserver, DirectoryHandleLike, FileHandleLike, FileLike, FolderObserver, WritableLike } from './directory-handles.js';
import { isForeignPath, isIgnoredPath } from './ignored-paths.js';
import { newerSchemaMessage, newerSchemaOf } from './newer-schema.js';
import { PROJECT_FILE } from './project-folder.js';
import {
  GuardedProjectFileSystem,
  type BytesFile,
  type FileListing,
  type ProjectFsError,
  type ProjectFsResult,
  type WriteOptions,
  type WriteOutcome,
} from './project-file-system.js';
import { checkProjectPath, refusedPathMessage } from './project-path-rule.js';

/**
 * A sample set's path, one level deep: the only kind of file an author can
 * delete here, as `DiskProject.removeSampleSet()` has it for the design server.
 */
export const SAMPLE_SET_PATH = /^samples\/[^/]+\.json$/;

/**
 * Why the whole folder cannot be used:
 * - `permission` the browser no longer allows it, and can be asked again;
 * - `missing`    it is not where it was: moved, renamed, deleted or unplugged.
 */
export interface FolderProblem {
  readonly kind: 'permission' | 'missing';
  readonly message: string;
}

/** What {@link DirectoryProjectFileSystem.writeOutput} did. */
export type OutputOutcome =
  | { readonly ok: true; readonly changes: readonly FileChange[] }
  /**
   * Stopped, with why; `changes` are those made before it stopped, usually
   * none. `edited` when it stopped to ask: the generated files somebody has
   * edited, which it replaces only when told to.
   */
  | { readonly ok: false; readonly message: string; readonly changes: readonly FileChange[]; readonly edited?: readonly EditedFile[] };

/** What {@link DirectoryProjectFileSystem.createFiles} did. */
export type CreateOutcome =
  | { readonly ok: true }
  /** Nothing was written: these are there already, a file or a folder. */
  | { readonly ok: false; readonly present: readonly string[] }
  /** Stopped, with why. `left` is what could not be taken back, usually nothing. */
  | { readonly ok: false; readonly message: string; readonly left: readonly string[] };

/** Options for {@link DirectoryProjectFileSystem}. */
export interface DirectoryProjectFsOptions {
  /** Defaults to the browser's `FileSystemObserver`, where there is one. */
  readonly createObserver?: CreateObserver;
}

/** How long the observer must be quiet before a scan: long enough to fold one save's burst into one event. */
const SCAN_QUIET_MS = 50;

/** The longest a stream of changes (a build beside the project) can put a scan off. */
const SCAN_WAIT_LIMIT_MS = 1000;

/** How often a read is tried again when the file is replaced while it is being read. */
const READ_ATTEMPTS = 3;

/** The version of a file with nothing in it, as one just made is until its first write lands. */
const EMPTY_VERSION = contentVersion(new Uint8Array());

/** A file as last seen. */
interface Seen {
  readonly size: number;
  readonly lastModified: number;
  /** Its content's version; undefined until something reads it. */
  readonly version: string | undefined;
}

/** What a write made on its way, to be taken back if it fails. */
interface Made {
  readonly parent: DirectoryHandleLike;
  readonly name: string;
  readonly path: string;
  /** What was written into it; undefined for a folder, and for a file still empty. */
  readonly version?: string;
}

/** Thrown inside, and always caught: the folder itself is not there. */
class FolderMissing extends Error {}

/**
 * A `ProjectFileSystem` over a folder the browser gave.
 *
 * Call {@link open} before anything is read, so a change made while the
 * project loads is not missed, and {@link follow} once it has loaded.
 */
export class DirectoryProjectFileSystem extends GuardedProjectFileSystem {
  private readonly root: DirectoryHandleLike;
  private readonly createObserver: CreateObserver;
  /** Every project source file as last seen; the difference from it is what a scan reports. */
  private seen = new Map<string, Seen>();
  /** The last queued operation; each waits for the one before. */
  private last: Promise<unknown> = Promise.resolve();
  /** A scan that is queued and has not started, which a second request joins. */
  private waiting: Promise<void> | undefined;
  private observer: FolderObserver | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private timerSince = 0;
  private currentProblem: FolderProblem | undefined;
  private readonly problemListeners = new Set<(problem: FolderProblem | undefined) => void>();

  /**
   * @param root    The project's folder: the one holding `u8g2gl.xml`.
   * @param options How to make an observer; tests supply their own.
   */
  constructor(root: DirectoryHandleLike, options: DirectoryProjectFsOptions = {}) {
    super();
    this.root = root;
    this.createObserver = options.createObserver ?? browserObserver;
  }

  // ─── Following the folder ─────────────────────────────────────────────────

  /**
   * @brief Records every file as it is now, so later changes can be told.
   * @return Success, or `unavailable` when the folder cannot be read.
   */
  open(): Promise<ProjectFsResult<object>> {
    return this.oneAtATime(async () => {
      try {
        const files = await this.sourceFiles();
        this.seen = new Map([...files].map(([path, file]) => [path, { size: file.size, lastModified: file.lastModified, version: undefined }]));
        this.setProblem(undefined);
        return { ok: true };
      } catch (cause) {
        return this.failure('The project could not be read', cause);
      }
    });
  }

  /**
   * @brief Starts the observer, then reports what changed since {@link open}.
   * @return Whether an observer is running. If not, call {@link rescan} when
   *         the author comes back to the page.
   */
  async follow(): Promise<boolean> {
    const observer = this.createObserver((records) => {
      if (records.some((record) => record.type === 'errored')) this.dropObserver();
      if (records.some((record) => concernsSource(record))) this.scanSoon();
    });
    if (observer !== undefined) {
      try {
        await observer.observe(this.root, { recursive: true });
        this.observer = observer;
      } catch {
        observer.disconnect();
      }
    }
    await this.rescan();
    return this.observing;
  }

  /** @brief Whether an observer is running; it stops when the folder goes away. */
  get observing(): boolean {
    return this.observer !== undefined;
  }

  /**
   * @brief Looks for changes other programs made, and emits an event for each.
   *
   * Also how a folder that was lost is found to be back: a scan that finishes
   * clears {@link problem}.
   */
  rescan(): Promise<void> {
    if (this.waiting !== undefined) return this.waiting;
    const scan = this.oneAtATime(() => {
      this.waiting = undefined;
      return this.scan();
    });
    this.waiting = scan;
    return scan;
  }

  /** @brief Stops following. Reads and writes still work. */
  stop(): void {
    this.dropObserver();
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** @brief Why the folder cannot be used, while it cannot. */
  get problem(): FolderProblem | undefined {
    return this.currentProblem;
  }

  /** @brief Calls `listener` each time {@link problem} changes; returns the unsubscribe. */
  onProblemChange(listener: (problem: FolderProblem | undefined) => void): () => void {
    const entry = (problem: FolderProblem | undefined): void => listener(problem);
    this.problemListeners.add(entry);
    return () => {
      this.problemListeners.delete(entry);
    };
  }

  // ─── ProjectFileSystem ────────────────────────────────────────────────────

  protected async readBytesChecked(path: string): Promise<ProjectFsResult<BytesFile>> {
    try {
      const found = await this.contentOf(path);
      if (found === undefined) return notFound(path);
      // Fills in the version of a file seen but never read. Never more than
      // that: content that moved since must stay unseen, or the scan that
      // finds it would report nothing.
      const seen = this.seen.get(path);
      if (seen !== undefined && seen.version === undefined && sameStat(seen, found.file)) this.seen.set(path, { ...seen, version: found.version });
      return { ok: true, path, bytes: found.bytes, version: found.version };
    } catch (cause) {
      return this.failure(`'${path}' could not be read`, cause);
    }
  }

  protected writeChecked(path: string, bytes: Uint8Array, options: WriteOptions): Promise<ProjectFsResult<WriteOutcome>> {
    return this.oneAtATime(async () => {
      if (isIgnoredPath(path)) return notSource(path);
      return this.writeNow(path, bytes, options.expectedVersion);
    });
  }

  protected listUnsorted(): Promise<ProjectFsResult<FileListing>> {
    return this.oneAtATime(async () => {
      try {
        return { ok: true, files: [...(await this.sourceFiles()).keys()] };
      } catch (cause) {
        return this.failure('The project could not be listed', cause);
      }
    });
  }

  // ─── Beyond the contract ──────────────────────────────────────────────────

  /**
   * @brief Deletes a sample set if it is still at the expected version.
   *
   * @param path            `samples/<set>.json`; anything else is refused.
   * @param expectedVersion The version last read.
   */
  async removeSampleSet(path: string, expectedVersion: string): Promise<ProjectFsResult<{ readonly path: string }>> {
    const check = checkProjectPath(path);
    if (!check.ok) return { ok: false, code: 'invalid-path', message: refusedPathMessage(path, check.reason) };
    if (!SAMPLE_SET_PATH.test(path)) {
      return { ok: false, code: 'invalid-path', message: `'${path}' is not a sample set; only samples/<set>.json can be removed.` };
    }
    return this.oneAtATime(() => this.removeNow(path, expectedVersion));
  }

  /** @brief Why nothing in this project may be written: its schema is newer than ours. Undefined when it may. */
  async readOnlyReason(): Promise<string | undefined> {
    const project = await this.contentOf(PROJECT_FILE);
    const newer = project === undefined ? undefined : newerSchemaOf(new TextDecoder().decode(project.bytes));
    return newer === undefined ? undefined : newerSchemaMessage(newer);
  }

  /**
   * @brief Writes generated files into the output directory, by the write plan
   *        `u8g2gl generate` follows: a file already right is left alone, and
   *        only a stale file carrying the GENERATED marker is deleted.
   *
   * It is stricter than the command in one way: a file to be replaced that
   * does not carry the marker is somebody's own, so everything is refused
   * before anything is written. A generated file somebody has edited stops it
   * too, until `replace` names it as it is now. Each change is also conditional
   * on the file the plan saw, so one edited meanwhile stops the rest.
   *
   * @param outputDir The project's output directory, project-relative.
   * @param files     A generation result's files. Never call this for a
   *                  result with errors.
   * @param replace   The edited files the author agreed to lose, as the refusal
   *                  they were asked about gave them.
   * @throws Error if a file's path could leave the output directory: the
   *         generator never makes one, so that is a programmer error.
   */
  async writeOutput(outputDir: string, files: readonly GeneratedFile[], replace: readonly EditedFile[] = []): Promise<OutputOutcome> {
    for (const file of files) requireOutputPath(file.path);
    // The directory is the author's own words, in `<output dir>`.
    const check = checkProjectPath(outputDir);
    if (!check.ok) {
      const message = `The project's output directory cannot be reached from here: ${refusedPathMessage(outputDir, check.reason)} Nothing was written; u8g2gl generate may still write it.`;
      return { ok: false, message, changes: [] };
    }
    return this.oneAtATime(() => this.writeOutputNow(outputDir, files, replace));
  }

  /**
   * @brief Writes a new project's files, all of them or none.
   *
   * Every place is looked at before anything is written, and each write only
   * ever makes a file. If one fails, those before it are removed, unless
   * another program has changed them since, and so are the folders made for them.
   *
   * @param files Project-relative paths and their text.
   * @throws Error for a path that could leave the folder: the caller's own
   *         words, so that is a programmer error.
   */
  async createFiles(files: ReadonlyArray<{ readonly path: string; readonly text: string }>): Promise<CreateOutcome> {
    for (const { path } of files) {
      const check = checkProjectPath(path);
      if (!check.ok) throw new Error(refusedPathMessage(path, check.reason));
    }
    return this.oneAtATime(async () => {
      // --- Step 1: Nothing may be in the way ---
      const present = new Set<string>();
      try {
        for (const { path } of files) {
          const taken = await this.occupied(path);
          if (taken !== undefined) present.add(taken);
        }
      } catch (cause) {
        return { ok: false, message: this.failure('The folder could not be read, so nothing was written', cause).message, left: [] };
      }
      if (present.size > 0) return { ok: false, present: [...present] };

      // --- Step 2: Make each; at the first failure, undo them all ---
      const made: Made[] = [];
      const encoder = new TextEncoder();
      for (const { path, text } of files) {
        const result = await this.writeNow(path, encoder.encode(text), null, made);
        if (!result.ok) {
          const left = await this.takeBack(made);
          for (const { path: gone, version } of made) {
            if (version === undefined || left.includes(gone)) continue;
            this.seen.delete(gone);
            if (!isIgnoredPath(gone)) this.emit({ kind: 'removed', path: gone });
          }
          return { ok: false, message: result.message, left };
        }
      }
      return { ok: true };
    });
  }

  // occupied
  // What stops a file being made at `path`: the file or folder that has its
  // name, or a file where one of its folders would be. Undefined for nothing.
  private async occupied(path: string): Promise<string | undefined> {
    const segments = path.split('/');
    const name = segments.pop() ?? '';
    let directory = this.root;
    let at = '';
    try {
      for (const segment of segments) {
        at = at === '' ? segment : `${at}/${segment}`;
        directory = await directory.getDirectoryHandle(segment);
      }
      at = path;
      await directory.getFileHandle(name);
    } catch (cause) {
      if (nameOf(cause) === 'TypeMismatchError') return at;
      if (nameOf(cause) !== 'NotFoundError') throw cause;
      await this.requireRoot();
      return undefined;
    }
    return path;
  }

  // writeOutputNow
  // writeOutput(), with its turn taken.
  private async writeOutputNow(outputDir: string, files: readonly GeneratedFile[], replace: readonly EditedFile[]): Promise<OutputOutcome> {
    const done: FileChange[] = [];
    const stop = (message: string): OutputOutcome => ({ ok: false, message, changes: done });
    if (isForeignPath(`${outputDir}/`)) return stop(`The project's output directory is '${outputDir}', which belongs to another tool. Nothing was written.`);

    // --- Step 1: The directory as it is, and what writing would do to it ---
    const current = new Map<string, { readonly text: string; readonly version: string }>();
    try {
      // A byte-order mark kept, as Node's reading keeps it for the same plan.
      const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
      const directory = await this.directoryAt(outputDir);
      if (directory !== undefined) {
        for (const [path] of await walk(directory, outputDir, () => true)) {
          const found = await this.contentOf(path);
          if (found !== undefined) current.set(path.slice(outputDir.length + 1), { text: decoder.decode(found.bytes), version: found.version });
        }
      }
    } catch (cause) {
      return stop(this.failure(`${outputDir}/ could not be read, so nothing was written`, cause).message);
    }
    const textOf = (path: string): string | undefined => current.get(path)?.text;
    const changes = planOutput(files, { files: () => [...current.keys()].sort(compareCodeUnits), textOf });

    // --- Step 2: Nothing of the author's own may be in the way, nor an edit they have not agreed to lose ---
    const own = authorFilesReplaced(changes, textOf);
    if (own.length > 0) return stop(authorFilesRefusal(outputDir, own));
    const edited = editedFiles(changes, files, textOf);
    if (!allAgreed(edited, replace)) return { ok: false, message: editedFilesRefusal(outputDir, edited), changes: done, edited };

    // --- Step 3: Apply, each change held to the file the plan saw ---
    const contents = new Map(files.map((file) => [file.path, file.content]));
    const encoder = new TextEncoder();
    for (const change of changes) {
      if (change.action !== 'unchanged') {
        const path = `${outputDir}/${change.path}`;
        const version = current.get(change.path)?.version ?? null;
        const result =
          change.action === 'deleted'
            ? await this.removeNow(path, version ?? '')
            : await this.writeNow(path, encoder.encode(contents.get(change.path) ?? ''), version);
        if (!result.ok) return stop(result.message);
      }
      done.push(change);
    }

    // --- Step 4: The directories those deletions emptied ---
    for (const directory of emptiedCandidates(changes)) await this.removeIfEmpty(`${outputDir}/${directory}`);
    return { ok: true, changes };
  }

  // writeNow
  // One conditional write, with its turn taken. Nothing is touched until the
  // version is checked, and the old file is whole until the very last step.
  //   path     — checked, and allowed
  //   bytes    — the new content
  //   expected — as WriteOptions.expectedVersion
  //   kept     — given what a write that succeeds made, for a caller that may
  //              still have to take it back
  private async writeNow(path: string, bytes: Uint8Array, expected: string | null | undefined, kept?: Made[]): Promise<ProjectFsResult<WriteOutcome>> {
    const made: Made[] = [];
    let created = false;
    try {
      // --- Step 1: May it be written, and is it the file the caller read? ---
      const readOnly = await this.readOnlyReason();
      if (readOnly !== undefined) return { ok: false, code: 'unavailable', message: readOnly };
      const before = (await this.contentOf(path))?.version ?? null;
      if (expected !== undefined && expected !== before) return conflict(path, before);

      // --- Step 2: The new content, beside the file and not yet in its place ---
      const segments = path.split('/');
      const name = segments.pop() ?? '';
      const directory = await this.makeDirectories(segments, made);
      created = before === null;
      // Making a file leaves an empty one at once. `made` takes it back on failure.
      const handle = await directory.getFileHandle(name, { create: created });
      if (created) made.push({ parent: directory, name, path });
      const writable = await handle.createWritable({ keepExistingData: false, mode: 'exclusive' });
      try {
        await writable.write(new Uint8Array(bytes));

        // --- Step 3: Checked again, then put in its place ---
        if (expected !== undefined) {
          const now = (await this.contentOf(path))?.version ?? null;
          if (now !== (created ? EMPTY_VERSION : before)) {
            await abandon(writable);
            await this.takeBack(made);
            return conflict(path, now);
          }
        }
        await writable.close();
      } catch (cause) {
        await abandon(writable);
        throw cause;
      }
      await this.wrote(path, handle, bytes);
    } catch (cause) {
      await this.takeBack(made);
      return this.failure(`'${path}' could not be written`, cause);
    }

    // --- Step 4: Tell the watchers, once: the next scan finds what `seen` says ---
    kept?.push(...made.map((entry) => (entry.path === path ? { ...entry, version: contentVersion(bytes) } : entry)));
    this.setProblem(undefined);
    if (!isIgnoredPath(path)) this.emit({ kind: created ? 'added' : 'changed', path });
    return { ok: true, path, version: contentVersion(bytes), created };
  }

  // wrote
  // Records a file just written, so the scan its notification causes finds
  // nothing new. The write has landed, so failing to look at it is not a failure.
  private async wrote(path: string, handle: FileHandleLike, bytes: Uint8Array): Promise<void> {
    if (isIgnoredPath(path)) return;
    let lastModified = Number.NaN;
    try {
      const file = await handle.getFile();
      // Another size is another program's write already: NaN equals nothing,
      // so the next scan reads the file and reports it.
      if (file.size === bytes.length) lastModified = file.lastModified;
    } catch {
      // As above: the next scan will look.
    }
    this.seen.set(path, { size: bytes.length, lastModified, version: contentVersion(bytes) });
  }

  // removeNow
  // One conditional deletion, with its turn taken. The callers decide what
  // may be deleted.
  private async removeNow(path: string, expected: string): Promise<ProjectFsResult<{ readonly path: string }>> {
    try {
      const readOnly = await this.readOnlyReason();
      if (readOnly !== undefined) return { ok: false, code: 'unavailable', message: readOnly };
      const slash = path.lastIndexOf('/');
      const parent = await this.directoryAt(path.slice(0, slash));
      const current = await this.contentOf(path);
      if (parent === undefined || current === undefined) return notFound(path);
      if (current.version !== expected) {
        return { ok: false, code: 'conflict', message: `'${path}' changed since it was read; it was not removed.`, currentVersion: current.version };
      }
      await parent.removeEntry(path.slice(slash + 1));
    } catch (cause) {
      return this.failure(`'${path}' could not be removed`, cause);
    }
    this.seen.delete(path);
    if (!isIgnoredPath(path)) this.emit({ kind: 'removed', path });
    return { ok: true, path };
  }

  // removeIfEmpty
  // Removes a directory with nothing in it. The browser refuses one that is
  // not empty, which makes the check and the removal one step.
  private async removeIfEmpty(path: string): Promise<void> {
    try {
      const slash = path.lastIndexOf('/');
      await (await this.directoryAt(path.slice(0, slash)))?.removeEntry(path.slice(slash + 1));
    } catch {
      // Not empty, or not ours to remove: it stays, and nothing depends on it.
    }
  }

  // makeDirectories
  // The folder at `segments`, making what is missing and noting each in `made`.
  private async makeDirectories(segments: readonly string[], made: Made[]): Promise<DirectoryHandleLike> {
    let directory = this.root;
    for (const [index, name] of segments.entries()) {
      let next: DirectoryHandleLike;
      try {
        next = await directory.getDirectoryHandle(name);
      } catch (cause) {
        if (nameOf(cause) !== 'NotFoundError') throw cause;
        next = await directory.getDirectoryHandle(name, { create: true });
        made.push({ parent: directory, name, path: segments.slice(0, index + 1).join('/') });
      }
      directory = next;
    }
    return directory;
  }

  // takeBack
  // Undoes what a failed write made: each file, if it is still empty or as it
  // was written, and each folder, if still empty. Anything another program put
  // there stays. Returns the paths that are still there.
  private async takeBack(made: readonly Made[]): Promise<string[]> {
    const left: string[] = [];
    for (const { parent, name, path, version } of [...made].reverse()) {
      try {
        const found = await parent.getFileHandle(name).then(contentsOf, (cause: unknown) => {
          if (nameOf(cause) === 'TypeMismatchError') return undefined;
          throw cause;
        });
        // A folder: removeEntry refuses one with anything in it.
        if (found === undefined || found.bytes.length === 0 || contentVersion(found.bytes) === version) await parent.removeEntry(name);
        else left.unshift(path);
      } catch (cause) {
        // Left as it is, unless it has gone already.
        if (!isAbsent(cause)) left.unshift(path);
      }
    }
    return left;
  }

  // contentOf
  // A file's content and version, or undefined when it is certainly not
  // there. Anything else that stops it being read is thrown: taking it for
  // "not there" is how a file would be overwritten unseen.
  private async contentOf(path: string): Promise<{ readonly bytes: Uint8Array; readonly version: string; readonly file: FileLike } | undefined> {
    const slash = path.lastIndexOf('/');
    const directory = await this.directoryAt(path.slice(0, Math.max(slash, 0)));
    if (directory === undefined) return undefined;
    try {
      const { bytes, file } = await contentsOf(await directory.getFileHandle(path.slice(slash + 1)));
      return { bytes, version: contentVersion(bytes), file };
    } catch (cause) {
      if (!isAbsent(cause)) throw cause;
      await this.requireRoot();
      return undefined;
    }
  }

  // directoryAt
  // A folder of the project, `''` for its root; undefined when it is not there.
  private async directoryAt(path: string): Promise<DirectoryHandleLike | undefined> {
    let directory = this.root;
    try {
      for (const name of path === '' ? [] : path.split('/')) directory = await directory.getDirectoryHandle(name);
    } catch (cause) {
      if (!isAbsent(cause)) throw cause;
      await this.requireRoot();
      return undefined;
    }
    return directory;
  }

  // requireRoot
  // Throws unless the folder itself is still there. The browser reports a file
  // missing in the same words whether it or the whole folder went.
  private async requireRoot(): Promise<void> {
    try {
      for await (const entry of this.root.entries()) {
        void entry;
        break;
      }
    } catch (cause) {
      throw nameOf(cause) === 'NotFoundError' ? new FolderMissing() : cause;
    }
  }

  // sourceFiles
  // Every project source file, as the design server lists the same folder.
  private async sourceFiles(): Promise<Map<string, FileLike>> {
    try {
      return await walk(this.root, '', (path) => !isIgnoredPath(path));
    } catch (cause) {
      throw nameOf(cause) === 'NotFoundError' ? new FolderMissing() : cause;
    }
  }

  // scan
  // Compares every file with what was last seen, and reports the difference.
  // Everything is read before anything is reported, so a scan that fails
  // part-way changes nothing.
  private async scan(): Promise<void> {
    const next = new Map<string, Seen>();
    const changed: string[] = [];
    let removed: string[] = [];
    try {
      for (const [path, file] of await this.sourceFiles()) {
        const before = this.seen.get(path);
        if (before !== undefined && sameStat(before, file)) {
          next.set(path, before);
          continue;
        }
        const found = await this.contentOf(path);
        // Gone since it was listed: the same as not being there.
        if (found === undefined) continue;
        next.set(path, { size: found.file.size, lastModified: found.file.lastModified, version: found.version });
        if (before !== undefined && before.version !== found.version) changed.push(path);
      }
      removed = [...this.seen.keys()].filter((path) => !next.has(path));
      // A folder that went while it was being walked can look merely empty.
      if (removed.length > 0) await this.requireRoot();
    } catch (cause) {
      this.failure('The project could not be read', cause);
      return;
    }
    const added = [...next.keys()].filter((path) => !this.seen.has(path));
    this.seen = next;
    this.setProblem(undefined);
    for (const path of removed) this.emit({ kind: 'removed', path });
    for (const path of added) this.emit({ kind: 'added', path });
    for (const path of changed) this.emit({ kind: 'changed', path });
  }

  // scanSoon
  // Scans once the observer has been quiet for a moment, or has not been for
  // too long.
  private scanSoon(): void {
    const now = Date.now();
    if (this.timer === undefined) this.timerSince = now;
    clearTimeout(this.timer);
    const wait = Math.max(0, Math.min(SCAN_QUIET_MS, this.timerSince + SCAN_WAIT_LIMIT_MS - now));
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.rescan();
    }, wait);
  }

  // dropObserver
  // Disconnects the observer, if there is one.
  private dropObserver(): void {
    this.observer?.disconnect();
    this.observer = undefined;
  }

  // oneAtATime
  // Runs an operation after every one asked for before it, whatever became of them.
  private oneAtATime<T>(operation: () => Promise<T>): Promise<T> {
    const turn = this.last.then(operation, operation);
    this.last = turn.catch(() => undefined);
    return turn;
  }

  // failure
  // What stopped an operation, as an error the author can act on. A problem
  // with the whole folder is also kept, for the page to show until it is over.
  //   what  — the operation, e.g. "'x.xml' could not be written"
  //   cause — what was thrown
  private failure(what: string, cause: unknown): ProjectFsError {
    if (cause instanceof FolderMissing) {
      const message = `The folder '${this.root.name}' is not there any more: it was moved, renamed or deleted, or its drive was disconnected. Put it back, or open it from where it is now.`;
      this.setProblem({ kind: 'missing', message });
      return { ok: false, code: 'unavailable', message: `${what}. ${message}` };
    }
    const name = nameOf(cause);
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      // The browser uses one name for "ask again" and for a file the
      // computer itself protects; only the first is about the folder.
      void this.checkPermission();
      return {
        ok: false,
        code: 'unavailable',
        message: `${what}: the browser or your computer did not allow it. Allow the designer to edit the folder '${this.root.name}' again, and check that the file is not read-only.`,
      };
    }
    const why =
      name === 'QuotaExceededError'
        ? 'there is not enough space on the disk'
        : name === 'NoModificationAllowedError'
          ? 'another tab or program is using it. Try again in a moment'
          : name === 'TypeMismatchError'
            ? 'a folder has the name of a file, or a file the name of a folder'
            : cause instanceof Error
              ? cause.message.replace(/\.$/, '')
              : String(cause);
    return { ok: false, code: 'unavailable', message: `${what}: ${why}.` };
  }

  // checkPermission
  // Records that the browser no longer allows the folder, if that is so.
  private async checkPermission(): Promise<void> {
    let state: PermissionState = 'granted';
    try {
      state = (await this.root.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
    } catch {
      // No answer is no evidence.
    }
    if (state === 'granted') return;
    this.setProblem({ kind: 'permission', message: `The browser no longer lets the designer use the folder '${this.root.name}'. Your unsaved edits are still here.` });
  }

  // setProblem
  // Records the folder's state and, if it changed, tells every listener.
  private setProblem(next: FolderProblem | undefined): void {
    if (next?.message === this.currentProblem?.message) return;
    this.currentProblem = next;
    for (const listener of [...this.problemListeners]) listener(next);
  }
}

// ─── Helpers ────────────────────────────────────────────────────────────────

// browserObserver
// The browser's own observer, where it has one.
function browserObserver(onRecords: Parameters<CreateObserver>[0]): FolderObserver | undefined {
  const Observer = (globalThis as { FileSystemObserver?: new (callback: typeof onRecords) => FolderObserver }).FileSystemObserver;
  return Observer === undefined ? undefined : new Observer(onRecords);
}

// concernsSource
// Whether a change could be to project source. One with no path, or that
// says some were missed, could be to anything.
function concernsSource(record: { readonly type: string; readonly relativePathComponents: readonly string[] }): boolean {
  const path = record.relativePathComponents.join('/');
  // A move is reported at its new place only, so it may have left source.
  return path === '' || !['appeared', 'disappeared', 'modified'].includes(record.type) || !isIgnoredPath(path);
}

// walk
// Every regular file under a folder, by path. A folder or file that goes
// while it is being walked is left out; any other failure is thrown, and so
// is the top folder's own going.
//   directory — where to start
//   prefix    — its path, '' for the project's root
//   wanted    — whether to take a path, and to go into it if it is a folder
async function walk(directory: DirectoryHandleLike, prefix: string, wanted: (path: string) => boolean): Promise<Map<string, FileLike>> {
  const files = new Map<string, FileLike>();
  for await (const [name, entry] of directory.entries()) {
    const path = prefix === '' ? name : `${prefix}/${name}`;
    if (!wanted(path) || !checkProjectPath(path).ok) continue;
    try {
      if (entry.kind === 'file') files.set(path, await entry.getFile());
      else for (const [inner, file] of await walk(entry, path, wanted)) files.set(inner, file);
    } catch (cause) {
      if (!isAbsent(cause)) throw cause;
    }
  }
  return files;
}

// contentsOf
// A file's bytes. A file replaced between asking for it and reading it is
// refused by the browser (NotReadableError), so it is asked for again.
async function contentsOf(handle: FileHandleLike): Promise<{ readonly bytes: Uint8Array; readonly file: FileLike }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const file = await handle.getFile();
      return { bytes: new Uint8Array(await file.arrayBuffer()), file };
    } catch (cause) {
      if (nameOf(cause) !== 'NotReadableError' || attempt === READ_ATTEMPTS) throw cause;
    }
  }
}

// abandon
// Gives up a write: the real file was never touched. A stream that has
// already failed refuses this too, and has nothing left to give up.
async function abandon(writable: WritableLike): Promise<void> {
  try {
    await writable.abort();
  } catch {
    // See above.
  }
}

// sameStat
// Whether a file's size and time are what was last seen.
function sameStat(seen: Seen, file: FileLike): boolean {
  return seen.size === file.size && seen.lastModified === file.lastModified;
}

// nameOf
// A DOMException's name, which is what tells the browser's failures apart.
function nameOf(cause: unknown): string {
  return cause instanceof Error ? cause.name : '';
}

// isAbsent
// Whether a failure means nothing of that kind has that name.
function isAbsent(cause: unknown): boolean {
  return nameOf(cause) === 'NotFoundError' || nameOf(cause) === 'TypeMismatchError';
}

// notFound, notSource, conflict
// The errors every implementation words the same way.
function notFound(path: string): ProjectFsError {
  return { ok: false, code: 'not-found', message: `'${path}' does not exist.` };
}
function notSource(path: string): ProjectFsError {
  return { ok: false, code: 'outside-project', message: `'${path}' is not project source; generated/, generated_editor/, .git/, node_modules/ and the lock file are not written by the editor.` };
}
function conflict(path: string, currentVersion: string | null): ProjectFsError {
  return { ok: false, code: 'conflict', message: `'${path}' changed since it was read; it was not written.`, currentVersion };
}
