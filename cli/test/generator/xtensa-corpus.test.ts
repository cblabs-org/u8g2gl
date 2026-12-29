/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/xtensa-corpus.test.ts
 * Purpose: Holds the generated code CI compiles for ESP32
 *          (`test/xtensa/corpus/`) equal to the `emit-project` golden it is a
 *          copy of. Only CI compiles that copy, so one left behind by a
 *          version or output change would otherwise first fail there.
 * Description: Compares the file sets and every byte. emit-golden.test.ts
 *              holds the golden itself to today's generator. Refresh both with
 *              `node test/generator/refresh-goldens.mjs`. `ctl_corpus/`, the
 *              positive control, is frozen on purpose and is not compared.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The golden, and the copy the ESP32 build compiles. */
const GOLDEN = resolve(__dirname, 'fixtures/emit-project/expected');
const CORPUS = resolve(__dirname, '../../../test/xtensa/corpus');

describe('the ESP32 compile corpus', () => {
  it('holds the same files as the emit-project golden', () => {
    expect(readdirSync(CORPUS).sort()).toEqual(readdirSync(GOLDEN).sort());
  });

  it.each(readdirSync(GOLDEN).sort())('%s matches the golden', (name) => {
    expect(readFileSync(join(CORPUS, name), 'utf8')).toBe(readFileSync(join(GOLDEN, name), 'utf8'));
  });
});
