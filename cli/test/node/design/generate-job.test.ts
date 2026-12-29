/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/generate-job.test.ts
 * Purpose: Generate in the local designer (U-5 WO2), over real HTTP against
 *          the server `u8g2gl design` starts: it writes byte for byte what the
 *          built CLI's `generate` writes, and it lets no web page do more. A
 *          missing or wrong token, a wrong Host, a path from the page, a file
 *          the author wrote, an output directory outside the project or in
 *          another tool's, and a project with errors each write nothing. It
 *          waits its turn, and its files start nothing in the watcher.
 * Description: Each test starts a session on port 0 against a temporary copy
 *              of a fixture. "Wrote nothing" compares every file under the
 *              directory holding the project before and after, so a write
 *              beside the project is caught too.
 */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ServedProjectFileSystem, type ProjectFsEvent } from '../../../src/core/project-fs/index.js';
import { DirectoryProjectFileSystem } from '../../../src/core/project-fs/directory-project-file-system.js';
import { GENERATED_MARKER } from '../../../src/core/generator/header.js';
import type { StoppedToAsk } from '../../../src/core/generator/write-plan.js';
import { startOrAttach } from '../../../src/node/design/design-command.js';
import type { DesignServer } from '../../../src/node/design/design-server.js';
import type { GenerateJobResult } from '../../../src/node/design/generate-job.js';
import { LOCK_FILE_NAME } from '../../../src/node/design/ignored-paths.js';
import { MemoryDisk } from '../../project-fs/memory-directory.js';
import { createTestEventSource } from '../../project-fs/test-event-source.js';
import { untilWatcherLive } from '../../project-fs/watcher-live.js';
import { makeTempDir, removeTempDirs, writeFiles } from './temp-project.js';

const CLI = resolve(__dirname, '../../../dist/node/cli.js');
const FIXTURES = resolve(__dirname, '../../generator/fixtures');
const EXAMPLES = resolve(__dirname, '../../../../examples');
const FIRST_SCREEN = join(EXAMPLES, '01_FirstScreen', 'src', 'u8g2gl');

let stop: (() => Promise<void>) | undefined;
let server: DesignServer;
/** The directory holding the project, so a write beside the project is seen. */
let outer = '';
let project = '';

afterEach(async () => {
  await stop?.();
  stop = undefined;
});
afterAll(removeTempDirs);

// open
// A session, as `u8g2gl design` starts it, on a copy of a project with no
// generated output and `extra` written over it.
async function open(source = FIRST_SCREEN, extra: Readonly<Record<string, string>> = {}): Promise<void> {
  copy(source, extra);
  const session = await startOrAttach(project, 0);
  if (session.kind !== 'started') throw new Error(`the session was ${session.kind}`);
  ({ server, stop } = session);
}

// copy
// The project copy alone, for a test that arranges the disk before the server.
function copy(source: string, extra: Readonly<Record<string, string>> = {}): void {
  outer = makeTempDir('generate-job');
  project = join(outer, 'project');
  cpSync(source, project, { recursive: true, filter: (path) => !/\/(generated|expected|expected_editor)$/.test(path) });
  writeFiles(project, extra);
}

// tree
// Every file under a directory with its bytes, symlinks not followed, the lock left out.
function tree(root: string, prefix = ''): Record<string, string> {
  const found: Record<string, string> = {};
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(found, tree(root, path));
    else if (entry.isFile() && entry.name !== LOCK_FILE_NAME) found[path] = readFileSync(join(root, path), 'latin1');
  }
  return found;
}

// post
// `POST /api/build/generate` with the session's token.
function post(body?: string): Promise<Response> {
  return fetch(`http://127.0.0.1:${server.port}/api/build/generate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${server.token}` },
    ...(body === undefined ? {} : { body }),
  });
}

