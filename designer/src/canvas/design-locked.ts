/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/design-locked.ts
 * Purpose: The elements the author has locked in the designer (ui_spec §6), so
 *          that finished work is not moved by accident. The canvas passes over
 *          a locked element and no canvas command changes it; the property
 *          panel and the XML editor still do, because a change there is meant.
 *          A lock is never written to the project (`element-marks.ts`).
 * Description: Locking an element locks what is inside it, so what most of the
 *              designer asks about is the effective set. A container that is not
 *              locked itself but holds a locked element may be moved or
 *              reordered, taking it along, but not deleted or ungrouped.
 *
 * Exports:
 * - DESIGN_LOCKED_KEY: Where this browser remembers the sets, before the project's name
 * - DesignLockedModel: The author's locked names, per file
 * - Allowed, allowed(): Which of some elements a command may change, and why not the rest
 * - leftAlone():       What the canvas says about the rest
 */

import { descendantNames, type ElementNode } from '../documents/element-tree';
import { ElementMarks } from './element-marks';

/** Where this browser remembers the locked names; the project's name follows. */
export const DESIGN_LOCKED_KEY = 'u8g2gl.design-locked:';

/** The author's locked elements, per file. Changing them is never an edit. */
export class DesignLockedModel extends ElementMarks {
  constructor() {
    super(DESIGN_LOCKED_KEY);
  }
}

/** Which elements a command may change, and why it leaves the others. */
export interface Allowed {
  readonly names: readonly string[];
  readonly reasons: readonly string[];
}

/**
 * @brief Which of some elements a command may change.
 *
 * @param tree     The screen's element tree.
 * @param locked   Every locked name, those inside a locked element included.
 * @param names    The elements the command is asked to change.
 * @param contents Whether it changes what is inside them too: a delete or an
 *                 ungroup, but not a move.
 */
export function allowed(tree: readonly ElementNode[], locked: ReadonlySet<string>, names: readonly string[], contents: boolean): Allowed {
  if (locked.size === 0) return { names, reasons: [] };
  const free: string[] = [];
  const reasons: string[] = [];
  for (const name of names) {
    const held = contents ? [...descendantNames(tree, new Set([name]))].find((inner) => locked.has(inner)) : undefined;
    if (locked.has(name)) reasons.push(`'${name}' is locked`);
    else if (held !== undefined) reasons.push(`'${name}' holds '${held}', which is locked`);
    else free.push(name);
  }
  return { names: free, reasons };
}

/** @brief What the canvas says about elements a command left alone; undefined when there are none. */
export function leftAlone(reasons: readonly string[]): string | undefined {
  return reasons.length === 0 ? undefined : `Left alone: ${reasons.slice(0, 3).join('; ')}${reasons.length > 3 ? `; and ${reasons.length - 3} more` : ''}`;
}
