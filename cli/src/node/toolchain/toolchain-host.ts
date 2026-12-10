/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/toolchain/toolchain-host.ts
 * Purpose: Every external effect the toolchain code has — spawning a process
 *          (which is also how it reaches the network: `git clone`, `emsdk
 *          install`), touching the filesystem, reading the environment — goes
 *          through one injected interface. Installing Emscripten is a large
 *          download and install that must never happen by accident, so the code that
 *          decides *whether* and *how* to install is tested against a fake
 *          host that records commands, and only `nodeToolchainHost()` can
 *          touch the real machine.
 * Description: `ToolchainHost` is the interface; `nodeToolchainHost()` is the
 *              real implementation over `node:child_process` and `node:fs`.
 *              A process's output can pass straight to the terminal (the
 *              CLI's install), be captured, or be relayed line by line as it
 *              arrives (`onLine`), which is how the design server streams an
 *              install's progress to the designer.
 *
 * Exports:
 * - RunResult:            A finished process's exit code and output
 * - RunOptions:           Working directory, environment, terminal passthrough or line relay for one process
 * - ToolchainHost:        The injected effects
 * - nodeToolchainHost():  The real host
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

/** A finished process. `code` is null when it could not be started or was killed. */
export interface RunResult {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** How to run one process. */
export interface RunOptions {
  readonly cwd?: string;
  /** The complete environment; the host's own when absent. */
  readonly env?: NodeJS.ProcessEnv;
  /** Show the process's output to the user as it runs (a long download). */
  readonly inherit?: boolean;
  /**
   * Each line of the process's output (stdout and stderr) as it arrives, for
   * a caller that relays progress rather than handing over the terminal (the
   * design server's install). Ignored with `inherit`. Carriage-return
   * progress redraws count as lines too, so a percentage arrives as it moves.
   */
  readonly onLine?: (line: string) => void;
}

/**
 * The toolchain code's view of the machine.
 */
export interface ToolchainHost {
  /** `process.platform`. */
  readonly platform: NodeJS.Platform;
  /** The environment detection reads (`PATH`) and child processes start from. */
  readonly env: NodeJS.ProcessEnv;
  /** The user's home directory. */
  readonly home: string;
  /** Runs a process to completion. Never throws: a spawn failure is `code: null`. */
  run(command: string, args: readonly string[], options?: RunOptions): Promise<RunResult>;
  exists(path: string): boolean;
  /** The file's text, or undefined if it cannot be read. */
  readText(path: string): string | undefined;
  writeText(path: string, text: string): void;
  /** Creates a directory and its parents. */
  makeDir(path: string): void;
  /** Deletes a file or directory tree; absent is not an error. */
  remove(path: string): void;
  /** The path with symlinks resolved, or the path itself if that fails. */
  realPath(path: string): string;
}

/**
 * @brief The real host: this process's platform, environment and filesystem.
 */
export function nodeToolchainHost(): ToolchainHost {
  return {
    platform: process.platform,
    env: process.env,
    home: homedir(),
    run: (command, args, options = {}) =>
      new Promise<RunResult>((resolve) => {
        let stdout = '';
        let stderr = '';
        const child = spawn(command, args, {
          cwd: options.cwd,
          env: options.env ?? process.env,
          stdio: options.inherit === true ? 'inherit' : 'pipe',
          // emsdk's Windows driver is a .bat, which only a shell can run. With
          // a shell, cmd.exe interprets every argument unescaped, so callers
          // pass only constants and paths beneath the toolchain cache root;
          // a cache path containing cmd.exe metacharacters (& | ^) would break it.
          shell: process.platform === 'win32',
        });
        const lines = { stdout: lineSplitter(options.onLine), stderr: lineSplitter(options.onLine) };
        child.stdout?.on('data', (chunk: Buffer) => {
          stdout += chunk.toString();
          lines.stdout.push(chunk.toString());
        });
        child.stderr?.on('data', (chunk: Buffer) => {
          stderr += chunk.toString();
          lines.stderr.push(chunk.toString());
        });
        child.on('error', (error) => resolve({ code: null, stdout, stderr: stderr + error.message }));
        child.on('close', (code) => {
          lines.stdout.end();
          lines.stderr.end();
          resolve({ code, stdout, stderr });
        });
      }),
    exists: (path) => existsSync(path),
    readText: (path) => {
      try {
        return readFileSync(path, 'utf8');
      } catch {
        return undefined;
      }
    },
    writeText: (path, text) => writeFileSync(path, text),
    makeDir: (path) => mkdirSync(path, { recursive: true }),
    remove: (path) => rmSync(path, { recursive: true, force: true }),
    realPath: (path) => {
      try {
        return realpathSync(path);
      } catch {
        return path;
      }
    },
  };
}

// lineSplitter
// Turns a stream's chunks into whole lines for RunOptions.onLine, holding a
// partial line until its end arrives. A line ends at \n or at a lone \r (a
// progress redraw). Blank lines are dropped. Does nothing without a callback.
//   onLine — the callback, or undefined
function lineSplitter(onLine: ((line: string) => void) | undefined): { push(chunk: string): void; end(): void } {
  let pending = '';
  const emit = (line: string): void => {
    if (line.trim() !== '') onLine?.(line.trimEnd());
  };
  return {
    push(chunk) {
      if (onLine === undefined) return;
      const parts = (pending + chunk).split(/\r\n|\n|\r/);
      pending = parts.pop() ?? '';
      parts.forEach(emit);
    },
    end() {
      emit(pending);
      pending = '';
    },
  };
}
