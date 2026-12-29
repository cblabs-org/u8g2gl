/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/json-diagnostics.test.ts
 * Purpose: Proves `--json` gives every diagnostic the address of its entry in
 *          the manual, leaves out what a field has nothing to say about, and
 *          gives every failure one shape.
 * Description: The pure function first. That each command uses it is checked
 *              through the real CLI by the integration tests that pin a whole
 *              JSON answer.
 */

import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../../src/core/schema/diagnostic.js';
import { commandProblem, jsonDiagnostics, jsonFailure } from '../../src/node/json-diagnostics.js';

/** One diagnostic at 1:1 of a screen, for a code. */
const problem = (code: string, more: Partial<Diagnostic> = {}): Diagnostic => ({
  code,
  severity: 'error',
  file: 'screens/screen_main.xml',
  line: 1,
  column: 1,
  message: 'a problem',
  ...more,
});

describe('jsonDiagnostics()', () => {
  it('adds help to each, repeated codes and ones with a suggestion included', () => {
    const given = [
      problem('U8G2GL_OFF_PANEL'),
      problem('U8G2GL_OFF_PANEL'),
      problem('U8G2GL_UNKNOWN_FONT', { suggestions: ['small'] }),
    ];
    expect(jsonDiagnostics(given)).toEqual([
      { ...given[0], help: 'https://u8g2gl.com/help#off_panel' },
      { ...given[1], help: 'https://u8g2gl.com/help#off_panel' },
      { ...given[2], help: 'https://u8g2gl.com/help#unknown_font' },
    ]);
  });

  it('adds no help for a code with no entry', () => {
    const given = problem('U8G2GL_NO_SUCH_THING');
    expect(jsonDiagnostics([given])).toEqual([given]);
    expect(jsonDiagnostics([given])[0]).not.toHaveProperty('help');
  });

  it('leaves out the place of a problem that is in no file, an empty list, and what is only for the terminal', () => {
    const [shown] = jsonDiagnostics([{ ...commandProblem('U8G2GL_USAGE', 'wrong'), suggestions: [], offendingText: '--x' }]);
    expect(shown).toEqual({ code: 'U8G2GL_USAGE', severity: 'error', message: 'wrong', help: 'https://u8g2gl.com/help#usage' });
  });
});

describe('jsonFailure()', () => {
  it("puts the command's own fields first, and counts what it is given", () => {
    const failure = jsonFailure([problem('U8G2GL_OFF_PANEL', { severity: 'warning' }), problem('U8G2GL_UNKNOWN_FONT')], { files: [] });
    expect(Object.keys(failure)).toEqual(['files', 'diagnostics', 'errors', 'warnings']);
    expect([failure.errors, failure.warnings]).toEqual([1, 1]);
  });
});
