/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/event-declarations.test.ts
 * Purpose: Pins Pass 1's rules for a manifest's `<event>` declarations (§6.5,
 *          D-1 WO2b): a class may declare the runtime events it fires; a
 *          widget with no class of its own may not; a name the runtime does
 *          not have, or one declared twice, is refused; and a project on a
 *          schema before 0.7 is told to declare 0.7.
 * Description: Documents are built from strings and run through the whole
 *              validator, filtered to the codes these rules use.
 */

import { describe, expect, it } from 'vitest';
import {
  parseGlobalsFile,
  parseProjectFile,
  parseScreenFile,
  parseWidgetManifestFile,
} from '../../src/core/parser/index.js';
import { validate, type ValidateInput } from '../../src/core/validator/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';

/** The project, on schema `schema`, with one widget whose manifest is `widgetXml`. */
function project(widgetXml: string, schema = '0.7'): ValidateInput {
  const widget = parseWidgetManifestFile(widgetXml, 'widgets/wd_x/wd_x.xml').value!;
  return {
    project: parseProjectFile(
      `<u8g2gl schema="${schema}" name="events" version="1.0.0"><targets>` +
        '<target name="primary" setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></targets></u8g2gl>',
      'u8g2gl.xml',
    ).value!,
    globals: parseGlobalsFile('<globals />', 'globals.xml').value!,
    screens: [parseScreenFile('<screen name="main"><view></view></screen>', 'screens/screen_main.xml').value!],
    manifests: frameworkRegistry([widget]),
    catalogue: CATALOGUE,
  };
}

const CODES: readonly string[] = [
  DIAGNOSTIC_CODES.INVALID_DATA_DECLARATION,
  DIAGNOSTIC_CODES.INVALID_ENUM_VALUE,
  DIAGNOSTIC_CODES.DUPLICATE_NAME,
  DIAGNOSTIC_CODES.NEWER_SCHEMA_REQUIRED,
];

/** The event diagnostics, as `code offendingText`. */
function summary(input: ValidateInput): string[] {
  return validate(input)
    .diagnostics.filter((d) => CODES.includes(d.code))
    .map((d) => `${d.code} ${d.offendingText ?? ''}`);
}

describe('<event> declarations in a manifest (§6.5, D-1 WO2b)', () => {
  it('accepts a class declaring runtime events, and the registry inherits them', () => {
    const input = project(
      '<widget name="wd_x" extends="u8g2gl_label"><api><event name="minute_changed" help="Each minute." /></api></widget>',
    );
    expect(summary(input)).toEqual([]);
    expect(input.manifests.get('wd_x')?.api.events?.map((event) => event.name)).toContain('scroll_cycle');
    expect(input.manifests.get('wd_x')?.api.events?.at(-1)).toMatchObject({ name: 'minute_changed', help: 'Each minute.' });
  });

  it('refuses a name the runtime does not have, with suggestions', () => {
    const diagnostics = validate(project('<widget name="wd_x" extends="u8g2gl_obj"><api><event name="scroll_cylce" /></api></widget>'))
      .diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.INVALID_ENUM_VALUE);
    expect(diagnostics.map((d) => d.offendingText)).toEqual(['scroll_cylce']);
    expect(diagnostics[0]?.suggestions).toContain('scroll_cycle');
    expect(diagnostics[0]?.message).toContain('u8g2gl_trigger_t');
  });

  it('refuses the same event twice', () => {
    expect(
      summary(project('<widget name="wd_x" extends="u8g2gl_obj"><api><event name="press" /><event name="press" /></api></widget>')),
    ).toEqual(['U8G2GL_DUPLICATE_NAME press']);
  });

  it('refuses an event on a layout-only widget, which has no class of its own', () => {
    expect(
      summary(project('<widget name="wd_x"><api><event name="press" /></api><view></view></widget>')),
    ).toEqual(['U8G2GL_INVALID_DATA_DECLARATION event']);
  });

  it('tells a 0.6 project that <event> needs schema 0.7', () => {
    expect(
      summary(project('<widget name="wd_x" extends="u8g2gl_obj"><api><event name="press" /></api></widget>', '0.6')),
    ).toContain('U8G2GL_NEWER_SCHEMA_REQUIRED event');
  });
});
