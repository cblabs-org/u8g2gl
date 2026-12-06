/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/member-guard.ts
 * Purpose: The guard on renaming or deleting an element a layout + C++
 *          widget's class reaches by name (ui_spec §7.2). Each named element of
 *          such a widget's `<view>` is a member of its generated base class,
 *          and the class's own C++ uses it by that name; a rename or delete the
 *          designer makes would leave that C++ naming a member that no longer
 *          exists, which only the next build would say. So before the designer
 *          writes such an edit, the guard searches the widget's own sources
 *          for each affected name and, when it is used, lists each use and
 *          waits for the author to confirm.
 * Description: The guard never edits the C++: the author fixes it, knowing
 *              exactly where. With no use found the edit is written at once,
 *              and an edit that touches no member (any file that is not such a
 *              widget's manifest, or names that are not members) is answered
 *              synchronously, so ordinary edits are not delayed by a read.
 *              The search is for the name as a whole word in every `.hpp`,
 *              `.h`, `.cpp` and `.cc` beside the manifest, comments included:
 *              a stale comment is worth seeing too, and a false hit costs one
 *              click. An edit typed in the XML editor is the author's own and
 *              never comes here.
 *
 *              One question is open at a time; a second check answers the first
 *              no, because the edit it was for was made against a selection
 *              that has since moved on.
 *
 * Exports:
 * - MemberUse:       One line of the widget's C++ that names a member
 * - MemberAction:    Which edit is asking
 * - MemberQuestion:  What the dialog shows, and how it answers
 * - memberUses():    Each line naming one of the members, in file order
 * - isWidgetSource(): Whether a path is one of a widget's own C++ sources
 * - MemberGuardDeps: What the guard reads
 * - MemberGuard:     The guard
 *
 *     - question:  The open question, for the dialog
 *     - check():   Whether an edit may be written, asking first when a member is used
 */

import { isHybrid, viewMembers, type ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { Observable } from '../state/observable';

/** One line of a widget's C++ that names a member. */
export interface MemberUse {
  /** The source file, project-relative. */
  readonly path: string;
  /** The 1-based line. */
  readonly line: number;
  /** The line's text, trimmed. */
  readonly text: string;
  /** The member named. */
  readonly member: string;
}

/** Which edit is asking. */
export type MemberAction = 'rename' | 'delete';

/** What the dialog shows, and how it answers. */
export interface MemberQuestion {
  /** The edit asking. */
  readonly action: MemberAction;
  /** The widget whose class uses the members. */
  readonly widget: string;
  /** Each use, in file order. */
  readonly uses: readonly MemberUse[];
  /** Answers it: true writes the edit, false drops it. */
  readonly answer: (confirmed: boolean) => void;
}

/** A widget's own C++ sources: what its class is written in. */
const SOURCE_EXTENSIONS = ['.hpp', '.h', '.cpp', '.cc'];

/**
 * @brief Each line of `sources` that names one of `members` as a whole word.
 *
 * @param members The member names.
 * @param sources Each source's text, by path; searched in the map's order.
 * @return The uses, by file then line; a line naming two members is listed for each.
 */
export function memberUses(members: readonly string[], sources: ReadonlyMap<string, string>): MemberUse[] {
  const uses: MemberUse[] = [];
  const patterns = members.map((member) => ({ member, pattern: new RegExp(`(?<![A-Za-z0-9_])${escaped(member)}(?![A-Za-z0-9_])`) }));
  for (const [path, text] of sources) {
    text.split(/\r\n|\r|\n/).forEach((line, index) => {
      for (const { member, pattern } of patterns) {
        if (pattern.test(line)) uses.push({ path, line: index + 1, text: line.trim(), member });
      }
    });
  }
  return uses;
}

/**
 * @brief Whether `path` is one of the C++ sources beside a widget manifest.
 *
 * @param manifest The manifest's path.
 * @param path     A project file.
 */
export function isWidgetSource(manifest: string, path: string): boolean {
  const folder = manifest.slice(0, manifest.lastIndexOf('/') + 1);
  return path.startsWith(folder) && !path.slice(folder.length).includes('/') && SOURCE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

/** What the guard reads, all owned elsewhere. */
export interface MemberGuardDeps {
  /** The registry as of the last run; undefined before it. */
  readonly manifests: () => ManifestRegistry | undefined;
  /** Every project file. */
  readonly files: () => readonly string[];
  /** A file's text; undefined when it cannot be read. */
  readonly read: (path: string) => Promise<string | undefined>;
}

/** The guard on renaming or deleting a layout + C++ widget's members. */
export class MemberGuard {
  /** The open question; undefined when none is. */
  readonly question = new Observable<MemberQuestion | undefined>(undefined);

  private readonly deps: MemberGuardDeps;

  /** @param deps What the guard reads. */
  constructor(deps: MemberGuardDeps) {
    this.deps = deps;
  }

  /**
   * @brief Whether an edit to `file` that renames or removes `names` may be
   *        written.
   *
   * @param file   The edited file.
   * @param names  Every name the edit renames or removes.
   * @param action Which edit it is, for the dialog.
   * @return Undefined when no member is affected: write at once. Otherwise a
   *         promise of the answer — true at once when the C++ uses none of
   *         them, else when the author confirms.
   */
  check(file: string, names: readonly string[], action: MemberAction): Promise<boolean> | undefined {
    // --- Step 1: The widget this file declares, if it is a layout + C++ one ---
    const manifests = this.deps.manifests();
    const tag = manifests?.tags.find((t) => {
      const manifest = manifests.get(t);
      return manifest?.origin === 'project' && manifest.loc?.file === file;
    });
    const declared = tag === undefined ? undefined : manifests?.get(tag)?.declared;
    if (manifests === undefined || tag === undefined || declared === undefined || !isHybrid(declared)) return undefined;

    // --- Step 2: The names that are its members ---
    const members = new Set(viewMembers(declared, manifests).map((member) => member.name));
    const affected = [...new Set(names)].filter((name) => members.has(name));
    if (affected.length === 0) return undefined;

    // --- Step 3: Search its sources, and ask only when a member is used ---
    return this.search(file, affected).then((uses) => (uses.length === 0 ? true : this.ask({ action, widget: tag, uses })));
  }

  // search
  // Every use of `members` in the sources beside `file`.
  //   file    — the widget's manifest
  //   members — the affected member names
  private async search(file: string, members: readonly string[]): Promise<MemberUse[]> {
    const paths = this.deps.files().filter((path) => isWidgetSource(file, path));
    const texts = await Promise.all(paths.map((path) => this.deps.read(path)));
    const sources = new Map<string, string>();
    paths.forEach((path, index) => {
      const text = texts[index];
      if (text !== undefined) sources.set(path, text);
    });
    return memberUses(members, sources);
  }

  // ask
  // Opens the question, answering any still open no, and resolves with the
  // author's answer.
  //   asked — the question without its answer
  private ask(asked: Omit<MemberQuestion, 'answer'>): Promise<boolean> {
    this.question.get()?.answer(false);
    return new Promise((resolve) => {
      const question: MemberQuestion = {
        ...asked,
        answer: (confirmed) => {
          if (this.question.get() === question) this.question.set(undefined);
          resolve(confirmed);
        },
      };
      this.question.set(question);
    });
  }
}

// escaped
// A name as a literal in a regular expression.
function escaped(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
