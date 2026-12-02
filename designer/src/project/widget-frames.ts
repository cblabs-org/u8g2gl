/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/project/widget-frames.ts
 * Purpose: Which frame each widget is previewed in (ui_spec §7.2): one of
 *          the project's usages of it, one of its saved frames
 *          (`samples/widget-previews.json`), or a free frame the author sizes
 *          and gives prop values. Choosing a frame is not an edit, so the
 *          choice is a view setting of this browser, kept per project as the
 *          active sample set is, and never written to the project: only
 *          saving a frame writes, and that is `saved-frames.ts`'s.
 * Description: Remembered in the browser's storage under
 *              `u8g2gl.widget-frames:<project>` as one JSON object keyed by
 *              widget tag. A usage is kept by its key (`usageKey()`) and a
 *              saved frame by its name, so the choice survives an edit that
 *              adds one before it; a key or name nothing has any more falls
 *              back to the first usage, as no choice does. Prop values edited
 *              on a saved frame and not yet written (`edits`, and rows in
 *              `rowEdits`) are kept with the choice, as a free frame keeps its
 *              rows, so the preview shows them until Update writes them
 *              or Revert drops them. Each widget's free frame is also kept on
 *              its own (`freeOf()`, under `u8g2gl.widget-free-frames:<project>`),
 *              so choosing a usage or a saved frame does not lose it: a saved
 *              frame is updated from it, and the picker returns to it. Storage
 *              that is unavailable, or a value it cannot read, leaves the
 *              choices for the life of the page.
 *
 * Exports:
 * - WIDGET_FRAMES_KEY:  The storage key's prefix
 * - FREE_FRAMES_KEY:    The free frames' storage key's prefix
 * - FrameChoice:        A usage, a saved frame, or a free frame with its size and prop values
 * - usageKey():         The key a usage is remembered by
 * - WidgetFrames:       The choices
 *
 *     - choices:        Every widget's choice, observable
 *     - load():         Read the remembered choices for a project
 *     - choose():       Choose a widget's frame and remember it
 *     - choiceOf():     One widget's choice, if any
 *     - freeOf():       One widget's free frame as last chosen, if any
 *     - forget():       Drop a widget's choice, so it opens on its default frame
 */

import type { WidgetUsage } from '@u8g2gl/core/preview/index.js';
import { Observable } from '../state/observable';
import { browserStorage, type SettingStorage } from '../state/setting-storage';

/** Where this browser keeps the choices; the project's name follows. */
export const WIDGET_FRAMES_KEY = 'u8g2gl.widget-frames:';

/** Where this browser keeps each widget's last free frame; the project's name follows. */
export const FREE_FRAMES_KEY = 'u8g2gl.widget-free-frames:';

/** A free frame choice. */
type FreeChoice = Extract<FrameChoice, { readonly kind: 'free' }>;

/** A widget's frame: one of its usages, one of its saved frames, or a free frame. */
export type FrameChoice =
  | { readonly kind: 'usage'; readonly key: string }
  | {
      readonly kind: 'saved';
      /** The saved frame's name, unique among the widget's frames. */
      readonly name: string;
      /**
       * Prop values edited on it and not yet written, by prop name, over its
       * saved values; absent when it shows exactly what is saved.
       */
      readonly edits?: Readonly<Record<string, string>>;
      /**
       * Rows edited on it and not yet written, by collection key, each
       * replacing the saved rows of that collection; absent when none are.
       */
      readonly rowEdits?: Readonly<Record<string, readonly unknown[]>>;
    }
  | {
      readonly kind: 'free';
      readonly width: number;
      readonly height: number;
      /** Prop values by prop name; a prop not here takes its default. */
      readonly values: Readonly<Record<string, string>>;
      /** Rows by collection key (`rowsKey()`); a collection not here draws none. */
      readonly rows?: Readonly<Record<string, readonly unknown[]>>;
    };

/**
 * @brief The key a usage is remembered by: its screen and its names as
 *        written, outermost first, which no other usage shares.
 */
export function usageKey(usage: Pick<WidgetUsage, 'screen' | 'chain'>): string {
  return `${usage.screen}/${usage.chain.join('/')}`;
}

/** Every widget's frame, chosen per browser and project. */
export class WidgetFrames {
  /** The choices by widget tag; a widget not here opens on its first usage, else a free frame. */
  readonly choices = new Observable<ReadonlyMap<string, FrameChoice>>(new Map());

  private readonly storage: SettingStorage;
  private key: string | undefined;
  private freeKey: string | undefined;
  /** Each widget's free frame as last chosen, by tag. */
  private frees = new Map<string, FreeChoice>();

  /** @param storage Where the choices are kept; the browser's by default. */
  constructor(storage: SettingStorage = browserStorage()) {
    this.storage = storage;
  }

