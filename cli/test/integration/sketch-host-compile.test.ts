/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/sketch-host-compile.test.ts
 * Purpose: The two sketch layouts compiled the way the Arduino IDE compiles a
 *          sketch, without the IDE (A-1 WO3). The IDE compiles a sketch's root
 *          `.ino` and everything under its `src/`, and has no per-sketch
 *          include path, so a project whose generated code and widget classes
 *          found each other through `-I generated -I widgets/<name>` could
 *          not be built there. This runs `init --arduino` (and
 *          `--platformio`), chooses a display, adds a layout + C++ widget and a
 *          C++ widget as New widget… writes them, generates through the built
 *          CLI from the sketch folder, and compiles every unit with **no -I
 *          for the sketch**: only the runtime's `src/`, U8G2's sources and a
 *          minimal Arduino stub, in C++11, the oldest an Arduino core uses. Then it breaks one relative include
 *          and shows the same compile fails.
 * Description: Syntax-only compiles with the host's `c++` (skipped without
 *              one), one per unit, as the IDE compiles each unit on its own.
 *              The `.ino` is compiled as C++ (`-x c++`), which is what the IDE
 *              does after prepending `#include <Arduino.h>`; the starter
 *              includes it itself. Each starter's `FILL_IN_PIN` placeholders
 *              are defined on the command line, as a board would fill them in.
 *              The widgets are the CLI's new-widget-project fixture's, which
 *              the designer's unit suite holds equal to what New widget…
 *              writes.
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';

const CLI = resolve(__dirname, '../../dist/node/cli.js');
const REPO = resolve(__dirname, '../../..');
const WIDGETS = resolve(__dirname, '../generator/fixtures/new-widget-project/widgets');
const SETUP = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const HAS_CXX = spawnSync('c++', ['--version']).status === 0;

afterAll(removeTempDirs);

// cli
// Runs the built CLI in `cwd`.
function cli(args: readonly string[], cwd: string): { code: number; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { code: run.status ?? -1, stdout: run.stdout, stderr: run.stderr };
}

// filesUnder
// Every file beneath `dir` with one of `extensions`, sorted.
function filesUnder(dir: string, extensions: readonly string[]): string[] {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return filesUnder(path, extensions);
      return extensions.some((extension) => name.endsWith(extension)) ? [path] : [];
    });
}

// arduinoStub
// The minimal Arduino core a host compile needs: test/real_u8g2's Arduino.h
// (fixed-width integers, size_t) plus millis(), which the starter's clock
// reads. Print.h comes from test/real_u8g2 itself.
function arduinoStub(root: string): string {
  const dir = join(root, 'arduino-stub');
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'Arduino.h'),
    '#ifndef U8G2GL_REAL_U8G2_ARDUINO_H\n#define U8G2GL_REAL_U8G2_ARDUINO_H\n' +
      '#include <stddef.h>\n#include <stdint.h>\nunsigned long millis();\n#endif\n',
  );
  return dir;
}

// compileSketch
// Compiles `units` one by one, syntax only, with no include path of the
// sketch's. Returns each unit's failure output, keyed by its path in the sketch.
//   sketch — the sketch folder
//   units  — the units, absolute
//   stub   — the Arduino stub folder
function compileSketch(sketch: string, units: readonly string[], stub: string): Map<string, string> {
  const failures = new Map<string, string>();
  for (const unit of units) {
    const run = spawnSync(
      'c++',
      [
        '-std=c++11',
        '-fsyntax-only',
        '-Wall',
        '-Wextra',
        '-DARDUINO=10819',
        // A host compile over test/real_u8g2's stub Print, which has write()
        // only: u8g2gl_log derives from Print on a real Arduino build alone.
        '-DU8G2GL_HOST_TEST',
        '-DFILL_IN_PIN=5',
        // The runtime, as an installed library is on the path; U8G2, the same;
        // the Arduino stub. Nothing of the sketch's own.
        '-I', join(REPO, 'src'),
        '-I', stub,
        '-I', join(REPO, 'test', 'real_u8g2'),
        '-isystem', join(REPO, 'extern', 'u8g2', 'cppsrc'),
        '-isystem', join(REPO, 'extern', 'u8g2', 'csrc'),
        ...(unit.endsWith('.ino') ? ['-x', 'c++'] : []),
        unit,
      ],
      { encoding: 'utf8' },
    );
    if (run.status !== 0) failures.set(relative(sketch, unit), run.stderr);
  }
  return failures;
}

