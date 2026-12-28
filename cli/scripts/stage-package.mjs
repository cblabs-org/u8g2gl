/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/stage-package.mjs
 * Purpose: Makes `npm pack` (and so `npm publish`) of the CLI carry everything
 *          a design session reads, built fresh from the commit being packed.
 *          An installed CLI has no U8G2GL source tree beside it, so the
 *          package stages two directories it runs from: `designer/`, the production
 *          designer with the framework editor Wasm it bundles, and
 *          `framework/`, the sources a project's Wasm builds compile, named by
 *          the same parser the builds use (framework-sources.ts). Nothing is
 *          reused from an earlier build, so nothing stale can be packed.
 *
 *          The package is also versioned by its release tag
 *          (.agents/rules/03-versioning.md): the committed `package.json`
 *          holds only the core, `0.15.2`, and the channel lives in the
 *          `cli-v*` tag. Packing writes the tag's full version,
 *          `0.15.2-beta.1`, into the packed `package.json`, so the installed
 *          CLI reports, and stamps into generated code, the channel it was
 *          released on.
 * Description: Run as `prepack`, it refuses unless the tree is clean at HEAD
 *              and HEAD carries a `cli-v*` release tag that
 *              scripts/release-version.mjs accepts (its core equal to
 *              `package.json`'s), then:
 *              1. builds the CLI, whose toolchain detection the next step
 *                 needs, and checks that the Emscripten it selects is the
 *                 pinned version;
 *              2. builds the framework editor Wasm into a fresh build
 *                 directory, through scripts/with-toolchain.mjs, so it is
 *                 compiled by the toolchain U8G2GL selects (its own install
 *                 by default), never by whatever emsdk a shell has sourced;
 *              3. builds the designer (production) against it;
 *              4. stages `designer/` and `framework/`, each stamped with the
 *                 tag's full version and the commit (package-copy.ts), and
 *                 copies in the repository's `THIRD-PARTY-NOTICES.md`, which
 *                 covers what they carry, and the guide for coding agents,
 *                 `docs/agents.md`, as `skills/u8g2gl/SKILL.md`;
 *              5. writes the tag's full version, and the runtime release the
 *                 projects it starts will pin, into `package.json`, keeping
 *                 the committed file under build/ to restore.
 *              Run as `postpack` with `--clean`, it removes what it staged,
 *              all of which is git-ignored, and restores `package.json`.
 *              Progress and the builds' output go to stderr, so
 *              `npm pack --json` stays parseable.
 *
 *              It refuses to run under `npm publish` from the directory. npm
 *              reads the version it publishes as from `package.json` again
 *              after `postpack` has restored it, so a directory publish would
 *              register the core version for a tarball whose `package.json`
 *              says the full one. The tarball is published instead:
 *              `npm pack`, then `npm publish <tarball> --tag <channel>`,
 *              which reads the version from inside the tarball and runs no
 *              scripts (docs/RELEASING.md).
 *              Usage: node scripts/stage-package.mjs [--clean]
 */

import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { agentSkill } from './agent-skill.mjs';

const CLI_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(CLI_ROOT, '..');
const DESIGNER_ROOT = join(REPO_ROOT, 'designer');
/** Runs one command in the selected toolchain's environment (scripts/with-toolchain.mjs). */
const WITH_TOOLCHAIN = join(REPO_ROOT, 'scripts', 'with-toolchain.mjs');
/** Where the framework editor Wasm is built; removed first, so it is never reused. */
const WASM_BUILD = join(REPO_ROOT, 'build', 'package-wasm');
/** What is staged, inside the CLI package: all of it git-ignored, all of it removed at postpack. */
const STAGED = {
  designer: join(CLI_ROOT, 'designer'),
  framework: join(CLI_ROOT, 'framework'),
  notices: join(CLI_ROOT, 'THIRD-PARTY-NOTICES.md'),
  skills: join(CLI_ROOT, 'skills'),
};
const PACKAGE_JSON = join(CLI_ROOT, 'package.json');
/**
 * The committed package.json, kept while the packed one carries the tag's
 * full version. Under build/, which is git-ignored and outside the package.
 */
const PACKAGE_JSON_KEPT = join(REPO_ROOT, 'build', 'stage-package', 'package.json');

// log
// A progress line, on stderr (see the header).
function log(message) {
  process.stderr.write(`stage-package: ${message}\n`);
}

// refuse
// Stops the pack with what to do. Exit 1 makes npm abandon it.
function refuse(message) {
  process.stderr.write(`stage-package: refusing to pack: ${message}\n`);
  process.exit(1);
}

// run
// Runs a command to completion, its output on stderr; refuses if it fails.
//   command, args — what to run
//   options       — cwd and env for spawnSync
function run(command, args, options = {}) {
  log(`${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    stdio: ['ignore', 2, 2],
    // npm and the Emscripten wrappers are .cmd scripts on Windows.
    shell: process.platform === 'win32',
    ...options,
  });
  if (result.error !== undefined || result.status !== 0) {
    refuse(`'${command} ${args.join(' ')}' failed${result.error ? `: ${result.error.message}` : ` (exit ${result.status})`}`);
  }
}

// capture
// A command's stdout, or undefined if it cannot be run or fails.
function capture(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', cwd: REPO_ROOT, shell: process.platform === 'win32' });
  return result.error === undefined && result.status === 0 ? result.stdout : undefined;
}

// withToolchain
// The argument list that runs a command through scripts/with-toolchain.mjs,
// for run() and spawnSync() with Node as the command.
//   command, args — what to run in the toolchain's environment
function withToolchain(command, args) {
  return [WITH_TOOLCHAIN, command, ...args];
}

// removeStaged
// Removes everything staged, if present, and puts the committed package.json
// back if a pack left the tag's version in it.
function removeStaged() {
  for (const path of Object.values(STAGED)) {
    rmSync(path, { recursive: true, force: true });
  }
  if (existsSync(PACKAGE_JSON_KEPT)) {
    copyFileSync(PACKAGE_JSON_KEPT, PACKAGE_JSON);
    rmSync(PACKAGE_JSON_KEPT);
  }
}

// releaseVersion
// The full version to pack as, from the `cli-v*` release tag at HEAD: the
// highest by precedence when several are (a stable promoted onto its beta's
// commit), and only once scripts/release-version.mjs accepts it. With no tag,
// refuses with the commands that would create one. With it, the runtime
// release the package pins (runtimeTagBeside), refused if there is none.
async function releaseVersion() {
  const release = await import(pathToFileURL(join(REPO_ROOT, 'scripts', 'release-version.mjs')).href);

  // --- Step 1: The release tags at HEAD ---
  const atHead = release.releaseTagsAtHead('cli', { cwd: REPO_ROOT });
  if (atHead.length === 0) {
    const suggest = (channel) => release.nextTag('cli', channel, { cwd: REPO_ROOT }).tag ?? `$(node scripts/release-version.mjs next cli ${channel})`;
    refuse(
      'HEAD has no cli-v* release tag, and the package is versioned by its tag (.agents/rules/03-versioning.md). ' +
        `Tag HEAD first: 'git tag ${suggest('beta')}' for a release (the owner's), ` +
        `or 'git tag ${suggest('dev')}' in a throwaway clone to test a pack (docs/RELEASING.md)`,
    );
  }

  // --- Step 2: The highest one must pass the tag check ---
  const chosen = atHead[atHead.length - 1];
  const { refusals } = release.checkTag(chosen, { cwd: REPO_ROOT });
  if (refusals.length > 0) {
    refuse(`release-version refuses ${chosen}:\n  - ${refusals.join('\n  - ')}`);
  }

  // --- Step 3: The runtime release the projects it starts will pin ---
  const beside = release.runtimeTagBeside(chosen, { cwd: REPO_ROOT });
  if (beside.tag === null) {
    refuse(beside.refusals.join('\n  - '));
  }
  return { version: chosen.slice('cli-v'.length), runtimeTag: beside.tag };
}

// writePackedVersion
// Stage 5 in the header's list: the packed package.json carries the tag's full
// version, and the runtime release `init --platformio` pins (read by
// src/node/runtime-release.ts). The committed file is kept first, so postpack
// can restore it.
//   version    — the tag's full version
//   runtimeTag — the runtime's release tag
function writePackedVersion(version, runtimeTag) {
  const committed = readFileSync(PACKAGE_JSON, 'utf8');
  mkdirSync(dirname(PACKAGE_JSON_KEPT), { recursive: true });
  writeFileSync(PACKAGE_JSON_KEPT, committed);
  const manifest = JSON.parse(committed);
  manifest.version = version;
  manifest.u8g2gl = { runtimeTag };
  writeFileSync(PACKAGE_JSON, `${JSON.stringify(manifest, null, 2)}\n`);
}

// pinnedEmscripten
// The pinned Emscripten version, read from the module the toolchain code
// checks against, so the pin lives in one place. The CLI is not built yet
// when this runs, so the source is read rather than imported.
function pinnedEmscripten() {
  const source = readFileSync(join(CLI_ROOT, 'src', 'node', 'toolchain', 'toolchain-paths.ts'), 'utf8');
  const match = /export const EMSCRIPTEN_VERSION = '([^']+)'/.exec(source);
  if (match === null) {
    refuse('cannot find EMSCRIPTEN_VERSION in src/node/toolchain/toolchain-paths.ts');
  }
  return match[1];
}

