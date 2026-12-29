/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/vite.config.ts
 * Purpose: How the designer is built into `designer/dist/`, which
 *          `u8g2gl design` serves. Four choices here are load-bearing:
 *          the CLI's isomorphic `cli/src/core/` is consumed through an alias,
 *          as a library and never a copy, so the designer validates and
 *          renders with exactly the code `generate` uses; the bundle is built
 *          with a relative base, because the server mounts it under a
 *          token-carrying path it only knows at run time; and the framework
 *          editor Wasm is copied in, so a project with no toolchain still
 *          opens and renders its framework elements; and the end-to-end test
 *          hooks exist only in a separate test build, never in the one users
 *          are served.
 * Description: React through `@vitejs/plugin-react`. Monaco's editor worker is
 *              bundled by Vite's `?worker` import in `src/monaco/`, so nothing
 *              loads from a CDN. The framework editor Wasm is read from
 *              `U8G2GL_FRAMEWORK_WASM_DIR`, or `build-wasm/wasm/` at the
 *              repository root (where `wasm/CMakeLists.txt` builds it), and
 *              emitted as `framework-wasm/u8g2gl_editor.{js,wasm}`. Without it
 *              the build warns and the designer reports that it has no
 *              framework renderer.
 *
 *              Every build checks where the sign-in library went
 *              (scripts/accounts-chunk.ts): nowhere in the served designer, and
 *              in the static one only where a visitor never fetches it.
 *
 *              Three builds, by Vite mode:
 *              - `vite build` (production): `__U8G2GL_TEST_HOOKS__` is `false`,
 *                so the test hooks and the input probes are removed.
 *              - `vite build --mode e2e` (the end-to-end test build): it is
 *                `true`, and the build writes `E2E-TEST-BUILD` beside the page,
 *                so the tests can refuse to run against the wrong build.
 *              - `vite build --mode static` (the static designer, hosting
 *                design §3): `__U8G2GL_STATIC__` is `true`, so the page starts
 *                on the static host with no session or server, and the build
 *                writes `dist-static/`, with the built-in fonts and the
 *                bundled samples beside the page (scripts/static-assets.ts).
 *                No test hooks.
 *              - `vite build --mode static-e2e`: the static designer with the
 *                test hooks, in `dist-static-e2e/`, for the tutorial
 *                scenarios run online (playwright.online.config.ts). Never
 *                deployed: it carries `E2E-TEST-BUILD` too.
 *
 * Exports:
 * - default: The Vite configuration
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, type UserConfig } from 'vite';
import { accountsChunk } from './scripts/accounts-chunk.js';
import { buildIdOf } from './scripts/build-id.js';
import { firstVisit } from './scripts/first-visit.js';
import { runtimeTagOfBuild } from './scripts/runtime-tag.js';
import { staticAssets } from './scripts/static-assets.js';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The CLI version the designer is built beside, which `u8g2gl generate` from
 * the same checkout stamps into generated files: the demo's in-page generator
 * stamps the same (src/static/demo-generate.ts).
 */
const CLI_VERSION = (JSON.parse(readFileSync(join(here, '..', 'cli', 'package.json'), 'utf8')) as { version: string }).version;

/** The Emscripten loader and module the framework editor Wasm consists of. */
const FRAMEWORK_WASM_FILES = ['u8g2gl_editor.js', 'u8g2gl_editor.wasm'] as const;

// frameworkWasm
// Emits the framework editor Wasm into the bundle as fixed-name assets. Fixed
// names, not hashed ones, because the application addresses them by a path
// it builds at run time, and Vite cannot see that reference to rewrite it.
//   dir — where wasm/CMakeLists.txt's build left u8g2gl_editor.js/.wasm
function frameworkWasm(dir: string): Plugin {
  return {
    name: 'u8g2gl-framework-wasm',
    apply: 'build',
    generateBundle() {
      const missing = FRAMEWORK_WASM_FILES.filter((file) => !existsSync(join(dir, file)));
      if (missing.length > 0) {
        this.warn(
          `no framework editor Wasm at ${dir} (missing ${missing.join(', ')}): ` +
            "the designer will render nothing without a project toolchain. Build it with 'npm run build:wasm' " +
            "at the repository root (it uses U8G2GL's own Emscripten), or set U8G2GL_FRAMEWORK_WASM_DIR.",
        );
        return;
      }
      for (const file of FRAMEWORK_WASM_FILES) {
        this.emitFile({ type: 'asset', fileName: `framework-wasm/${file}`, source: readFileSync(join(dir, file)) });
      }
    },
  };
}

