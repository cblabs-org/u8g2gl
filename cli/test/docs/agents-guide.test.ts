/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/docs/agents-guide.test.ts
 * Purpose: Runs docs/agents.md. An agent does exactly what the guide says and
 *          has nothing to compare it with, so every command, file and piece of
 *          sketch in it is used here as the guide says to use it.
 * Description: Reads the page from top to bottom, as an agent would, in one
 *              empty folder: a ```sh block's commands are run through the built
 *              CLI, and a block under a marker is written to the file it names.
 *              The markers are
 *                <!-- file: PATH -->             the whole file
 *                <!-- above setup(): PATH -->    added to a sketch init wrote
 *                <!-- end of setup(): PATH -->   the same
 *                <!-- replace loop(): PATH -->   the same
 *              and an XML, JSON or C++ block without one fails. Then both
 *              projects must validate with nothing to report, their pictures
 *              be there, and their sketches compile (syntax only, with the
 *              host's `c++`, skipped without one). Drawing needs the module
 *              in build-wasm/, which CI's cli-tests job does not build: without
 *              it the pictures are left out, and designer-static runs this file
 *              again with U8G2GL_EXPECT_DRAWING=1, which never leaves them out.
 *              It also holds the guide to
 *              its length, and checks every option and font it mentions, and
 *              that `u8g2gl agent-guide` prints this page.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AGENT_GUIDE_LINE } from '../../src/node/agent-guide.js';
import { BUILTIN_FONTS } from '../../src/core/catalogue/font-list.js';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';

const REPO = resolve(__dirname, '../../..');
const CLI = resolve(REPO, 'cli/dist/node/cli.js');
const GUIDE = readFileSync(resolve(REPO, 'docs/agents.md'), 'utf8');
const HAS_CXX = spawnSync('c++', ['--version']).status === 0;
const DRAWS = process.env['U8G2GL_EXPECT_DRAWING'] === '1' || existsSync(resolve(REPO, 'build-wasm/wasm/u8g2gl_editor.wasm'));
const MARKER = /^<!-- (file|above setup\(\)|end of setup\(\)|replace loop\(\)): (\S+) -->$/;

/** One command the guide runs, and what it printed. */
interface Ran {
  readonly command: string;
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

// cli
// Runs a `u8g2gl …` command line in `cwd`.
function cli(command: string, cwd: string): Ran {
  const args = [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2] ?? '').slice(1);
  const run = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { command, code: run.status, stdout: run.stdout, stderr: run.stderr };
}

// place
// Puts a block where its marker says.
//   how  — the marker's words
//   path — the file, absolute
//   code — the block
function place(how: string, path: string, code: string): void {
  if (how === 'file') {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, code);
    return;
  }
  const sketch = readFileSync(path, 'utf8');
  const found =
    how === 'above setup()' ? /(?=^void setup\(\) \{$)/m : how === 'end of setup()' ? /(?<=^void setup\(\) \{\n(?: .*\n)*)(?=^\}$)/m : /^void loop\(\) \{\n[\s\S]*?^\}$/m;
  expect(sketch, `${how} in ${path}`).toMatch(found);
  writeFileSync(path, sketch.replace(found, () => (how === 'replace loop()' ? code : `${code}\n`)));
}

let folder = '';
const ran: Ran[] = [];

beforeAll(() => {
  folder = makeTempDir('agents-guide');
  const lines = GUIDE.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const language = /^```(\w+)$/.exec(lines[i] ?? '')?.[1];
    if (language === undefined) continue;
    const end = lines.indexOf('```', i);
    const block = lines.slice(i + 1, end);
    if (language === 'sh') {
      ran.push(...block.map((command) => cli(command, folder)));
    } else {
      const marker = MARKER.exec(lines[i - 1] ?? '');
      if (marker === null) throw new Error(`docs/agents.md:${i + 1}: a block with no marker, so nothing would test it.`);
      place(marker[1] ?? '', join(folder, marker[2] ?? ''), `${block.join('\n')}\n`);
    }
    i = end;
  }
}, 120_000);

afterAll(removeTempDirs);

