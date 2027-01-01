/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/option-edits.ts
 * Purpose: What each action on a selector's or a list's options writes, so an
 *          author edits a list of texts and never the bars between them.
 * Description: The attribute is one text (`choice-options.ts`). An action is
 *              made on the options it holds and returned as the text to commit,
 *              or undefined to remove the attribute once none is left. Also
 *              how a value written as a position or an enum's name is shown as
 *              the choice it stands for. Pure: no React.
 *
 * Exports:
 * - OptionAction:   One action on the list
 * - editOptions():  The text after an action
 * - optionProblem(): Why an option would be refused, as typed
 * - valueChoices(): The dropdown for a value, and which entry is chosen
 */

import { joinOptions, OPTION_MAX_BYTES, splitOptions } from '@u8g2gl/core/schema/choice-options.js';
import type { FieldChoices } from './field-state';

/** One action on the list of options. */
export type OptionAction =
  | { readonly kind: 'add' }
  | { readonly kind: 'remove'; readonly index: number }
  | { readonly kind: 'move'; readonly index: number; readonly by: -1 | 1 }
  | { readonly kind: 'set'; readonly index: number; readonly text: string };

/**
 * @brief The options' text after an action.
 *
 * @param text   The attribute as written; empty when it is not.
 * @param action The action.
 * @return The text to write, or undefined to remove the attribute. The last
 *         option cannot be left empty, as an empty text holds none.
 */
export function editOptions(text: string, action: OptionAction): string | undefined {
  const options = splitOptions(text);
  switch (action.kind) {
    case 'add': {
      // The first number no option has, so two adds never look alike.
      let number = options.length + 1;
      while (options.includes(`Option ${number}`)) number += 1;
      options.push(`Option ${number}`);
      break;
    }
    case 'remove':
      options.splice(action.index, 1);
      break;
    case 'move': {
      const to = action.index + action.by;
      const [moved] = to < 0 || to >= options.length ? [] : options.splice(action.index, 1);
      if (moved !== undefined) options.splice(to, 0, moved);
      break;
    }
    case 'set':
      options[action.index] = action.text;
      break;
  }
  const after = joinOptions(options);
  return after === '' ? undefined : after;
}

/** @brief Why an option would be refused as typed; undefined when it is acceptable. */
export function optionProblem(text: string): string | undefined {
  return new TextEncoder().encode(text).length > OPTION_MAX_BYTES ? `At most ${OPTION_MAX_BYTES} bytes.` : undefined;
}

/**
 * @brief The dropdown for the value of an element that chooses.
 *
 * @param choices What there is to choose from.
 * @param value   The value as written; undefined when it is not.
 * @return Its entries — an enum's name, or an option's position, is what is
 *         written — and the chosen one's value. Undefined when the written
 *         value is neither, such as `#start`, which only text can show.
 */
export function valueChoices(
  choices: FieldChoices,
  value: string | undefined,
): { readonly entries: readonly { readonly value: string; readonly label: string }[]; readonly chosen: string | undefined } | undefined {
  const entries = choices.labels.map((label, index) => ({ value: choices.subject === undefined ? String(index) : label, label }));
  if (value === undefined) return { entries, chosen: undefined };
  const written = value.trim();
  const entry = /^[0-9]+$/.test(written) ? entries[Number(written)] : entries.find((candidate) => candidate.value === written);
  return entry === undefined ? undefined : { entries, chosen: entry.value };
}
