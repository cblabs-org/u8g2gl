/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/image-import-files.test.ts
 * Purpose: An imported image's files and what a changed size does, without a
 *          browser: free names, writes that stop part way, reading them back,
 *          and which elements change or refuse.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { applyEdits } from '../../../cli/src/core/cst/index';
import { writeXbm } from '../../../cli/src/core/images/index';
import { InMemoryProjectFileSystem } from '../../../cli/src/core/project-fs/in-memory-project-file-system';
import { freeStem, readAdjustable, settingsPathOf, writeNewImage } from '../../src/image-import/image-files';
import { fingerprint, writeSettings, type SettingsFile } from '../../src/image-import/import-settings';
import { planSizeChange } from '../../src/image-import/size-change';
import { ProjectModelCache } from '../../src/project/project-model';

const IMAGE = { width: 8, height: 2, bytes: [0xff, 0x0f] };
const SETTINGS: SettingsFile = {
  original: 'logo.png',
  fingerprint: fingerprint(IMAGE),
  settings: { crop: { x: 0, y: 0, width: 8, height: 2 }, width: 8, height: 2, brightness: 0, contrast: 0, threshold: 128, method: 'threshold', invert: false },
};
const ORIGINAL = { png: new Uint8Array([1, 2, 3]), settings: SETTINGS };

test('a name whose file exists, in any of the three places, gets the next free number for all of them', async () => {
  for (const taken of ['images/logo.xbm', 'images/originals/logo.png', 'images/originals/Logo.JSON']) {
    expect(await freeStem(new InMemoryProjectFileSystem({ [taken]: 'x' }), 'logo')).toEqual({ stem: 'logo_2' });
  }
  const both = new InMemoryProjectFileSystem({ 'images/logo.xbm': 'x', 'images/originals/logo_2.json': 'x' });
  expect(await freeStem(both, 'logo')).toEqual({ stem: 'logo_3' });
});

test('a new image is read back to be adjusted, and its settings name the kept picture by its stem', async () => {
  const fs = new InMemoryProjectFileSystem();
  expect(await writeNewImage(fs, 'logo_2', IMAGE, ORIGINAL)).toEqual({ ok: true, src: 'images/logo_2.xbm' });
  expect(settingsPathOf('images/logo_2.xbm')).toBe('images/originals/logo_2.json');
  // Another folder's file of the same name is not the imported one.
  expect(settingsPathOf('icons/logo_2.xbm')).toBeUndefined();
  expect(settingsPathOf('images/icons/logo_2.xbm')).toBeUndefined();
  const read = await readAdjustable(fs, 'images/logo_2.xbm');
  expect(read).toMatchObject({ settings: { original: 'logo_2.png' }, image: IMAGE });
});

test('a write that fails stops there and says what was written; nothing is replaced', async () => {
  const fs = new InMemoryProjectFileSystem({ 'images/originals/logo.json': 'mine' });
  expect(await writeNewImage(fs, 'logo', IMAGE, ORIGINAL)).toMatchObject({ ok: false, path: 'images/originals/logo.json', written: ['images/originals/logo.png'] });
  expect(await fs.read('images/originals/logo.json')).toMatchObject({ text: 'mine' });
  expect((await fs.read('images/logo.xbm')).ok).toBe(false);
});

test('adjusting says why: no settings, damaged settings, or no kept picture', async () => {
  const reason = async (files: Record<string, string>): Promise<string> => {
    const read = await readAdjustable(new InMemoryProjectFileSystem(files), 'images/logo.xbm');
    return 'reason' in read ? read.reason : '';
  };
  const xbm = { 'images/logo.xbm': writeXbm('logo', IMAGE) };
  expect(await reason(xbm)).toContain('images/originals/logo.json could not be read');
  expect(await reason({ ...xbm, 'images/originals/logo.json': '{' })).toContain('damaged');
  expect(await reason({ ...xbm, 'images/originals/logo.json': writeSettings(SETTINGS) })).toContain('images/originals/logo.png, could not be read');
});

