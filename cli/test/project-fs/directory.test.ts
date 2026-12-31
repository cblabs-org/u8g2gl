/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/project-fs/directory.test.ts
 * Purpose: `DirectoryProjectFileSystem` never loses or silently replaces a
 *          file. Beyond the shared contract, which it passes with an observer
 *          and without, each safeguard has a test that fails when it is taken
 *          out: another program writing at each step of a save, each way a
 *          write can fail, a folder that goes away, and each limit on what may
 *          be written or deleted.
 * Description: On `MemoryDisk`, whose failures a test chooses. Generated output
 *              is compared with `writeGenerated()`'s, the CLI's own, on a real
 *              directory, from the same start.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { stampFingerprint } from '../../src/core/generator/fingerprint.js';
import { formatHeaderStamp, type GeneratedFile } from '../../src/core/generator/index.js';
import { DirectoryProjectFileSystem, SAMPLE_SET_PATH } from '../../src/core/project-fs/directory-project-file-system.js';
import type { ProjectFsEvent } from '../../src/core/project-fs/index.js';
import { newerSchemaOf } from '../../src/core/project-fs/newer-schema.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/core/schema/schema-version.js';
import { DiskProject, SAMPLE_SET_PATH as SERVER_SAMPLE_SET_PATH } from '../../src/node/design/disk-project.js';
import { writeGenerated } from '../../src/node/write-generated.js';
import { makeTempDir, removeTempDirs, writeFiles } from '../node/design/temp-project.js';
import { runProjectFsContract } from './contract.js';
import { MemoryDisk, type DiskOperation } from './memory-directory.js';

afterAll(removeTempDirs);

const runner = { describe, it, afterEach, expect };

runProjectFsContract(runner, 'a folder, observed', async (files) => {
  const disk = new MemoryDisk(files);
  const fs = new DirectoryProjectFileSystem(disk.root(), { createObserver: disk.createObserver });
  await fs.open();
  expect(await fs.follow()).toBe(true);
  return {
    fs,
    externalWrite: async (path, content) => disk.write(path, content),
    externalRemove: async (path) => disk.remove(path),
    dispose: async () => fs.stop(),
  };
}, { quietMs: 200 });

runProjectFsContract(runner, 'a folder, scanned when asked', async (files) => {
  const disk = new MemoryDisk(files);
  const fs = new DirectoryProjectFileSystem(disk.root(), { createObserver: () => undefined });
  await fs.open();
  expect(await fs.follow()).toBe(false);
  return {
    fs,
    externalWrite: async (path, content) => {
      disk.write(path, content);
      await fs.rescan();
    },
    externalRemove: async (path) => {
      disk.remove(path);
      await fs.rescan();
    },
    dispose: async () => fs.stop(),
  };
}, { quietMs: 20 });

const PROJECT = `<u8g2gl schema="${CURRENT_SCHEMA_VERSION}" name="p" version="1.0.0" />\n`;
const SCREEN = 'screens/screen_main.xml';
const START = { 'u8g2gl.xml': PROJECT, [SCREEN]: 'as read\n' };

// opened
// A file system on a disk, opened, with its events recorded; no observer.
async function opened(files: Readonly<Record<string, string>> = START): Promise<{ disk: MemoryDisk; fs: DirectoryProjectFileSystem; events: ProjectFsEvent[] }> {
  const disk = new MemoryDisk(files);
  const fs = new DirectoryProjectFileSystem(disk.root(), { createObserver: () => undefined });
  expect(await fs.open()).toEqual({ ok: true });
  const events: ProjectFsEvent[] = [];
  fs.watch((event) => events.push(event));
  return { disk, fs, events };
}

// versionOf
// A file's version, read as an editor reads it.
async function versionOf(fs: DirectoryProjectFileSystem, path: string): Promise<string> {
  const read = await fs.read(path);
  if (!read.ok) throw new Error(read.message);
  return read.version;
}

