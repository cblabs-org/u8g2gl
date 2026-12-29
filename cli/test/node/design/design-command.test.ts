/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/design-command.test.ts
 * Purpose: The command around the server: argument parsing, the editor
 *          command (`--editor`, else `U8G2GL_EDITOR`) split once; one
 *          server per project — a second instance attaches and prints the
 *          running URL; a stale lock (dead pid, a live pid that is not the
 *          server, or a corrupt file) is replaced; a server with no port asked
 *          for comes back to the same address, takes another while something
 *          else holds it, and refuses the last session's token and a foreign
 *          Host there as anywhere; the warning when git would
 *          track the lock; and the built CLI end to end, including Ctrl-C
 *          removing the lock, even when the signal arrives the moment the
 *          URL is printed.
 * Description: `startOrAttach` is tested in-process. The end-to-end tests spawn
 *              the built `dist/node/cli.js` (built by the global setup) with
 *              `--no-open --json`, so no browser opens and the URL is read as
 *              one JSON line. Every spawned server is signalled and awaited.
 *              All but one take any free port: that one is the test of what
 *              `design` does with no `--port`.
 */

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { get } from 'node:http';
import { createServer } from 'node:net';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { DESIGN_PORT, parseDesignArgs, resolveEditorCommand, startOnSteadyPort, startOrAttach, type DesignSession } from '../../../src/node/design/design-command.js';
import { startDesignServer } from '../../../src/node/design/design-server.js';
import { EDITOR_WASM_JOB } from '../../../src/node/design/build/editor-wasm-build.js';
import { LOCK_FILE_NAME } from '../../../src/node/design/ignored-paths.js';
import { lockIgnoreWarning, readLock } from '../../../src/node/design/lock-file.js';
import { MINIMAL_PROJECT, makeTempDir, removeTempDirs, writeFiles } from './temp-project.js';

const CLI = resolve(__dirname, '../../../dist/node/cli.js');
const sessions: DesignSession[] = [];
const children: ChildProcess[] = [];

// project
// A fresh temporary project directory.
function project(): string {
  const root = makeTempDir('design-command');
  writeFiles(root, MINIMAL_PROJECT);
  return root;
}

// track
// Remembers a session so afterEach stops it.
function track(session: DesignSession): DesignSession {
  sessions.push(session);
  return session;
}

afterEach(async () => {
  for (const session of sessions.splice(0)) {
    if (session.kind === 'started') await session.stop();
  }
  for (const child of children.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await new Promise((r) => child.once('exit', r));
    }
  }
});
afterAll(removeTempDirs);

describe('parseDesignArgs()', () => {
  const managed = { choice: 'managed', from: 'default' };
  it.each([
    [[], { projectDir: '.', open: true, toolchain: managed }],
    [['proj', '--no-open'], { projectDir: 'proj', open: false, toolchain: managed }],
    [['--port', '0'], { projectDir: '.', port: 0, open: true, toolchain: managed }],
    [['--port', '5199', 'proj'], { projectDir: 'proj', port: 5199, open: true, toolchain: managed }],
    [['--editor', 'subl --wait', 'proj'], { projectDir: 'proj', open: true, editor: 'subl --wait', toolchain: managed }],
    [['--toolchain', 'path', 'proj'], { projectDir: 'proj', open: true, toolchain: { choice: 'path', from: 'flag' } }],
  ])('parses %j', (args, expected) => {
    expect(parseDesignArgs(args, {})).toEqual(expected);
  });

  it.each([
    [['--port']], [['--port', 'x']], [['--port', '70000']], [['--port', '-1']], [['--nope']], [['a', 'b']], [['--editor']], [['--editor', '  ']],
    [['--toolchain']], [['--toolchain', 'emsdk']], [['--toolchain', '--no-open']],
  ])(
    'refuses %j',
    (args) => {
      expect(parseDesignArgs(args, {})).toHaveProperty('error');
    },
  );

  it('reads U8G2GL_TOOLCHAIN, lets --toolchain override it, and refuses an unknown value naming both choices', () => {
    expect(parseDesignArgs([], { U8G2GL_TOOLCHAIN: 'path' })).toMatchObject({ toolchain: { choice: 'path', from: 'environment' } });
    expect(parseDesignArgs(['--toolchain', 'managed'], { U8G2GL_TOOLCHAIN: 'path' })).toMatchObject({
      toolchain: { choice: 'managed', from: 'flag' },
    });
    const refused = parseDesignArgs([], { U8G2GL_TOOLCHAIN: 'emsdk' });
    expect(refused).toHaveProperty('error');
    expect('error' in refused && refused.error).toMatch(/U8G2GL_TOOLCHAIN='emsdk'.*'managed'.*'path'/);
  });
});

