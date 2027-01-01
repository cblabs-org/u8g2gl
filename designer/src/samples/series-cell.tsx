/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/samples/series-cell.tsx
 * Purpose: A series's readings in one sample set (design_spec §8.1), wherever a
 *          sample value is edited: typed or pasted as a list, or filled with a
 *          shape between two readings.
 * Description: A text box and not a line of text, because a browser joins the
 *              lines of a pasted spreadsheet column when a line takes them, and
 *              two readings would become one. It keeps a draft and commits on
 *              Enter or on leaving, as the other cells do. *Fill…* opens the
 *              shapes; one press fills the whole series.
 *
 * Exports:
 * - SeriesReadingsCell: The readings, and the shapes
 */

import { useEffect, useState } from 'react';
import type { SampleSubject } from '@u8g2gl/core/samples/sample-shape.js';
import { parseReadings, readingsText, SERIES_SHAPES, shapeReadings, usualRange, type SeriesShape } from './series-readings';

/**
 * @brief The readings of one series in one set.
 *
 * @param subject  The series.
 * @param label    What the text box is called: the series and the set.
 * @param value    The set's readings, as written; undefined for none.
 * @param onCommit New readings.
 */
export function SeriesReadingsCell({
  subject,
  label,
  value,
  onCommit,
}: {
  readonly subject: SampleSubject;
  readonly label: string;
  readonly value: unknown;
  readonly onCommit: (value: unknown) => void;
}): React.JSX.Element {
  // --- Step 1: The text, and what stops it being readings ---
  const readings: readonly unknown[] = Array.isArray(value) ? (value as unknown[]) : [];
  const written = value === undefined || Array.isArray(value) ? readingsText(readings) : JSON.stringify(value);
  const [draft, setDraft] = useState(written);
  useEffect(() => setDraft(written), [written]);
  const parsed = parseReadings(draft);
  const commit = (): void => {
    if (draft !== written && parsed.ok) onCommit(parsed.readings);
  };

  // --- Step 2: The shapes' two ends, the readings' own until typed ---
  const [ends, setEnds] = useState<{ readonly low?: string; readonly high?: string }>({});
  const [usualLow, usualHigh] = usualRange(readings);
  const low = ends.low ?? String(usualLow);
  const high = ends.high ?? String(usualHigh);
  const { series } = subject;
  const usable = series !== undefined && [low, high].every((end) => end.trim() !== '' && Number.isFinite(Number(end)));
  const fill = (shape: SeriesShape): void => {
    if (series === undefined) return;
    const held = (end: string): number => Math.min(series.max, Math.max(series.min, Number(end)));
    onCommit(shapeReadings(shape, series.length, held(low), held(high)));
    setEnds({ low, high });
  };

  return (
    <span className="sample-series">
      <textarea
        rows={1}
        aria-label={label}
        spellCheck={false}
        value={draft}
        placeholder="no readings"
        title="Readings, the oldest first: type them, or paste a spreadsheet column or a list. Write gap for a missing one."
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            setDraft(written);
          }
        }}
      />
      <span className="sample-count" data-count={readings.length}>
        {readings.length}
        {series === undefined ? '' : ` / ${series.length}`} readings
      </span>
      {!parsed.ok && (
        <span className="field-problem error" role="note">
          {parsed.reason}
        </span>
      )}
      <details className="sample-series-fill">
        <summary>Fill…</summary>
        <label>
          from <input type="number" aria-label={`Lowest reading of ${label}`} value={low} onChange={(event) => setEnds({ low: event.target.value, high })} />
        </label>{' '}
        <label>
          to <input type="number" aria-label={`Highest reading of ${label}`} value={high} onChange={(event) => setEnds({ low, high: event.target.value })} />
        </label>
        <span className="sample-series-shapes" role="group" aria-label={`Fill ${label} with`}>
          {SERIES_SHAPES.map((shape) => (
            <button key={shape.id} type="button" className="action" title={shape.help} disabled={!usable} onClick={() => fill(shape.id)}>
              {shape.label}
            </button>
          ))}
        </span>
      </details>
    </span>
  );
}
