/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/design/build/compile-units.test.ts
 * Purpose: How a failed build's errors are reported: paths relative to the
 *          project, no home folder anywhere, and the author's own files first
 *          (issue #125).
 */

import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  authorsErrorsFirst,
  buildFailureText,
  compileFailure,
  parseCompilerOutput,
  type PathBases,
} from '../../../../src/node/design/build/compile-units.js';

/** An invented home, with the project and the build cache under it, as they usually are. */
const HOME = join('/', 'home', 'author');
const BASES: PathBases = { projectRoot: join(HOME, 'sketches', 'panel'), cacheDir: join(HOME, '.cache', 'u8g2gl', 'projects', 'abc'), home: HOME };

/** What clang prints when a widget's class lacks a method the generated registry calls. */
const OUTPUT = [
  `In file included from ${BASES.cacheDir}/generated_editor/ui_editor_registry.cpp:1:`,
  `${HOME}/.cache/u8g2gl/emsdk/invoke.h:82:1: error: no matching function for call to 'lambda at ${BASES.cacheDir}/generated_editor/ui_editor_registry.cpp:1740:51'`,
  `${BASES.cacheDir}/generated_editor/ui_editor_registry.cpp:1740:9: error: no member named 'add_zone'`,
  `${BASES.cacheDir}/widgets/wd_zones/wd_zones.hpp:9:7: note: 'wd_zones' declared here`,
  `${BASES.cacheDir}/widgets/wd_zones/wd_zones.cpp:4:3: warning: unused variable`,
  `${BASES.cacheDir}/widgets/wd_zones/wd_zones.cpp:12:20: error: out-of-line definition`,
  `${BASES.projectRoot}/widgets/wd_zones/util.hpp:3:1: error: unknown type name`,
  '/opt/sdk/vector:5:5: error: in a system header',
].join('\n');

describe('a failed build’s diagnostics', () => {
  it('names files in the project and its cache by their place there, and the home folder as ~, in messages too', () => {
    const diagnostics = parseCompilerOutput(OUTPUT, BASES);
    expect(diagnostics.map((d) => d.file)).toEqual([
      '~/.cache/u8g2gl/emsdk/invoke.h',
      'generated_editor/ui_editor_registry.cpp',
      'widgets/wd_zones/wd_zones.cpp',
      'widgets/wd_zones/wd_zones.cpp',
      'widgets/wd_zones/util.hpp',
      '/opt/sdk/vector',
    ]);
    expect(diagnostics[0]?.message).toBe("no matching function for call to 'lambda at generated_editor/ui_editor_registry.cpp:1740:51'");
    expect(JSON.stringify(diagnostics)).not.toContain(HOME);
  });

  it('puts the errors in the author’s files first, and keeps the compiler’s order otherwise', () => {
    const ordered = authorsErrorsFirst(parseCompilerOutput(OUTPUT, BASES), 'generated');
    const places = ordered.map((d) => `${d.file}:${d.line}`);
    expect(places).toEqual([
      'widgets/wd_zones/wd_zones.cpp:12',
      'widgets/wd_zones/util.hpp:3',
      '~/.cache/u8g2gl/emsdk/invoke.h:82',
      'generated_editor/ui_editor_registry.cpp:1740',
      'widgets/wd_zones/wd_zones.cpp:4',
      '/opt/sdk/vector:5',
    ]);
    // The job's text, which the designer reads back, holds that order.
    const headers = buildFailureText(ordered)
      .split('\n')
      .flatMap((line) => /^(?:error|warning): (.+):\d+$/.exec(line)?.[1] ?? []);
    expect(headers).toEqual(places);
  });

  it('shows no home folder when the compiler or the linker printed nothing it could locate', () => {
    const link = compileFailure(BASES, 'link', `wasm-ld: error: ${BASES.cacheDir}/obj/ui.o: undefined symbol: on_press`, 'the editor Wasm');
    expect(link.message).toBe('linking the editor Wasm failed: wasm-ld: error: obj/ui.o: undefined symbol: on_press');
    const unit = compileFailure(BASES, join(BASES.cacheDir, 'widgets', 'wd_zones', 'wd_zones.cpp'), `em++: error: ${HOME}/sdk/clang crashed`, 'the editor Wasm');
    expect(unit).toMatchObject({ file: 'widgets/wd_zones/wd_zones.cpp', message: 'compiling wd_zones.cpp failed: em++: error: ~/sdk/clang crashed' });
  });
});
