/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/design-command.ts
 * Purpose: `u8g2gl design [project-dir] [--port N] [--no-open] [--editor CMD]
 *          [--toolchain managed|path]` — the served-first entry point to the
 *          designer. It owns everything about the server's life that the server itself
 *          should not: finding an already-running server for the project and
 *          attaching to it, the lock file (and a warning when git would commit
 *          it), printing and opening the URL, and a clean Ctrl-C.
 * Description: `parseDesignArgs` turns the command line into options (the CLI
 *              reports its errors as usage errors). `startOrAttach` is the
 *              testable core: it either attaches to a live server named by the
 *              project's lock, or replaces a stale lock, starts a server with
 *              the `editor-wasm` build job, the test run, Generate
 *              (generate-job.ts) and the toolchain
 *              install (toolchain-install.ts) registered and
 *              the built designer (if there is one) at `/`, and takes the lock.
 *              The editor command (`--editor`, else `U8G2GL_EDITOR`) is split
 *              here, once, into the `FileOpener` the server's open and reveal
 *              routes use; no request can change it. The toolchain request
 *              (`--toolchain`, else `U8G2GL_TOOLCHAIN`) is resolved in the
 *              parser too, so an unknown value is a usage error before any
 *              server starts, and every build job of the session uses it.
 *              Without `--port` a server takes `DESIGN_PORT` when it is free:
 *              a browser keeps what the designer remembers by address, port
 *              included, so a new port each time would forget it all.
 *              `runDesignCommand` wraps it with output, the browser and
 *              signal handling.
 *
 * Exports:
 * - DESIGN_PORT:           The port taken when none is asked for, if it is free
 * - DesignArgs:            The parsed command line
 * - parseDesignArgs():     Parse it
 * - resolveEditorCommand(): --editor, else U8G2GL_EDITOR, split once
 * - DesignSession:         Started (with a stop function) or attached
 * - startOrAttach():       Attach to a live server or start one, taking the lock
 * - startOnSteadyPort():   A server on the preferred port, or any free one
 * - runDesignCommand():    The command: output, browser, signals
 */

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../core/schema/diagnostic.js';
import { COMMAND_CODES } from '../../core/schema/problem-codes.js';
import { findProject } from '../find-project.js';
import { commandProblem, jsonFailure } from '../json-diagnostics.js';
import { registerEditorWasmJob } from './build/editor-wasm-job.js';
import { registerGenerateJob } from './generate-job.js';
import { registerTestRun } from './test-run/register-test-run.js';
import { registerToolchainInstall } from './toolchain-install.js';
import { startDesignServer, type DesignServer, type DesignServerOptions } from './design-server.js';
import { isLockLive, lockIgnoreWarning, readLock, removeLockIfOwned, tryCreateLock, type DesignLock } from './lock-file.js';
import { FileOpener, parseEditorCommand, type EditorCommand } from './file-opener.js';
import { resolveToolchainRequest, type ToolchainRequest } from '../toolchain/detect-toolchain.js';
import { openBrowser } from './open-browser.js';
import { locateDesignerDist } from './static-files.js';

/**
 * The port a server takes when none is asked for and this one is free, so that
 * a restart keeps its address and the browser finds what the designer kept
 * there. Unassigned by IANA, and below the ranges systems hand out for port 0
 * (32768 and up on Linux, 49152 on macOS and Windows), so nothing lands on it
 * by chance.
 */
export const DESIGN_PORT = 28264;

/** The parsed `design` command line. */
export interface DesignArgs {
  /** The project directory, relative to the working directory: as given, or found in it (`findProject()`). */
  readonly projectDir: string;
  /** The line saying where the project was found, when it is a sketch's `src/u8g2gl/`. */
  readonly projectNote?: string;
  /** `--port`, if given: the port to bind, 0 for any free one. Without it, `DESIGN_PORT` if it is free. */
  readonly port?: number;
  /** Whether to open the browser. */
  readonly open: boolean;
  /** The `--editor` command line, unsplit, if given. */
  readonly editor?: string;
  /** Which Emscripten the build jobs use: `--toolchain`, else `U8G2GL_TOOLCHAIN`, else the managed install. */
  readonly toolchain: ToolchainRequest;
}