// checkPreconditions
// The tree must be clean at HEAD, so the stamp's commit is the whole truth
// about what was packed. Returns the commit. The toolchain is checked in
// build(), once the CLI whose detection selects it is built.
function checkPreconditions() {
  // --- Step 1: A clean tree at HEAD ---
  const status = capture('git', ['status', '--porcelain']);
  if (status === undefined) {
    refuse('git is not available, or this is not a git checkout');
  }
  if (status.trim() !== '') {
    refuse(`the working tree is not clean (commit or stash first):\n${status.trimEnd()}`);
  }
  const commit = capture('git', ['rev-parse', 'HEAD'])?.trim();
  if (commit === undefined || commit === '') {
    refuse('cannot read the HEAD commit');
  }
  if (!existsSync(join(REPO_ROOT, 'extern', 'u8g2', 'csrc', 'u8g2.h'))) {
    refuse("the U8G2 submodule is not checked out: 'git submodule update --init --checkout extern/u8g2'");
  }

  // --- Step 2: The designer's dependencies, which the build needs ---
  if (!existsSync(join(DESIGNER_ROOT, 'node_modules'))) {
    refuse("the designer's dependencies are not installed: 'npm ci' in designer/");
  }
  return commit;
}

// checkToolchain
// Stage 1's check: the Emscripten the CLI selects (with-toolchain.mjs asks it)
// must report the pinned version, so the bundled framework editor Wasm is the
// one CI builds. Detection already insists on the pin; this reads the
// compiler's own banner, which is what actually compiles.
function checkToolchain() {
  const pinned = pinnedEmscripten();
  const result = spawnSync(process.execPath, withToolchain('emcc', ['--version']), { encoding: 'utf8', cwd: REPO_ROOT });
  if (result.error !== undefined || result.status !== 0) {
    refuse(`no Emscripten ${pinned} to build with:\n${(result.stderr ?? '').trim() || result.error?.message || 'emcc --version failed'}`);
  }
  const found = /\b(\d+\.\d+\.\d+)\b/.exec(result.stdout.split('\n')[0] ?? '')?.[1];
  if (found !== pinned) {
    refuse(`the selected emcc is ${found ?? 'an unknown version'}, not the pinned ${pinned}`);
  }
}