describe('a save never replaces what another program wrote', () => {
  it.each<DiskOperation>(['handle', 'writable', 'write'])('written just before the %s step: a conflict, and theirs is whole', async (step) => {
    const { disk, fs, events } = await opened();
    const expectedVersion = await versionOf(fs, SCREEN);
    disk.before(step, SCREEN, () => disk.write(SCREEN, 'theirs\n'));
    expect(await fs.write(SCREEN, 'mine\n', { expectedVersion })).toMatchObject({ ok: false, code: 'conflict' });
    expect(disk.text(SCREEN)).toBe('theirs\n');
    expect(events).toEqual([]);
  });

  it('deleted while it is being saved: a conflict, not a file brought back', async () => {
    const { disk, fs } = await opened();
    const expectedVersion = await versionOf(fs, SCREEN);
    disk.before('write', SCREEN, () => disk.remove(SCREEN));
    expect(await fs.write(SCREEN, 'mine\n', { expectedVersion })).toMatchObject({ ok: false, code: 'conflict', currentVersion: null });
    expect(disk.paths()).toEqual(['u8g2gl.xml']);
  });

  it.each<DiskOperation>(['makeFile', 'writable', 'write'])('a new file someone else makes just before the %s step is left as they made it', async (step) => {
    const { disk, fs } = await opened();
    disk.before(step, 'samples/a.json', () => disk.write('samples/a.json', '{"theirs":1}'));
    expect(await fs.write('samples/a.json', '{}', { expectedVersion: null })).toMatchObject({ ok: false, code: 'conflict' });
    expect(disk.text('samples/a.json')).toBe('{"theirs":1}');
  });

  it('a file that cannot be read is an error, never taken for a new one', async () => {
    const { disk, fs } = await opened();
    disk.fail('read', SCREEN, 'NotReadableError');
    expect(await fs.write(SCREEN, 'mine\n', { expectedVersion: null })).toMatchObject({ ok: false, code: 'unavailable' });
    expect(await fs.write(SCREEN, 'mine\n')).toMatchObject({ ok: false, code: 'unavailable' });
    expect(disk.text(SCREEN)).toBe('as read\n');
  });

  it('two saves at once, from two tabs: one lands, the other is refused', async () => {
    const { disk, fs } = await opened();
    const other = new DirectoryProjectFileSystem(disk.root(), { createObserver: () => undefined });
    const expectedVersion = await versionOf(fs, SCREEN);
    const outcomes = await Promise.all([fs.write(SCREEN, 'one\n', { expectedVersion }), other.write(SCREEN, 'two\n', { expectedVersion })]);
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
    expect(disk.text(SCREEN)).toBe(outcomes[0].ok ? 'one\n' : 'two\n');
  });

  it('a file replaced while it is being read is read again', async () => {
    const { disk, fs } = await opened();
    disk.before('read', SCREEN, () => disk.write(SCREEN, 'newer\n'));
    expect(await fs.read(SCREEN)).toMatchObject({ ok: true, text: 'newer\n' });
  });
});