/** The marker file the end-to-end test build writes beside its page. */
const E2E_MARKER = 'E2E-TEST-BUILD';

// e2eMarker
// Writes the test build's marker, which `e2e/support/design-session.ts` checks
// for, and whose absence marks a production build.
function e2eMarker(): Plugin {
  return {
    name: 'u8g2gl-e2e-marker',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: E2E_MARKER, source: 'The end-to-end test build: it carries test hooks. Never serve it to users.\n' });
    },
  };
}

/** The static designer's mode, and the directory it is built into. */
const STATIC_MODE = 'static';
const STATIC_OUT_DIR = 'dist-static';

/** The static designer with the test hooks, for the scenarios run online, and its directory. */
const STATIC_E2E_MODE = 'static-e2e';
const STATIC_E2E_OUT_DIR = 'dist-static-e2e';

/** The modes that carry the test hooks, and those that start on the static host. */
const HOOKED_MODES: readonly string[] = ['e2e', STATIC_E2E_MODE];
const STATIC_MODES: readonly string[] = [STATIC_MODE, STATIC_E2E_MODE];

// outDirOf
// Where a mode's build is written.
//   mode — Vite's mode
function outDirOf(mode: string): string {
  if (mode === STATIC_MODE) return STATIC_OUT_DIR;
  return mode === STATIC_E2E_MODE ? STATIC_E2E_OUT_DIR : 'dist';
}

/** What every visitor to the static designer loads. */
const FIRST_VISIT = firstVisit();

export default defineConfig(async ({ mode }): Promise<UserConfig> => ({
  // Relative, so the bundle works under /app/<token>/ (see the file header),
  // and the static build under any path a site gives it (/beta/, /vX.Y.Z/).
  base: './',
  define: {
    __U8G2GL_TEST_HOOKS__: JSON.stringify(HOOKED_MODES.includes(mode)),
    __U8G2GL_STATIC__: JSON.stringify(STATIC_MODES.includes(mode)),
    __U8G2GL_CLI_VERSION__: JSON.stringify(CLI_VERSION),
    __U8G2GL_BUILD__: JSON.stringify(await buildIdOf(resolve(here, '..'))),
    // Only the static designer starts projects that name a release.
    __U8G2GL_RUNTIME_TAG__: JSON.stringify(STATIC_MODES.includes(mode) ? await runtimeTagOfBuild(resolve(here, '..'), console.warn) : undefined) ?? 'undefined',
  },
  plugins: [
    react(),
    frameworkWasm(resolve(process.env.U8G2GL_FRAMEWORK_WASM_DIR ?? join(here, '..', 'build-wasm', 'wasm'))),
    accountsChunk(STATIC_MODES.includes(mode)),
    ...(HOOKED_MODES.includes(mode) ? [e2eMarker()] : []),
    ...(STATIC_MODES.includes(mode) ? [staticAssets(resolve(here, '..')), FIRST_VISIT.plugin] : []),
  ],
  resolve: {
    alias: {
      '@u8g2gl/core': resolve(here, '..', 'cli', 'src', 'core'),
      '@u8g2gl/data': resolve(here, '..', 'cli', 'src', 'data'),
    },
  },
  build: {
    outDir: outDirOf(mode),
    emptyOutDir: true,
    // Monaco alone is several megabytes; the warning would fire on every build
    // and say nothing about this application.
    chunkSizeWarningLimit: 8000,
    sourcemap: false,
    ...(STATIC_MODES.includes(mode) ? { rolldownOptions: { output: { codeSplitting: { groups: [FIRST_VISIT.group] } } } } : {}),
  },
  worker: {
    format: 'es',
  },
}));
