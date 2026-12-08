/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/toolchain/detect-toolchain.ts
 * Purpose: Decides which Emscripten the project editor Wasm is built with, and
 *          says why. U8G2GL's own managed install, in the cache directory, is
 *          the toolchain by default. An `em++` already on `PATH` is used only
 *          when the user asks for it (`U8G2GL_TOOLCHAIN=path`, or
 *          `--toolchain path`), and even then only at exactly the pinned
 *          version, because a different compiler version is a different
 *          renderer. A copy on `PATH` that nobody asked for is reported and
 *          never used: an Emscripten that happens to be installed for another
 *          project must not decide what the designer draws. `toolchain status`,
 *          `toolchain path`, `toolchain install`, the build jobs and
 *          `scripts/with-toolchain.mjs` all ask this one function, so they
 *          always agree.
 * Description: `resolveToolchainRequest` turns the `--toolchain` flag and the
 *              `U8G2GL_TOOLCHAIN` variable into a request, the flag winning.
 *              `detectToolchain` then reads `PATH` for the first `em++` (the
 *              one a shell would run), learns its version from the
 *              `emscripten-version.txt` Emscripten ships beside it, falling
 *              back to `em++ --version`, checks the managed checkout's
 *              completion marker, and selects the one the request names.
 *              There is no fallback from one source to the other: a request
 *              for `PATH` that `PATH` cannot meet selects nothing, and says so.
 *
 * Exports:
 * - ToolchainSource:      'path' | 'managed'
 * - ToolchainChoice:      What the user asked for: 'managed' (the default) or 'path'
 * - TOOLCHAIN_CHOICES:    The choices, in the order messages name them
 * - TOOLCHAIN_VARIABLE:   'U8G2GL_TOOLCHAIN', the environment variable that chooses
 * - ToolchainRequest:     A choice and where it came from
 * - resolveToolchainRequest(): The request from `--toolchain` and the environment
 * - SelectedToolchain:    The Emscripten to use and how to run it
 * - PathCandidate:        The `em++` found on PATH, usable or not
 * - ToolchainStatus:      Everything detection found
 * - detectToolchain():    Find the toolchain to use
 * - selectionReason():    Why the selected toolchain was chosen, in a phrase
 * - noToolchainMessage(): What to do when nothing was selected
 * - parseEmscriptenVersion(): A version from `emscripten-version.txt` or `--version` text
 */

import { dirname, join } from 'node:path';
import type { ToolchainHost } from './toolchain-host.js';
import { EMSCRIPTEN_VERSION, managedLayout, withoutUserEmsdk, type ManagedLayout } from './toolchain-paths.js';

/** Where a usable toolchain came from. */
export type ToolchainSource = 'path' | 'managed';

/** Which source the user asked for. `managed` is the default. */
export type ToolchainChoice = 'managed' | 'path';

/** The choices, in the order a message names them: the default first. */
export const TOOLCHAIN_CHOICES: readonly ToolchainChoice[] = ['managed', 'path'];

/** The environment variable that chooses, as `--toolchain` does. */
export const TOOLCHAIN_VARIABLE = 'U8G2GL_TOOLCHAIN';

/** A choice, and where it came from, so a message can name the setting to change. */
export interface ToolchainRequest {
  readonly choice: ToolchainChoice;
  /** `default` when neither the flag nor the variable was given. */
  readonly from: 'default' | 'environment' | 'flag';
}

/** The Emscripten to build with. */
export interface SelectedToolchain {
  readonly source: ToolchainSource;
  readonly version: string;
  /** The C++ driver, absolute. */
  readonly emxx: string;
  /** The C driver beside it. */
  readonly emcc: string;
  /** For the managed install, the script a shell sources to use it. */
  readonly envScript?: string;
  /** The environment to run `emxx` and `emcc` in. */
  readonly env: NodeJS.ProcessEnv;
}

/** The first `em++` on PATH. */
export interface PathCandidate {
  readonly emxx: string;
  /** Undefined when no version could be read. */
  readonly version?: string;
}