// finished
// A submitted job's final record, polled as the page polls it.
async function finished(response: Response): Promise<{ status: string; error?: string; result?: GenerateJobResult }> {
  expect(response.status).toBe(202);
  const { id } = (await response.json()) as { id: string };
  for (let i = 0; i < 1000; i++) {
    const polled = await fetch(`http://127.0.0.1:${server.port}/api/build/${id}`, { headers: { Authorization: `Bearer ${server.token}` } });
    const record = (await polled.json()) as { status: string; result?: GenerateJobResult };
    if (record.status === 'succeeded' || record.status === 'failed') return record;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('the job did not finish');
}

// generate
// One Generate, from request to result.
async function generate(): Promise<GenerateJobResult> {
  const { result } = await finished(await post());
  if (result === undefined) throw new Error('the job has no result');
  return result;
}

// expectNothingWritten
// Generates, expects a refusal, and that no file anywhere changed.
async function expectNothingWritten(message: RegExp): Promise<GenerateJobResult> {
  const before = tree(outer);
  const result = await generate();
  expect(result.ok).toBe(false);
  expect(result.ok ? '' : result.message).toMatch(message);
  expect(tree(outer)).toEqual(before);
  return result;
}

// withOutput
// The first example's project file with an `<output dir>`.
function withOutput(dir: string): Record<string, string> {
  const text = readFileSync(join(FIRST_SCREEN, 'u8g2gl.xml'), 'utf8');
  const without = text.replace(/\s*<output [^>]*\/>/, '');
  return { 'u8g2gl.xml': without.replace('</u8g2gl>', `    <output dir="${dir}" />\n</u8g2gl>`) };
}

describe('what it writes', () => {
  const PROJECTS: ReadonlyArray<readonly [string, string, Record<string, string>]> = [
    ['the first example', FIRST_SCREEN, {}],
    ['widgets with C++', join(FIXTURES, 'hybrid-project'), {}],
    ['compiled fonts and images', join(FIXTURES, 'emit-project'), {}],
    ['an output directory of its own', FIRST_SCREEN, withOutput('firmware/ui')],
  ];
  it.each(PROJECTS)('is byte for byte what `u8g2gl generate` writes: %s', async (_name, source, extra) => {
    // --- Step 1: The command, on one copy ---
    copy(source, extra);
    const run = spawnSync(process.execPath, [CLI, 'generate', project, '--json'], { encoding: 'utf8' });
    expect(run.status, run.stdout).toBe(0);
    const command = { files: (JSON.parse(run.stdout) as { files: unknown[] }).files, tree: tree(project) };

    // --- Step 2: The designer, on another ---
    await open(source, extra);
    const result = await generate();
    expect(result).toMatchObject({ ok: true, changes: command.files });
    expect(command.files.length).toBeGreaterThan(5);
    expect(tree(project)).toEqual(command.tree);

    // --- Step 3: And the command then finds nothing to do ---
    const check = spawnSync(process.execPath, [CLI, 'generate', project, '--check'], { encoding: 'utf8' });
    expect(check.status, check.stdout).toBe(0);
  });

  it('says what was created, updated, unchanged and deleted, and deletes only what it generated', async () => {
    await open();
    await generate();
    writeFiles(project, {
      'generated/ui.hpp': `${GENERATED_MARKER}\n// an older one\n`,
      'generated/old/ui_screen_gone.cpp': `${GENERATED_MARKER}\n`,
      'generated/notes.txt': 'mine\n',
    });
    const result = await generate();
    if (!result.ok) throw new Error(result.message);
    const by = (action: string): string[] => result.changes.filter((change) => change.action === action).map((change) => change.path);
    expect(by('created')).toEqual([]);
    expect(by('updated')).toEqual(['ui.hpp']);
    expect(by('deleted')).toEqual(['old/ui_screen_gone.cpp']);
    expect(by('unchanged').length).toBeGreaterThan(5);
    expect(existsSync(join(project, 'generated/old'))).toBe(false);
    expect(readFileSync(join(project, 'generated/notes.txt'), 'utf8')).toBe('mine\n');
  });

  it('reads the disk, not the page: a saved change is in the next Generate', async () => {
    await open();
    await generate();
    const saved = await fetch(`http://127.0.0.1:${server.port}/api/file?path=globals.xml`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${server.token}` },
      body: readFileSync(join(project, 'globals.xml'), 'utf8').replace('<subjects>', '<subjects>\n        <int name="added_later" value="3" />'),
    });
    expect(saved.status).toBe(200);
    expect(await generate()).toMatchObject({ ok: true });
    expect(readFileSync(join(project, 'generated/ui.hpp'), 'utf8')).toContain('added_later');
  });
});

describe('who may ask', () => {
  it('refuses a missing or wrong token, and writes nothing', async () => {
    await open();
    const before = tree(outer);
    const wrong = `${server.token.slice(0, -1)}${server.token.endsWith('0') ? '1' : '0'}`;
    for (const headers of [{}, { Authorization: `Bearer ${wrong}` }, { Authorization: server.token }] as Record<string, string>[]) {
      const response = await fetch(`http://127.0.0.1:${server.port}/api/build/generate`, { method: 'POST', headers });
      expect(response.status).toBe(403);
    }
    await server.builds.idle();
    expect(tree(outer)).toEqual(before);
  });

  it('refuses the right token under another Host name, and writes nothing (DNS rebinding)', async () => {
    await open();
    const before = tree(outer);
    const status = await new Promise<number>((done, reject) => {
      const headers = { Host: `evil.example:${server.port}`, Authorization: `Bearer ${server.token}` };
      const request = httpRequest({ host: '127.0.0.1', port: server.port, method: 'POST', path: '/api/build/generate', headers }, (response) => {
        response.resume();
        done(response.statusCode ?? 0);
      });
      request.on('error', reject);
      request.end();
    });
    expect(status).toBe(403);
    await server.builds.idle();
    expect(tree(outer)).toEqual(before);
  });

  it('takes nothing from the page but the edited files to replace: a request with any other body writes nothing', async () => {
    await open();
    const before = tree(outer);
    for (const body of ['{"outputDir":"../elsewhere"}', '{"path":"/tmp"}', '{}', 'null', '{"replace":["ui.hpp"]}', '{"replace":[{"path":"ui.hpp"}]}', '{"replace":[],"outputDir":"x"}', '{"replace":[{"path":"ui.hpp","version":"1","content":"x"}]}']) {
      expect(await finished(await post(body)), body).toMatchObject({ status: 'failed', error: expect.stringContaining('takes no parameters') });
    }
    expect(tree(outer)).toEqual(before);
  });
});

describe('what it will not touch', () => {
  it('keeps a file with no GENERATED marker, names it, and writes nothing else either', async () => {
    await open(FIRST_SCREEN, { 'generated/ui.hpp': '#pragma once\n// written by hand\n' });
    await expectNothingWritten(/^Nothing was written, because Generate would replace generated\/ui\.hpp, which U8G2GL did not generate\. Move or rename it, then generate again\.$/);
  });

  it('names every such file, and passes over an empty one, which holds no work', async () => {
    await open(FIRST_SCREEN, { 'generated/ui.hpp': 'mine', 'generated/ui.cpp': 'mine' });
    await expectNothingWritten(/generated\/ui\.(hpp|cpp), generated\/ui\.(hpp|cpp), .* rename them/);
    writeFiles(project, { 'generated/ui.hpp': '', 'generated/ui.cpp': '' });
    expect(await generate()).toMatchObject({ ok: true });
  });

  it('refuses in the words the folder in the hosted designer uses', async () => {
    const mine = { 'generated/ui.hpp': 'mine' };
    await open(FIRST_SCREEN, mine);
    const local = await generate();
    const folder = new DirectoryProjectFileSystem(new MemoryDisk(mine).root());
    await folder.open();
    const hosted = await folder.writeOutput('generated', [{ path: 'ui.hpp', content: `${GENERATED_MARKER}\n` }]);
    expect(local.ok).toBe(false);
    expect(local).toMatchObject({ message: (hosted as { message: string }).message });
  });

  it.each(['..', '../elsewhere', '/tmp/u8g2gl-elsewhere', 'a/../../elsewhere'])('refuses the output directory %s', async (dir) => {
    await open(FIRST_SCREEN, withOutput(dir));
    await expectNothingWritten(/^Generation refused: 1 error/);
  });

  it.each(['.git', '.git/hooks', '.GIT/hooks', 'node_modules/pkg', 'vendor/.git'])("refuses another tool's directory, %s", async (dir) => {
    await open(FIRST_SCREEN, withOutput(dir));
    await expectNothingWritten(/^Nothing was written: .* belongs to another tool/);
  });

  it('refuses an output directory that is a symlink out of the project, or beneath one', async () => {
    for (const dir of ['generated', 'link/ui']) {
      copy(FIRST_SCREEN, withOutput(dir));
      mkdirSync(join(outer, 'elsewhere'));
      symlinkSync(join(outer, 'elsewhere'), join(project, dir.split('/')[0] ?? ''));
      const session = await startOrAttach(project, 0);
      if (session.kind !== 'started') throw new Error(session.kind);
      ({ server, stop } = session);
      await expectNothingWritten(/^Nothing was written: .* leads outside the project/);
      await stop();
      stop = undefined;
    }
  });

  it("refuses a symlink that leads into another tool's directory inside the project", async () => {
    copy(FIRST_SCREEN);
    mkdirSync(join(project, '.git', 'hooks'), { recursive: true });
    symlinkSync(join(project, '.git', 'hooks'), join(project, 'generated'));
    const session = await startOrAttach(project, 0);
    if (session.kind !== 'started') throw new Error(session.kind);
    ({ server, stop } = session);
    await expectNothingWritten(/^Nothing was written: .* belongs to another tool/);
  });

  it('refuses a generated file that is a symlink, so nothing is written through it', async () => {
    copy(FIRST_SCREEN, { 'generated/notes.txt': 'mine' });
    writeFiles(outer, { 'elsewhere.hpp': `${GENERATED_MARKER}\n` });
    symlinkSync(join(outer, 'elsewhere.hpp'), join(project, 'generated', 'ui.hpp'));
    const session = await startOrAttach(project, 0);
    if (session.kind !== 'started') throw new Error(session.kind);
    ({ server, stop } = session);
    await expectNothingWritten(/^Nothing was written: .*symlink/);
  });
});

describe('a generated file somebody has edited', () => {
  const at = (path: string): string => join(project, 'generated', path);
  const edit = (path: string, text = '// mine\n'): void => writeFiles(project, { [`generated/${path}`]: `${readFileSync(at(path), 'utf8')}${text}` });
  const agree = async (edited: unknown): Promise<GenerateJobResult | undefined> => (await finished(await post(JSON.stringify({ replace: edited })))).result;
  const askedOf = (result: GenerateJobResult | undefined): StoppedToAsk => {
    if (result === undefined || result.ok || result.ask === undefined) throw new Error('it did not stop to ask');
    return result.ask;
  };

  it('is named and kept, with everything else, until the page sends it back as it is', async () => {
    await open();
    await generate();
    const generated = tree(outer);
    // A file Generate would leave alone is not in its way, edited or not.
    edit('ui.cpp');
    rmSync(at('ui.hpp'));
    const ask = askedOf(await expectNothingWritten(/^Nothing was written, because generated\/ui\.cpp has been edited since U8G2GL generated it\.$/));
    expect(ask).toEqual({ outputDir: 'generated', edited: [{ path: 'ui.cpp', version: expect.any(String) }] });

    // --- Edited while the question was open: asked again, and still nothing is written ---
    edit('ui.cpp', '// and this\n');
    const before = tree(outer);
    const again = askedOf(await agree(ask.edited));
    expect(tree(outer)).toEqual(before);
    expect(again.edited).not.toEqual(ask.edited);

    // --- Agreed to as it is ---
    expect(await agree(again.edited)).toMatchObject({ ok: true });
    expect(tree(outer)).toEqual(generated);
  });

  it('is asked about when it would be deleted', async () => {
    await open();
    await generate();
    writeFiles(project, { 'generated/ui_screen_gone.cpp': `${readFileSync(at('ui.cpp'), 'utf8')}// mine\n` });
    expect(askedOf(await generate()).edited.map(({ path }) => path)).toEqual(['ui_screen_gone.cpp']);
  });

  it('is not asked about when only its line endings changed, or when it has no fingerprint', async () => {
    await open();
    await generate();
    const generated = tree(outer);
    const crlf = readFileSync(at('ui.cpp'), 'utf8').replaceAll('\n', '\r\n');
    const older = `${readFileSync(at('ui.hpp'), 'utf8').replace(/^\/\/ fingerprint: .*\n/m, '')}// mine\n`;
    writeFiles(project, { 'generated/ui.cpp': crlf, 'generated/ui.hpp': older });
    expect(await generate()).toMatchObject({ ok: true });
    expect(tree(outer)).toEqual(generated);
  });

  it("comes after an author's own file in the way, whatever the page agrees to", async () => {
    await open();
    await generate();
    edit('ui.cpp');
    writeFiles(project, { 'generated/ui.hpp': 'mine' });
    const before = tree(outer);
    expect(await agree([{ path: 'ui.hpp', version: 'any' }])).toMatchObject({ ok: false, message: expect.stringContaining('generated/ui.hpp, which U8G2GL did not generate') });
    expect(tree(outer)).toEqual(before);
  });
});

describe('a project it cannot generate', () => {
  it('writes nothing for a project with errors, and gives the diagnostics', async () => {
    await open();
    await generate();
    // Stale output too: a refused run must not tidy it away.
    writeFiles(project, { 'generated/stale.cpp': `${GENERATED_MARKER}\n`, 'screens/screen_main.xml': '<screen name="main"><view><u8g2gl_nope name="x" /></view></screen>\n' });
    const result = await expectNothingWritten(/^Generation refused: \d+ error\(s\)\. Nothing was written; see Problems\.$/);
    expect(result.ok ? [] : result.diagnostics.map((d) => [d.severity, d.file])).toContainEqual(['error', 'screens/screen_main.xml']);
  });

  it('writes nothing for a widget whose C++ the rules refuse, as the command does', async () => {
    const source = join(FIXTURES, 'hybrid-project');
    const widget = readFileSync(join(source, 'widgets/wd_meter/wd_meter.cpp'), 'utf8');
    await open(source, { 'widgets/wd_meter/wd_meter.cpp': `#include "ui_fonts.hpp"\nstatic auto f = ui_font_body;\n#include "wd_meter_view.hpp"\n${widget}` });
    const run = spawnSync(process.execPath, [CLI, 'generate', project, '--json'], { encoding: 'utf8' });
    expect(run.status).toBe(1);
    const result = await expectNothingWritten(/^Generation refused/);
    expect(result.ok ? 0 : result.diagnostics.length).toBe((JSON.parse(run.stdout) as { diagnostics: unknown[] }).diagnostics.length);
  });

  it('says so when the project file has gone', async () => {
    await open();
    rmSync(join(project, 'u8g2gl.xml'));
    await expectNothingWritten(/^Nothing was written: .*u8g2gl\.xml/);
  });
});

describe('its turn', () => {
  it('waits for the job that is running, and for each Generate before it', async () => {
    await open();
    let release = (): void => {};
    const held = new Promise<void>((done) => (release = done));
    server.builds.register('slow-reader', () => held);
    server.builds.submit('slow-reader', undefined);
    const before = tree(outer);
    const [first, second] = [await post(), await post()];
    await new Promise((r) => setTimeout(r, 300));
    expect(tree(outer)).toEqual(before);
    release();
    const [a, b] = await Promise.all([finished(first), finished(second)]);
    expect(a.result).toMatchObject({ ok: true, changes: expect.arrayContaining([{ path: 'ui.hpp', action: 'created' }]) });
    expect(b.result?.ok === true && b.result.changes.every((change) => change.action === 'unchanged')).toBe(true);
  });
});

describe('the watcher', () => {
  // eventsOf
  // The watcher's events while `action` runs, and for long enough after.
  async function eventsOf(action: () => Promise<unknown>): Promise<ProjectFsEvent[]> {
    const fs = new ServedProjectFileSystem({ origin: `http://127.0.0.1:${server.port}`, token: server.token, createEventSource: createTestEventSource });
    await fs.connect();
    await untilWatcherLive(fs, project);
    const events: ProjectFsEvent[] = [];
    fs.watch((event) => events.push(event));
    try {
      await action();
      await new Promise((r) => setTimeout(r, 400));
      return events;
    } finally {
      fs.close();
    }
  }

  it('hears nothing of files generated into generated/', async () => {
    await open();
    expect(await eventsOf(generate)).toEqual([]);
    expect(existsSync(join(project, 'generated/ui.hpp'))).toBe(true);
  });

  it('hears only of the generated files in an output directory of its own, once, and never of a document', async () => {
    await open(FIRST_SCREEN, withOutput('firmware/ui'));
    const events = await eventsOf(generate);
    expect(events.length).toBeGreaterThan(5);
    expect(new Set(events.map((event) => event.path)).size).toBe(events.length);
    for (const event of events) expect(event).toMatchObject({ kind: 'added', path: expect.stringMatching(/^firmware\/ui\//) });
    // Again: nothing is rewritten, so nothing is heard and nothing can go round.
    const at = statSync(join(project, 'firmware/ui/ui.hpp')).mtimeMs;
    expect(await eventsOf(generate)).toEqual([]);
    expect(statSync(join(project, 'firmware/ui/ui.hpp')).mtimeMs).toBe(at);
  });
});
