/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/reserved-screen-names.test.ts
 * Purpose: A screen cannot take a name that starts U8G2GL's own functions, so
 *          a function added later never meets a project's element handle.
 * Description: Each reserved name on a screen; the names beside them that stay
 *              free; and every fixed `ui_` name the runtime or the generator
 *              has, held to the rule that makes the promise true.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mangleIdentifiers, RESERVED_SCREEN_NAMES } from '../../src/core/resolver/index.js';
import { problemsOf } from '../helpers/small-project.js';

describe('reserved screen names', () => {
  it.each(RESERVED_SCREEN_NAMES)('refuses a screen named %s', (screen) => {
    expect(problemsOf({ screen })).toEqual([
      `INVALID_NAME: Invalid name '${screen}' for screen. It is reserved: 'ui_${screen}_' starts names that U8G2GL keeps for its own functions. Add a word, such as '${screen}_page'.`,
    ]);
  });

  it('leaves a longer name, and the same word on an element or a subject, alone', () => {
    expect(problemsOf({ screen: 'display_page' })).toEqual([]);
    expect(
      problemsOf({
        globals: '<subjects><int name="event" /></subjects>',
        view: '<u8g2gl_box name="display" x="0" y="0" width="4" height="4" />',
      }),
    ).toEqual([]);
  });

  it('covers every fixed ui_ name, in the collision table and in the runtime’s headers', () => {
    const table = mangleIdentifiers({ globals: { consts: [], subjects: [], styles: [], fonts: [], images: [] }, screens: [] });
    const fixed = table.global.map((entry) => entry.identifier);
    expect(fixed).toContain('ui_handler_run_in_period');
    const source = resolve(__dirname, '../../../src');
    const declared = readdirSync(source, { recursive: true, encoding: 'utf8' })
      .filter((path) => path.endsWith('.h'))
      .flatMap((path) => [...readFileSync(join(source, path), 'utf8').matchAll(/^\w[\w ]* (ui_\w+)\(/gm)].map((match) => match[1]!));
    expect(declared.length).toBeGreaterThan(0);
    expect(declared.filter((name) => !fixed.includes(name))).toEqual([]);
    // `ui_looks` and the editor's registry predate the rule and are in the table.
    const exempt = ['ui_looks', 'ui_editor_registry'];
    const free = fixed.filter((name) => !exempt.includes(name) && !RESERVED_SCREEN_NAMES.includes(name.split('_')[1]!));
    expect(free).toEqual([]);
  });
});
