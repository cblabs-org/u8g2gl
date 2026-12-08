#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/build-bdfconv.ts
 * Purpose: Regenerates the committed bdfconv Wasm artefact (§14.1) so `<bdf>`
 *          fonts compile identically in the CLI (Node) and the designer (browser) with
 *          no Emscripten dependency at install or test time — the same
 *          "measure once, commit the artefact, verify the recorded hashes" pattern
 *          build-catalogue.ts uses for the display catalogue (Q-11).
 * Description: Builds U8G2's bdfconv sources from the pinned submodule (or a
 *              `--u8g2-path`) with the Emscripten every other U8G2GL build uses,
 *              chosen by the CLI's own detection (`detectToolchain()`): U8G2GL's
 *              managed install by default, an `em++` on PATH only when
 *              `--toolchain path` or `U8G2GL_TOOLCHAIN=path` asks for it. An emsdk
 *              found any other way (`EMSDK`, whatever is first on PATH) is never
 *              used. The compiler is refused unless `emcc --version` reports exactly
 *              the pinned version — a silent version drift here would make the
 *              committed artefact's provenance a lie. `--check` stops after
 *              choosing the compiler and printing the command it would run,
 *              writing nothing. Writes the
 *              glue source into src/data/bdfconv/ as a real, statically importable ES
 *              module (a `data:` URL dynamic import cannot survive a
 *              browser's Content-Security-Policy, and no bundler can see through it), and
 *              the raw Wasm bytes as a JSON module (so tsc's `resolveJsonModule` copies it
 *              into dist/ the same way it already does for catalogue.json). Records U8G2's
 *              commit, Emscripten's version and commit, the exact flags used and the
 *              sha256 of every committed file into bdfconv-source.json.
 *
 * Usage:
 *   npm run build:bdfconv [-- --check] [-- --toolchain managed|path] [-- --u8g2-path <dir>]
 *
 * Exports (for the tests; running the file builds):
 * - BdfconvArgs:            The parsed command line
 * - parseBdfconvArgs():     The command line, or a usage error
 * - BdfconvCompiler:        The emcc chosen, its environment and identity
 * - selectBdfconvCompiler(): The emcc to build with, by the CLI's detection
 * - bdfconvEmccArgs():      emcc's arguments for a build
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readU8g2Source } from './catalogue-builder.js';
import { detectToolchain, noToolchainMessage, resolveToolchainRequest, type ToolchainRequest, type ToolchainSource } from './toolchain/detect-toolchain.js';
import { nodeToolchainHost, type ToolchainHost } from './toolchain/toolchain-host.js';
import { EMSCRIPTEN_VERSION, toolchainCacheRoot } from './toolchain/toolchain-paths.js';

// The Emscripten version bdfconv is built with is the one pin every U8G2GL
// build shares, EMSCRIPTEN_VERSION. Measured 2026-09-28 at 5.0.3: it produces a
// Wasm module whose output is byte-identical to native bdfconv. Any other
// version refuses to build rather than silently shipping an artefact nobody
// measured.

/**
 * Recorded emcc flags, with why each is there:
 * - `-O2`: optimised code, as for any shipped artefact.
 * - `-w`: silence compiler warnings from U8G2's own C sources, which this build
 *   does not own and cannot change.
 * - `-sMODULARIZE` and `-sEXPORT_ES6`: the glue is one ES module whose default
 *   export is a factory, so it can be imported statically.
 * - `-sENVIRONMENT=web`: only the web loader is compiled in, so the glue imports
 *   nothing Node-specific and runs unchanged in a browser and in Node (the bytes
 *   are supplied by the caller, see `bdfconv-instance.ts`).
 * - `-sEXIT_RUNTIME=1`: bdfconv's `exit()` surfaces as a thrown `ExitStatus`,
 *   which `convertBdf()` catches to read the exit status.
 * - `-sINVOKE_RUN=0`: `main()` does not run at load; the caller runs it with
 *   its own argv through `callMain`.
 * - `-sEXPORTED_RUNTIME_METHODS=FS,callMain`: the two runtime surfaces the
 *   caller uses, the in-memory filesystem and `callMain`.
 * - `-sALLOW_MEMORY_GROWTH=1`: the default heap OOMs converting U8G2's largest bundled
 *   BDF (unifont_jp.bdf, 9.4 MB) with no `-m` restriction; growth fixes it.
 * - `-ffile-prefix-map` (appended in code, since its value is this machine's absolute
 *   source path): without it, the compiler embeds that absolute path as debug-info
 *   strings in the .wasm, which would make two checkouts at different paths produce
 *   different bytes from identical source — measured and confirmed.
 */
