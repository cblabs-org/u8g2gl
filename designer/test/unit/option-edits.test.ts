/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/option-edits.test.ts
 * Purpose: What the panel's list of options writes for each action, with a bar
 *          or a backslash in an option escaped for the author; and which
 *          choice a written value is shown as.
 * Description: Pure functions; the list itself is choice-controls.spec.ts's.
 */

import { expect, test } from '@playwright/test';
import { editOptions, optionProblem, valueChoices } from '../../src/panel/option-edits';

test('each action writes the options it leaves, and none removes the attribute', () => {
  expect(editOptions('', { kind: 'add' })).toBe('Option 1');
  expect(editOptions('A|Option 3', { kind: 'add' })).toBe('A|Option 3|Option 4');
  expect(editOptions('A|B|C', { kind: 'remove', index: 1 })).toBe('A|C');
  expect(editOptions('A', { kind: 'remove', index: 0 })).toBeUndefined();
  expect(editOptions('A|B|C', { kind: 'move', index: 2, by: -1 })).toBe('A|C|B');
  expect(editOptions('A|B', { kind: 'move', index: 1, by: 1 })).toBe('A|B');
  expect(editOptions('A|B', { kind: 'set', index: 0, text: '3|4 \\ x' })).toBe('3\\|4 \\\\ x|B');
});

test('an option as long as the runtime draws is accepted, counted in bytes', () => {
  expect(optionProblem('x'.repeat(63))).toBeUndefined();
  expect(optionProblem('°'.repeat(32))).toBe('At most 63 bytes.');
});

test('a value is shown as the choice it stands for, and written as the subject takes it', () => {
  const written = { labels: ['Off', 'On'], subject: undefined };
  expect(valueChoices(written, undefined)).toEqual({ entries: [{ value: '0', label: 'Off' }, { value: '1', label: 'On' }], chosen: undefined });
  expect(valueChoices(written, '1')?.chosen).toBe('1');
  const named = { labels: ['Auto', 'Low'], subject: 'fan' };
  expect(valueChoices(named, 'Low')).toEqual({ entries: [{ value: 'Auto', label: 'Auto' }, { value: 'Low', label: 'Low' }], chosen: 'Low' });
  expect(valueChoices(named, '1')?.chosen).toBe('Low');
  // Anything else keeps its text field.
  for (const value of ['#start', '2', '-1', '$which', 'High']) expect(valueChoices(named, value), value).toBeUndefined();
});