describe('a write that fails leaves the old file whole, and says why', () => {
  it.each<[DiskOperation, string, RegExp]>([
    ['writable', 'NoModificationAllowedError', /another tab or program is using it/],
    ['write', 'QuotaExceededError', /not enough space on the disk/],
    ['close', 'QuotaExceededError', /not enough space on the disk/],
    ['close', 'AbortError', /could not be written/],
    ['writable', 'NotAllowedError', /did not allow it/],
  ])('%s fails with %s', async (step, name, words) => {
    const { disk, fs, events } = await opened();
    const expectedVersion = await versionOf(fs, SCREEN);
    disk.fail(step, SCREEN, name);
    const result = await fs.write(SCREEN, 'mine\n', { expectedVersion });
    expect(result).toMatchObject({ ok: false, code: 'unavailable', message: expect.stringMatching(words) });
    expect(disk.text(SCREEN)).toBe('as read\n');
    expect(events).toEqual([]);
    // The stream was given up, so the next save is not locked out, and it lands.
    disk.fail(step, SCREEN, undefined);
    expect(await fs.write(SCREEN, 'mine\n', { expectedVersion })).toMatchObject({ ok: true });
    expect(disk.text(SCREEN)).toBe('mine\n');
  });

  it('a new file that fails leaves neither an empty file nor empty folders', async () => {
    const { disk, fs } = await opened();
    disk.fail('close', 'widgets/a/a.xml', 'QuotaExceededError');
    expect(await fs.write('widgets/a/a.xml', '<widget />', { expectedVersion: null })).toMatchObject({ ok: false });
    expect(disk.paths()).toEqual([SCREEN, 'u8g2gl.xml']);
    expect(disk.folders()).toEqual(['screens']);
  });

  it('but a folder someone else has used meanwhile stays', async () => {
    const { disk, fs } = await opened();
    disk.fail('close', 'widgets/a/a.xml', 'QuotaExceededError');
    disk.before('close', 'widgets/a/a.xml', () => disk.write('widgets/a/notes.txt', 'theirs'));
    expect(await fs.write('widgets/a/a.xml', '<widget />', { expectedVersion: null })).toMatchObject({ ok: false });
    expect(disk.text('widgets/a/notes.txt')).toBe('theirs');
    expect(disk.text('widgets/a/a.xml')).toBeUndefined();
  });

  it('a name already taken by a folder is refused in words', async () => {
    const { fs } = await opened();
    expect(await fs.write('screens', 'x', { expectedVersion: null })).toMatchObject({ ok: false, code: 'unavailable', message: expect.stringContaining('name') });
    expect(await fs.write(`${SCREEN}/x.xml`, 'x', { expectedVersion: null })).toMatchObject({ ok: false, code: 'unavailable' });
  });
});

describe('a folder that cannot be used says so, and never looks empty', () => {
  it('permission withdrawn: every operation says it, nothing is reported removed, and it recovers', async () => {
    const { disk, fs, events } = await opened();
    const problems: (string | undefined)[] = [];
    fs.onProblemChange((problem) => problems.push(problem?.kind));
    disk.permission = 'prompt';
    await fs.rescan();
    expect(await fs.read(SCREEN)).toMatchObject({ ok: false, code: 'unavailable' });
    expect(await fs.list()).toMatchObject({ ok: false, code: 'unavailable' });
    expect(await fs.write(SCREEN, 'mine\n')).toMatchObject({ ok: false, code: 'unavailable' });
    expect(fs.problem?.kind).toBe('permission');
    expect(events).toEqual([]);

    disk.permission = 'granted';
    disk.write(SCREEN, 'changed meanwhile\n');
    await fs.rescan();
    expect(events).toEqual([{ kind: 'changed', path: SCREEN }]);
    expect(problems).toEqual(['permission', undefined]);
  });

  it('one protected file is not taken for a lost folder', async () => {
    const { disk, fs } = await opened();
    disk.fail('writable', SCREEN, 'NotAllowedError');
    expect(await fs.write(SCREEN, 'mine\n')).toMatchObject({ ok: false, code: 'unavailable' });
    await fs.list();
    expect(fs.problem).toBeUndefined();
  });

  it('the folder moved: unavailable, not "not found" or a conflict, no removals, and nothing made in its place', async () => {
    const { disk, fs, events } = await opened();
    const expectedVersion = await versionOf(fs, SCREEN);
    disk.removeRoot();
    await fs.rescan();
    expect(fs.problem).toMatchObject({ kind: 'missing', message: expect.stringContaining("'sketch'") });
    expect(await fs.read(SCREEN)).toMatchObject({ ok: false, code: 'unavailable' });
    expect(await fs.write(SCREEN, 'mine\n', { expectedVersion })).toMatchObject({ ok: false, code: 'unavailable' });
    expect(events).toEqual([]);
    disk.removeRoot(false);
    await fs.rescan();
    expect(fs.problem).toBeUndefined();
    expect(events).toEqual([]);
  });

  it('the folder going while it is being scanned reports no removals', async () => {
    const { disk, fs, events } = await opened();
    disk.before('file', SCREEN, () => disk.removeRoot());
    await fs.rescan();
    expect(events).toEqual([]);
    expect(fs.problem?.kind).toBe('missing');
  });

  it('a file that cannot be read stops the scan rather than losing it', async () => {
    const { disk, fs, events } = await opened();
    disk.write(SCREEN, 'other\n');
    disk.fail('read', SCREEN, 'NotReadableError');
    await fs.rescan();
    expect(events).toEqual([]);
    disk.fail('read', SCREEN, undefined);
    await fs.rescan();
    expect(events).toEqual([{ kind: 'changed', path: SCREEN }]);
  });
});

