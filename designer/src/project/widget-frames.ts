/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/project/widget-frames.ts
 * Purpose: Which frame each widget is previewed in (ui_spec §7.2, E-4 ruling
 *          2): one of the project's usages of it, or a free frame the author
 *          sizes and gives prop values. The frame is not the widget's, so the
 *          choice is a view setting of this browser, kept per project as the
 *          active sample set is, and never written to the project.
 * Description: Remembered in the browser's storage under
 *              `u8g2gl.widget-frames:<project>` as one JSON object keyed by
 *              widget tag. A usage is kept by its key (`usageKey()`), so the
 *              choice survives an edit that adds a usage before it; a key no
 *              usage has any more falls back to the first usage, as no choice
 *              does. Storage that is unavailable, or a value it cannot read,
 *              leaves the choices for the life of the page.
 *
 * Exports:
 * - WIDGET_FRAMES_KEY:  The storage key's prefix
 * - FrameChoice:        A usage, or a free frame with its size and prop values
 * - usageKey():         The key a usage is remembered by
 * - WidgetFrames:       The choices
 *
 *     - choices:        Every widget's choice, observable
 *     - load():         Read the remembered choices for a project
 *     - choose():       Choose a widget's frame and remember it
 *     - choiceOf():     One widget's choice, if any
 */

import type { WidgetUsage } from '@u8g2gl/core/preview/index.js';
import { Observable } from '../state/observable';
import { browserStorage, type SettingStorage } from '../state/setting-storage';

/** Where this browser keeps the choices; the project's name follows. */
export const WIDGET_FRAMES_KEY = 'u8g2gl.widget-frames:';

/** A widget's frame: one of its usages, or a free frame. */
export type FrameChoice =
  | { readonly kind: 'usage'; readonly key: string }
  | {
      readonly kind: 'free';
      readonly width: number;
      readonly height: number;
      /** Prop values by prop name; a prop not here takes its default. */
      readonly values: Readonly<Record<string, string>>;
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

  /** @param storage Where the choices are kept; the browser's by default. */
  constructor(storage: SettingStorage = browserStorage()) {
    this.storage = storage;
  }

  /** @brief Reads the remembered choices for a project, once its name is known. */
  load(project: string): void {
    this.key = `${WIDGET_FRAMES_KEY}${project}`;
    const loaded = new Map<string, FrameChoice>();
    try {
      const stored: unknown = JSON.parse(this.storage?.getItem(this.key) ?? '{}');
      if (typeof stored === 'object' && stored !== null) {
        for (const [widget, choice] of Object.entries(stored)) {
          const valid = validChoice(choice);
          if (valid !== undefined) loaded.set(widget, valid);
        }
      }
    } catch {
      // Unreadable: no choices, which opens every widget on its default frame.
    }
    this.choices.set(loaded);
  }

  /** @brief A widget's choice, if one was made. */
  choiceOf(widget: string): FrameChoice | undefined {
    return this.choices.get().get(widget);
  }

  /** @brief Chooses a widget's frame and remembers it in this browser. Never an edit. */
  choose(widget: string, choice: FrameChoice): void {
    const next = new Map(this.choices.get());
    next.set(widget, choice);
    this.choices.set(next);
    if (this.key === undefined) return;
    try {
      this.storage?.setItem(this.key, JSON.stringify(Object.fromEntries(next)));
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
  if (record.kind !== 'free' || typeof record.width !== 'number' || typeof record.height !== 'number') return undefined;
  const values: Record<string, string> = {};
  if (typeof record.values === 'object' && record.values !== null) {
    for (const [prop, text] of Object.entries(record.values)) if (typeof text === 'string') values[prop] = text;
  }
  return { kind: 'free', width: record.width, height: record.height, values };
}
