/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/find-project.test.ts
 * Purpose: Where `design`, `validate` and `generate` look for a project when
 *          given no path (A-1 WO3): the folder itself, else a sketch's
 *          `src/u8g2gl/`, said in one line; an explicit path always wins.
 * Description: `findProject()` over temporary folders. The commands' use of it
 *              is in test/integration/init.test.ts and sketch-host-compile.
 */

import { basename, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { findProject, SKETCH_PROJECT_DIR } from '../../src/node/find-project.js';
import { makeTempDir, removeTempDirs, writeFiles } from './design/temp-project.js';

afterAll(removeTempDirs);

const NOTE = 'Using the U8G2GL project in src/u8g2gl/ (there is no u8g2gl.xml here).';

describe('findProject()', () => {
  it('finds a sketch\'s src/u8g2gl/ and says so', () => {
    const dir = makeTempDir('find');
    writeFiles(dir, { [`${SKETCH_PROJECT_DIR}/u8g2gl.xml`]: '<project/>' });
    expect(findProject(undefined, dir)).toEqual({ path: 'src/u8g2gl', note: NOTE });
  });

  it('prefers the folder\'s own u8g2gl.xml, with no note', () => {
    const dir = makeTempDir('find');
    writeFiles(dir, { 'u8g2gl.xml': '<project/>', [`${SKETCH_PROJECT_DIR}/u8g2gl.xml`]: '<project/>' });
    expect(findProject(undefined, dir)).toEqual({ path: '.' });
  });

  it.each(['.', './'])('a sketch given as %s is found as with no path', (given) => {
    const dir = makeTempDir('find');
    writeFiles(dir, { [`${SKETCH_PROJECT_DIR}/u8g2gl.xml`]: '<project/>' });
    expect(findProject(given, dir)).toEqual({ path: 'src/u8g2gl', note: NOTE });
  });

  it.each(['sketch', 'sketch/', './sketch', '../PARENT/sketch', 'ABSOLUTE/sketch'])(
    'a sketch folder named as %s is found, and the line names the folder',
    (template) => {
      const dir = makeTempDir('find');
      writeFiles(dir, { [`sketch/${SKETCH_PROJECT_DIR}/u8g2gl.xml`]: '<project/>' });
      const given = template.replace('PARENT', basename(dir)).replace('ABSOLUTE', dir);
      const folder = given.replace(/\/$/, '');
      expect(findProject(given, dir)).toEqual({
        path: `${folder}/src/u8g2gl`,
        note: `Using the U8G2GL project in ${folder}/src/u8g2gl/ (there is no u8g2gl.xml in ${folder}).`,
      });
    },
  );

  it.each(['plain', 'plain/', 'both', 'both/', 'neither', 'neither/', 'missing', 'plain/u8g2gl.xml', 'sketch/src/u8g2gl', 'sketch/src/u8g2gl/u8g2gl.xml'])(
    'uses %s exactly as typed, with no line',
    (given) => {
      const dir = makeTempDir('find');
      writeFiles(dir, {
        'plain/u8g2gl.xml': '<project/>',
        'both/u8g2gl.xml': '<project/>',
        [`both/${SKETCH_PROJECT_DIR}/u8g2gl.xml`]: '<project/>',
        'neither/notes.txt': '',
        [`sketch/${SKETCH_PROJECT_DIR}/u8g2gl.xml`]: '<project/>',
      });
      expect(findProject(given, dir)).toEqual({ path: given });
    },
  );

  it('with neither, the folder itself, so the command\'s own "not a project" message is the one seen', () => {
    expect(findProject(undefined, join(makeTempDir('find')))).toEqual({ path: '.' });
  });
});