describe('following the folder', () => {
  it('a touch that changes nothing is no event; a read does not hide a change from the scan', async () => {
    const { disk, fs, events } = await opened();
    await versionOf(fs, SCREEN);
    disk.write(SCREEN, 'as read\n');
    await fs.rescan();
    expect(events).toEqual([]);
    disk.write(SCREEN, 'theirs!\n');
    expect(await fs.read(SCREEN)).toMatchObject({ text: 'theirs!\n' });
    await fs.rescan();
    expect(events).toEqual([{ kind: 'changed', path: SCREEN }]);
  });

  it('a change made between open() and follow() is reported', async () => {
    const { disk, fs, events } = await opened();
    disk.write('screens/screen_b.xml', '<screen />');
    await fs.follow();
    expect(events).toEqual([{ kind: 'added', path: 'screens/screen_b.xml' }]);
  });

  it('one event for our own write, observed or scanned, and never its temporary file', async () => {
    const disk = new MemoryDisk(START);
    const fs = new DirectoryProjectFileSystem(disk.root(), { createObserver: disk.createObserver });
    await fs.open();
    await fs.follow();
    const events: ProjectFsEvent[] = [];
    fs.watch((event) => events.push(event));
    const scans = [fs.write(SCREEN, 'mine\n'), fs.rescan(), fs.list()] as const;
    const [, , listing] = await Promise.all(scans);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await fs.rescan();
    expect(events).toEqual([{ kind: 'changed', path: SCREEN }]);
    expect(listing).toEqual({ ok: true, files: [SCREEN, 'u8g2gl.xml'] });
    fs.stop();
  });

  it('stops observing when the folder goes, so the page scans instead', async () => {
    const disk = new MemoryDisk(START);
    const fs = new DirectoryProjectFileSystem(disk.root(), { createObserver: disk.createObserver });
    await fs.open();
    expect(await fs.follow()).toBe(true);
    disk.removeRoot();
    await expect.poll(() => fs.problem?.kind).toBe('missing');
    expect(fs.observing).toBe(false);
  });
});

