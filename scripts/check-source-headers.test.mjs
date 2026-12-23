/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/check-source-headers.test.mjs
 * Purpose: Proves scripts/check-source-headers.mjs reports each way a runtime
 *          file's header block can fall short, and stays quiet about what the
 *          standard does not require. A checker that cries wolf gets switched
 *          off, and one that misses a case teaches people the summary is
 *          optional, so both directions have cases.
 * Description: The cases run checkFile() and scanCode() over small planted
 *              files held in memory. The last runs the script on the working
 *              tree in --report mode, which must exit 0 whatever it finds.
 *              Usage: node --test scripts/check-source-headers.test.mjs
 */

import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFile, headerBlock, runtimeFiles, scanCode, summaryNames } from './check-source-headers.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A header block for `path`, with the given summary lines after the description. */
function block(path, summary, { spdx = true, purpose = true } = {}) {
  return [
    '/*',
    ' * U8G2GL — declarative UI for U8G2 monochrome displays',
    ...(spdx ? [' * SPDX-License-Identifier: MIT'] : []),
    ' *',
    ` * File: ${path}`,
    ...(purpose ? [' * Purpose: Exists so the test has a purpose.'] : []),
    ' * Description: A planted file.',
    ' *',
    ...summary.map((line) => ` * ${line}`),
    ' */',
    '',
  ].join('\n');
}

/** The reasons checkFile() gives, without line numbers. */
const reasons = (path, text) => checkFile(path, text).map((finding) => finding.reason);

describe('the header block', () => {
  const H = 'src/core/u8g2gl_x.h';

  test('a file with no block is one finding', () => {
    assert.deepEqual(reasons(H, '#ifndef X_H\n#define X_H\n#endif\n'), ['no header block (documentation.md §1)']);
  });

  test('missing SPDX and missing Purpose are each reported', () => {
    const text = block(H, ['Exported Functions:', '- f(): F'], { spdx: false, purpose: false }) + 'void f();\n';
    const found = reasons(H, text);
    assert.ok(found.includes('header block has no SPDX-License-Identifier: MIT'));
    assert.ok(found.includes('header block has no Purpose:'));
  });

  test('a File: path that is not the file is reported with both paths', () => {
    const text = block('src/core/u8g2gl_old.h', ['Exported Functions:', '- f(): F']) + 'void f();\n';
    assert.deepEqual(reasons(H, text), [`File: says src/core/u8g2gl_old.h, but the file is ${H}`]);
  });

  test('headerBlock() finds the block and the line it ends on', () => {
    const found = headerBlock('\n/* a\n * b\n */\nint x;\n');
    assert.equal(found.endLine, 4);
    assert.match(found.body, /b/);
  });

  test('summaryNames() collects names from the first Exported heading on', () => {
    const { found, names } = summaryNames(' * Purpose: not_this()\n * Exported Classes:\n * - u8g2gl_a: A\n *     - go(): Go', 'header');
    assert.equal(found, true);
    assert.ok(names.has('u8g2gl_a') && names.has('go'));
    assert.equal(names.has('not_this'), false);
  });
});