/** What {@link startOrAttach} did. */
export type DesignSession =
  | { readonly kind: 'started'; readonly server: DesignServer; readonly stop: () => Promise<void> }
  | { readonly kind: 'attached'; readonly lock: DesignLock }
  | { readonly kind: 'failed'; readonly message: string };

/**
 * @brief Parses the `design` subcommand's arguments (global flags already removed).
 *
 * @param args The arguments after `design`.
 * @param env  The environment `U8G2GL_TOOLCHAIN` and `U8G2GL_EDITOR` are read
 *             from; a value there that cannot be used is a usage error, as it
 *             is for `--toolchain` and `--editor`.
 * @return The options, or `{ error }` describing the first problem.
 */
export function parseDesignArgs(
  args: readonly string[],
  env: Readonly<Record<string, string | undefined>> = process.env,
): DesignArgs | { readonly error: string } {
  let projectDir: string | undefined;
  let port: number | undefined;
  let open = true;
  let editor: string | undefined;
  let toolchainFlag: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '--no-open') {
      open = false;
    } else if (arg === '--port') {
      const value = args[++i];
      const parsed = value !== undefined && /^\d+$/.test(value) ? Number(value) : NaN;
      if (!Number.isInteger(parsed) || parsed > 65535) {
        return { error: `--port needs a port number from 0 to 65535, not '${value ?? ''}'.` };
      }
      port = parsed;
    } else if (arg === '--editor') {
      const value = args[++i];
      if (value === undefined || value.trim() === '') {
        return { error: "--editor needs a command, such as 'code' or 'subl --wait'." };
      }
      editor = value;
    } else if (arg === '--toolchain') {
      toolchainFlag = args[++i];
      if (toolchainFlag === undefined || toolchainFlag.startsWith('-')) {
        return { error: "--toolchain needs a value: 'managed' or 'path'." };
      }
    } else if (arg.startsWith('-')) {
      return { error: `Unknown option '${arg}' for design. Options: --port <n>, --no-open, --editor <command>, --toolchain managed|path.` };
    } else if (projectDir === undefined) {
      projectDir = arg;
    } else {
      return { error: `design takes one project directory; '${arg}' is a second.` };
    }
  }
  const toolchain = resolveToolchainRequest(toolchainFlag, env);
  if ('error' in toolchain) {
    return toolchain;
  }
  // Split here only to refuse a command that cannot be: a wrong value on the
  // command line is a usage error, found before any server starts.
  const command = resolveEditorCommand(editor, env);
  if (command !== undefined && 'error' in command) {
    return command;
  }
  // The folder given, or the current one, or the src/u8g2gl/ of the sketch it is.
  const found = findProject(projectDir, process.cwd());
  return {
    projectDir: found.path,
    ...(found.note !== undefined ? { projectNote: found.note } : {}),
    ...(port !== undefined ? { port } : {}),
    open,
    ...(editor !== undefined ? { editor } : {}),
    toolchain,
  };
}

/**
 * @brief The editor the open route starts: `--editor`, else `U8G2GL_EDITOR`,
 *        split once.
 *
 * @param flag The `--editor` value, if given; it wins over the environment.
 * @param env  The environment to read `U8G2GL_EDITOR` from.
 * @return The command, undefined for none (the platform's opener is used), or
 *         `{ error }` naming where the unparseable command came from.
 */
export function resolveEditorCommand(
  flag: string | undefined,
  env: Readonly<Record<string, string | undefined>>,
): EditorCommand | undefined | { readonly error: string } {
  const [source, text] = flag !== undefined ? ['--editor', flag] : ['U8G2GL_EDITOR', env.U8G2GL_EDITOR ?? ''];
  const parsed = parseEditorCommand(text);
  return parsed !== undefined && 'error' in parsed ? { error: `${source}: ${parsed.error}` } : parsed;
}