const EMCC_BASE_FLAGS = [
  '-O2',
  '-w',
  '-sMODULARIZE',
  '-sEXPORT_ES6',
  '-sENVIRONMENT=web',
  '-sEXIT_RUNTIME=1',
  '-sINVOKE_RUN=0',
  '-sEXPORTED_RUNTIME_METHODS=FS,callMain',
  '-sALLOW_MEMORY_GROWTH=1',
] as const;

/** Placeholder recorded in bdfconv-source.json in place of the real, machine-specific path. */
const FILE_PREFIX_MAP_PLACEHOLDER = '<bdfconv-source-dir>';

/**
 * @brief Resolves a path string, expanding `~` to the user's home directory.
 * @param inputPath Raw path input from command line or environment.
 * @return Fully resolved absolute filesystem path.
 */
function expandHome(inputPath: string): string {
  if (inputPath.startsWith('~/') || inputPath === '~') {
    return resolve(homedir(), inputPath.slice(inputPath === '~' ? 1 : 2));
  }
  return resolve(inputPath);
}

/** The parsed command line. */
export interface BdfconvArgs {
  /** `--u8g2-path`, if given (else `U8G2_PATH`, else the submodule). */
  readonly u8g2Path?: string;
  /** `--check`: choose the compiler and print the command, building nothing. */
  readonly check: boolean;
  /** Which Emscripten: `--toolchain`, else `U8G2GL_TOOLCHAIN`, else managed. */
  readonly request: ToolchainRequest;
}

/**
 * @brief Parses build-bdfconv's command line.
 *
 * `--emsdk` is refused by name, because it used to choose an emsdk and a
 * script that still passes it must not silently build with another.
 *
 * @param args The arguments after the script.
 * @param env  The environment, for `U8G2GL_TOOLCHAIN`.
 * @return The parsed arguments, or `{ error }`.
 */
export function parseBdfconvArgs(
  args: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): BdfconvArgs | { readonly error: string } {
  let u8g2Path: string | undefined;
  let toolchain: string | undefined;
  let check = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    const [name, inline] = arg.startsWith('--') && arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
    const value = (): string | undefined => inline ?? args[++i];
    if (name === '--check' && inline === undefined) {
      check = true;
    } else if (name === '--u8g2-path' || name === '--toolchain') {
      const given = value();
      if (given === undefined || given === '') {
        return { error: `${name} needs a value.` };
      }
      if (name === '--u8g2-path') u8g2Path = given;
      else toolchain = given;
    } else if (name === '--emsdk') {
      return {
        error:
          "--emsdk is no longer accepted: bdfconv is built with U8G2GL's own Emscripten ('u8g2gl toolchain install'), " +
          'or with an em++ on PATH when --toolchain path or U8G2GL_TOOLCHAIN=path asks for it.',
      };
    } else {
      return { error: `Unknown option '${arg}'. Options: --check, --toolchain managed|path, --u8g2-path <dir>.` };
    }
  }
  const request = resolveToolchainRequest(toolchain, env);
  if ('error' in request) {
    return { error: request.error };
  }
  return { ...(u8g2Path !== undefined ? { u8g2Path } : {}), check, request };
}

/** The emcc to build with, as the CLI's detection chose it. */
export interface BdfconvCompiler {
  /** Where it came from: the managed install or an em++ on PATH. */
  readonly source: ToolchainSource;
  /** emcc's absolute path. */
  readonly emcc: string;
  /** The environment it runs in (the managed install's, or the host's for PATH). */
  readonly env: NodeJS.ProcessEnv;
  /** What `emcc --version` reports, recorded as the artefact's provenance. */
  readonly version: string;
  readonly commit: string;
}

/**
 * @brief Chooses the emcc to build bdfconv with: the one the CLI's detection
 *        selects for the request, confirmed by its own `--version`.
 *
 * @param host      The machine.
 * @param cacheRoot The cache directory the managed install lives under.
 * @param request   Which Emscripten was asked for.
 * @return The compiler, or `{ error }` naming why there is none and how to get one.
 */