// build
// Stages 1 to 3 in the header's list, in that order: the CLI first, because
// with-toolchain.mjs asks its detection which Emscripten to use; then the
// framework editor Wasm, which the designer bundles.
function build() {
  // --- Step 1: The CLI, then the toolchain it selects ---
  run('npm', ['run', 'build'], { cwd: CLI_ROOT });
  checkToolchain();

  // --- Step 2: The framework editor Wasm, from an empty build directory ---
  rmSync(WASM_BUILD, { recursive: true, force: true });
  // Node itself needs no shell, and a shell would split an execPath with spaces.
  run(process.execPath, withToolchain('emcmake', ['cmake', '-S', REPO_ROOT, '-B', WASM_BUILD, '-DCMAKE_BUILD_TYPE=Release']), { shell: false });
  run(process.execPath, withToolchain('cmake', ['--build', WASM_BUILD, `-j${availableParallelism()}`, '--target', 'u8g2gl_editor']), { shell: false });

  // --- Step 3: The designer (production), bundling that Wasm ---
  const wasmDir = join(WASM_BUILD, 'wasm');
  run('npm', ['run', 'build'], { cwd: DESIGNER_ROOT, env: { ...process.env, U8G2GL_FRAMEWORK_WASM_DIR: wasmDir } });
  const dist = join(DESIGNER_ROOT, 'dist');
  // The designer's build only warns when the Wasm is missing; a package
  // without it would open projects that render nothing, so here it is fatal.
  for (const file of ['index.html', 'framework-wasm/u8g2gl_editor.js', 'framework-wasm/u8g2gl_editor.wasm']) {
    if (!existsSync(join(dist, file))) {
      refuse(`the designer build has no ${file}`);
    }
  }
  if (existsSync(join(dist, 'E2E-TEST-BUILD'))) {
    refuse('designer/dist/ is the end-to-end test build, not the production one');
  }
  return dist;
}