describe('what may be written and deleted', () => {
  it('lists what the design server lists for the same folder', async () => {
    const files = {
      ...START, 'globals.xml': '', 'notes.md': '', 'generated/ui.hpp': '', 'generated_editor/ui.hpp': '', '.git/config': '', 'node_modules/a/a.js': '',
      '.u8g2gl-design.lock': '', '.gitignore': '', 'widgets/generated/x.xml': '', 'docs/.git/x': '',
    };
    const dir = makeTempDir('directory-list');
    writeFiles(dir, files);
    const { fs } = await opened(files);
    expect(await fs.list()).toEqual(new DiskProject(dir).list());
  });

  it.each(['.git/hooks/pre-commit', 'node_modules/a.js', 'generated/ui.cpp', 'generated_editor/ui.cpp', '.u8g2gl-design.lock',
    '.GIT/hooks/pre-commit', '.Git/config', '.git./config', 'vendor/lib/.git/hooks/pre-commit', 'Node_Modules/x/index.js', 'widgets/node_modules/x.js'])('the editor cannot write %s', async (path) => {
    const { disk, fs } = await opened();
    expect(await fs.write(path, 'x')).toMatchObject({ ok: false, code: 'outside-project' });
    expect(disk.text(path)).toBeUndefined();
  });

  it('deletes a sample set at the version read, and nothing else', async () => {
    const { disk, fs, events } = await opened({ ...START, 'samples/a.json': '{}', 'samples/deep/b.json': '{}' });
    const version = await versionOf(fs, 'samples/a.json');
    for (const path of [SCREEN, 'u8g2gl.xml', 'samples/deep/b.json', 'samples/../u8g2gl.xml']) {
      expect(await fs.removeSampleSet(path, version)).toMatchObject({ ok: false, code: 'invalid-path' });
    }
    disk.write('samples/a.json', '{"theirs":1}');
    expect(await fs.removeSampleSet('samples/a.json', version)).toMatchObject({ ok: false, code: 'conflict' });
    expect(disk.text('samples/a.json')).toBe('{"theirs":1}');
    await fs.rescan();
    events.length = 0;
    expect(await fs.removeSampleSet('samples/a.json', await versionOf(fs, 'samples/a.json'))).toMatchObject({ ok: true });
    await fs.rescan();
    expect(events).toEqual([{ kind: 'removed', path: 'samples/a.json' }]);
    expect(disk.paths()).toEqual(['samples/deep/b.json', SCREEN, 'u8g2gl.xml']);
    expect(await fs.removeSampleSet('samples/a.json', version)).toMatchObject({ ok: false, code: 'not-found' });
    expect(SAMPLE_SET_PATH.source, "the design server's rule").toBe(SERVER_SAMPLE_SET_PATH.source);
  });

  it('writes, deletes and generates nothing in a project whose schema became newer, until it is not', async () => {
    const { disk, fs } = await opened({ ...START, 'samples/a.json': '{}' });
    const version = await versionOf(fs, 'samples/a.json');
    disk.write('u8g2gl.xml', PROJECT.replace(CURRENT_SCHEMA_VERSION, '99.0'));
    const refused = { ok: false, message: expect.stringContaining('read-only') };
    expect(await fs.write(SCREEN, 'mine\n')).toMatchObject(refused);
    expect(await fs.removeSampleSet('samples/a.json', version)).toMatchObject(refused);
    expect(await fs.writeOutput('generated', [stamped('ui.hpp')])).toMatchObject(refused);
    expect(disk.text(SCREEN)).toBe('as read\n');
    expect(disk.paths()).toEqual(['samples/a.json', SCREEN, 'u8g2gl.xml']);
    disk.write('u8g2gl.xml', PROJECT);
    expect(await fs.write(SCREEN, 'mine\n')).toMatchObject({ ok: true });
  });
});

describe('newerSchemaOf()', () => {
  it.each([
    [`<u8g2gl schema="${CURRENT_SCHEMA_VERSION}"/>`, undefined],
    ['<u8g2gl schema="0.4"/>', undefined],
    ['<u8g2gl schema="0.10"/>', undefined],
    ['<u8g2gl schema="1.0"/>', undefined],
    ['<u8g2gl schema="1.9"/>', '1.9'],
    ['<?xml version="1.0"?>\n<!-- schema="9.9" -->\n<u8g2gl name="x" schema="2.0"><future/></u8g2gl>', '2.0'],
    ['<u8g2gl schema="99.0"><unclosed', '99.0'],
    ['<u8g2gl/>', undefined],
    ['<u8g2gl schema="later"/>', undefined],
    ['', undefined],
  ])('%s', (xml, expected) => {
    expect(newerSchemaOf(xml)).toBe(expected);
  });
});

// stamped
// A generated file, as the generator marks one.
function stamped(path: string, body = ''): GeneratedFile {
  return { path, content: formatHeaderStamp({ source: 'u8g2gl.xml', schema: CURRENT_SCHEMA_VERSION, generator: '1.0.0', target: 'primary' }) + body };
}