describe('docs/agents.md', () => {
  it('is short enough to reach an agent whole', () => {
    // Claude Code hands an agent about 30,000 characters of a command's output,
    // then a short preview: an agent past that would start without the end.
    expect(GUIDE.length).toBeLessThan(25_000);
    expect(GUIDE.split(/\s+/).filter((word) => word !== '').length).toBeLessThan(3000);
  });

  it('has the user asked first, and offered the designer before generating', () => {
    const at = (text: string): number => GUIDE.indexOf(text);
    expect(at('## Ask first')).toBeGreaterThan(0);
    expect(at('## The loop')).toBeGreaterThan(at('## Ask first'));
    expect(at('**Offer the designer')).toBeGreaterThan(at('**Show the user the picture.**'));
    expect(at('**Generate the C++**')).toBeGreaterThan(at('**Offer the designer'));
  });

  it('shows only commands that work', () => {
    expect(ran.length).toBeGreaterThan(10);
    expect(ran.filter(({ command }) => !command.startsWith('u8g2gl '))).toEqual([]);
    const tried = ran.filter(({ command }) => DRAWS || !command.startsWith('u8g2gl render '));
    expect(tried.filter(({ code }) => code !== 0)).toEqual([]);
  });

  it('names only commands and options there are, in its text too', () => {
    const inline = [...GUIDE.matchAll(/`u8g2gl ([^`]+)`/g)].map((m) => cli(`u8g2gl ${m[1] ?? ''}`, folder));
    expect(inline.length).toBeGreaterThan(0);
    expect(inline.filter(({ code }) => code !== 0)).toEqual([]);
    const help = cli('u8g2gl --help', folder).stdout;
    const options = new Set([...GUIDE.matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((m) => m[0]));
    expect([...options].filter((option) => !help.includes(option))).toEqual([]);
  });

  it('has two examples that validate with nothing to report', () => {
    const reports = ran.filter(({ command }) => command.startsWith('u8g2gl validate')).map(({ stdout }) => JSON.parse(stdout) as object);
    expect(reports).toHaveLength(2);
    for (const report of reports) expect(report).toMatchObject({ diagnostics: [], errors: 0, warnings: 0 });
  });

  it("shows init's own u8g2gl.xml", () => {
    const fresh = makeTempDir('agents-guide-init');
    cli('u8g2gl init coldstore --arduino --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C', fresh);
    const file = 'coldstore/src/u8g2gl/u8g2gl.xml';
    expect(readFileSync(join(folder, file), 'utf8')).toBe(readFileSync(join(fresh, file), 'utf8'));
  });

  it.skipIf(!DRAWS)('draws the pictures it says it draws', () => {
    for (const picture of ['pictures/main.png', 'pictures/worst/main.png', 'running.png', 'eggs.png', 'later/main.png']) {
      expect(existsSync(join(folder, picture)), picture).toBe(true);
    }
  });

  it('has nothing in it that needs the repository', () => {
    const links = [...GUIDE.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1] ?? '');
    expect(links.filter((link) => !link.startsWith('https://'))).toEqual([]);
  });

  it('is what the last line of --help leads to', () => {
    expect(cli('u8g2gl --help', folder).stdout.trimEnd().split('\n').at(-1)).toBe(AGENT_GUIDE_LINE);
    expect(cli('u8g2gl agent-guide', folder).stdout).toBe(GUIDE);
  });

  it('gives the heights the fonts have', () => {
    const claims = [...GUIDE.matchAll(/`(\w+)` is (\d+) pixels tall|`(\w+)` is (\d+)\./g)].map((m) => [m[1] ?? m[3], Number(m[2] ?? m[4])]);
    expect(claims).toHaveLength(2);
    for (const [name, height] of claims) expect(BUILTIN_FONTS.find((font) => font.name === `u8g2_font_${name}`)?.height).toBe(height);
  });

  it.skipIf(!HAS_CXX)('has sketches that compile with what it generated', () => {
    const stub = join(folder, 'stub');
    mkdirSync(stub);
    // test/real_u8g2's Arduino.h, and the few names of the core the sketches use.
    writeFileSync(
      join(stub, 'Arduino.h'),
      '#ifndef U8G2GL_REAL_U8G2_ARDUINO_H\n#define U8G2GL_REAL_U8G2_ARDUINO_H\n#include <stddef.h>\n#include <stdint.h>\n#include <stdio.h>\n' +
        '#define LOW 0\n#define INPUT_PULLUP 5\nunsigned long millis();\nint digitalRead(uint8_t);\nvoid pinMode(uint8_t, uint8_t);\n#endif\n',
    );
    const generated = (project: string): string[] => {
      const dir = join(folder, project, 'src/u8g2gl/generated');
      return readdirSync(dir).filter((name) => name.endsWith('.cpp')).map((name) => join(dir, name));
    };
    const units = [join(folder, 'coldstore/coldstore.ino'), join(folder, 'kitchen/src/main.cpp'), ...generated('coldstore'), ...generated('kitchen')];
    expect(units.length).toBeGreaterThan(10);
    const includes = [join(REPO, 'src'), stub, join(REPO, 'test/real_u8g2')].flatMap((dir) => ['-I', dir]);
    const u8g2 = ['cppsrc', 'csrc'].flatMap((dir) => ['-isystem', join(REPO, 'extern/u8g2', dir)]);
    const flags = ['-std=c++17', '-fsyntax-only', '-Wall', '-Wextra', '-Werror', '-DARDUINO=10819', '-DU8G2GL_HOST_TEST', '-DFILL_IN_PIN=5'];
    const failures = units.flatMap((unit) => {
      const run = spawnSync('c++', [...flags, ...includes, ...u8g2, '-x', 'c++', unit], { encoding: 'utf8' });
      return run.status === 0 ? [] : [`${unit}\n${run.stderr}`];
    });
    expect(failures).toEqual([]);
  }, 120_000);
});