  /** @brief Reads the remembered choices for a project, once its name is known. */
  load(project: string): void {
    this.key = `${WIDGET_FRAMES_KEY}${project}`;
    this.freeKey = `${FREE_FRAMES_KEY}${project}`;
    const loaded = this.read(this.key);
    this.frees = new Map();
    for (const [widget, choice] of this.read(this.freeKey)) if (choice.kind === 'free') this.frees.set(widget, choice);
    // A free frame chosen now is the latest free frame, whatever was kept
    // apart; a browser that chose one before they were kept apart keeps it.
    for (const [widget, choice] of loaded) if (choice.kind === 'free') this.frees.set(widget, choice);
    this.choices.set(loaded);
  }

  /** @brief A widget's free frame as last chosen, whatever frame is shown now. */
  freeOf(widget: string): FreeChoice | undefined {
    return this.frees.get(widget);
  }

  /** @brief A widget's choice, if one was made. */
  choiceOf(widget: string): FrameChoice | undefined {
    return this.choices.get().get(widget);
  }

  /** @brief Chooses a widget's frame and remembers it in this browser. Never an edit. */
  choose(widget: string, choice: FrameChoice): void {
    if (choice.kind === 'free') {
      this.frees.set(widget, choice);
      this.write(this.freeKey, this.frees);
    }
    const next = new Map(this.choices.get());
    next.set(widget, choice);
    this.remember(next);
  }

  /** @brief Forgets a widget's choice, so it opens on its first usage, else a free frame. */
  forget(widget: string): void {
    if (!this.choices.get().has(widget)) return;
    const next = new Map(this.choices.get());
    next.delete(widget);
    this.remember(next);
  }

  // remember
  // Publishes the choices and keeps them in this browser's storage.
  //   next — every widget's choice
  private remember(next: ReadonlyMap<string, FrameChoice>): void {
    this.choices.set(next);
    this.write(this.key, next);
  }

  // read
  // The choices kept under one storage key, each checked; none when the
  // storage is unavailable or holds something unreadable, which opens every
  // widget on its default frame.
  //   key — the storage key
  private read(key: string): Map<string, FrameChoice> {
    const loaded = new Map<string, FrameChoice>();
    try {
      const stored: unknown = JSON.parse(this.storage?.getItem(key) ?? '{}');
      if (typeof stored === 'object' && stored !== null) {
        for (const [widget, choice] of Object.entries(stored)) {
          const valid = validChoice(choice);
          if (valid !== undefined) loaded.set(widget, valid);
        }
      }
    } catch {
      // Unreadable: nothing is remembered.
    }
    return loaded;
  }

  // write
  // Keeps choices under one storage key, once a project is loaded.
  //   key     — the storage key, undefined before load()
  //   choices — what to keep
  private write(key: string | undefined, choices: ReadonlyMap<string, FrameChoice>): void {
    if (key === undefined) return;
    try {
      this.storage?.setItem(key, JSON.stringify(Object.fromEntries(choices)));
    } catch {
      // Not remembered: storage is unavailable, and the choice lasts the page.
    }
  }
}

// validChoice
// A stored choice, checked field by field; undefined for anything else, which
// is then forgotten rather than trusted.
//   value — one widget's stored value
function validChoice(value: unknown): FrameChoice | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (record.kind === 'usage' && typeof record.key === 'string') return { kind: 'usage', key: record.key };
  if (record.kind === 'saved' && typeof record.name === 'string') {
    const edits = stringsOf(record.edits);
    const rowEdits = rowsOf(record.rowEdits);
    return {
      kind: 'saved',
      name: record.name,
      ...(Object.keys(edits).length > 0 ? { edits } : {}),
      ...(Object.keys(rowEdits).length > 0 ? { rowEdits } : {}),
    };
  }
  if (record.kind !== 'free' || typeof record.width !== 'number' || typeof record.height !== 'number') return undefined;
  const rows = rowsOf(record.rows);
  return { kind: 'free', width: record.width, height: record.height, values: stringsOf(record.values), ...(Object.keys(rows).length > 0 ? { rows } : {}) };
}

// rowsOf
// A stored record of rows by collection key, keeping only the arrays; the
// rows themselves are checked where they are drawn.
//   value — the stored member
function rowsOf(value: unknown): Record<string, readonly unknown[]> {
  const rows: Record<string, readonly unknown[]> = {};
  if (typeof value === 'object' && value !== null) {
    for (const [key, list] of Object.entries(value)) if (Array.isArray(list)) rows[key] = list;
  }
  return rows;
}

// stringsOf
// A stored record of prop values, keeping only the string ones.
//   value — the stored member
function stringsOf(value: unknown): Record<string, string> {
  const values: Record<string, string> = {};
  if (typeof value === 'object' && value !== null) {
    for (const [prop, text] of Object.entries(value)) if (typeof text === 'string') values[prop] = text;
  }
  return values;
}