describe('writeOutput()', () => {
  const MARKED = stamped('x').content;
  /** An output directory with a file of every kind the plan tells apart. */
  const OUTPUT: Readonly<Record<string, string>> = {
    'generated/ui.hpp': MARKED,
    'generated/ui.cpp': `${MARKED}// old\n`,
    'generated/ui_screen_gone.cpp': MARKED,
    'generated/old/deep/ui_older.cpp': MARKED,
    'generated/shared/ui_older.cpp': MARKED,
    'generated/shared/notes.md': 'mine\n',
    'generated/hand_written.cpp': '// my code\n',
    'generated/quoted.h': `// copied:\n${MARKED}`,
    'generated/bom.h': `\ufeff${MARKED}`,
  };
  const FILES = [stamped('ui.hpp'), stamped('ui.cpp', '// new\n'), stamped('sub/ui_new.cpp')];

  it('does to a folder what the CLI does, and reports the same changes', async () => {
    const dir = makeTempDir('directory-output');
    writeFiles(dir, { ...START, ...OUTPUT });
    mkdirSync(join(dir, 'generated/placeholder'));
    const { disk, fs, events } = await opened({ ...START, ...OUTPUT });
    disk.makeDirectory('generated/placeholder');
    const untouched = disk.modified('generated/ui.hpp');

    const changes = writeGenerated(join(dir, 'generated'), { files: FILES, diagnostics: [], errors: 0, warnings: 0 });
    expect(await fs.writeOutput('generated', FILES)).toEqual({ ok: true, changes });

    const onDisk = readdirSync(dir, { recursive: true, withFileTypes: true });
    const pathOf = (entry: { parentPath: string; name: string }): string => join(entry.parentPath, entry.name).slice(dir.length + 1);
    expect(disk.paths()).toEqual(onDisk.filter((entry) => entry.isFile()).map(pathOf).sort());
    expect(disk.folders()).toEqual(onDisk.filter((entry) => entry.isDirectory()).map(pathOf).sort());
    for (const path of disk.paths()) expect(disk.text(path)).toBe(readFileSync(join(dir, path), 'utf-8'));
    expect(existsSync(join(dir, 'generated/old'))).toBe(false);
    expect(disk.text('generated/hand_written.cpp')).toBe('// my code\n');
    expect(disk.modified('generated/ui.hpp'), 'an unchanged file is not rewritten').toBe(untouched);
    expect(events, 'generated files are not project source').toEqual([]);
  });

  it("refuses to replace an author's own file, before writing anything", async () => {
    const { disk, fs } = await opened({ ...START, 'generated/ui.cpp': '// mine\n' });
    expect(await fs.writeOutput('generated', FILES)).toMatchObject({ ok: false, changes: [], message: expect.stringContaining('generated/ui.cpp') });
    expect(disk.paths()).toEqual(['generated/ui.cpp', SCREEN, 'u8g2gl.xml']);
    expect(disk.text('generated/ui.cpp')).toBe('// mine\n');
    // An empty one, which a write cut off part-way leaves, is no obstacle.
    disk.write('generated/ui.cpp', '');
    expect(await fs.writeOutput('generated', FILES)).toMatchObject({ ok: true });
  });

  it('stops at a generated file somebody has edited, until told to replace it as it is now', async () => {
    const old = stampFingerprint(stamped('ui.cpp', '// old\n').content);
    const gone = stampFingerprint(MARKED);
    const { disk, fs } = await opened({ ...START, 'generated/ui.cpp': `${old}// mine\n`, 'generated/ui_screen_gone.cpp': `${gone}// mine too\n`, 'generated/ui.hpp': old });
    const before = disk.paths();
    const refused = await fs.writeOutput('generated', FILES);
    expect(refused).toEqual({
      ok: false,
      changes: [],
      message: 'Nothing was written, because generated/ui.cpp, generated/ui_screen_gone.cpp have been edited since U8G2GL generated them.',
      edited: [{ path: 'ui.cpp', version: expect.any(String) }, { path: 'ui_screen_gone.cpp', version: expect.any(String) }],
    });
    expect(disk.paths()).toEqual(before);
    const edited = refused.ok ? [] : (refused.edited ?? []);

    // --- Edited again since: what was agreed to is not what would be lost ---
    disk.write('generated/ui.cpp', `${old}// mine, and more\n`);
    const again = await fs.writeOutput('generated', FILES, edited);
    expect(again).toMatchObject({ ok: false, changes: [], edited: [{ path: 'ui.cpp' }, edited[1]] });
    expect(disk.text('generated/ui.cpp')).toBe(`${old}// mine, and more\n`);

    // --- Agreed to as it is ---
    expect(await fs.writeOutput('generated', FILES, again.ok ? [] : again.edited)).toMatchObject({ ok: true });
    expect(disk.text('generated/ui.cpp')).toBe(FILES[1]?.content);
    expect(disk.paths()).not.toContain('generated/ui_screen_gone.cpp');
  });

  it("an author's own file in the way comes before any edited one", async () => {
    const edited = `${stampFingerprint(MARKED)}// mine\n`;
    const { fs } = await opened({ ...START, 'generated/ui.cpp': '// mine\n', 'generated/ui.hpp': edited });
    const refused = await fs.writeOutput('generated', FILES);
    expect(refused).toMatchObject({ ok: false, message: expect.stringContaining('generated/ui.cpp, which U8G2GL did not generate') });
    expect(refused).not.toHaveProperty('edited');
  });

  it('stops at a file edited, or made, after the plan was drawn up', async () => {
    const { disk, fs } = await opened({ ...START, ...OUTPUT });
    disk.before('makeFile', 'generated/sub/ui_new.cpp', () => disk.write('generated/sub/ui_new.cpp', 'theirs'));
    expect(await fs.writeOutput('generated', FILES)).toMatchObject({ ok: false, changes: [{ path: 'ui.hpp', action: 'unchanged' }, { path: 'ui.cpp', action: 'updated' }] });
    expect(disk.text('generated/sub/ui_new.cpp')).toBe('theirs');

    disk.remove('generated/sub/ui_new.cpp');
    disk.before('makeFile', 'generated/sub/ui_new.cpp', () => disk.write('generated/ui_screen_gone.cpp', '// taken over by hand\n'));
    expect(await fs.writeOutput('generated', FILES)).toMatchObject({ ok: false, message: expect.stringContaining('not removed') });
    expect(disk.text('generated/ui_screen_gone.cpp')).toBe('// taken over by hand\n');
  });

  it('writes nothing when the output directory cannot be read, or belongs to another tool', async () => {
    const { disk, fs } = await opened({ ...START, ...OUTPUT });
    disk.fail('read', 'generated/notes.md', 'NotReadableError');
    disk.fail('read', 'generated/hand_written.cpp', 'NotReadableError');
    const before = disk.paths();
    expect(await fs.writeOutput('generated', FILES)).toMatchObject({ ok: false, changes: [] });
    for (const dir of ['.git', '.git/hooks', '.GIT/hooks', 'vendor/.git', 'node_modules', '..', '../elsewhere', '/tmp']) expect(await fs.writeOutput(dir, FILES)).toMatchObject({ ok: false, changes: [] });
    expect(disk.paths()).toEqual(before);
    await expect(fs.writeOutput('generated', [stamped('../ui.hpp')])).rejects.toThrow(/Refusing to write/);
  });

  it('an output directory elsewhere is project source, so its changes are events', async () => {
    const { disk, fs, events } = await opened({ ...START, 'ui/ui_old.cpp': MARKED });
    expect(await fs.writeOutput('ui', [stamped('ui.hpp')])).toMatchObject({ ok: true });
    await fs.rescan();
    expect(events).toEqual([{ kind: 'added', path: 'ui/ui.hpp' }, { kind: 'removed', path: 'ui/ui_old.cpp' }]);
    expect(disk.text(SCREEN)).toBe('as read\n');
  });
});

