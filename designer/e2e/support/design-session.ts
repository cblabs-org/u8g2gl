/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/design-session.ts
 * Purpose: Each end-to-end test drives the real thing: the built CLI's
 *          `u8g2gl design`, on a temporary copy of the departures project,
 *          serving the built designer, in a real browser. This module starts
 *          and stops that, so no test can leave a server running or touch the
 *          fixture itself.
 * Description: `startDesign` copies the project to the worktree's `tmp/e2e/`,
 *              optionally adjusts files (writing some, removing others), and spawns the CLI with `--no-open`
 *              (never a window on the desktop) and port 0, unless a test of a restart
 *              asks for the port an earlier session had. The child gets its
 *              own HOME, so the toolchain cache, the editor build cache and the
 *              lock never touch the user's, and — unless the test asks for the
 *              toolchain — a PATH with no Emscripten on it, which is the
 *              state in which a project with no toolchain must still open.
 *              A test that asks for the toolchain gets the one the built CLI
 *              selects for the runner (`toolchain status`): the managed
 *              install is linked into the session's home, where detection
 *              looks, and an em++ on PATH that U8G2GL_TOOLCHAIN=path chose is
 *              asked for again in the session.
 *              A test of "Install toolchain…" asks for `fakeInstall`: the
 *              server is then `fake-install-server.mjs`, the built CLI's own
 *              server on a fake host whose git and emsdk are imitated, and the
 *              session reports which of them the server ran.
 *              Its editor (`U8G2GL_EDITOR`) is a Node no-op, so an "Open in
 *              editor" can never start the user's own.
 *              It refuses to run against the wrong designer build: most tests
 *              need the test build's hooks, and the production check must not
 *              have them. `stop` sends SIGINT and waits for the exit, which
 *              removes the lock.
 *
 * Exports:
 * - REPO, PROJECT_FIXTURE, HYBRID_FIXTURE, EVENTS_FIXTURE, HYBRID_DATA_FIXTURE,
 *   HYBRID_STATIC_FIXTURE, CONTAINER_MOVE_FIXTURE, BOUND_CONTAINER_FIXTURE,
 *   STATUS_BAR_FIXTURE, CPP_GUIDE_FIXTURE: Where things are
 * - DesignSession:           A running server and its project copy
 * - startDesign():           Start one
 * - toolchainAvailable():    Whether the built CLI selects an Emscripten for the runner
 * - managedToolchainAvailable(): Whether that Emscripten is the managed install
 */

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repository root. */
export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The departures project the acceptance criteria name. */
export const PROJECT_FIXTURE = join(REPO, 'cli', 'test', 'fixtures', 'departures-project');
/** The generator's fixture of layout + C++ widgets: a class over each widget's `<view>`. */
export const HYBRID_FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'hybrid-project');
/** The generator's child-event fixture: a class that hears its nested label's SCROLL_CYCLE. */
export const EVENTS_FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'events-project');
/** The generator's fixture of run-time data on a layout + C++ widget: a class that takes `<data>` rows. */
export const HYBRID_DATA_FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'hybrid-data-project');
/** The generator's fixture of static children on a layout + C++ widget: a class laid out from its `<column>`s. */
export const HYBRID_STATIC_FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'hybrid-static-project');
/** The generator's moved-container fixture: a class that moves a container of its `<view>`, whose contents follow. */
export const CONTAINER_MOVE_FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'container-move-project');
/** The generator's bound-container fixture: containers whose position is bound, holding children that follow. */
export const BOUND_CONTAINER_FIXTURE = join(REPO, 'cli', 'test', 'generator', 'fixtures', 'bound-container-project');
/** The worked layout + C++ widget: a status bar whose `connected` prop calls its class's setter. */
export const STATUS_BAR_FIXTURE = join(REPO, 'cli', 'test', 'fixtures', 'status-bar-project');
/** The project of docs/reference/customising-with-cpp.md, whose volume widget is adjusted with next and previous. */
export const CPP_GUIDE_FIXTURE = join(REPO, 'test', 'cpp_guide', 'src', 'u8g2gl');
/** The built CLI. */
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
/** Scratch, inside the worktree and git-ignored. */
const SCRATCH = join(REPO, 'tmp', 'e2e');
/** The design server with an imitated toolchain install (see its header). */
const FAKE_INSTALL_SERVER = join(REPO, 'designer', 'e2e', 'support', 'fake-install-server.mjs');

/** A running `u8g2gl design` and the project copy it serves. */
export interface DesignSession {
  /** The URL the CLI printed, token included. */
  readonly url: string;
  /** The project copy's directory. */
  readonly project: string;
  /** A project file's absolute path. */
  file(path: string): string;
  /** A project file's text. */
  read(path: string): string;
  /** Writes a project file, as an IDE beside the designer would. */
  write(path: string, text: string): void;
  /** Under `fakeInstall`, every git and emsdk command the server ran, in order; else empty. */
  installRuns(): ReadonlyArray<{ readonly command: string; readonly args: readonly string[] }>;
  /** Stops the server and deletes the copy. */
  stop(): Promise<void>;
}