export async function selectBdfconvCompiler(
  host: ToolchainHost,
  cacheRoot: string,
  request: ToolchainRequest,
): Promise<BdfconvCompiler | { readonly error: string }> {
  // --- Step 1: The CLI's own choice, by the rule every build follows ---
  const status = await detectToolchain(host, cacheRoot, request);
  const selected = status.selected;
  if (selected === undefined) {
    return { error: `no Emscripten ${EMSCRIPTEN_VERSION}: ${noToolchainMessage(status)}` };
  }

  // --- Step 2: emcc's own word for its version and commit, the provenance recorded ---
  const answer = await host.run(selected.emcc, ['--version'], { env: selected.env });
  const match = /(\d+\.\d+\.\d+)\s*\(([0-9a-f]+)\)/.exec(answer.stdout);
  if (answer.code !== 0 || match?.[1] === undefined || match[2] === undefined) {
    return { error: `could not read the version of ${selected.emcc}: ${(answer.stderr || answer.stdout).trim() || `exit ${String(answer.code)}`}` };
  }
  if (match[1] !== EMSCRIPTEN_VERSION) {
    return {
      error:
        `Pinned Emscripten is ${EMSCRIPTEN_VERSION}, but ${selected.emcc} reports ${match[1]} (${match[2]}). ` +
        'Refusing to build an artefact whose provenance would not match what was measured.',
    };
  }
  return { source: selected.source, emcc: selected.emcc, env: selected.env, version: match[1], commit: match[2] };
}

/**
 * @brief emcc's arguments for a bdfconv build.
 *
 * @param bdfconvSrcDir The bdfconv source directory, mapped out of the debug info.
 * @param sourceFiles   Its `.c` files, sorted.
 * @param gluePath      Where the glue module is written; the .wasm goes beside it.
 * @return The flags, `-o` and the sources.
 */
export function bdfconvEmccArgs(bdfconvSrcDir: string, sourceFiles: readonly string[], gluePath: string): string[] {
  return [...EMCC_BASE_FLAGS, `-ffile-prefix-map=${bdfconvSrcDir}=bdfconv`, '-o', gluePath, ...sourceFiles];
}

/**
 * @brief Computes a file's or buffer's sha256, hex-encoded.
 * @param data Bytes or UTF-8 text to hash.
 * @return Lowercase hex digest.
 */
