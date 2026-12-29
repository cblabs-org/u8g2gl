/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/string-length.test.ts
 * Purpose: A string subject's starting text and its sample text must fit what
 *          the subject holds, in bytes: its max_len, or the default without one.
 *
 * Exports: none (test file)
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { subjectValueProblem } from '../../src/core/samples/sample-set.js';
import { MAX_STRING_LEN_DEFAULT, stringCapacity } from '../../src/core/schema/project-vocabulary.js';
import { problemsOf } from '../helpers/small-project.js';

/** What is said of one string subject. */
const subject = (attributes: string): readonly string[] => problemsOf({ globals: `<subjects><string name="note" ${attributes} /></subjects>` });

describe('a string subject with no max_len', () => {
  it('holds 32 bytes, which is what the runtime gives it', () => {
    const config = readFileSync(new URL('../../../src/core/u8g2gl_config.h', import.meta.url), 'utf8');
    expect(/#define U8G2GL_MAX_STRING_LEN (\d+)/.exec(config)?.[1]).toBe(MAX_STRING_LEN_DEFAULT);
    expect(stringCapacity(undefined)).toBe(32);
    expect(subject(`value="${'a'.repeat(32)}"`)).toEqual([]);
  });

  it('refuses a longer value, saying what to write', () => {
    expect(subject(`value="${'a'.repeat(52)}"`)).toEqual([
      `STRING_TOO_LONG: Subject 'note' declares no max_len, so it holds 32 bytes, but its value '${'a'.repeat(52)}' is 52 bytes, ` +
        'so it would not fit its buffer and the runtime would silently cut it short. Give it max_len="52" or more, or a shorter value.',
    ]);
    expect(subject(`value="${'a'.repeat(52)}" max_len="52"`)).toEqual([]);
  });

  it('counts bytes, not characters', () => {
    expect(subject(`value="${'é'.repeat(16)}"`)).toEqual([]);
    expect(subject(`value="${'é'.repeat(17)}"`)).toEqual([expect.stringContaining('is 34 bytes (17 characters, UTF-8)')]);
  });
});

describe('a sample value', () => {
  const of = (type: 'string' | 'time', maxLen?: number): Parameters<typeof subjectValueProblem>[0] => ({
    name: 'note',
    type,
    initial: undefined,
    maxLen,
    values: undefined,
    fonts: [],
  });

  it('must fit what the subject holds, declared or by default', () => {
    expect(subjectValueProblem(of('string'), 'a'.repeat(32))).toBeUndefined();
    expect(subjectValueProblem(of('string'), 'a'.repeat(33))).toBe('33 bytes, over the 32 a string subject holds without a max_len');
    expect(subjectValueProblem(of('string', 4), 'ééé')).toBe("6 bytes, over the subject's max_len of 4");
  });

  it('must fit a time subject', () => {
    expect(subjectValueProblem(of('time'), 4294967295)).toBeUndefined();
    expect(subjectValueProblem(of('time'), 4294967296)).toBe('4294967296 does not fit a time subject, which holds up to 4294967295');
  });
});

it("a static child's text is measured in bytes too", () => {
  const widget =
    '<widget name="wd_scale" extends="u8g2gl_obj"><api label="Scale"><element name="tick" access="add_tick">' +
    '<arg name="label" type="string" max_len="4" /></element></api></widget>';
  const tick = (label: string): readonly string[] =>
    problemsOf({ widgets: [widget], view: `<wd_scale name="s" x="0" y="0" width="40" height="8"><tick label="${label}" /></wd_scale>` });
  expect(tick('éé')).toEqual([]);
  expect(tick('ééé')).toEqual([expect.stringMatching(/^STRING_TOO_LONG: 'label' on .* is 6 bytes, over its max_len of 4\.$/)]);
});
