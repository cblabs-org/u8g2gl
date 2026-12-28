/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/init/init-files.test.ts
 * Purpose: The rules both starters of a project share: which folder names the
 *          Arduino IDE opens, the project name a folder gives, and that what
 *          `u8g2gl init` puts on disk is `layoutFiles()` and nothing else, so
 *          the designer, which writes the same call's files, writes the same
 *          project.
 * Description: `runInitCommand` in-process, on folders under cli/tmp/. The
 *              text of each file is test/node/init-command.test.ts's.
 */

import { readdirSync, readFileSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import { join, relative } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { isSketchName, layoutFiles, projectNameOf, type InitLayout } from '../../src/core/init/init-files.js';
import { runInitCommand } from '../../src/node/init-command.js';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';

afterAll(removeTempDirs);

describe('isSketchName()', () => {
  it.each(['a', '_a', '9lives', 'My.Board-2', 'a'.repeat(63)])('takes %j', (name) => expect(isSketchName(name)).toBe(true));
  it.each(['', '-a', '.a', 'my board', 'café', 'a/b', 'a'.repeat(64)])('refuses %j', (name) => expect(isSketchName(name)).toBe(false));
});

describe('projectNameOf()', () => {
  it.each([
    ['board', 'board'],
    ['My-Board', 'my_board'],
    ['2024', 'project_2024'],
  ])('%j gives %j', (folder, name) => expect(projectNameOf(folder)).toBe(name));
});

describe('what init writes is layoutFiles()', () => {
  it.each(['plain', 'arduino', 'platformio'] as const)('%s, byte for byte', (layout: InitLayout) => {
    const root = join(makeTempDir('init'), 'My-Board');
    const io = { out: () => undefined, err: () => undefined };
    expect(runInitCommand({ dir: root, name: undefined, display: undefined, layout }, false, io, '.')).toBe(0);
    const written = (readdirSync(root, { recursive: true, withFileTypes: true }) as Dirent[])
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => ({ path: relative(root, path).split('\\').join('/'), text: readFileSync(path, 'utf8') }));
    const byPath = (a: { path: string }, b: { path: string }): number => (a.path < b.path ? -1 : 1);
    expect(written.sort(byPath)).toEqual([...layoutFiles(layout, projectNameOf('My-Board'), undefined, 'My-Board')].sort(byPath));
  });
});
