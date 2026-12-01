/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/new-widget.test.ts
 * Purpose: New widget… (ui_spec §7.2, E-4 Q3a) on text: the manifest it writes
 *          parses and validates in a project, the palette can place it at
 *          once, and a name or size it could not use is refused before
 *          anything is written.
 * Description: The project is the live pipeline's model of a small project,
 *              with the new manifest's text added to it.
 */

import { expect, test } from '@playwright/test';
import { planInsert } from '../../src/editing/insert-element';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { planNewWidget } from '../../src/ui/new-widget';

const SCREEN = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };
const TEXTS = new Map([
  ['u8g2gl.xml', '<u8g2gl schema="0.7" name="n" version="1.0.0">\n  <targets>\n    <target name="host" setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R0" />\n  </targets>\n</u8g2gl>\n'],
  ['globals.xml', '<globals>\n</globals>\n'],
  [SCREEN, '<screen name="home">\n  <view>\n  </view>\n</screen>\n'],
  ['widgets/wd_old/wd_old.xml', '<widget name="wd_old">\n  <api />\n  <view />\n</widget>\n'],
]);
const CAP = { width: 128, height: 64 };

// model
// The project's model now.
function model(texts: ReadonlyMap<string, string> = TEXTS) {
  return runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN }).model;
}

test('a new widget is an empty <api> and <view> that validates, and the palette can place it at once', () => {
  const plan = planNewWidget(' wd_new ', { width: 40, height: 12 }, model().manifests, [...TEXTS.keys()], CAP);
  expect(plan).toMatchObject({ ok: true, name: 'wd_new', path: 'widgets/wd_new/wd_new.xml', frame: { width: 40, height: 12 } });
  if (!plan.ok) return;
  expect(plan.text).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<widget name="wd_new">\n    <api>\n    </api>\n    <view>\n    </view>\n</widget>\n');
  const texts = new Map([...TEXTS, [plan.path, plan.text]]);
  const base = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN });
  expect(base.errors, JSON.stringify(base.diagnostics)).toBe(0);
  const insert = planInsert({ tag: 'wd_new', file: SCREEN, x: 4, y: 4, texts, base, assets: NO_ASSETS });
  expect(insert, insert.kind === 'refused' ? insert.reason : '').toMatchObject({ kind: 'insert' });
  // Opened, it is in widget context on the free frame its size asked for.
  const opened = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: plan.path, frameOf: () => ({ kind: 'free', ...plan.frame, values: {} }) });
  expect(opened.widget?.tag).toBe('wd_new');
  expect(opened.display).toEqual({ width: 40, height: 12 });
});

test('a name §13.4 forbids, one an element has, or a taken directory is refused; so is a size past the cap', () => {
  const manifests = model().manifests;
  const files = [...TEXTS.keys(), 'widgets/wd_taken/notes.txt'];
  const refused = (name: string, size = { width: 10, height: 10 }): string => {
    const plan = planNewWidget(name, size, manifests, files, CAP);
    return plan.ok ? '' : plan.reason;
  };
  expect(refused('')).toBe('A widget needs a name.');
  expect(refused('Bad')).toContain('[a-z][a-z0-9_]*');
  expect(refused('ui_bar')).toContain("reserved prefix 'ui_'");
  expect(refused('class')).toContain('C++ reserved keyword');
  expect(refused('wd_old')).toContain('already an element');
  expect(refused('u8g2gl_label')).toContain("reserved prefix 'u8g2gl_'");
  expect(refused('wd_taken')).toBe('widgets/wd_taken/ already exists.');
  expect(refused('wd_ok', { width: 129, height: 10 })).toContain('width is a whole number from 1 to 128');
  expect(refused('wd_ok', { width: 10, height: 0 })).toContain('height');
  expect(refused('wd_ok', { width: 10.5, height: 3 })).toContain('width');
});
