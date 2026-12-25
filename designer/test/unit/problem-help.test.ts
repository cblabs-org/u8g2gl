/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/problem-help.test.ts
 * Purpose: A Problems row's "Learn more": its address is the code's entry in
 *          the manual, its accessible name says which problem it explains,
 *          and a code with no entry has no link. The rows are the live
 *          pipeline's and a failed build's own.
 */

import { expect, test } from '@playwright/test';
import { parseBuildFailure, toProblemRows } from '../../src/pipeline/diagnostics';
import { runTextPipeline } from '../../src/pipeline/live-pipeline';
import { ProjectModelCache } from '../../src/project/project-model';
import { LEARN_MORE_LABEL, problemHelp } from '../../src/ui/problem-help';

const SCREEN = 'screens/screen_home.xml';
const NO_ASSETS = { fonts: new Map(), images: new Map(), diagnostics: [], failedFonts: new Set<string>(), failedImages: new Set<string>() };

test('a row links to its code’s entry, and the name says which problem it is', () => {
  const help = problemHelp({ code: 'U8G2GL_OFF_PANEL', file: SCREEN, line: 4, column: 9 });
  expect(help).toEqual({
    href: 'https://u8g2gl.com/help#off_panel',
    name: 'Learn more about U8G2GL_OFF_PANEL at screens/screen_home.xml:4:9',
  });
  // The words on screen come first in the name, so speaking them finds the link.
  expect(help?.name.startsWith(LEARN_MORE_LABEL)).toBe(true);
});

test('two rows of one code go to one entry under different names', () => {
  const first = problemHelp({ code: 'U8G2GL_UNKNOWN_FONT', file: SCREEN, line: 4, column: 9 });
  const second = problemHelp({ code: 'U8G2GL_UNKNOWN_FONT', file: SCREEN, line: 7, column: 9 });
  expect(second?.href).toBe(first?.href);
  expect(second?.name).not.toBe(first?.name);
});

test('a code with no entry has no link', () => {
  expect(problemHelp({ code: 'U8G2GL_NOT_A_CODE', file: SCREEN, line: 1, column: 1 })).toBeUndefined();
});

test('every row of a faulty project and of a failed build has a link', () => {
  const texts = new Map([
    ['u8g2gl.xml', '<u8g2gl schema="0.7" name="n" version="1.0.0">\n    <targets>\n        <target name="host" />\n    </targets>\n</u8g2gl>\n'],
    [SCREEN, '<screen name="home">\n    <view>\n        <u8g2gl_label name="a" x="1" y="1" width="9" height="9" font="nope" />\n    </view>\n</screen>\n'],
  ]);
  const live = runTextPipeline({ texts, cache: new ProjectModelCache(), assets: NO_ASSETS, activeFile: SCREEN }).diagnostics;
  const build = parseBuildFailure('error: widgets/wd_x/wd_x.cpp:12:5\n   expected expression');
  expect(live.length).toBeGreaterThan(1);
  expect(build.length).toBe(1);
  expect(toProblemRows([...live, ...build]).filter((row) => problemHelp(row) === undefined)).toEqual([]);
});
