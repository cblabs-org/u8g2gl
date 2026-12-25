/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/architecture/messages-page.test.ts
 * Purpose: Holds the manual's page of messages to the list of problem codes, in
 *          both directions. A problem prints a link to its entry, so a code
 *          without one is a link to nowhere, and an entry whose code is
 *          misspelt is one nobody can reach.
 * Description: Reads docs/reference/messages.md and compares its entries with
 *              PROBLEM_CODES by the anchor the link uses. A second check
 *              refuses a code written as a literal in the CLI or the designer,
 *              since a code outside the list would escape the first one. Each
 *              check is a function of text, so each is also run on a page or a
 *              source with a fault planted in it. The page's own links and
 *              examples are checked by scripts/gen-reference.test.mjs, and the
 *              address's redirect by scripts/hosting/generate-firebase-json.test.mjs.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { HELP_PAGE_URL, PROBLEM_CODES, helpAnchor, helpUrl } from '../../src/core/schema/problem-codes.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const PAGE = readFileSync(join(REPO_ROOT, 'docs', 'reference', 'messages.md'), 'utf8');

/** The trees that raise problems. */
const SOURCE_TREES = ['cli/src', 'designer/src'];

/** A string that is a code and nothing else. */
const CODE = /^U8G2GL_[A-Z0-9_]+$/;