describe('createFiles(): a new project, all of it or none', () => {
  const FILES = [
    { path: 'src/u8g2gl/u8g2gl.xml', text: `<u8g2gl schema="${CURRENT_SCHEMA_VERSION}" name="a"/>` },
    { path: 'src/u8g2gl/screens/screen_main.xml', text: '<screen/>' },
    { path: 'board.ino', text: 'void loop() {}' },
  ];
  const start = (files: Readonly<Record<string, string>> = {}): { disk: MemoryDisk; fs: DirectoryProjectFileSystem } => {
    const disk = new MemoryDisk(files);
    return { disk, fs: new DirectoryProjectFileSystem(disk.root('board'), { createObserver: () => undefined }) };
  };

  it('writes every file, beside what the folder holds already', async () => {
    const { disk, fs } = start({ 'notes.txt': 'mine' });
    expect(await fs.createFiles(FILES)).toEqual({ ok: true });
    for (const { path, text } of FILES) expect(disk.text(path)).toBe(text);
    expect(disk.text('notes.txt')).toBe('mine');
  });

  it('names everything in the way, and then writes nothing', async () => {
    const { disk, fs } = start({ 'board.ino': 'mine', 'src/u8g2gl/screens/screen_main.xml': '' });
    expect(await fs.createFiles(FILES)).toEqual({ ok: false, present: ['src/u8g2gl/screens/screen_main.xml', 'board.ino'] });
    expect(disk.paths()).toEqual(['board.ino', 'src/u8g2gl/screens/screen_main.xml']);
  });

  it('a file where a folder must be, and a folder with a file\'s name, are in the way too', async () => {
    const { disk, fs } = start({ src: 'a file' });
    disk.makeDirectory('board.ino');
    expect(await fs.createFiles(FILES)).toEqual({ ok: false, present: ['src', 'board.ino'] });
    expect(disk.paths()).toEqual(['src']);
  });

  it.each([
    ['writable', 'NoModificationAllowedError'],
    ['write', 'QuotaExceededError'],
    ['close', 'QuotaExceededError'],
    ['makeFile', 'NotAllowedError'],
  ] as const)('%s fails on the last file: the folder is as it was', async (operation, error) => {
    const { disk, fs } = start({ 'notes.txt': 'mine' });
    const events: ProjectFsEvent[] = [];
    fs.watch((event) => events.push(event));
    disk.fail(operation, 'board.ino', error);
    const outcome = await fs.createFiles(FILES);
    expect(outcome).toMatchObject({ ok: false, left: [] });
    expect('message' in outcome ? outcome.message : '').toContain("'board.ino' could not be written");
    expect(disk.paths()).toEqual(['notes.txt']);
    expect(disk.folders()).toEqual([]);
    // Whoever watches hears that what was added has gone again.
    const paths = (kind: string): string[] => events.filter((event) => event.kind === kind).map((event) => event.path).sort();
    expect(paths('removed')).toEqual(paths('added'));
  });

  it('a file made meanwhile is not replaced, and stays', async () => {
    const { disk, fs } = start();
    disk.before('makeFile', 'src/u8g2gl/screens/screen_main.xml', () => disk.write('board.ino', 'theirs'));
    expect(await fs.createFiles(FILES)).toMatchObject({ ok: false, left: [] });
    expect(disk.paths()).toEqual(['board.ino']);
    expect(disk.text('board.ino')).toBe('theirs');
  });

  it('what somebody changed since it was written stays, and is named', async () => {
    const { disk, fs } = start();
    disk.fail('makeFile', 'board.ino', 'QuotaExceededError');
    disk.before('makeFile', 'board.ino', () => disk.write('src/u8g2gl/u8g2gl.xml', 'edited'));
    const outcome = await fs.createFiles(FILES);
    expect(outcome).toMatchObject({ ok: false, left: ['src', 'src/u8g2gl', 'src/u8g2gl/u8g2gl.xml'] });
    expect(disk.paths()).toEqual(['src/u8g2gl/u8g2gl.xml']);
    expect(disk.text('src/u8g2gl/u8g2gl.xml')).toBe('edited');
  });

  it('a folder that cannot be read is written nothing', async () => {
    const { disk, fs } = start();
    disk.permission = 'prompt';
    expect(await fs.createFiles(FILES)).toMatchObject({ ok: false, message: expect.stringContaining('nothing was written') as string });
    disk.permission = 'granted';
    expect(disk.paths()).toEqual([]);
  });

  it('a path out of the folder is a programmer error', async () => {
    const { fs } = start();
    await expect(fs.createFiles([{ path: '../a', text: '' }])).rejects.toThrow();
  });
});
