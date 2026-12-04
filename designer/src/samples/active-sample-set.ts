/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/samples/active-sample-set.ts
 * Purpose: Which sample set the canvas shows: a view setting chosen per
 *          screen, remembered per browser by project and screen, and never
 *          written to the project (ui_spec §11.4), like every other view
 *          choice in the designer. A project's sets usually belong to some screens
 *          and not others, so one project-wide choice left most screens on a
 *          set that fills nothing; each screen keeps its own choice instead,
 *          and opens on one of its own sets until the author picks another.
 * Description: The choice is kept by screen file: a screen whose set was
 *              never chosen shows its first own set (the catalogue's order,
 *              `SampleSets.ordered()`), and one with no own sets shows no set.
 *              Choosing *no sample set* is a choice and is kept. A chosen set
 *              whose file has gone shows the screen's first own set, as if
 *              never chosen.
 *
 *              The choices are remembered in the browser's storage under
 *              `u8g2gl.samples:<project>`, as one JSON object from screen file
 *              to set name (`""` for *no sample set*). A value in any other
 *              shape (the single name kept before choices were per screen) is
 *              ignored. Storage that is unavailable leaves the choices for the
 *              life of the page.
 *
 *              `name` is the current screen's set, which the canvas toolbar,
 *              the Sample data view and the keyboard cycle read and change;
 *              `nameFor()` answers for any screen, which the edit loop asks
 *              for the screen it draws. The catalogue is installed by the
 *              sets (`SampleSets`), which call `refresh()` when the sets or
 *              their fit change, so `name` follows.
 *
 * Exports:
 * - ACTIVE_SAMPLE_SET_KEY: The storage key's prefix
 * - SetCatalogue:     What the choice needs to know about the sets
 * - ActiveSampleSet:  The chosen set, per screen
 *
 *     - name:         The current screen's set, if any
 *     - load():       Read the remembered choices for a project
 *     - screen:       The current screen's file
 *     - nameFor():    A screen's set, chosen or by default
 *     - showScreen(): Make a screen current
 *     - choose():     Choose a set, or none, for the current screen
 *     - renamed():    Follow a renamed set in every choice
 *     - removed():    Forget a deleted set in every choice
 *                     (each change to a choice is remembered at once)
 *     - useCatalogue(): Install the sets the choice reads
 *     - refresh():    Recompute `name` after the sets changed
 */

import { Observable } from '../state/observable';
import { browserStorage, type SettingStorage } from '../state/setting-storage';

/** Where this browser keeps the choices; the project's name follows. */
export const ACTIVE_SAMPLE_SET_KEY = 'u8g2gl.samples:';

/** What the choice needs to know about the project's sets. */
export interface SetCatalogue {
  /** Whether a set of this name exists. */
  has(name: string): boolean;
  /** A screen file's own sets, in the order the switcher lists them. */
  own(screenFile: string | undefined): readonly string[];
}

// keyOf
// The key a choice is kept under: the screen file, or '' for none.
function keyOf(screenFile: string | undefined): string {
  return screenFile ?? '';
}

/** The sample set the designer shows, chosen per screen and remembered per browser. */
export class ActiveSampleSet {
  /** The current screen's set; undefined for none, which draws the initial values. */
  readonly name = new Observable<string | undefined>(undefined);
  /** The current screen's file: the one the canvas draws. */
  readonly screen = new Observable<string | undefined>(undefined);

  // Each screen's choice: a set's name, or null for a chosen *no sample set*.
  private readonly choices = new Map<string, string | null>();
  private catalogue: SetCatalogue = { has: () => false, own: () => [] };
  private readonly storage: SettingStorage;
  private key: string | undefined;

  /** @param storage Where the choices are kept; the browser's by default. */
  constructor(storage: SettingStorage = browserStorage()) {
    this.storage = storage;
  }

  /** @brief Reads the remembered choices for a project, once its name is known. */
  load(project: string): void {
    this.key = `${ACTIVE_SAMPLE_SET_KEY}${project}`;
    this.choices.clear();
    try {
      const stored: unknown = JSON.parse(this.storage?.getItem(this.key) ?? 'null');
      if (typeof stored === 'object' && stored !== null && !Array.isArray(stored)) {
        for (const [screen, name] of Object.entries(stored)) {
          if (typeof name === 'string') this.choices.set(screen, name === '' ? null : name);
        }
      }
    } catch {
      // Unreadable or not ours: nothing is remembered, as with no storage.
    }
    this.refresh();
  }

  /** @brief Installs the sets the choice reads, and recomputes `name`. */
  useCatalogue(catalogue: SetCatalogue): void {
    this.catalogue = catalogue;
    this.refresh();
  }

  /**
   * @brief A screen's set: the one chosen for it, or with no choice its first
   *        own set; undefined for none.
   */
  nameFor(screenFile: string | undefined): string | undefined {
    const key = keyOf(screenFile);
    if (this.choices.has(key)) {
      const chosen = this.choices.get(key);
      if (chosen === null) return undefined;
      if (chosen !== undefined && this.catalogue.has(chosen)) return chosen;
    }
    return this.catalogue.own(screenFile)[0];
  }

  /** @brief Makes a screen current: `name` becomes its set. */
  showScreen(screenFile: string | undefined): void {
    if (screenFile !== this.screen.get()) this.screen.set(screenFile);
    this.refresh();
  }

  /** @brief Chooses a set by name, or none, for the current screen. Never an edit. */
  choose(name: string | undefined): void {
    this.choices.set(keyOf(this.screen.get()), name ?? null);
    this.remember();
    this.refresh();
  }

  /** @brief Follows a renamed set in every screen's choice. */
  renamed(from: string, to: string): void {
    for (const [key, chosen] of this.choices) if (chosen === from) this.choices.set(key, to);
    this.remember();
    this.refresh();
  }

  /**
   * @brief Forgets a deleted set: the current screen then shows none, as a
   *        chosen *no sample set*, and any other screen that chose it opens
   *        on its default again.
   */
  removed(name: string): void {
    // By the choice as well as by `name`: the file listing may already have
    // dropped the set, and `name` with it, before this is called.
    const wasShown = this.choices.get(keyOf(this.screen.get())) === name || this.name.get() === name;
    for (const [key, chosen] of [...this.choices]) if (chosen === name) this.choices.delete(key);
    if (wasShown) this.choices.set(keyOf(this.screen.get()), null);
    this.remember();
    this.refresh();
  }

  /** @brief Recomputes `name` for the current screen, after the sets or their fit changed. */
  refresh(): void {
    const name = this.nameFor(this.screen.get());
    if (name !== this.name.get()) this.name.set(name);
  }

  // remember
  // Writes every screen's choice to this browser's storage, if it has any.
  private remember(): void {
    if (this.key === undefined) return;
    const stored: Record<string, string> = {};
    for (const [screen, chosen] of this.choices) stored[screen] = chosen ?? '';
    try {
      this.storage?.setItem(this.key, JSON.stringify(stored));
    } catch {
      // Not remembered: storage is unavailable, and the choices last the page.
    }
  }
}