function sha256(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * @brief Main execution function for the build-bdfconv CLI script.
 */
async function main(): Promise<void> {
  // --- Step 1: Parse arguments ---
  const parsed = parseBdfconvArgs(process.argv.slice(2), process.env);
  if ('error' in parsed) {
    console.error(`[u8g2gl] ${parsed.error}`);
    process.exit(2);
  }
  const { u8g2Path, check, request } = parsed;

  // --- Step 2: Resolve paths. The script lives in cli/src/node (or cli/dist/node), so
  //     the repository root is three levels up (same layout as build-catalogue.ts). ---
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(scriptDir, '..', '..', '..');
  const submodulePath = resolve(repoRoot, 'extern', 'u8g2');
  const resolvedU8g2Path = expandHome(u8g2Path ?? process.env['U8G2_PATH'] ?? submodulePath);
  const bdfconvSrcDir = join(resolvedU8g2Path, 'tools', 'font', 'bdfconv');
  if (!existsSync(bdfconvSrcDir)) {
    throw new Error(`bdfconv sources not found: ${bdfconvSrcDir}`);
  }

  console.log(`[u8g2gl] bdfconv sources: ${bdfconvSrcDir}`);

  // --- Step 3: Identify the U8G2 source commit — must match catalogue-source.json
  //     (checked by test/bdfconv/provenance.test.ts), so the font list and the converter cannot silently diverge. ---
  const u8g2Source = readU8g2Source(resolvedU8g2Path);
  if (u8g2Source.commit === null) {
    console.warn(
      `[u8g2gl] Warning: ${resolvedU8g2Path} is not the top of a git checkout, so no ` +
        'U8G2 commit can be recorded. Build from extern/u8g2 for a reproducible artefact.'
    );
  }

  // --- Step 4: The Emscripten the CLI's detection selects, at the pinned version ---
  const host = nodeToolchainHost();
  const compiler = await selectBdfconvCompiler(host, toolchainCacheRoot(host.platform, host.env, host.home), request);
  if ('error' in compiler) {
    console.error(`[u8g2gl] ${compiler.error}`);
    process.exit(1);
  }
  const emccIdentity = { version: compiler.version, commit: compiler.commit };
  const where = compiler.source === 'managed' ? 'the managed install' : 'em++ on PATH';
  console.log(`[u8g2gl] emcc ${compiler.version} (${compiler.commit}) from ${where}: ${compiler.emcc}`);

  // --- Step 5: The command; --check stops here, having written nothing ---
  const scratchDir = resolve(repoRoot, 'tmp', 'bdfconv-build');
  const sourceFiles = readdirSync(bdfconvSrcDir)
    .filter((name) => name.endsWith('.c'))
    .sort()
    .map((name) => join(bdfconvSrcDir, name));
  if (sourceFiles.length === 0) {
    throw new Error(`No .c sources found in ${bdfconvSrcDir}`);
  }

  const gluePath = join(scratchDir, 'bdfconv.mjs');
  const wasmPath = join(scratchDir, 'bdfconv.wasm');
  const emccArgs = bdfconvEmccArgs(bdfconvSrcDir, sourceFiles, gluePath);
  if (check) {
    console.log(`[u8g2gl] --check: would run, in ${scratchDir}:`);
    console.log(`  ${[compiler.emcc, ...emccArgs].join(' ')}`);
    console.log('[u8g2gl] --check: nothing built or written.');
    return;
  }

  // --- Step 6: Build into a scratch directory under tmp/ (rule 02) ---
  rmSync(scratchDir, { recursive: true, force: true });
  mkdirSync(scratchDir, { recursive: true });
  console.log(`[u8g2gl] Running emcc on ${sourceFiles.length} sources...`);
  execFileSync(compiler.emcc, emccArgs, { cwd: scratchDir, stdio: 'inherit', env: compiler.env });

  if (!existsSync(gluePath) || !existsSync(wasmPath)) {
    throw new Error('emcc reported success but did not produce bdfconv.mjs/.wasm');
  }

  // --- Step 7: Read build output and compute hashes ---
  const glueSource = readFileSync(gluePath, 'utf8');
  const wasmBytes = readFileSync(wasmPath);
  const wasmSha256 = sha256(wasmBytes);

  // --- Step 8: Write the committed artefact modules ---
  const dataDir = resolve(scriptDir, '..', 'data', 'bdfconv');
  mkdirSync(dataDir, { recursive: true });

  const gluePathOut = resolve(dataDir, 'bdfconv-glue.generated.ts');
  const wasmPathOut = resolve(dataDir, 'bdfconv-wasm.json');
  const sourcePathOut = resolve(dataDir, 'bdfconv-source.json');

  // The glue is Emscripten's own EXPORT_ES6 output (`export default Module;`), so writing
  // it verbatim into a `.ts` file with these two header comments is enough to make it a
  // real module `tsc` copies into `dist/` and `src/core/fonts/` imports statically — no
  // `eval`, `new Function`, or `data:`/`blob:` URL anywhere in the chain.
  const gluePreamble =
    '/* eslint-disable */\n' +
    '// @ts-nocheck\n' +
    '// Generated by build-bdfconv.ts — do not edit by hand.\n' +
    '// Regenerate with `npm run build:bdfconv`.\n';
  writeFileSync(gluePathOut, gluePreamble + glueSource, 'utf8');
  writeFileSync(
    wasmPathOut,
    JSON.stringify({ base64: wasmBytes.toString('base64') }, null, 2) + '\n',
    'utf8'
  );

  // --- Step 9: Record provenance, hashed against the files as actually committed ---
  // Flags are recorded with the source directory's absolute path replaced by a
  // placeholder: the literal path is specific to this machine's checkout location, and
  // baking it into a committed file would make an unchanged project fail to regenerate
  // to an empty diff on a different machine (typescript.md §5, determinism). The flag's
  // effect does not depend on the literal value recorded here — only on the build using
  // the *actual* source directory at build time, which the script always does.
  const recordedFlags = [...EMCC_BASE_FLAGS, `-ffile-prefix-map=${FILE_PREFIX_MAP_PLACEHOLDER}=bdfconv`];
  const sourceRecord = {
    u8g2: { tag: u8g2Source.tag, commit: u8g2Source.commit },
    emscripten: { version: emccIdentity.version, commit: emccIdentity.commit },
    flags: recordedFlags,
    wasm: { sha256: wasmSha256 },
    artefacts: {
      'bdfconv-glue.generated.ts': sha256(readFileSync(gluePathOut)),
      'bdfconv-wasm.json': sha256(readFileSync(wasmPathOut)),
    },
  };
  writeFileSync(sourcePathOut, JSON.stringify(sourceRecord, null, 2) + '\n', 'utf8');

  // --- Step 10: Report ---
  console.log(`[u8g2gl] U8G2 ${u8g2Source.tag ?? '(none)'} commit ${u8g2Source.commit ?? '(unknown)'}`);
  console.log(`[u8g2gl] Wasm: ${wasmBytes.length} bytes, sha256 ${wasmSha256}`);
  console.log(`[u8g2gl] Glue: ${glueSource.length} chars`);
  console.log('[u8g2gl] Output written to:');
  console.log(`  - ${gluePathOut}`);
  console.log(`  - ${wasmPathOut}`);
  console.log(`  - ${sourcePathOut}`);
}

// Run only as a script, so the tests can import the functions above.
const invoked = process.argv[1];
if (invoked !== undefined && realpathSync(resolve(invoked)) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((error: unknown) => {
    console.error(`[u8g2gl] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
