/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/text-cell.tsx
 * Purpose: The text cell the `<api>` editor's tables share (ui_spec §7.2):
 *          a value is written only when it is committed, never per keystroke.
 * Description: Holds a draft while it is typed; Enter or blur commits it when
 *              it differs from the value, Escape drops it.
 *
 * Exports:
 * - TextCell: A text input that commits on Enter or blur and cancels on Escape
 */

import { useState } from 'react';

/** @brief A text cell that commits on Enter or blur and cancels on Escape. */
export function TextCell({ label, value, disabled, commit }: { readonly label: string; readonly value: string; readonly disabled: boolean; readonly commit: (value: string) => void }): React.JSX.Element {
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const finish = (): void => {
    if (draft !== undefined && draft !== value) commit(draft);
    setDraft(undefined);
  };
  return (
    <input
      type="text"
      aria-label={label}
      value={draft ?? value}
      disabled={disabled}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish();
        if (event.key === 'Escape') setDraft(undefined);
      }}
      onBlur={finish}
    />
  );
}
