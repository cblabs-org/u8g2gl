/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/docs/cpp-guide.test.ts
 * Purpose: Holds `test/cpp_guide/` to docs/reference/customising-with-cpp.md,
 *          so that what the C++ suite compiles and runs is the code on the
 *          page. CI skips that suite on a pull request that changes only
 *          documentation, but never this one: a changed sample fails here
 *          until it is extracted again, and the extracted copy is a code
 *          change, which brings the C++ suite back.
 * Description: Runs scripts/extract-cpp-guide.mjs's own functions on the built
 *              CLI (test/helpers/build-dist.ts builds it first). Then checks
 *              that test/test_cpp_guide.cpp includes every piece of sketch, as
 *              one it left out would never be compiled, and that the ways a
 *              sample could slip past the extraction are refused. Last, two
 *              limits the page states that only the generated code can show.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const repo = resolve(__dirname, '../../..');

/** What this test uses of scripts/extract-cpp-guide.mjs. */
interface Extractor {
  readonly PAGE: string;
  readonly OUTPUT: string;
  pageSamples(text: string): Map<string, string>;
  expectedFiles(cli: unknown, text: string): Promise<Map<string, string>>;
  compareFolder(expected: Map<string, string>, folder: string): string[];
}

/** A script of the repository's, which has no types of its own. */
async function script<T>(name: string): Promise<T> {
  return (await import(pathToFileURL(resolve(repo, 'scripts', name)).href)) as T;
}

let extractor: Extractor;
let page: string;
let expected: Map<string, string>;

beforeAll(async () => {
  extractor = await script<Extractor>('extract-cpp-guide.mjs');
  const { loadCli } = await script<{ loadCli(): Promise<unknown> }>('examples.mjs');
  page = readFileSync(resolve(repo, extractor.PAGE), 'utf8');
  expected = await extractor.expectedFiles(await loadCli(), page);
});

describe('test/cpp_guide/ is the page', () => {
  it('holds every sample and the project generated from them, and nothing else', () => {
    // Stale? Run `node scripts/extract-cpp-guide.mjs`, then the C++ suite.
    expect(extractor.compareFolder(expected, resolve(repo, extractor.OUTPUT))).toEqual([]);
  });

  it('is compiled whole: test_cpp_guide.cpp includes every piece of sketch', () => {
    const test = readFileSync(resolve(repo, 'test/test_cpp_guide.cpp'), 'utf8');
    const pieces = [...expected.keys()].filter((path) => path.startsWith('samples/'));
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.filter((path) => !test.includes(`#include "${path}"`))).toEqual([]);
  });
});

describe('what the page says a style can set', () => {
  it('is every property the runtime has, and nothing else', () => {
    const header = readFileSync(resolve(repo, 'src/style/u8g2gl_style.h'), 'utf8');
    const inRuntime = [...header.matchAll(/^ {4}constexpr u8g2gl_style with_(\w+)\(/gm)].map((m) => m[1]);
    const onPage = [...page.matchAll(/^\| `with_(\w+)\(\)` \| `set_(\w+)\(\)` \|/gm)].map((m) => [m[1], m[2]]);
    expect(inRuntime.length).toBeGreaterThan(0);
    expect(onPage.map(([built]) => built).sort()).toEqual([...inRuntime].sort());
    for (const [built, changed] of onPage) expect(changed).toBe(built);
  });
});

describe('a sample cannot slip past', () => {
  const block = (marker: string, code = 'int a;'): string => `${marker}\n\`\`\`cpp\n${code}\n\`\`\`\n`;

  it('a changed, missing or extra file is reported', () => {
    const folder = resolve(repo, extractor.OUTPUT);
    const changed = new Map(expected).set('samples/move.inc', 'void f() {}\n').set('samples/new.inc', '');
    changed.delete('samples/hide.inc');
    expect(extractor.compareFolder(changed, folder)).toEqual([
      'differs: samples/move.inc',
      'extra: samples/hide.inc',
      'missing: samples/new.inc',
    ]);
  });

  it('a C++ block with no marker is refused, whatever it calls itself', () => {
    expect(() => extractor.pageSamples(`text\n${block('').trimStart()}`)).toThrow('line 2: a C++ block with no sample marker');
    expect(() => extractor.pageSamples('```ino\nint a;\n```\n')).toThrow('line 1: a C++ block with no sample marker');
  });

  it('a misspelled, misplaced or repeated marker is refused', () => {
    expect(() => extractor.pageSamples(block('<!-- sample:samples/a.inc -->'))).toThrow('line 1: a sample marker is');
    expect(() => extractor.pageSamples(block('<!-- sample: samples/a.inc -->\n'))).toThrow('line 1: a sample marker is');
    expect(() => extractor.pageSamples(block('<!-- sample: ../a.inc -->'))).toThrow('is not a file of the project');
    expect(() => extractor.pageSamples(block('<!-- sample: src/u8g2gl/generated/ui.cpp -->'))).toThrow('is not a file of the project');
    const twice = block('<!-- sample: samples/a.inc -->') + block('<!-- sample: samples/a.inc -->');
    expect(() => extractor.pageSamples(twice)).toThrow("line 5: a second sample for 'samples/a.inc'");
  });
});

describe('the limits the generated code shows', () => {
  it('a plain shape has no name to call, and every other element has one', () => {
    const header = expected.get('src/u8g2gl/generated/ui.hpp') ?? '';
    expect(header).not.toContain('ui_main_rule');
    for (const name of ['status', 'reading', 'flame', 'bar', 'details']) {
      expect(header).toMatch(new RegExp(`^extern u8g2gl_\\w+& ui_main_${name};$`, 'm'));
    }
  });

  it("a screen's list of elements is constant", () => {
    const screen = expected.get('src/u8g2gl/generated/ui_screen_main.cpp') ?? '';
    expect(screen).toContain('static u8g2gl_obj* const ui_screen_main_objs[] = {');
  });
});
