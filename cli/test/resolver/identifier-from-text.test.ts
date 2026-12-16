/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/resolver/identifier-from-text.test.ts
 * Purpose: Holds §13.4's one fix-up for a name made from free text — a file's
 *          or a folder's name — to the rule it exists to satisfy, which is
 *          checked here by the validator's own `checkNameRule()` rather than
 *          a restatement of it.
 * Description: Worked cases for each step (characters, trimming, each reason a
 *              stem is needed), then a sweep of awkward inputs that must all
 *              come out valid.
 */

import { describe, expect, it } from 'vitest';
import { identifierFromText } from '../../src/core/resolver/index.js';
import { checkNameRule } from '../../src/core/validator/validate-identifiers.js';

describe('identifierFromText() (§13.4)', () => {
  it.each([
    ['My Board', 'project', 'my_board'],
    ['departures-board', 'project', 'departures_board'],
    ['Helv-Bold 10', 'font', 'helv_bold_10'],
    ['__Logo__', 'image', 'logo'],
    ['a--b..c', 'project', 'a_b_c'],
    ['2024 board', 'project', 'project_2024_board'],
    ['6x10', 'font', 'font_6x10'],
    ['class', 'image', 'image_class'],
    ['ui_icon', 'image', 'image_ui_icon'],
    ['U8G2GL_demo', 'project', 'project_u8g2gl_demo'],
    ['%%%', 'image', 'image'],
    ['', 'project', 'project'],
    ['wd_status', 'project', 'wd_status'],
  ])('%j with stem %j is %j', (text, stem, expected) => {
    expect(identifierFromText(text, stem)).toBe(expected);
  });

  it('always yields a name the validator accepts', () => {
    for (const text of ['Ünïcode Föld', '-', '1', 'int', 'u8g2gl_', 'ui_', 'a__b', 'A B C', '.hidden', 'x'.repeat(80)]) {
      const name = identifierFromText(text, 'project');
      expect(checkNameRule(name, undefined, 'the project'), `${text} -> ${name}`).toBeUndefined();
    }
  });
});