// pageProblems
// What is wrong with a page of messages: a code with no entry, an entry with no
// code, an entry given twice, and one whose first line is not its full code and
// how serious it is, or that offers no fix.
//   page  — the page's Markdown
//   codes — every code there is
function pageProblems(page: string, codes: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  const entries = page.split(/^### /m).slice(1).map((entry) => {
    const [heading = '', ...body] = entry.split('\n');
    return { heading, body: body.join('\n').split(/^## /m)[0]!.trim() };
  });
  // Every heading competes for an anchor: GitHub numbers the second of two alike.
  const anchors = [...page.matchAll(/^#{1,6} (.+)$/gm)].map((match) => match[1]!.toLowerCase().replace(/ /g, '-'));
  for (const code of codes) {
    const uses = anchors.filter((anchor) => anchor === helpAnchor(code)).length;
    if (uses !== 1) problems.push(`${code}: ${uses === 0 ? 'no entry' : `${uses} headings share its anchor`}`);
  }
  for (const { heading, body } of entries) {
    const code = `U8G2GL_${heading}`;
    if (!codes.has(code)) {
      problems.push(`${heading}: no such code`);
      continue;
    }
    if (!new RegExp(`^\`${code}\`, an? (error|warning)\\b`).test(body)) problems.push(`${heading}: does not open with its code and severity`);
    if (!body.includes('**Common cause:**')) problems.push(`${heading}: gives no common cause`);
    if (!body.includes('**Fix:**')) problems.push(`${heading}: gives no fix`);
    if (!/^More: /m.test(body)) problems.push(`${heading}: links to no page`);
  }
  return problems;
}

// literalCodes
// Every code a source file writes out instead of taking from the list, as
// `<file>:<line>: <code>`: the value of a `code` property, or of a constant
// whose name ends in CODE. Other such strings are C++ macros and environment
// variables, which are not problem codes.
//   file — the name to report
//   text — the file's content
function literalCodes(file: string, text: string): string[] {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isPropertyAssignment(node) || ts.isVariableDeclaration(node)) && node.initializer !== undefined) {
      const name = node.name.getText(source);
      const value = node.initializer;
      if (/^code$|CODE$/.test(name) && ts.isStringLiteralLike(value) && CODE.test(value.text)) {
        const line = source.getLineAndCharacterOfPosition(value.getStart(source)).line + 1;
        found.push(`${file}:${line}: ${value.text}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('the manual explains every problem code', () => {
  it('with one entry per code, and no entry without a code', () => {
    // Guard the guard: the list must really hold every group.
    expect(PROBLEM_CODES.size).toBeGreaterThan(100);
    expect(pageProblems(PAGE, PROBLEM_CODES)).toEqual([]);
  });

  it('and the check finds a code with no entry, an entry with no code, and a poor one', () => {
    const codes = new Set(['U8G2GL_ONE', 'U8G2GL_TWO', 'U8G2GL_THREE']);
    const entry = (name: string): string =>
      `### ${name}\n\n\`U8G2GL_${name}\`, an error.\n\n**Common cause:** a.\n\n**Fix:** b.\n\nMore: [c](c.md).\n\n`;
    const good = `# Page\n\n## Group\n\n${entry('ONE')}${entry('TWO')}## Other\n\n${entry('THREE')}`;
    expect(pageProblems(good, codes)).toEqual([]);
    expect(pageProblems(good.replace(entry('TWO'), ''), codes)).toEqual(['U8G2GL_TWO: no entry']);
    expect(pageProblems(good + entry('FOUR'), codes)).toEqual(['FOUR: no such code']);
    expect(pageProblems(good + entry('ONE'), codes)).toEqual(['U8G2GL_ONE: 2 headings share its anchor']);
    expect(pageProblems(good.replace('## Other', '## Three'), codes)).toEqual(['U8G2GL_THREE: 2 headings share its anchor']);
    expect(pageProblems(good.replace('`U8G2GL_TWO`, an error', '`U8G2GL_TOO`, an error'), codes)).toEqual([
      'TWO: does not open with its code and severity',
    ]);
    expect(pageProblems(good.replace('**Fix:** b.', ''), codes)).toEqual(['ONE: gives no fix']);
  });

  it('and the real page fails when one entry is taken out or one is added', () => {
    const without = PAGE.replace('### OFF_PANEL\n', '');
    expect(pageProblems(without, PROBLEM_CODES)).toContain('U8G2GL_OFF_PANEL: no entry');
    expect(pageProblems(`${PAGE}\n### NO_SUCH_THING\n`, PROBLEM_CODES)).toEqual(['NO_SUCH_THING: no such code']);
  });
});

describe('every code comes from the list', () => {
  it('with none written out in the CLI or the designer', () => {
    const offences = SOURCE_TREES.flatMap((tree) => {
      const files = readdirSync(join(REPO_ROOT, tree), { recursive: true, encoding: 'utf8' }).filter((path) => /\.tsx?$/.test(path));
      expect(files.length, tree).toBeGreaterThan(50);
      return files.sort().flatMap((path) => {
        const full = join(REPO_ROOT, tree, path);
        return literalCodes(relative(REPO_ROOT, full).split(sep).join('/'), readFileSync(full, 'utf8'));
      });
    });
    expect(offences).toEqual([]);
  });

  it('and the check finds one in a diagnostic and in a constant, and leaves macros alone', () => {
    const planted = [
      "report({ code: 'U8G2GL_PLANTED', severity: 'error' });",
      "const PLANTED_CODE = 'U8G2GL_PLANTED_TOO';",
      "const macro = 'U8G2GL_MAX_OBSERVERS';",
      "// code: 'U8G2GL_IN_A_COMMENT'",
      'report({ code: DIAGNOSTIC_CODES.OFF_PANEL });',
    ].join('\n');
    expect(literalCodes('planted.ts', planted)).toEqual(['planted.ts:1: U8G2GL_PLANTED', 'planted.ts:2: U8G2GL_PLANTED_TOO']);
  });
});

describe('helpUrl()', () => {
  it("is the site's address with the code's anchor", () => {
    expect(helpUrl('U8G2GL_OFF_PANEL')).toBe('https://u8g2gl.com/help#off_panel');
    expect(HELP_PAGE_URL).toBe('https://u8g2gl.com/help');
  });

  it('is nothing for a code with no entry', () => {
    for (const unknown of ['U8G2GL_NO_SUCH_THING', 'OFF_PANEL', 'u8g2gl_off_panel', '']) {
      expect(helpUrl(unknown), unknown).toBeUndefined();
    }
  });
});