/**
 * @brief Attaches to the project's running design server, or starts one and takes the lock.
 *
 * A lock whose server is not live (dead pid, or a pid now belonging to
 * another program) is replaced.
 *
 * @param projectRoot Absolute project directory, containing u8g2gl.xml.
 * @param port        Port for a new server; 0 for any free one, and undefined
 *                    for `DESIGN_PORT`, or any free one if that is taken.
 * @param opener      What a new server opens and reveals files with; an
 *                    attached server keeps its own.
 * @param toolchain   Which Emscripten a new server's build jobs use; an
 *                    attached server keeps its own. The host's
 *                    `U8G2GL_TOOLCHAIN`, else the managed install, when absent.
 * @return `started` with the server and a `stop` that closes it and removes
 *         the lock; `attached` with the live lock; or `failed` if another
 *         instance took the lock in the same instant and then did not answer.
 */
export async function startOrAttach(
  projectRoot: string,
  port: number | undefined,
  opener?: FileOpener,
  toolchain?: ToolchainRequest,
): Promise<DesignSession> {
  // --- Step 1: Attach to a live server, or clear a stale lock ---
  const attached = await attachOrClear(projectRoot);
  if (attached !== undefined) {
    return { kind: 'attached', lock: attached };
  }

  // --- Step 2: Start a server with its build jobs, then take the lock exclusively ---
  // The designer is served from the package's staged copy, or from a source
  // tree that built it; otherwise `/` is the placeholder page (static-files.ts).
  const designerRoot = locateDesignerDist();
  const server = await (port === undefined ? startOnSteadyPort : startDesignServer)({
    projectRoot,
    ...(port !== undefined ? { port } : {}),
    ...(designerRoot !== undefined ? { designerRoot } : {}),
    ...(opener !== undefined ? { opener } : {}),
  });
  const jobOptions = toolchain !== undefined ? { toolchain } : {};
  registerEditorWasmJob(server.builds, jobOptions);
  registerTestRun(server, jobOptions);
  registerGenerateJob(server.builds);
  registerToolchainInstall(server, jobOptions);
  const lock: DesignLock = { pid: process.pid, port: server.port, token: server.token, url: server.url };
  if (!tryCreateLock(projectRoot, lock)) {
    // Another instance won the race between Step 1 and here: defer to it.
    await server.close();
    const winner = await attachOrClear(projectRoot);
    return winner !== undefined
      ? { kind: 'attached', lock: winner }
      : { kind: 'failed', message: 'another u8g2gl design took the project lock and is not answering; try again' };
  }
  const stop = async (): Promise<void> => {
    await server.close();
    removeLockIfOwned(projectRoot, server.token);
  };
  return { kind: 'started', server, stop };
}

/**
 * @brief Starts a server on a preferred port, or on any free one if that is taken.
 *
 * Whoever holds the port is left alone and never spoken to: it may be another
 * project's designer or a program that has nothing to do with this one.
 *
 * @param options What to serve; its `port` is ignored.
 * @param steady  The preferred port. Tests pass one of their own.
 * @throws Error as `startDesignServer` does, for anything but a refused port.
 */
export async function startOnSteadyPort(options: DesignServerOptions, steady: number = DESIGN_PORT): Promise<DesignServer> {
  try {
    return await startDesignServer({ ...options, port: steady });
  } catch (cause) {
    // EACCES too: Windows answers it for a port inside a range it has reserved.
    const { code } = cause as NodeJS.ErrnoException;
    if (code !== 'EADDRINUSE' && code !== 'EACCES') throw cause;
    return startDesignServer({ ...options, port: 0 });
  }
}

/**
 * @brief The `design` command.
 *
 * Prints the URL (or, under `--json`, one JSON line `{ url, port, pid,
 * attached }`), opens the browser unless `--no-open`, and for a started server
 * stays running until SIGINT or SIGTERM, then closes, removes the lock and
 * exits 0. Attaching exits 0 at once. A directory without u8g2gl.xml exits 1,
 * naming `u8g2gl init` as the next step, and so does a server that cannot start.
 * A project in a git work tree that does not ignore the lock gets one warning
 * on stderr first.
 *
 * @param args Parsed arguments.
 * @param json Whether `--json` was given.
 */