// stage
// Stage 4 in the header's list: copy and stamp. The framework's file set comes from
// the CLI just built, so it is the parser the packed CLI will run.
// The stamps carry the tag's full version, because that is the version the
// packed CLI reads from its package.json, and a staged copy is trusted only
// when its stamp names the CLI's own version (package-copy.ts).
//   designerDist — the designer build to copy
//   commit       — HEAD, for the stamps
//   version      — the tag's full version
async function stage(designerDist, commit, version) {
  const { stageFramework } = await import(pathToFileURL(join(CLI_ROOT, 'dist', 'node', 'design', 'build', 'framework-sources.js')).href);
  const { writePackageStamp } = await import(pathToFileURL(join(CLI_ROOT, 'dist', 'node', 'design', 'package-copy.js')).href);
  const stamp = { version, commit };

  cpSync(designerDist, STAGED.designer, { recursive: true });
  writePackageStamp(STAGED.designer, stamp);
  const files = stageFramework(REPO_ROOT, STAGED.framework);
  writePackageStamp(STAGED.framework, stamp);
  // npm packs files from the package directory only, so the repository's
  // notices are copied in, as cli/LICENSE is a copy of the repository's.
  copyFileSync(join(REPO_ROOT, 'THIRD-PARTY-NOTICES.md'), STAGED.notices);
  const skill = join(STAGED.skills, 'u8g2gl', 'SKILL.md');
  mkdirSync(dirname(skill), { recursive: true });
  writeFileSync(skill, agentSkill(readFileSync(join(REPO_ROOT, 'docs', 'agents.md'), 'utf8')));
  log(`staged designer/ and framework/ (${files.length} files) for ${version} at ${commit}`);
}

// main
// --clean for postpack; otherwise check, build and stage. What was staged
// is removed first in both, so a pack that failed halfway
// leaves nothing a later pack could carry.
async function main() {
  // --- Step 1: Undo any earlier pack; postpack stops here ---
  removeStaged();
  if (process.argv.includes('--clean')) {
    return;
  }

  // --- Step 2: Refuse a directory publish (see the header) ---
  if (process.env.npm_command === 'publish') {
    refuse(
      "'npm publish' from the directory would register the committed core version, not the tag's. " +
        "Pack, then publish the tarball: 'npm pack', then 'npm publish <tarball> --tag <beta|rc>' " +
        "(or with no --tag for a stable release); see docs/RELEASING.md",
    );
  }

  // --- Step 3: Preconditions, including the release tag at HEAD ---
  const commit = checkPreconditions();
  const { version, runtimeTag } = await releaseVersion();

  // --- Step 4: Build and stage ---
  const designerDist = build();
  await stage(designerDist, commit, version);

  // The builds write only git-ignored output; a tree that is no longer clean
  // means one wrote somewhere it should not, and the stamp would be false.
  if ((capture('git', ['status', '--porcelain']) ?? '').trim() !== '') {
    removeStaged();
    refuse('the build changed tracked or unignored files; the staged copy would not match its commit');
  }

  // --- Step 5: The packed package.json carries the tag's full version ---
  // Last, after the clean-tree check, because it is the one tracked file the
  // pack changes, and postpack puts it back.
  writePackedVersion(version, runtimeTag);
  log(`packing as ${version}`);
}

await main();