/** What detection found. */
export interface ToolchainStatus {
  /** What was asked for, or why the request could not be understood. */
  readonly request: ToolchainRequest | { readonly error: string };
  /** The toolchain to use, or undefined if there is none. */
  readonly selected?: SelectedToolchain;
  /** The first `em++` on PATH, if any. */
  readonly onPath?: PathCandidate;
  /** An `em++` on PATH at the pinned version that was not used because nobody asked for it. */
  readonly pathIgnored: boolean;
  /** The managed install's location and state. */
  readonly managed: {
    readonly layout: ManagedLayout;
    readonly installed: boolean;
    /** A checkout with no completion marker: an interrupted install. */
    readonly incomplete: boolean;
  };
  /** One line per reason a candidate was not used. */
  readonly notes: readonly string[];
}

/**
 * @brief A semantic version from `emscripten-version.txt` (`"5.0.3"`) or the
 *        first line of `em++ --version` (`emcc (...) 5.0.3 (hash)`).
 *
 * @return The version, or undefined if the text has none.
 */
export function parseEmscriptenVersion(text: string): string | undefined {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
  return /\b(\d+\.\d+\.\d+)\b/.exec(firstLine)?.[1];
}

/**
 * @brief The request from `--toolchain` and `U8G2GL_TOOLCHAIN`; the flag wins.
 *
 * An empty or absent variable is the default. Anything other than `managed`
 * or `path` is refused, naming both, so a typo never silently selects the
 * default.
 *
 * @param flag The `--toolchain` value, if given.
 * @param env  The environment to read `U8G2GL_TOOLCHAIN` from.
 * @return The request, or `{ error }` for a caller to report as a usage error.
 */
export function resolveToolchainRequest(
  flag: string | undefined,
  env: Readonly<Record<string, string | undefined>>,
): ToolchainRequest | { readonly error: string } {
  const variable = env[TOOLCHAIN_VARIABLE];
  const [value, from, spelled] =
    flag !== undefined
      ? [flag, 'flag' as const, `--toolchain '${flag}'`]
      : variable !== undefined && variable !== ''
        ? [variable, 'environment' as const, `${TOOLCHAIN_VARIABLE}='${variable}'`]
        : ['managed', 'default' as const, ''];
  if (!(TOOLCHAIN_CHOICES as readonly string[]).includes(value)) {
    return {
      error: `${spelled} is not a toolchain: use 'managed' (U8G2GL's own install, the default) or 'path' (an em++ ${EMSCRIPTEN_VERSION} on PATH).`,
    };
  }
  return { choice: value as ToolchainChoice, from };
}

/**
 * @brief Finds the Emscripten to build with.
 *
 * @param host      The machine (PATH, filesystem, processes).
 * @param cacheRoot The cache directory the managed install lives under.
 * @param request   What the user asked for; read from `host.env` when absent.
 *                  An unreadable `U8G2GL_TOOLCHAIN` then selects nothing, the
 *                  reason in `request.error` (entry points refuse it first).
 * @return What was found, with `selected` set when the requested source is usable.
 */