export async function runDesignCommand(args: DesignArgs, json: boolean): Promise<void> {
  // --- Step 1: Refuse a directory that is not a project ---
  if (args.projectNote !== undefined) {
    console.error(args.projectNote);
  }
  const projectRoot = resolve(args.projectDir);
  if (!existsSync(join(projectRoot, 'u8g2gl.xml'))) {
    // The refusal names the next step, so an author who ran `design` on an
    // empty folder learns how to start one rather than only that they cannot.
    const message =
      `'${args.projectDir}' is not a U8G2GL project: it has no u8g2gl.xml. ` +
      `Start one with: u8g2gl init ${args.projectDir}`;
    exitFailed({ code: DIAGNOSTIC_CODES.MISSING_FILE, severity: 'error', file: 'u8g2gl.xml', line: 1, column: 1, message }, json);
  }

  // --- Step 2: Warn, once, if git would offer the lock (and its token) for commit ---
  // stderr, so `--json`'s stdout stays one JSON line.
  const warning = lockIgnoreWarning(projectRoot);
  if (warning !== undefined) {
    console.error(`u8g2gl design: warning: ${warning}`);
  }

  // --- Step 3: The editor command, split once, before any request can arrive ---
  const editor = resolveEditorCommand(args.editor, process.env);
  if (editor !== undefined && 'error' in editor) {
    throw new Error(editor.error); // parseDesignArgs() refuses it first.
  }
  const opener = new FileOpener(editor !== undefined ? { editor } : {});

  // --- Step 4: Attach to the running server, or start one ---
  const session = await startOrAttach(projectRoot, args.port, opener, args.toolchain);
  if (session.kind === 'failed') {
    exitFailed(commandProblem(COMMAND_CODES.COMMAND_FAILED, session.message), json);
  }

  // --- Step 5: A started server's signal handlers, before anything is printed ---
  // Whoever reads the URL may signal the moment it arrives; a handler
  // installed after printing leaves a window in which SIGINT or SIGTERM takes
  // its default action, killing the process with the lock still on disk.
  if (session.kind === 'started') {
    installShutdown(projectRoot, session);
  }

  // --- Step 6: Report the URL, and open it; an attaching run is done ---
  const lock = session.kind === 'started'
    ? { url: session.server.url, port: session.server.port, pid: process.pid }
    : session.lock;
  if (json) {
    console.log(JSON.stringify({ url: lock.url, port: lock.port, pid: lock.pid, attached: session.kind === 'attached' }));
  } else if (session.kind === 'attached') {
    console.log(`u8g2gl design · already running for ${projectRoot} (pid ${lock.pid})`);
    console.log(`  → ${lock.url}`);
  } else {
    console.log(`u8g2gl design · ${projectRoot}`);
    console.log(`  → ${lock.url}`);
    console.log('  Ctrl-C to stop.');
  }
  if (args.open) {
    openBrowser(lock.url);
  }
  if (session.kind === 'attached') {
    process.exit(0);
  }
  // A started server keeps the process alive until a signal ends it.
}

// exitFailed
// Reports why no designer was started, and exits 1.
//   problem — what is wrong
//   json    — whether --json was given
function exitFailed(problem: Diagnostic, json: boolean): never {
  if (json) {
    console.log(JSON.stringify(jsonFailure([problem]), null, 2));
  } else {
    console.error(`u8g2gl design: ${problem.message}`);
  }
  process.exit(1);
}

// installShutdown
// SIGINT and SIGTERM close the server, remove the lock and exit 0 (1 if the
// close fails); a second signal while stopping is ignored. An `exit` hook
// removes the lock on any exit no signal handler saw (an uncaught error), so
// the lock never outlives the process that wrote it.
//   projectRoot — absolute project directory
//   session     — the started session
function installShutdown(projectRoot: string, session: Extract<DesignSession, { kind: 'started' }>): void {
  let stopping = false;
  const shutdown = (): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    session.stop().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('exit', () => removeLockIfOwned(projectRoot, session.server.token));
}

// attachOrClear
// The project's lock if its server is live; otherwise deletes the stale lock
// (if any) and returns undefined.
//   projectRoot — absolute project directory
async function attachOrClear(projectRoot: string): Promise<DesignLock | undefined> {
  const lock = readLock(projectRoot);
  if (lock !== undefined && (await isLockLive(lock))) {
    return lock;
  }
  // Token-guarded: if another instance has replaced the lock since it was
  // read, its new lock is left alone. A malformed lock reads as undefined and
  // is deleted as stale.
  removeLockIfOwned(projectRoot, lock?.token);
  return undefined;
}