/** Options for {@link startDesign}. */
export interface StartOptions {
  /** The project to copy; the departures project by default. */
  readonly fixture?: string;
  /** Files to write into the copy before the server starts, by project path. */
  readonly files?: Readonly<Record<string, string>>;
  /** Files or directories to delete from the copy before the server starts, by project path. */
  readonly remove?: readonly string[];
  /** Whether the server may find Emscripten: the toolchain the CLI selects for the runner. */
  readonly toolchain?: boolean;
  /** The port to serve on, as a session that restarts has the same one again; any free one by default. */
  readonly port?: number;
  /**
   * Serve with `fake-install-server.mjs`: no toolchain until "Install
   * toolchain…" runs the imitated install, which links the runner's managed
   * install when `linkRunnerToolchain` is set (so the rebuild compiles), and
   * lays down stand-in drivers otherwise.
   */
  readonly fakeInstall?: { readonly linkRunnerToolchain: boolean };
  /**
   * Which designer build `designer/dist/` must be: the end-to-end test build
   * (`npm run build:e2e`, with the test hooks) by default, or the production
   * build (`npm run build`, without them).
   */
  readonly build?: 'e2e' | 'production';
}

/**
 * @brief Starts `u8g2gl design` on a fresh copy of the departures project,
 *        or of `options.fixture`.
 *
 * @throws Error if the CLI or designer is not built, or the server does not start.
 */
