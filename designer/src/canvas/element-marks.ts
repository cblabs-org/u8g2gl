/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/element-marks.ts
 * Purpose: Marks an author puts on elements for their own use in the designer
 *          (ui_spec §6): hidden with the eye, or locked with the padlock. A mark
 *          is a view setting. It never touches the XML, the buffer, undo, the
 *          dirty marker, generated code or a test run, which is why it lives
 *          outside the document, beside the selection, rather than in it.
 * Description: Per project file, a set of element names, kept outside React as
 *              the selection is, and remembered per browser and project in
 *              `localStorage`; storage that is missing or throws means not
 *              remembered, and everything still works. Names no longer in a file
 *              are dropped after a pipeline run (`prune`), so a renamed element
 *              loses its mark.
 *
 *              A mark covers what is inside the element too
 *              (`effectiveMarks()`), though only the element itself is marked.
 *
 * Exports:
 * - effectiveMarks():  The names marked, with everything nested under them
 * - ElementMarks:      One kind of mark, per file
 *
 *     State:
 *     - marked:           Every file's marked names, observable
 *     - namesIn():        One file's
 *
 *     Changing (never an edit):
 *     - load():           Read this project's remembered marks
 *     - mark():           Mark or unmark elements
 *     - unmarkAll():      Unmark every element of a file
 *     - prune():          Drop names a file no longer has
 */

import { descendantNames, findNode, type ElementNode } from '../documents/element-tree';
import { Observable } from '../state/observable';
import { browserStorage, type SettingStorage } from '../state/setting-storage';

/** Every file's marked names; a file with none is absent. */
type MarksByFile = ReadonlyMap<string, ReadonlySet<string>>;

/** No names: shared, so an empty answer is one object. */
const NONE: ReadonlySet<string> = new Set();

/**
 * @brief The names a mark covers: the marked names that are in the tree, and
 *        every name nested under one of them.
 *
 * @param tree   The screen's element tree.
 * @param marked The names the author marked in that screen.
 */
export function effectiveMarks(tree: readonly ElementNode[], marked: ReadonlySet<string>): Set<string> {
  const present = [...marked].filter((name) => findNode(tree, name) !== undefined);
  return new Set([...present, ...descendantNames(tree, new Set(present))]);
}

/** One kind of mark on elements, per file. Changing it is never an edit. */
export class ElementMarks {
  /** Every file's marked names, by project path. */
  readonly marked = new Observable<MarksByFile>(new Map());

  private readonly prefix: string;
  private key: string | undefined;
  private storage: SettingStorage = null;

  /** @param prefix Where this browser remembers the marks; the project's name follows. */
  constructor(prefix: string) {
    this.prefix = prefix;
  }

  /**
   * @brief Reads this project's remembered sets, replacing any held.
   *
   * @param project The project's name, which keeps two projects served from
   *                one origin apart.
   * @param storage Where the sets are kept; the browser's by default.
   */
  load(project: string, storage: SettingStorage = browserStorage()): void {
    this.key = `${this.prefix}${project}`;
    this.storage = storage;
    this.marked.set(this.read());
  }

  /** @brief The names marked in one file; empty when none are. */
  namesIn(file: string): ReadonlySet<string> {
    return this.marked.get().get(file) ?? NONE;
  }

  /** @brief Marks or unmarks elements of a file, and remembers it. */
  mark(file: string, names: readonly string[], on: boolean): void {
    const next = new Set(this.namesIn(file));
    for (const name of names) {
      if (on) next.add(name);
      else next.delete(name);
    }
    if (next.size !== this.namesIn(file).size) this.replace(file, next);
  }

  /** @brief Unmarks every element of a file. */
  unmarkAll(file: string): void {
    if (this.namesIn(file).size > 0) this.replace(file, new Set());
  }

  /**
   * @brief Drops the names a file's tree no longer has. A file without a tree
   *        (one that has never parsed) is left alone, so a name is never lost
   *        to text that is merely half-typed.
   *
   * @param trees Each screen's element tree, by project path.
   */
  prune(trees: ReadonlyMap<string, readonly ElementNode[]>): void {
    for (const [file, names] of this.marked.get()) {
      const tree = trees.get(file);
      if (tree === undefined) continue;
      const kept = new Set([...names].filter((name) => findNode(tree, name) !== undefined));
      if (kept.size !== names.size) this.replace(file, kept);
    }
  }

  // replace
  // One file's names replaced, published and remembered.
  private replace(file: string, names: ReadonlySet<string>): void {
    const next = new Map(this.marked.get());
    if (names.size === 0) next.delete(file);
    else next.set(file, names);
    this.marked.set(next);
    this.write();
  }

  // read
  // The remembered sets; none when storage is missing, throws, or holds
  // something that is not an object of string arrays.
  private read(): Map<string, ReadonlySet<string>> {
    try {
      const raw = this.key === undefined ? null : this.storage?.getItem(this.key);
      const parsed: unknown = raw === null || raw === undefined ? {} : JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return new Map();
      const sets = new Map<string, ReadonlySet<string>>();
      for (const [file, names] of Object.entries(parsed)) {
        if (!Array.isArray(names)) continue;
        const strings = names.filter((name): name is string => typeof name === 'string');
        if (strings.length > 0) sets.set(file, new Set(strings));
      }
      return sets;
    } catch {
      return new Map();
    }
  }

  // write
  // Remembers every set, when storage allows; a failure keeps nothing and is
  // not an error.
  private write(): void {
    if (this.key === undefined) return;
    try {
      const plain = Object.fromEntries([...this.marked.get()].map(([file, names]) => [file, [...names]]));
      this.storage?.setItem(this.key, JSON.stringify(plain));
    } catch {
      // Not kept: see read.
    }
  }
}