// sketchWith
// `init <layout>` with a display, a layout + C++ widget and a C++ widget on
// its screen, generated from the sketch folder with no path.
//   layout — `--arduino` or `--platformio`
function sketchWith(layout: '--arduino' | '--platformio'): { sketch: string; project: string; generate: ReturnType<typeof cli> } {
  const cwd = makeTempDir('sketch');
  expect(cli(['init', 'Board', layout, '--display', SETUP], cwd).code).toBe(0);
  const sketch = join(cwd, 'Board');
  const project = join(sketch, 'src', 'u8g2gl');
  for (const widget of ['wd_new_hybrid', 'wd_new_cpp']) {
    cpSync(join(WIDGETS, widget), join(project, 'widgets', widget), { recursive: true });
  }
  writeFileSync(
    join(project, 'screens', 'screen_main.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<screen name="main">\n    <view>\n' +
      '        <wd_new_hybrid name="hybrid_1" x="0" y="0" width="16" height="8" />\n' +
      '        <wd_new_cpp name="cpp_1" x="20" y="0" width="16" height="8" />\n' +
      '    </view>\n</screen>\n',
  );
  return { sketch, project, generate: cli(['generate'], sketch) };
}

describe.skipIf(!HAS_CXX)('a sketch compiles as the Arduino IDE compiles it: no -I for the sketch (A-1 WO3)', () => {
  it('init --arduino: the .ino and everything under src/', () => {
    const { sketch, project, generate } = sketchWith('--arduino');
    // generate, run from the sketch folder, found src/u8g2gl/ and said so.
    expect(generate.code).toBe(0);
    expect(generate.stderr).toContain('Using the U8G2GL project in src/u8g2gl/');
    expect(readFileSync(join(project, 'generated', 'ui_screen_main.cpp'), 'utf8')).toContain(
      '#include "../widgets/wd_new_hybrid/wd_new_hybrid.hpp"',
    );
    const units = [join(sketch, 'Board.ino'), ...filesUnder(join(sketch, 'src'), ['.cpp'])];
    expect(units.map((unit) => relative(sketch, unit))).toEqual([
      'Board.ino',
      'src/u8g2gl/generated/ui.cpp',
      'src/u8g2gl/generated/ui_fonts.cpp',
      'src/u8g2gl/generated/ui_images.cpp',
      'src/u8g2gl/generated/ui_screen_main.cpp',
      'src/u8g2gl/generated/ui_styles.cpp',
      'src/u8g2gl/generated/ui_subjects.cpp',
      'src/u8g2gl/widgets/wd_new_cpp/wd_new_cpp.cpp',
      'src/u8g2gl/widgets/wd_new_hybrid/wd_new_hybrid.cpp',
    ]);
    expect(compileSketch(sketch, units, arduinoStub(sketch))).toEqual(new Map());
  });

  it('init --platformio: src/main.cpp and everything under src/', () => {
    const { sketch, generate } = sketchWith('--platformio');
    expect(generate.code).toBe(0);
    const units = filesUnder(join(sketch, 'src'), ['.cpp']);
    expect(units.map((unit) => relative(sketch, unit))).toContain('src/main.cpp');
    expect(compileSketch(sketch, units, arduinoStub(sketch))).toEqual(new Map());
  });

  it('fails when a relative include is wrong: a class naming its base as it did with -I', () => {
    const { sketch, project } = sketchWith('--arduino');
    const header = join(project, 'widgets', 'wd_new_hybrid', 'wd_new_hybrid.hpp');
    writeFileSync(header, readFileSync(header, 'utf8').replace('#include "../../generated/wd_new_hybrid_view.hpp"', '#include "wd_new_hybrid_view.hpp"'));
    const failures = compileSketch(sketch, [join(sketch, 'Board.ino'), ...filesUnder(join(sketch, 'src'), ['.cpp'])], arduinoStub(sketch));
    // Exactly the units that include the class fail, at the include: the
    // screen that places it and the class's own source. ui.hpp and the .ino
    // reach only the screen's declaration, so they still compile.
    expect([...failures.keys()]).toEqual([
      'src/u8g2gl/generated/ui_screen_main.cpp',
      'src/u8g2gl/widgets/wd_new_hybrid/wd_new_hybrid.cpp',
    ]);
    // Clang says "'x' file not found" and GCC "x: No such file or directory".
    expect(failures.get('src/u8g2gl/widgets/wd_new_hybrid/wd_new_hybrid.cpp')).toMatch(
      /'?wd_new_hybrid_view\.hpp'?(?: file not found|: No such file or directory)/,
    );
    // validate says it first, naming the line to write.
    const validate = cli(['validate', '--json'], sketch);
    const diagnostics = (JSON.parse(validate.stdout) as { diagnostics: { code: string; file: string; line: number; suggestions?: string[] }[] }).diagnostics;
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: 'U8G2GL_VIEW_BASE_INCLUDE',
        file: 'widgets/wd_new_hybrid/wd_new_hybrid.hpp',
        line: 9,
        suggestions: ['#include "../../generated/wd_new_hybrid_view.hpp"'],
      }),
    ]);
  });
});
