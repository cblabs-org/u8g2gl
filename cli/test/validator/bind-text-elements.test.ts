/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/bind-text-elements.test.ts
 * Purpose: Pins that `bind_text` is offered only by the elements that draw
 *          bound text (D-1 WO2b, gap 8): the label and the button. Anywhere
 *          else it is `U8G2GL_UNKNOWN_ATTRIBUTE`, with a message naming the
 *          elements that take it and the bindings this one does take, rather
 *          than a bare "unknown attribute" that reads like a typo.
 * Description: Documents are built from strings and run through the whole
 *              validator.
 */

import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseProjectFile, parseScreenFile } from '../../src/core/parser/index.js';
import { validate, type ValidateInput } from '../../src/core/validator/index.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

const FONT = 'font="u8g2_font_6x10_mr"';

/** A project whose one screen holds `body`. */
function project(body: string): ValidateInput {
  return {
    project: parseProjectFile(
      '<u8g2gl schema="1.0" name="bt" version="1.0.0"><targets>' +
        '<target name="primary"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target></targets></u8g2gl>',
      'u8g2gl.xml',
    ).value!,
    globals: parseGlobalsFile(
      '<globals><subjects><string name="msg" value="hi" max_len="8" /><int name="n" value="1" /></subjects>' +
        '<fonts><builtin name="u8g2_font_6x10_mr" /></fonts></globals>',
      'globals.xml',
    ).value!,
    screens: [parseScreenFile(`<screen name="main"><view>${body}</view></screen>`, 'screens/screen_main.xml').value!],
    manifests: frameworkRegistry(),
    catalogue: CATALOGUE,
  };
}

describe('bind_text is only for elements that draw bound text (D-1 WO2b)', () => {
  it('validates on a label and a button, string or int, with a format', () => {
    const body =
      `<u8g2gl_label name="l" x="0" y="0" width="40" height="10" ${FONT} bind_text="msg" />` +
      `<u8g2gl_button name="b" x="0" y="12" width="40" height="12" ${FONT} bind_text="n" bind_text_fmt="%d s" />`;
    expect(validate(project(body)).diagnostics).toEqual([]);
  });

  for (const [tag, attributes] of [
    ['u8g2gl_clock', `${FONT}`],
    ['u8g2gl_progress_bar', ''],
    ['u8g2gl_obj', ''],
  ] as const) {
    it(`is refused on <${tag}>, naming the elements that take it`, () => {
      const body = `<${tag} name="e" x="0" y="0" width="40" height="10" ${attributes} bind_text="msg" />`;
      const diagnostics = validate(project(body)).diagnostics;
      expect(diagnostics.map((d) => `${d.code} ${d.offendingText}`)).toEqual(['U8G2GL_UNKNOWN_ATTRIBUTE bind_text']);
      expect(diagnostics[0]?.message).toContain("'bind_text' is declared only by <u8g2gl_button>, <u8g2gl_checkbox>, <u8g2gl_label>");
      expect(diagnostics[0]?.message).toContain(`<${tag}> binds bind_x`);
    });
  }

  it('says the same of bind_text_fmt', () => {
    const body = `<u8g2gl_obj name="e" x="0" y="0" width="40" height="10" bind_text_fmt="%d" />`;
    const [diagnostic] = validate(project(body)).diagnostics;
    expect(diagnostic?.message).toContain("'bind_text_fmt' is declared only by <u8g2gl_button>, <u8g2gl_checkbox>, <u8g2gl_label>");
  });

  it('keeps the bare message for an attribute no element declares', () => {
    const body = `<u8g2gl_obj name="e" x="0" y="0" width="40" height="10" colour="1" />`;
    expect(validate(project(body)).diagnostics[0]?.message).toBe("Unknown attribute 'colour' on <u8g2gl_obj>.");
  });
});