describe('parseDesignArgs() finds a named sketch folder\'s project', () => {
  it('uses its src/u8g2gl/, with the line to print', () => {
    const root = makeTempDir('design-sketch');
    writeFiles(root, { 'src/u8g2gl/u8g2gl.xml': '<u8g2gl />' });
    expect(parseDesignArgs([root], {})).toMatchObject({
      projectDir: `${root}/src/u8g2gl`,
      projectNote: `Using the U8G2GL project in ${root}/src/u8g2gl/ (there is no u8g2gl.xml in ${root}).`,
    });
  });
});

describe('resolveEditorCommand()', () => {
  it('splits --editor once, and prefers it to U8G2GL_EDITOR', () => {
    expect(resolveEditorCommand('code --reuse-window', { U8G2GL_EDITOR: 'vim' })).toEqual({ command: 'code', args: ['--reuse-window'] });
  });

  it('falls back to U8G2GL_EDITOR, then to none', () => {
    expect(resolveEditorCommand(undefined, { U8G2GL_EDITOR: 'cursor' })).toEqual({ command: 'cursor', args: [] });
    expect(resolveEditorCommand(undefined, {})).toBeUndefined();
    expect(resolveEditorCommand(undefined, { U8G2GL_EDITOR: '   ' })).toBeUndefined();
  });

  it('is documented by --help', () => {
    const help = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain('--editor <command>');
    expect(help.stdout).toContain('U8G2GL_EDITOR');
  });

  it('names where an unparseable command came from', () => {
    expect(resolveEditorCommand('"code', {})).toEqual({ error: '--editor: the editor command has an unterminated " quote' });
    expect(resolveEditorCommand(undefined, { U8G2GL_EDITOR: "'x" })).toEqual({ error: "U8G2GL_EDITOR: the editor command has an unterminated ' quote" });
  });
});

describe('one server per project', () => {
  it('writes a lock holding pid, port and token, and removes it on stop', async () => {
    const root = project();
    const session = await startOrAttach(root, 0);
    expect(session.kind).toBe('started');
    if (session.kind !== 'started') return;
    expect(readLock(root)).toEqual({
      pid: process.pid,
      port: session.server.port,
      token: session.server.token,
      url: session.server.url,
    });
    await session.stop();
    expect(existsSync(join(root, LOCK_FILE_NAME))).toBe(false);
  });

  it('starts a server whose build queue has the editor-wasm job', async () => {
    const session = track(await startOrAttach(project(), 0));
    expect(session.kind).toBe('started');
    if (session.kind !== 'started') return;
    expect(session.server.builds.has(EDITOR_WASM_JOB)).toBe(true);
  });

  it.skipIf(process.platform === 'win32')('writes the lock readable by its owner only (0600), since it holds the token', async () => {
    const root = project();
    track(await startOrAttach(root, 0));
    expect(statSync(join(root, LOCK_FILE_NAME)).mode & 0o777).toBe(0o600);
  });

  it('a second instance attaches to the live server and gets its URL', async () => {
    const root = project();
    const first = track(await startOrAttach(root, 0));
    const second = track(await startOrAttach(root, 0));
    expect(second.kind).toBe('attached');
    expect(second.kind === 'attached' && first.kind === 'started' && second.lock.url).toBe(
      first.kind === 'started' ? first.server.url : 'x',
    );
  });

  it('replaces a lock whose pid is dead', async () => {
    const root = project();
    const deadPid = await exitedPid();
    writeFileSync(join(root, LOCK_FILE_NAME), JSON.stringify({ pid: deadPid, port: 1, token: 'a'.repeat(64), url: 'http://127.0.0.1:1/' }));
    const session = track(await startOrAttach(root, 0));
    expect(session.kind).toBe('started');
    expect(readLock(root)?.pid).toBe(process.pid);
  });

  it('replaces a lock whose pid is alive but is not the server (a reused pid)', async () => {
    const root = project();
    const gone = await startDesignServer({ projectRoot: makeTempDir('design-command-gone') });
    const port = gone.port;
    await gone.close();
    writeFileSync(join(root, LOCK_FILE_NAME), JSON.stringify({ pid: process.pid, port, token: 'b'.repeat(64), url: `http://127.0.0.1:${port}/` }));
    const session = track(await startOrAttach(root, 0));
    expect(session.kind).toBe('started');
    expect(readLock(root)?.token).not.toBe('b'.repeat(64));
  });

  it('replaces a corrupt lock', async () => {
    const root = project();
    writeFileSync(join(root, LOCK_FILE_NAME), 'not json');
    expect(track(await startOrAttach(root, 0)).kind).toBe('started');
  });

  it('does not remove a lock another server now owns', async () => {
    const root = project();
    const session = await startOrAttach(root, 0);
    if (session.kind !== 'started') throw new Error('expected to start');
    const foreign = { pid: process.pid, port: 2, token: 'c'.repeat(64), url: 'http://127.0.0.1:2/' };
    writeFileSync(join(root, LOCK_FILE_NAME), JSON.stringify(foreign));
    await session.stop();
    expect(readLock(root)).toEqual(foreign);
  });
});