export async function startDesign(options: StartOptions = {}): Promise<DesignSession> {
  // --- Step 1: The built pieces must exist; say how to make them if not ---
  for (const [what, path] of [
    ['the CLI (cd cli && npm run build)', CLI],
    ['the designer (cd designer && npm run build)', join(REPO, 'designer', 'dist', 'index.html')],
  ] as const) {
    if (!existsSync(path)) throw new Error(`Build ${what} before the end-to-end tests: ${path} is missing.`);
  }
  const isTestBuild = existsSync(join(REPO, 'designer', 'dist', 'E2E-TEST-BUILD'));
  const wanted = options.build ?? 'e2e';
  if (wanted === 'e2e' && !isTestBuild) {
    throw new Error('designer/dist is the production build; these tests need the test build: cd designer && npm run build:e2e');
  }
  if (wanted === 'production' && isTestBuild) {
    throw new Error('designer/dist is the end-to-end test build; this test needs the production build: cd designer && npm run build');
  }

  // --- Step 2: A project copy and a home of its own ---
  mkdirSync(SCRATCH, { recursive: true });
  const root = mkdtempSync(join(SCRATCH, 'session-'));
  const project = join(root, 'project');
  const home = join(root, 'home');
  cpSync(options.fixture ?? PROJECT_FIXTURE, project, { recursive: true });
  mkdirSync(home);
  for (const path of options.remove ?? []) {
    rmSync(join(project, path), { recursive: true, force: true });
  }
  for (const [path, text] of Object.entries(options.files ?? {})) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), text);
  }

  // --- Step 3: The server, with or without a toolchain in reach ---
  // The editor is Node with an empty script, so an "Open in editor" that
  // reached the server would start nothing visible. The tests intercept
  // those requests in the page; this is the second barrier, and it also
  // keeps a U8G2GL_EDITOR in the runner's environment out of the session.
  const env: NodeJS.ProcessEnv = {
    ...withoutEmsdkVariables(process.env),
    PATH: options.toolchain === true ? (process.env.PATH ?? '') : withoutEmscripten(process.env.PATH ?? ''),
    HOME: home,
    XDG_CACHE_HOME: join(home, '.cache'),
    U8G2GL_EDITOR: `"${process.execPath}" -e ""`,
  };
  delete env.U8G2GL_TOOLCHAIN;
  if (options.toolchain === true) {
    giveToolchain(env);
  }
  const runsLog = join(root, 'install-runs.jsonl');
  const fake = options.fakeInstall;
  const args =
    fake === undefined
      ? [CLI, 'design', project, '--no-open', '--json', '--port', String(options.port ?? 0)]
      : [FAKE_INSTALL_SERVER, project, join(home, 'cache'), runsLog, ...(fake.linkRunnerToolchain ? [runnerManagedRoot()] : [])];
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], env });
  let stderr = '';
  child.stderr?.on('data', (chunk) => (stderr += String(chunk)));
  const url = await firstUrl(child, () => stderr);

  return {
    url,
    project,
    file: (p) => join(project, ...p.split('/')),
    read: (p) => readFileSync(join(project, ...p.split('/')), 'utf8'),
    write: (p, text) => writeFileSync(join(project, ...p.split('/')), text),
    installRuns: () =>
      existsSync(runsLog)
        ? readFileSync(runsLog, 'utf8')
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => JSON.parse(line) as { command: string; args: string[] })
        : [],
    stop: async () => {
      await stopChild(child);
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** The parts of the built CLI's `toolchain status --json` the sessions read. */
interface ToolchainStatusJson {
  /** Absent when there is none. */
  readonly selected?: { readonly source: 'managed' | 'path'; readonly envScript?: string };
  readonly managed: { readonly root: string };
}

// toolchainStatus
// The built CLI's own `toolchain status --json` in an environment, so these
// tests and the CLI cannot disagree about which Emscripten there is.
//   env — the environment to detect in
function toolchainStatus(env: NodeJS.ProcessEnv): ToolchainStatusJson {
  const result = spawnSync(process.execPath, [CLI, 'toolchain', 'status', '--json'], { env, encoding: 'utf8' });
  return JSON.parse(result.stdout) as ToolchainStatusJson;
}

/** The runner's selection, read once: undefined until asked, null for none. */
let runnerSelection: NonNullable<ToolchainStatusJson['selected']> | null | undefined;

// runnerToolchain
// The Emscripten the built CLI selects for the runner, or null for none.
function runnerToolchain(): NonNullable<ToolchainStatusJson['selected']> | null {
  runnerSelection ??= (existsSync(CLI) ? toolchainStatus(process.env).selected : undefined) ?? null;
  return runnerSelection;
}

/** @brief Whether the built CLI selects an Emscripten 5.0.3 for the runner, so a project build can run. */
export function toolchainAvailable(): boolean {
  return runnerToolchain() !== null;
}

/** @brief Whether that Emscripten is the managed install, which a fake install can link to. */
export function managedToolchainAvailable(): boolean {
  return runnerToolchain()?.source === 'managed';
}

// runnerManagedRoot
// The runner's managed install's directory, for a fake install to link to.
function runnerManagedRoot(): string {
  const selected = runnerToolchain();
  if (selected?.source !== 'managed' || selected.envScript === undefined) {
    throw new Error('no managed Emscripten 5.0.3 for the runner: guard the test with managedToolchainAvailable()');
  }
  return dirname(selected.envScript);
}

// giveToolchain
// Puts the runner's toolchain within a session's reach. The managed install
// is linked into the session home's cache directory, at the path the CLI
// reports it would look in for that home, never copied (it is over a
// gigabyte); an em++ on PATH is asked for again, PATH being the runner's.
//   env — the session's environment, its home set; modified
function giveToolchain(env: NodeJS.ProcessEnv): void {
  const selected = runnerToolchain();
  if (selected === null) {
    throw new Error('no Emscripten 5.0.3 for the session: guard the test with toolchainAvailable()');
  }
  if (selected.source === 'path') {
    env.U8G2GL_TOOLCHAIN = 'path';
    return;
  }
  const target = toolchainStatus(env).managed.root;
  mkdirSync(dirname(target), { recursive: true });
  // rmSync of the session directory removes the link, never what it points at.
  symlinkSync(dirname(selected.envScript ?? ''), target, process.platform === 'win32' ? 'junction' : 'dir');
}

// withoutEmscripten
// PATH with every directory that holds an em++ removed.
function withoutEmscripten(path: string): string {
  return path
    .split(delimiter)
    .filter((dir) => dir !== '' && !existsSync(join(dir, 'em++')) && !/emsdk/.test(dir))
    .join(delimiter);
}

// withoutEmsdkVariables
// The environment without what emsdk_env.sh exports, so a "no toolchain"
// server cannot find one through them either.
function withoutEmsdkVariables(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const copy = { ...env };
  for (const name of ['EMSDK', 'EMSDK_NODE', 'EMSDK_PYTHON', 'EM_CONFIG', 'EM_CACHE', 'EMSDK_QUIET']) delete copy[name];
  return copy;
}

// firstUrl
// The URL from the CLI's one line of JSON; rejects if it exits or takes over 20 s.
function firstUrl(child: ChildProcess, stderr: () => string): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error(`u8g2gl design did not start: ${stderr()}`)), 20_000);
    child.stdout?.on('data', (chunk) => {
      out += String(chunk);
      const line = out.split('\n')[0];
      if (out.includes('\n') && line !== undefined) {
        clearTimeout(timer);
        try {
          resolve((JSON.parse(line) as { url: string }).url);
        } catch {
          reject(new Error(`u8g2gl design printed '${line}'`));
        }
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`u8g2gl design exited ${code}: ${stderr()}`));
    });
  });
}

// stopChild
// SIGINT, then SIGKILL if it has not exited within 5 s.
async function stopChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  child.kill('SIGINT');
  const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
  await exited;
  clearTimeout(timer);
}
