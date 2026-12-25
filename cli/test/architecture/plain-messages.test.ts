/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/architecture/plain-messages.test.ts
 * Purpose: Keeps messages, help text and labels readable by someone who has
 *          never seen the design documents (U-3): no string in the CLI or the
 *          designer may cite a design-spec section, a decision id or a work
 *          order. 277 of them did, a few in place of the rule itself, and
 *          without a test they would come back one message at a time.
 * Description: Parses every TypeScript file under cli/src and designer/src and
 *              checks each string literal, template part and JSX text against
 *              CITATION, naming file and line. Comments are not strings, so a
 *              source comment keeps its citations: those are for contributors.
 *              The comments the generator writes into generated code are
 *              strings here; their files are listed in WRITES_GENERATED_COMMENTS
 *              until U-3 WO2 rewords them. In a listed file, a string inside a
 *              throw or an error-building call is still checked.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The two trees whose strings a user can read. */
const SOURCE_TREES = ['cli/src', 'designer/src'];

/**
 * A reference only a contributor can follow: a section (`§7.2`, `section 7`), a
 * decision or question id (`[D-18]`, `UD-5`, `Q-19`), a spec by file name, a
 * work order or PR number, or a dated amendment.
 */
const CITATION = /§|\bsection \d|\[[A-Z]+-\d+\]|\b(?:D|UD|Q)-\d|\b(?:design|ui)_spec\b|\bWO-?\d|\bPR-\d|\bamendment\b/i;

/**
 * Files whose cited strings are comments written into generated code, which
 * U-3 WO2 rewords; WO2 removes this list. Every file is under
 * cli/src/core/generator/emit/.
 */
const WRITES_GENERATED_COMMENTS: readonly string[] = [
  'editor-registry.ts',
  'facades.ts',
  'fonts.ts',
  'generated-config.ts',
  'images.ts',
  'screen.ts',
  'styles.ts',
  'subjects.ts',
  'ui-hpp.ts',
  'ui-init.ts',
  'view-base.ts',
].map((name) => `cli/src/core/generator/emit/${name}`);

/** One string that cites something. */
interface Citation {
  /** `<file>:<line>: <text>`, the file relative to the repository. */
  readonly where: string;
  /** Whether it is thrown or reported, so never a generated comment. */
  readonly isError: boolean;
}

// sourceFiles
// Every `.ts` and `.tsx` file under a directory, sorted so a failure lists
// offenders in a stable order.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.tsx?$/.test(path))
    .map((path) => join(dir, path))
    .sort();
}

// isStringPart
// Whether a node holds text a user could read: a literal, one part of a
// template, or text between JSX tags.
function isStringPart(node: ts.Node): node is ts.LiteralLikeNode {
  return (
    ts.isStringLiteralLike(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddleOrTemplateTail(node) ||
    ts.isJsxText(node)
  );
}

// isInError
// Whether a node is part of a thrown error, a `message:`, or the arguments of a
// function that builds one (`emissionError()`, `declarationError()`).
function isInError(node: ts.Node, source: ts.SourceFile): boolean {
  for (let at: ts.Node | undefined = node.parent; at !== undefined; at = at.parent) {
    if (ts.isThrowStatement(at)) return true;
    if (ts.isPropertyAssignment(at) && at.name.getText(source) === 'message') return true;
    if ((ts.isCallExpression(at) || ts.isNewExpression(at)) && /Error$/.test(at.expression.getText(source))) return true;
  }
  return false;
}

// citationsIn
// Every citing string in one file's text.
//   file — the name to report, relative to the repository
//   text — the file's content
function citationsIn(file: string, text: string): Citation[] {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found: Citation[] = [];
  const visit = (node: ts.Node): void => {
    if (isStringPart(node) && CITATION.test(node.text)) {
      // The match's own line, not the literal's: a template can span many.
      const start = node.getStart(source);
      const offset = Math.max(0, text.slice(start, node.end).search(CITATION));
      const line = source.getLineAndCharacterOfPosition(start + offset).line + 1;
      found.push({ where: `${file}:${line}: ${node.text.trim()}`, isError: isInError(node, source) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('messages and help text cite no section, decision or work order', () => {
  const files = SOURCE_TREES.flatMap((tree) => sourceFiles(join(REPO_ROOT, tree)));
  const byFile = new Map(
    files.map((path) => {
      const file = relative(REPO_ROOT, path).split(sep).join('/');
      return [file, citationsIn(file, readFileSync(path, 'utf8'))] as const;
    }),
  );

  it('in any string of the CLI or the designer', () => {
    // Guard the guard: it must actually be reading both trees.
    for (const tree of SOURCE_TREES) {
      expect(files.filter((path) => path.startsWith(join(REPO_ROOT, tree))).length, tree).toBeGreaterThan(50);
    }
    const offences = [...byFile].flatMap(([file, citations]) =>
      citations
        .filter((citation) => citation.isError || !WRITES_GENERATED_COMMENTS.includes(file))
        .map((citation) => citation.where),
    );
    expect(offences).toEqual([]);
  });

  it('exempts only files that still need it', () => {
    const stale = WRITES_GENERATED_COMMENTS.filter((file) => (byFile.get(file) ?? []).length === 0);
    expect(stale).toEqual([]);
  });

  it('finds a citation in each kind of string, on its own line, and in no comment', () => {
    const planted = [
      '// A comment may cite §7.2 and [D-18].',
      "const a = 'Every element is positioned (§7.2).';",
      'const b = `a ${a} b (design_spec 6.5) ${a} see [D-18]`;',
      'const c = `first line',
      'second line, WO4`;',
      "throw new Error('no such class [UD-5]');",
      'const d = <p title="Q-19">Rows, see section 9</p>;',
    ].join('\n');
    const found = citationsIn('planted.tsx', planted);
    expect(found.map((citation) => citation.where.split(':')[1])).toEqual(['2', '3', '3', '5', '6', '7', '7']);
    expect(found.map((citation) => citation.isError)).toEqual([false, false, false, false, true, false, false]);
  });

  it('leaves ordinary text alone', () => {
    for (const fine of ['UTF-8', 'SHA-256', 'the <focus_ring> section', 'SSD1306 128x64', 'R0–R3', 'WORLD', 'ID-less']) {
      expect(CITATION.test(fine), fine).toBe(false);
    }
  });
});