export async function detectToolchain(host: ToolchainHost, cacheRoot: string, request?: ToolchainRequest): Promise<ToolchainStatus> {
  const notes: string[] = [];
  const layout = managedLayout(cacheRoot, host.platform);
  const asked = request ?? resolveToolchainRequest(undefined, host.env);

  // --- Step 1: The first em++ on PATH, and its version, used only if asked for ---
  // It is found and reported whatever was asked, so `status` can name a copy
  // it is ignoring and a message can offer it as the other way forward.
  const onPath = await findOnPath(host);
  const pathPinned = onPath !== undefined && onPath.version === EMSCRIPTEN_VERSION;
  const pathWanted = !('error' in asked) && asked.choice === 'path';
  let selected: SelectedToolchain | undefined;
  if (onPath !== undefined && !pathPinned) {
    notes.push(
      `em++ on PATH (${onPath.emxx}) is ${onPath.version ?? 'an unknown version'}, not ${EMSCRIPTEN_VERSION}; ` +
        'it is not used, because the designer must compile with exactly the pinned version.',
    );
  }
  if (pathWanted && onPath !== undefined && pathPinned) {
    selected = {
      source: 'path',
      version: EMSCRIPTEN_VERSION,
      emxx: onPath.emxx,
      emcc: siblingDriver(onPath.emxx, 'emcc'),
      env: host.env,
    };
  }

  // --- Step 2: The managed install, complete only with its marker ---
  const checkout = host.exists(layout.root);
  const installed = checkout && host.exists(layout.marker) && host.exists(layout.emxx);
  const incomplete = checkout && !installed;
  if (incomplete) {
    notes.push(`${layout.root} is an incomplete install; 'u8g2gl toolchain install' replaces it.`);
  }
  const managedWanted = !('error' in asked) && asked.choice === 'managed';
  if (managedWanted && installed) {
    selected = {
      source: 'managed',
      version: EMSCRIPTEN_VERSION,
      emxx: layout.emxx,
      emcc: siblingDriver(layout.emxx, 'emcc'),
      envScript: layout.envScript,
      env: managedEnv(host, layout),
    };
  }

  // --- Step 3: A pinned copy on PATH that nobody asked for is named, not used ---
  const pathIgnored = pathPinned && !pathWanted;
  if (pathIgnored && onPath !== undefined) {
    notes.push(
      `em++ on PATH (${onPath.emxx}) is ${EMSCRIPTEN_VERSION}, but is not used: ` +
        `U8G2GL uses its own install unless ${TOOLCHAIN_VARIABLE}=path or --toolchain path asks for the one on PATH.`,
    );
  }

  return { request: asked, selected, onPath, pathIgnored, managed: { layout, installed, incomplete }, notes };
}

/**
 * @brief Why the selected toolchain is the one in use, as a phrase.
 *
 * @param status What detectToolchain found.
 * @return For example "the default" or "U8G2GL_TOOLCHAIN=path asked for it";
 *         undefined when nothing was selected.
 */
export function selectionReason(status: ToolchainStatus): string | undefined {
  if (status.selected === undefined || 'error' in status.request) {
    return undefined;
  }
  const { choice, from } = status.request;
  if (from === 'default') {
    return `the default; an em++ on PATH is used only when ${TOOLCHAIN_VARIABLE}=path or --toolchain path asks for it`;
  }
  return `${from === 'flag' ? `--toolchain ${choice}` : `${TOOLCHAIN_VARIABLE}=${choice}`} asked for it`;
}

/**
 * @brief What to do when nothing was selected: why, then both ways forward,
 *        the managed install and an `em++` on PATH.
 *
 * @param status What detectToolchain found, with nothing selected.
 * @return One or two sentences, ending in a full stop; for `status`, `path`,
 *         the build jobs' failures and `scripts/with-toolchain.mjs`.
 */
export function noToolchainMessage(status: ToolchainStatus): string {
  // --- Step 1: A request that could not be read says only that ---
  if ('error' in status.request) {
    return status.request.error;
  }

  // --- Step 2: PATH was asked for and cannot provide ---
  const install = `'u8g2gl toolchain install'`;
  if (status.request.choice === 'path') {
    const asked = status.request.from === 'flag' ? '--toolchain path' : `${TOOLCHAIN_VARIABLE}=path`;
    const found =
      status.onPath === undefined
        ? 'there is no em++ on PATH'
        : `the em++ on PATH (${status.onPath.emxx}) is ${status.onPath.version ?? 'an unknown version'}`;
    return (
      `${asked} asks for Emscripten ${EMSCRIPTEN_VERSION} on PATH, and ${found}. ` +
      `Put Emscripten ${EMSCRIPTEN_VERSION}'s em++ on PATH, or drop ${asked} to use U8G2GL's own install (${install} installs it).`
    );
  }

  // --- Step 3: The managed install was asked for (or defaulted to) and is missing ---
  const pathWay =
    status.pathIgnored && status.onPath !== undefined
      ? `or use the em++ ${EMSCRIPTEN_VERSION} already on PATH (${status.onPath.emxx}) with ${TOOLCHAIN_VARIABLE}=path or --toolchain path`
      : `or put Emscripten ${EMSCRIPTEN_VERSION}'s em++ on PATH and set ${TOOLCHAIN_VARIABLE}=path (or pass --toolchain path)`;
  return `U8G2GL's own Emscripten ${EMSCRIPTEN_VERSION} is not installed. Run ${install}, ${pathWay}.`;
}