describe('a header', () => {
  const H = 'src/core/u8g2gl_x.h';
  const guard = (body) => `#ifndef U8G2GL_X_H\n#define U8G2GL_X_H\n${body}\n#endif\n`;

  test('a complete summary passes', () => {
    const text = block(H, [
      'Exported Types:',
      '- u8g2gl_mode_t: Modes',
      '- u8g2gl_cb: Callback',
      'Exported Constants:',
      '- U8G2GL_MAX, U8G2GL_LIMIT: Bounds',
      'Exported Functions:',
      '- u8g2gl_free(): A free function',
      'Exported Classes:',
      '- u8g2gl_thing: A class',
      '    - set_a(), get_a(): The a',
      '    - tick(): Advance [u8g2gl_obj]',
    ]) + guard([
      'enum u8g2gl_mode_t : uint8_t { U8G2GL_MODE_A };',
      'using u8g2gl_cb = void (*)(void*);',
      'static constexpr uint8_t U8G2GL_MAX = 4;',
      '#define U8G2GL_LIMIT 8',
      'void u8g2gl_free(int a);',
      'class u8g2gl_thing : public u8g2gl_obj {',
      'public:',
      '    u8g2gl_thing();',
      '    ~u8g2gl_thing();',
      '    bool operator==(const u8g2gl_thing& o) const;',
      '    void set_a(int a) { a_ = a; }',
      '    int get_a() const;',
      '    uint32_t tick(uint32_t now) override;',
      'private:',
      '    void helper();',
      '    int a_ = 0;',
      '};',
    ].join('\n'));
    assert.deepEqual(reasons(H, text), []);
  });

  test('each kind of public symbol missing from the summary is reported', () => {
    const text = block(H, ['Exported Functions:', '- unrelated(): Nothing']) + guard([
      'enum u8g2gl_mode_t : uint8_t { U8G2GL_MODE_A };',
      'typedef int u8g2gl_id_t;',
      'static constexpr uint8_t U8G2GL_MAX = 4;',
      '#define U8G2GL_LIMIT 8',
      'void u8g2gl_free(int a);',
      'struct u8g2gl_rect { int16_t x; int16_t y; };',
      'template <typename T, uint8_t N = 2>',
      'class u8g2gl_box { public: void put(T v); };',
    ].join('\n'));
    const found = reasons(H, text);
    for (const expected of [
      'type u8g2gl_mode_t', 'type u8g2gl_id_t', 'constant U8G2GL_MAX', 'macro U8G2GL_LIMIT',
      'function u8g2gl_free', 'type u8g2gl_rect', 'type u8g2gl_box', 'function put',
    ]) {
      assert.ok(found.includes(`${expected} is not in the Exported summary`), `${expected}: ${found.join(' | ')}`);
    }
  });

  test('private and protected members, struct fields, the guard and constructors are not required', () => {
    const text = block(H, ['Exported Classes:', '- u8g2gl_thing: A class', '- u8g2gl_rect: A rect']) + guard([
      'struct u8g2gl_rect { int16_t x; int16_t y; };',
      'class u8g2gl_thing {',
      '    void implicit_private();',
      'public:',
      '    u8g2gl_thing(int a) : a_(a) {}',
      'protected:',
      '    void for_subclasses();',
      'private:',
      '    int a_;',
      '};',
    ].join('\n'));
    assert.deepEqual(reasons(H, text), []);
  });

  test('a slash shorthand is reported, and does not count as naming the symbols', () => {
    const text = block(H, ['Exported Classes:', '- u8g2gl_t: T', '    - get_x/y(): Position']) + guard(
      'struct u8g2gl_t { int get_x() const; int get_y() const; };',
    );
    const found = reasons(H, text);
    assert.ok(found.some((r) => r.startsWith('summary shorthand "get_x/y()')), found.join(' | '));
    assert.ok(found.includes('function get_y is not in the Exported summary'));
  });

  test('an override without a [base] tag is reported', () => {
    const text = block(H, ['Exported Classes:', '- u8g2gl_t: T', '    - render(): Draw']) + guard(
      'struct u8g2gl_t : u8g2gl_obj { void render(U8G2& d) override; };',
    );
    assert.deepEqual(reasons(H, text), ['override render() has no [base] tag in the summary']);
  });

  test('a header with no Exported summary is reported', () => {
    assert.ok(reasons(H, block(H, []) + guard('void f();')).includes('no Exported …: summary'));
  });
});

describe('an implementation file', () => {
  const C = 'src/core/u8g2gl_x.cpp';

  test('a complete Implements: summary passes, and bodies are not scanned', () => {
    const text = block(C, [
      'Implements:',
      '- u8g2gl_thing: set_a(), get_a()',
      '- u8g2gl_free(): A free function',
      'File scope:',
      '- clamp(): Static helper',
      '- s_pool: The pool',
    ]) + [
      '#include "core/u8g2gl_x.h"',
      'namespace {',
      'int clamp(int v) { return v < 0 ? 0 : v; }',
      '}',
      'static int s_pool[4] = {1, 2, 3, 4};',
      'u8g2gl_thing::u8g2gl_thing() : a_(0) {}',
      'void u8g2gl_thing::set_a(int a) {',
      '    for (int i = 0; i < a; ++i) { if (i) { continue; } }',
      '    switch (a) { case 1: { break; } default: break; }',
      '    a_ = clamp(a);',
      '}',
      'int u8g2gl_thing::get_a() const { return a_; }',
      'void u8g2gl_free(int) {}',
    ].join('\n');
    assert.deepEqual(reasons(C, text), []);
  });

  test('a function or file-scope variable absent from Implements: is reported', () => {
    const text = block(C, ['Implements:', '- u8g2gl_free(): A free function']) + [
      'static int s_pool[4];',
      'static int clamp(int v) { return v; }',
      'void u8g2gl_free(int) {}',
      'int u8g2gl_thing::get_a() const { return a_; }',
    ].join('\n');
    assert.deepEqual(reasons(C, text), [
      'variable s_pool is not in the Implements: summary',
      'function clamp is not in the Implements: summary',
      'function get_a is not in the Implements: summary',
    ]);
  });

  test('a .cpp with no Implements: summary is reported', () => {
    assert.ok(reasons(C, block(C, []) + 'void f() {}\n').includes('no Implements: summary'));
  });

  test('scanCode() keeps line numbers through comments and strings', () => {
    const { symbols } = scanCode('// a { comment\nconst char* s = "{";\n/* {\n */\nvoid f() {}\n', 'source');
    assert.deepEqual(symbols.map((s) => [s.name, s.line]), [['s', 2], ['f', 5]]);
  });
});

describe('the working tree', () => {
  test('runtimeFiles() finds the runtime under src/', () => {
    const files = runtimeFiles();
    assert.ok(files.length > 0);
    assert.ok(files.every((f) => /^src\/.+\.(h|hpp|cpp)$/.test(f)), files.join(' '));
  });

  test('--report exits 0 and prints a summary line', () => {
    const run = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts', 'check-source-headers.mjs'), '--report'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /check-source-headers: \d+ finding\(s\) in \d+ of \d+ file\(s\)/);
  });

  test('the runtime has no findings, so the gate CI runs passes', () => {
    const run = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts', 'check-source-headers.mjs')], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stdout);
    assert.match(run.stdout, /check-source-headers: 0 finding\(s\)/);
  });
});
