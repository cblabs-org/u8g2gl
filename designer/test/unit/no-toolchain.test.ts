/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/no-toolchain.test.ts
 * Purpose: The designer's "no toolchain" state is decided by the build
 *          record's failure code alone. The message is prose the server may
 *          reword; a designer that matched it would break silently when it did.
 * Description: Literal records, as `GET /api/build/<id>` serves them. The end
 *              to end no-toolchain test drives the real server's codes. A
 *              target with no display yet is decided the same way, by its own
 *              code, and is neither no-toolchain nor a failure.
 */

import { expect, test } from '@playwright/test';
import { isNoDisplay, isNoToolchain, type BuildRecord } from '../../src/wasm/editor-wasm-controller';
import { runAvailability } from '../../src/test-run/verdict';
import { describeWasm } from '../../src/ui/wasm-status';

const failed = (fields: Partial<BuildRecord>): BuildRecord => ({ id: '1', status: 'failed', ...fields });

test('a failure coded no-emscripten or no-source-tree is the no-toolchain state, whatever its message', () => {
  expect(isNoToolchain(failed({ code: 'no-emscripten', error: "no Emscripten 5.0.3: run 'u8g2gl toolchain install'" }))).toBe(true);
  expect(isNoToolchain(failed({ code: 'no-source-tree', error: 'reworded entirely' }))).toBe(true);
});

test('a failure without one of those codes is not, even when its message names a missing toolchain', () => {
  expect(isNoToolchain(failed({ error: "no Emscripten 5.0.3: run 'u8g2gl toolchain install'" }))).toBe(false);
  expect(isNoToolchain(failed({ error: 'no U8G2GL source tree beside this CLI' }))).toBe(false);
  expect(isNoToolchain(failed({ code: 'something-else', error: 'no Emscripten' }))).toBe(false);
});

test('a record that has not failed is never the no-toolchain state', () => {
  expect(isNoToolchain({ id: '1', status: 'succeeded', code: 'no-emscripten' })).toBe(false);
  expect(isNoToolchain({ id: '1', status: 'running' })).toBe(false);
});

test('a failure coded no-display is the waiting state, and is not the no-toolchain state', () => {
  expect(isNoDisplay(failed({ code: 'no-display', error: 'reworded entirely' }))).toBe(true);
  expect(isNoToolchain(failed({ code: 'no-display' }))).toBe(false);
  expect(isNoDisplay(failed({ error: 'the target has no display yet' }))).toBe(false);
  expect(isNoDisplay({ id: '1', status: 'succeeded', code: 'no-display' })).toBe(false);
});

// The status bar's text for the state is proved end to end (first-run.spec.ts).
test('in the waiting state Run says why it is unavailable, and it is not a failed build', () => {
  const availability = runAvailability({ cannotBuild: undefined, wasm: 'waiting', placeholders: 0, wellFormed: true, live: true });
  expect(availability).toEqual({ state: 'unavailable', reason: 'the target has no display yet: choose one, and the editor Wasm is built' });
});

test('with nothing drawn by C++ a missing toolchain is not mentioned; with a C++ widget it is, as ever', () => {
  for (const code of ['no-emscripten', 'no-source-tree', 'no-project-build']) {
    const text = describeWasm({ kind: 'none', reason: 'why', code }, 0, false, false);
    expect(text, code).toBe('● editor Wasm: built-in renderer, all this project needs');
  }
  expect(describeWasm({ kind: 'none', reason: 'why', code: 'no-emscripten' }, 1, true, true)).toBe('○ editor Wasm: no toolchain, project widgets are placeholders');
  expect(describeWasm({ kind: 'none', reason: 'why', code: 'no-project-build' }, 1, false, true)).toContain('C++ widgets are placeholders');
});

test('Run names Install toolchain… only where the designer offers it, beside a C++ widget', () => {
  const inputs = { cannotBuild: 'no-emscripten', wasm: 'none', placeholders: 0, wellFormed: true, live: true } as const;
  const reason = (cppWidgets: boolean | undefined): string => {
    const availability = runAvailability({ ...inputs, cppWidgets });
    return availability.state === 'unavailable' ? availability.reason : '';
  };
  expect(reason(true)).toMatch(/^no toolchain: Install toolchain…/);
  expect(reason(undefined)).toBe(reason(true));
  expect(reason(false)).toMatch(/^no toolchain: /);
  expect(reason(false)).toContain('u8g2gl toolchain install');
  expect(reason(false)).not.toContain('Install toolchain…');
});
