/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/no-ticket-numbers.test.ts
 * Purpose: Generated code goes into users' repositories, so it must not carry
 *          this project's internal references: a work-order or PR number, a
 *          design-spec section or a decision id, none of which its reader can
 *          follow (U-3). This makes that class of defect break the build instead
 *          of waiting for someone to grep.
 * Description: Generates the committed compile fixture for both targets
 *              (firmware and editor) exactly as the fixture tests do, and fails
 *              naming the file and line of any output matching
 *              INTERNAL_REFERENCE. The fixture exercises every emitter the generator
 *              has: subjects, styles, both font kinds, both image kinds, three
 *              screens, a composite and the editor scene. The committed goldens,
 *              fixtures and examples, which reach emitters the fixture does not,
 *              are read too. Requiring a digit keeps ordinary words such as
 *              `WORLD` from matching.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { loadProject } from '../../src/node/load-project.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const fixtureDir = join(repoRoot, 'test/generated_fixture');

/** The directories generated output is committed in, by name. */
const OUTPUT_DIRS = ['generated', 'generated_editor', 'expected', 'expected_editor'];

/**
 * Where committed output lives. `test/xtensa_control` is left out: it is a
 * frozen copy of an old generator's output that nothing regenerates.
 */
const COMMITTED_TREES = ['cli/test/generator/fixtures', 'examples', 'test'];
const FROZEN_TREE = 'test/xtensa_control';

/**
 * A reference only a contributor can follow: a work order (`WO4`), a PR
 * (`PR-09`), a section (`§13.5`, `section 18`), a decision or question id
 * (`[D-21]`, `Q-19`) or a spec by file name.
 */
const INTERNAL_REFERENCE = /\b(WO|PR-)\d|§|\bsection \d|\[[A-Z]+-\d+\]|\b(?:D|UD|Q)-\d|\b(?:design|ui)_spec\b/;

// offencesIn
// Every line of one file's text that holds an internal reference.
//   path    — the name to report
//   content — the file's text
function offencesIn(path: string, content: string): string[] {
  return content
    .split('\n')
    .flatMap((line, index) => (INTERNAL_REFERENCE.test(line) ? [`${path}:${index + 1}: ${line.trim()}`] : []));
}

// committedOutput
// Every file in a committed output directory, sorted, relative to the repository.
function committedOutput(): string[] {
  return COMMITTED_TREES.flatMap((tree) =>
    readdirSync(join(repoRoot, tree), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && OUTPUT_DIRS.includes(basename(entry.parentPath)))
      .map((entry) => relative(repoRoot, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
      .filter((path) => !path.startsWith(`${FROZEN_TREE}/`)),
  ).sort();
}

describe('generated output carries no internal reference', () => {
  it('neither the firmware target nor the editor target', async () => {
    const loaded = loadProject(fixtureDir);
    const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
    const result = generate({
      ...loaded.model,
      generatorVersion: '0.0.0-golden',
      compiledAssets,
      bdfLicenceFiles: loaded.bdfLicenceFiles,
    });
    expect(result.errors, JSON.stringify(result.diagnostics.slice(0, 2))).toBe(0);
    const editor = emitEditorFiles({
      project: loaded.model.project,
      globals: loaded.model.globals,
      screens: loaded.model.screens,
      realised: result.realised!,
      resolved: result.resolved!,
      manifests: loaded.model.manifests,
      capacities: result.capacities!,
      images: compiledAssets.images,
      compiledFonts: compiledAssets.fonts,
      bdfLicenceFiles: loaded.bdfLicenceFiles,
      generatorVersion: '0.0.0-golden',
      target: result.target ?? '',
    }).files;

    // Guard the guard: it must actually be looking at output.
    expect(result.files.length).toBeGreaterThan(8);
    expect(editor).toHaveLength(2);

    const offences = [...result.files, ...editor].flatMap((file) => offencesIn(file.path, file.content));
    expect(offences).toEqual([]);
  });

  it('nor any committed golden, fixture or example', () => {
    const files = committedOutput();
    // Guard the guard: hundreds are committed, from every one of the trees.
    expect(files.length).toBeGreaterThan(300);
    for (const tree of COMMITTED_TREES) expect(files.some((path) => path.startsWith(`${tree}/`)), tree).toBe(true);
    expect(files.flatMap((path) => offencesIn(path, readFileSync(join(repoRoot, path), 'utf8')))).toEqual([]);
  });

  it('the pattern catches what it is meant to', () => {
    for (const bad of [
      '(WO4 F5, §16)',
      'until PR-09, and',
      'WO12',
      '// PR-04b',
      'no object (§13.5)',
      'counted ([D-21])',
      '(design_spec 6.5)',
      'see section 18',
    ]) {
      expect(INTERNAL_REFERENCE.test(bad), bad).toBe(true);
    }
    for (const fine of ['SWOP', 'PROP-1', 'TWO4', 'a WOW', 'PR-', 'PRO4', 'the Styles section', 'UTF-8', 'GRID-1']) {
      expect(INTERNAL_REFERENCE.test(fine), fine).toBe(false);
    }
  });
});