const view = (root: string, elements: string): string => `${root}\n  <view>\n${elements}  </view>\n</${root.slice(1).split(/[ >]/)[0]}>\n`;
const xbmElement = (name: string, extra = 'width="8" height="2"', src = 'logo'): string => `    <u8g2gl_xbm name="${name}" x="0" y="0" ${extra} src="${src}" />\n`;
const FRAME = (defaults = ''): string =>
  `<widget name="frame" extends="u8g2gl_obj">\n  <api>\n    <prop name="icon" type="image"${defaults} />\n  </api>\n  <view>\n    <u8g2gl_xbm name="inner" x="0" y="0" width="8" height="2" src="$icon" />\n  </view>\n</widget>\n`;

// plan
// The size change for `logo` to 16 by 4 over some documents.
function plan(files: Record<string, string>, names: readonly string[] = ['logo']) {
  const texts = new Map(Object.entries(files));
  const { manifests } = new ProjectModelCache().build(texts);
  return planSizeChange({ texts, manifests, names, width: 16, height: 4 });
}

test('every element using the image changes, in screens and widget templates, by file, and only where it differs', () => {
  const files = {
    'screens/a.xml': view('<screen name="a">', xbmElement('one') + xbmElement('other', 'width="8" height="2"', 'else')),
    'screens/b.xml': view('<screen name="b">', xbmElement('two', 'width="16" height="2"') + xbmElement('same', 'width="16" height="4"')),
    'widgets/badge/badge.xml': view('<widget name="badge" extends="u8g2gl_obj">', xbmElement('three')),
  };
  const planned = plan(files);
  expect(planned.ok).toBe(true);
  if (!planned.ok) return;
  expect(planned.files.map(({ file, elements }) => [file, elements])).toEqual([
    ['screens/a.xml', ['one']],
    ['screens/b.xml', ['two']],
    ['widgets/badge/badge.xml', ['three']],
  ]);
  const a = planned.files[0]!;
  expect(applyEdits(files['screens/a.xml'], a.edits)).toContain('name="one" x="0" y="0" width="16" height="4" src="logo"');
  expect(applyEdits(files['screens/a.xml'], a.edits)).toContain('name="other" x="0" y="0" width="8" height="2"');
});

test('a size that is bound, from a constant or a prop, or an expression, is refused, naming the element', () => {
  for (const [extra, reason] of [
    ['width="8" height="2" bind_width="n"', 'its width is bound'],
    ['width="#w" height="2"', 'from a constant'],
    ['width="8" height="$h"', 'from a prop'],
    ['width="4+4" height="2"', 'not a plain number'],
    ['height="2"', 'no width written'],
  ] as const) {
    const planned = plan({ 'screens/a.xml': view('<screen name="a">', xbmElement('one', extra)) });
    expect(planned, extra).toMatchObject({ ok: false });
    expect(planned.ok ? '' : planned.reason, extra).toContain("'one' in screens/a.xml");
    expect(planned.ok ? '' : planned.reason, extra).toContain(reason);
  }
});

test('an image that reaches an element through a widget’s prop is refused, by instance or by default', () => {
  const instance = view('<screen name="a">', '    <frame name="f" x="0" y="0" width="20" height="20" icon="logo" />\n');
  const cases: Record<string, string>[] = [{ 'widgets/frame/frame.xml': FRAME(), 'screens/a.xml': instance }, { 'widgets/frame/frame.xml': FRAME(' default="logo"') }];
  for (const files of cases) {
    const planned = plan(files);
    expect(planned.ok ? '' : planned.reason).toContain("'inner' in widgets/frame/frame.xml takes the image from the frame prop 'icon'");
  }
});

test('a second name for the same file changes too, and a broken file that names the image stops it', () => {
  const two = plan({ 'screens/a.xml': view('<screen name="a">', xbmElement('one', undefined, 'again')) }, ['logo', 'again']);
  expect(two.ok && two.files[0]?.elements).toEqual(['one']);
  const broken = plan({ 'screens/a.xml': '<screen name="a"><view><u8g2gl_xbm src="logo"' });
  expect(broken.ok ? '' : broken.reason).toContain('screens/a.xml is not well-formed');
});
