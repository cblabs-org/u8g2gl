/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/docs/arduino-install.test.ts
 * Purpose: Holds the note on installing the two Arduino libraries to one text
 *          in all four tutorials: a reader may start at any of them, so each
 *          has it in full, and four copies drift unless something compares them.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RUNTIME_RELEASES } from '../../src/core/catalogue/arduino-libraries.js';

const TUTORIALS = resolve(__dirname, '../../../docs/tutorials');
const FILES = readdirSync(TUTORIALS).filter((name) => /^\d\d-.*\.md$/.test(name)).sort();

// noteOf
// The quoted block that opens a tutorial's board section, or '' without one.
//   name — the tutorial's file
function noteOf(name: string): string {
  return /^## Run it on your board\n\n((?:>.*\n)+)/m.exec(readFileSync(join(TUTORIALS, name), 'utf8'))?.[1] ?? '';
}

describe('the tutorials on installing the Arduino libraries', () => {
  it.each(FILES)('%s opens its board section with the note, the same as the others', (name) => {
    expect(noteOf(name)).toBe(noteOf(FILES[0] ?? ''));
  });

  it('names both libraries, where each comes from and where to go when it fails', () => {
    const note = noteOf(FILES[0] ?? '');
    expect(note).toMatch(/1\. \*\*U8g2\*\*[^]*Manage Libraries/);
    expect(note).toMatch(/2\. \*\*U8G2GL\*\*[^]*Add \.ZIP Library/);
    expect(note).toContain(`(${RUNTIME_RELEASES})`);
    expect(note).toContain('arduino-library.md#update-it');
  });
});