describe('the steady port', () => {
  // freePort
  // A port nothing holds: one the system has just handed out and taken back.
  async function freePort(): Promise<number> {
    const server = await startDesignServer({ projectRoot: project() });
    await server.close();
    return server.port;
  }

  it('is below every range systems hand out for port 0, and not 5321, which this project keeps free', () => {
    expect(DESIGN_PORT).toBeGreaterThan(1023);
    expect(DESIGN_PORT).toBeLessThan(32768);
    expect(DESIGN_PORT).not.toBe(5321);
  });

  it('is taken again after a restart, where the last session\'s token and a foreign Host are refused', async () => {
    const steady = await freePort();
    const root = project();
    const first = await startOnSteadyPort({ projectRoot: root }, steady);
    expect(first.port).toBe(steady);
    await first.close();
    const second = await startOnSteadyPort({ projectRoot: root }, steady);
    try {
      expect(second.port).toBe(steady);
      expect(second.token).not.toBe(first.token);
      expect((await fetch(second.url)).status).toBe(200);

      // --- A tab left open: its page, its event stream and its save ---
      const page = await fetch(first.url, { headers: { Accept: 'text/html' } });
      expect(page.status).toBe(403);
      expect(await page.text()).toContain('A designer link stops working when');
      expect((await fetch(`http://127.0.0.1:${steady}/api/events?token=${first.token}`)).status).toBe(403);
      const before = readFileSync(join(root, 'u8g2gl.xml'), 'utf8');
      const save = await fetch(`http://127.0.0.1:${steady}/api/file?path=u8g2gl.xml`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${first.token}` },
        body: 'overwritten',
      });
      expect(save.status).toBe(403);
      expect(readFileSync(join(root, 'u8g2gl.xml'), 'utf8')).toBe(before);

      // --- A rebound name, with the right token ---
      expect(await statusWithHost(second.url, `evil.example:${steady}`)).toBe(403);
      expect(await statusWithHost(second.url, `localhost:${steady}`)).not.toBe(403);
    } finally {
      await second.close();
    }
  });

  it('gives way to whatever holds it, and serves on another', async () => {
    const holder = await startDesignServer({ projectRoot: project() });
    const server = await startOnSteadyPort({ projectRoot: project() }, holder.port);
    try {
      expect(server.port).not.toBe(holder.port);
      expect((await fetch(server.url)).status).toBe(200);
      expect((await fetch(holder.url)).status).toBe(200);
    } finally {
      await server.close();
      await holder.close();
    }
  });

  it('is not a fallback for a port that was asked for: a taken --port still fails', async () => {
    const holder = await startDesignServer({ projectRoot: project() });
    try {
      await expect(startOrAttach(project(), holder.port)).rejects.toMatchObject({ code: 'EADDRINUSE' });
    } finally {
      await holder.close();
    }
  });
});

describe('lockIgnoreWarning()', () => {
  // gitInit
  // Makes `root` its own git work tree, with `ignore` as its .gitignore if given.
  function gitInit(root: string, ignore?: string): void {
    expect(spawnSync('git', ['init', '--quiet'], { cwd: root }).status).toBe(0);
    if (ignore !== undefined) writeFileSync(join(root, '.gitignore'), ignore);
  }

  it('is silent when the work tree ignores the lock file', () => {
    const root = project();
    gitInit(root, `${LOCK_FILE_NAME}\n`);
    expect(lockIgnoreWarning(root)).toBeUndefined();
  });

  it('warns, naming the file and .gitignore, when the work tree does not ignore it, and edits nothing', () => {
    const root = project();
    gitInit(root);
    const warning = lockIgnoreWarning(root);
    expect(warning).toContain(`${LOCK_FILE_NAME} is not ignored by git`);
    expect(warning).toContain('.gitignore');
    expect(existsSync(join(root, '.gitignore'))).toBe(false);
  });

  it('is silent outside any work tree', () => {
    // A project one level inside a repository that would track the lock: it
    // warns as found, and is silent once git may not look above the project,
    // which is how git sees a project that is in no repository.
    const outer = project();
    gitInit(outer);
    const root = join(outer, 'project');
    writeFiles(root, MINIMAL_PROJECT);
    expect(lockIgnoreWarning(root)).toBeDefined();
    expect(lockIgnoreWarning(root, { env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(root) } })).toBeUndefined();
  });

  it('is silent when there is no git', () => {
    const root = project();
    gitInit(root);
    expect(lockIgnoreWarning(root, { git: join(root, 'no-such-git') })).toBeUndefined();
  });
});

describe('u8g2gl design — the built CLI', () => {
  it('starts, serves with its token, lets a second instance attach, and removes the lock on SIGINT', async () => {
    const root = project();
    const first = spawnCli(['design', root, '--no-open', '--port', '0', '--json']);
    const started = JSON.parse(await firstLine(first)) as { url: string; port: number; pid: number; attached: boolean };
    expect(started).toMatchObject({ attached: false, pid: first.pid });
    expect(started.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/\?token=[0-9a-f]{64}$/);
    expect((await fetch(started.url)).status).toBe(200);
    expect((await fetch(`http://127.0.0.1:${started.port}/`)).status).toBe(403);

    const second = spawnCli(['design', root, '--no-open', '--port', '0', '--json']);
    const attached = JSON.parse(await firstLine(second)) as { url: string; attached: boolean };
    expect(attached).toEqual({ url: started.url, port: started.port, pid: first.pid, attached: true });
    expect(await exitCode(second)).toBe(0);

    first.kill('SIGINT');
    expect(await exitCode(first)).toBe(0);
    expect(existsSync(join(root, LOCK_FILE_NAME))).toBe(false);
  });

  it('with no --port takes DESIGN_PORT, or another while something holds it', async () => {
    // Held by this test, or by a designer already open on this machine: either way it is taken.
    const holder = createServer();
    const mine = await new Promise<boolean>((done) => {
      holder.once('error', () => done(false));
      holder.listen(DESIGN_PORT, '127.0.0.1', () => done(true));
    });
    const root = project();
    const beside = spawnCli(['design', root, '--no-open', '--json']);
    const started = JSON.parse(await firstLine(beside)) as { readonly port: number };
    expect(started.port).not.toBe(DESIGN_PORT);
    beside.kill('SIGINT');
    expect(await exitCode(beside)).toBe(0);
    if (!mine) return;
    await new Promise((done) => holder.close(done));
    const alone = spawnCli(['design', root, '--no-open', '--json']);
    expect(JSON.parse(await firstLine(alone))).toMatchObject({ attached: false, port: DESIGN_PORT });
    alone.kill('SIGINT');
    expect(await exitCode(alone)).toBe(0);
  });

  it('serves a named sketch folder\'s project, saying so on stderr, with --json stdout one line', async () => {
    const root = makeTempDir('design-sketch');
    for (const [path, text] of Object.entries(MINIMAL_PROJECT)) writeFiles(root, { [`src/u8g2gl/${path}`]: text });
    const child = spawnCli(['design', `${root}/`, '--no-open', '--port', '0', '--json']);
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
    expect(JSON.parse(await firstLine(child))).toMatchObject({ attached: false });
    expect(existsSync(join(root, 'src', 'u8g2gl', LOCK_FILE_NAME))).toBe(true);
    child.kill('SIGTERM');
    expect(await exitCode(child)).toBe(0);
    expect(stderr).toContain(`Using the U8G2GL project in ${root}/src/u8g2gl/ (there is no u8g2gl.xml in ${root}).\n`);
  });

  it('prints the URL in human form without --json', async () => {
    const root = project();
    const child = spawnCli(['design', root, '--no-open', '--port', '0']);
    const output = await linesUntil(child, /→ http/);
    expect(output).toMatch(/u8g2gl design · /);
    expect(output).toMatch(/→ http:\/\/127\.0\.0\.1:\d+\/\?token=[0-9a-f]{64}/);
    child.kill('SIGTERM');
    expect(await exitCode(child)).toBe(0);
  });

  it('warns once on stderr when git would track the lock, and --json stdout stays one JSON line', async () => {
    const root = project();
    expect(spawnSync('git', ['init', '--quiet'], { cwd: root }).status).toBe(0);
    const child = spawnCli(['design', root, '--no-open', '--port', '0', '--json']);
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
    expect(JSON.parse(await firstLine(child))).toMatchObject({ attached: false });
    child.kill('SIGTERM');
    expect(await exitCode(child)).toBe(0);
    expect(stderr.match(/warning: /g)).toHaveLength(1);
    expect(stderr).toContain(`${LOCK_FILE_NAME} is not ignored by git`);
  });

  // The signal arrives the moment the URL line does: a handler installed only
  // after printing would leave the default action (death by signal) in place.
  it.each([
    ['SIGINT', ['--json']],
    ['SIGTERM', ['--json']],
    ['SIGINT', []],
    ['SIGTERM', []],
  ] as const)('a %s sent as soon as the URL is printed (%j) stops it cleanly: exit 0, no lock', async (signal, flags) => {
    const root = project();
    const child = spawnCli(['design', root, '--no-open', '--port', '0', ...flags]);
    await linesUntil(child, /http:\/\/127\.0\.0\.1:\d+/);
    child.kill(signal);
    expect(await exitCode(child)).toBe(0);
    expect(existsSync(join(root, LOCK_FILE_NAME))).toBe(false);
  });

  it('exits 1 for a directory that is not a project, and 2 for a bad option', async () => {
    const empty = makeTempDir('design-command-empty');
    expect(await exitCode(spawnCli(['design', empty, '--no-open']))).toBe(1);
    expect(await exitCode(spawnCli(['design', '--port', 'x', '--no-open']))).toBe(2);
  });

  it('names u8g2gl init as the next step when it refuses a folder with no u8g2gl.xml', () => {
    const empty = makeTempDir('design-command-empty');
    const run = spawnSync(process.execPath, [CLI, 'design', empty, '--no-open'], { encoding: 'utf8' });
    expect(run.status).toBe(1);
    expect(run.stderr).toBe(`u8g2gl design: '${empty}' is not a U8G2GL project: it has no u8g2gl.xml. Start one with: u8g2gl init ${empty}\n`);
    const json = spawnSync(process.execPath, [CLI, 'design', empty, '--no-open', '--json'], { encoding: 'utf8' });
    expect(json.status).toBe(1);
    expect(JSON.parse(json.stdout)).toMatchObject({
      errors: 1,
      diagnostics: [{ code: 'U8G2GL_MISSING_FILE', file: 'u8g2gl.xml', message: `'${empty}' is not a U8G2GL project: it has no u8g2gl.xml. Start one with: u8g2gl init ${empty}` }],
    });
  });
});

// spawnCli
// Runs the built CLI; the child is killed after the test if still running.
function spawnCli(args: readonly string[]): ChildProcess {
  const child = spawn(process.execPath, [CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  return child;
}

// statusWithHost
// The status a GET gets under a Host header of its own, which fetch won't send.
function statusWithHost(url: string, host: string): Promise<number | undefined> {
  return new Promise((done, reject) => {
    get(url, { headers: { Host: host } }, (response) => {
      response.resume();
      done(response.statusCode);
    }).once('error', reject);
  });
}

// linesUntil
// Stdout accumulated until it matches `pattern`; rejects after 10 s or on exit.
function linesUntil(child: ChildProcess, pattern: RegExp): Promise<string> {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error(`timed out; got ${JSON.stringify(output)}`)), 10_000);
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
      if (pattern.test(output)) {
        clearTimeout(timer);
        resolve(output);
      }
    });
    child.once('exit', () => {
      clearTimeout(timer);
      reject(new Error(`exited before matching; got ${JSON.stringify(output)}`));
    });
  });
}

// firstLine
// The first complete line of stdout.
async function firstLine(child: ChildProcess): Promise<string> {
  const output = await linesUntil(child, /\n/);
  return output.slice(0, output.indexOf('\n'));
}

// exitCode
// Resolves with the child's exit code once it exits.
function exitCode(child: ChildProcess): Promise<number | null> {
  if (child.exitCode !== null) return Promise.resolve(child.exitCode);
  return new Promise((resolve) => child.once('exit', (code) => resolve(code)));
}

// exitedPid
// The pid of a process that has already exited — a lock's "dead pid".
async function exitedPid(): Promise<number> {
  const child = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
  const pid = child.pid ?? 0;
  await new Promise((r) => child.once('exit', r));
  return pid;
}