// findOnPath
// The first em++ in PATH order, as a shell would resolve it, and its version.
// The version file is read from beside the real path, because PATH often holds
// a symlink (a package manager's bin directory) to the emscripten directory.
//   host — the machine
async function findOnPath(host: ToolchainHost): Promise<PathCandidate | undefined> {
  const windows = host.platform === 'win32';
  const separator = windows ? ';' : ':';
  const name = windows ? 'em++.bat' : 'em++';
  for (const dir of (host.env.PATH ?? host.env.Path ?? '').split(separator)) {
    if (dir === '') {
      continue;
    }
    const emxx = join(dir, name);
    if (!host.exists(emxx)) {
      continue;
    }
    const versionFile = host.readText(join(dirname(host.realPath(emxx)), 'emscripten-version.txt'));
    let version = versionFile === undefined ? undefined : parseEmscriptenVersion(versionFile);
    if (version === undefined) {
      const result = await host.run(emxx, ['--version']);
      version = result.code === 0 ? parseEmscriptenVersion(result.stdout) : undefined;
    }
    return { emxx, version };
  }
  return undefined;
}

// siblingDriver
// The other compiler driver in the same directory: emcc beside em++.
function siblingDriver(emxx: string, driver: string): string {
  return join(dirname(emxx), emxx.endsWith('.bat') ? `${driver}.bat` : driver);
}

// managedEnv
// The environment emsdk_env.sh would set up, without sourcing it: the checkout
// and its Emscripten first on PATH, and EMSDK naming the checkout, so the
// drivers find the configuration `emsdk activate` wrote there. Every variable
// a user's own emsdk exports is removed first (USER_EMSDK_VARIABLES, the same
// list the installer strips), so their install, and their cache, are never
// consulted or written by a managed build. Where emsdk installed its own
// Python (it does on macOS), EMSDK_PYTHON names it, as emsdk_env.sh does: the
// drivers otherwise run under the first python3 on PATH, which on a stock Mac
// is a Python too old for Emscripten.
function managedEnv(host: ToolchainHost, layout: ManagedLayout): NodeJS.ProcessEnv {
  const separator = host.platform === 'win32' ? ';' : ':';
  const path = [layout.root, layout.emscriptenDir, host.env.PATH ?? ''].filter((part) => part !== '').join(separator);
  const python = managedPython(host, layout);
  return { ...withoutUserEmsdk(host.env), PATH: path, EMSDK: layout.root, ...(python !== undefined ? { EMSDK_PYTHON: python } : {}) };
}

// managedPython
// The Python emsdk installed into the checkout, read from the `PYTHON` line of
// the configuration `emsdk activate` wrote (`emsdk_path + '/python/<ver>/bin/python3'`),
// or undefined when it names none or the file is missing (Linux, where emsdk
// uses the system's).
//   host, layout — the machine and the managed checkout
function managedPython(host: ToolchainHost, layout: ManagedLayout): string | undefined {
  const config = host.readText(join(layout.root, '.emscripten')) ?? '';
  const relative = /^PYTHON\s*=\s*emsdk_path\s*\+\s*'([^']+)'/m.exec(config)?.[1];
  if (relative === undefined) {
    return undefined;
  }
  const python = join(layout.root, ...relative.split('/').filter((part) => part !== ''));
  return host.exists(python) ? python : undefined;
}
