/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/fields.tsx
 * Purpose: The import window's numbers and sliders. A number being typed is
 *          left as typed until it is whole and in range, so that a figure can
 *          be entered digit by digit.
 * Description: Each field is a labelled `input`, which the modal's Tab order
 *              reaches (ui/use-modal.ts).
 *
 * Exports:
 * - NumberFieldProps: What a number field takes
 * - NumberField:  A labelled whole number
 * - SliderField:  A labelled slider with its number beside it
 */

import { useId, useState } from 'react';

/** What a number field takes. */
export interface NumberFieldProps {
  /** The visible label. */
  readonly label: string;
  /** The value shown. */
  readonly value: number;
  /** The least and most taken. */
  readonly min: number;
  readonly max: number;
  /** Called with each whole number in range. */
  readonly onSet: (value: number) => void;
  /** True for the control that has the focus when the window is ready. */
  readonly first?: boolean;
}

// NumberInput
// The input itself.
//   props — as NumberField's, with the id or name it is labelled by
function NumberInput({ value, min, max, onSet, first, id, name }: Omit<NumberFieldProps, 'label'> & { id?: string; name?: string }) {
  // What was typed, and the value it was typed over: a change from elsewhere wins.
  const [typed, setTyped] = useState<{ readonly text: string; readonly over: number }>();
  return (
    <input
      id={id}
      aria-label={name}
      type="number"
      min={min}
      max={max}
      value={typed?.over === value ? typed.text : value}
      data-first-focus={first === true ? true : undefined}
      onChange={(event) => {
        const text = event.target.value;
        setTyped({ text, over: value });
        const number = Number(text);
        if (text !== '' && Number.isInteger(number) && number >= min && number <= max) onSet(number);
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}

/** @brief A labelled whole number. */
export function NumberField({ label, ...props }: NumberFieldProps): React.JSX.Element {
  const id = useId();
  return (
    <span className="ii-number">
      <label htmlFor={id}>{label}</label>
      <NumberInput {...props} id={id} />
    </span>
  );
}

/** @brief A labelled slider, and the same value as a number. */
export function SliderField({ label, value, min, max, onSet }: Omit<NumberFieldProps, 'first'>): React.JSX.Element {
  const id = useId();
  return (
    <div className="ii-slider">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(event) => onSet(Number(event.target.value))} />
      <NumberInput name={label} value={value} min={min} max={max} onSet={onSet} />
    </div>
  );
}
