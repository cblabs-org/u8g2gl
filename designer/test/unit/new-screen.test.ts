/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/new-screen.test.ts
 * Purpose: New screen… (ui_spec §7.1) on text: the author types the screen's
 *          name and the file is `screens/screen_<name>.xml`, holding
 *          `<screen name="<name>">` with an empty `<view>` exactly as
 *          `u8g2gl init` writes `screen_main.xml`, which validates in a
 *          project and takes a drop at once; and every name it could not use
 *          is refused, naming why, before anything is written.
 * Description: The project is the live pipeline's model of a small project
 *              with the new screen's text added. The screen names come from
 *              the files' roots, so a screen the parser cannot read (no
 *              `<view>`) still holds its name.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { planInsert } from '../../src/editing/insert-element';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { planNewScreen, screenNamesOf } from '../../src/ui/new-screen';

const HERE = dirname(fileURLToPath(import.meta.url));
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const TEXTS = new Map([
  ['u8g2gl.xml', '<u8g2gl schema="0.7" name="n" version="1.0.0">\n  <targets>\n    <target name="host"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" /></target>\n  </targets>\n</u8g2gl>\n'],
  ['globals.xml', '<globals>\n  <fonts>\n    <builtin name="u8g2_font_6x10_tr" />\n  </fonts>\n</globals>\n'],
  ['screens/screen_main.xml', '<screen name="main">\n  <view>\n  </view>\n</screen>\n'],
  // A file whose name and screen differ, and one the parser cannot read: both still hold their names.
  ['screens/screen_odd.xml', '<screen name="status">\n  <view>\n  </view>\n</screen>\n'],
  ['screens/screen_bare.xml', '<screen name="bare">\n</screen>\n'],
]);
const FILES = [...TEXTS.keys()];

test('a new screen is screens/screen_<name>.xml, <screen name="<name>"> with an empty <view>, as init writes one', () => {
  const plan = planNewScreen(' home ', screenNamesOf(TEXTS), FILES);
  expect(plan).toEqual({
    ok: true,
    name: 'home',
    path: 'screens/screen_home.xml',
    text: '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="home">\n    <view>\n    </view>\n</screen>\n',
  });
  // Byte for byte the screen init writes, but for its name.
  const init = readFileSync(join(HERE, '..', '..', '..', 'cli', 'src', 'core', 'init', 'init-files.ts'), 'utf8');
  expect(init).toContain("'<?xml version=\"1.0\" encoding=\"UTF-8\"?>\\n' +\n        `<screen name=\"${SCREEN_NAME}\">\\n` +\n        '    <view>\\n' +\n        '    </view>\\n' +\n        '</screen>\\n'");
});

test('the new screen validates in the project, and the Palette can drop on it at once', () => {
  const plan = planNewScreen('home', screenNamesOf(TEXTS), FILES);
  if (!plan.ok) throw new Error(plan.reason);
  const texts = new Map([...TEXTS, [plan.path, plan.text]]);
  texts.delete('screens/screen_bare.xml');
  const base = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: plan.path });
  expect(base.errors, JSON.stringify(base.diagnostics)).toBe(0);
  expect(base.screen).toBe('home');
  const insert = planInsert({ tag: 'u8g2gl_label', file: plan.path, x: 4, y: 4, texts, base, assets: NO_ASSETS });
  expect(insert, insert.kind === 'refused' ? insert.reason : '').toMatchObject({ kind: 'insert' });
});

test('the screens hold the names their roots give, a screen with no <view> included', () => {
  expect([...screenNamesOf(TEXTS)].sort()).toEqual(['bare', 'main', 'status']);
});

test('a name New screen… cannot use is refused, naming why, before anything is written', () => {
  const names = screenNamesOf(TEXTS);
  const refused = (name: string): string => {
    const plan = planNewScreen(name, names, FILES);
    if (plan.ok) throw new Error(`${name} was accepted`);
    return plan.reason;
  };
  // None.
  expect(refused('  ')).toBe('A screen needs a name.');
  // §13.4's rule, the validator's own check: case, a leading digit, a double underscore, a reserved prefix, a keyword.
  expect(refused('Home')).toContain("Invalid name 'Home' for screen");
  expect(refused('2nd')).toContain('Names must match [a-z][a-z0-9_]*');
  expect(refused('a__b')).toContain('double underscores');
  expect(refused('u8g2gl_home')).toContain("Invalid name 'u8g2gl_home'");
  expect(refused('display')).toContain('It is reserved');
  expect(refused('class')).toContain("Invalid name 'class'");
  // A name a screen already has, whatever its file is called, and one with no <view>.
  expect(refused('main')).toBe("A screen is already named 'main'.");
  expect(refused('status')).toBe("A screen is already named 'status'.");
  expect(refused('bare')).toBe("A screen is already named 'bare'.");
  // A file that exists, though no screen has the name: never written over.
  expect(refused('odd')).toBe('screens/screen_odd.xml already exists: New screen… never writes over a file.');
});
