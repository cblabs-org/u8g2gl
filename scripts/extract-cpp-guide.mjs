#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/extract-cpp-guide.mjs
 * Purpose: Takes every sample out of docs/reference/customising-with-cpp.md
 *          and into test/cpp_guide/, where the C++ suite compiles and runs
 *          them (test/test_cpp_guide.cpp). Nothing in that folder is written
 *          by hand, so the code that is tested is the code on the page.
 * Description: A sample is a cpp or xml block under a marker naming the file
 *              it becomes, with the reference pages' own `check:` marker
 *              between them where the block is xml:
 *
 *                  <!-- sample: samples/move.inc -->
 *                  ```cpp
 *
 *              A cpp block with no marker is refused: every C++ sample on the
 *              page is compiled, with no exceptions to remember.
 *
 *              test/cpp_guide/ then holds a sketch folder, in the layout
 *              `init --arduino` writes, and nothing else:
 *              - src/u8g2gl/: the page's project, with the u8g2gl.xml that the
 *                page's own `init` command writes.
 *              - src/u8g2gl/generated/: what the CLI generates from it now,
 *                stamped 0.0.0-golden as the examples' is.
 *              - samples/: the pieces of sketch, each under a comment naming
 *                its source.
 *
 *              It is committed, rather than extracted while the C++ suite
 *              builds, because CI skips the C++ suite on a pull request that
 *              changes only documentation. cli/test/docs/cpp-guide.test.ts runs
 *              on every pull request and fails while the two disagree, and the
 *              refreshed folder is a code change, so the C++ suite then runs.
 *
 *              Needs the built CLI (`cd cli && npm run build`).
 *              Usage: node scripts/extract-cpp-guide.mjs           refresh the folder
 *                     node scripts/extract-cpp-guide.mjs --check   exit 1 if it is stale
 *
 * Exports:
 * - PAGE:             The page, from the repository root
 * - OUTPUT:           The folder the samples go to, from the repository root
 * - pageSamples():    Every sample on the page, by the file it becomes
 * - expectedFiles():  Every file the folder should hold
 * - compareFolder():  What differs, is missing or is extra in the folder
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXAMPLE_GENERATOR_VERSION, loadCli } from './examples.mjs';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The page the samples are on. */
export const PAGE = 'docs/reference/customising-with-cpp.md';

/** The folder they are extracted to. */
export const OUTPUT = 'test/cpp_guide';

const REFRESH = 'node scripts/extract-cpp-guide.mjs';
const PROJECT = 'src/u8g2gl';

/** The page's own `init` command: the sketch's name and its display. */
const INIT = /^u8g2gl init (\w+) --arduino --display (\w+)$/m;

/** Where a sample may go: the project's own files, or a piece of sketch. */
const SAMPLE_PATH = /^(?:src\/u8g2gl\/(?!generated\/)[a-z0-9_/]+\.(?:xml|hpp|cpp)|samples\/[a-z0-9_]+\.inc)$/;

/**
 * Every sample on the page.
 * @param {string} text  the page's Markdown
 * @returns {Map<string, string>} each sample's code by the file it becomes, newline-terminated
 * @throws when a marker is misspelled, repeated or not followed by a block, or a cpp block has none
 */
export function pageSamples(text) {
  const lineAt = (index) => text.slice(0, index).split('\n').length;
  const samples = new Map();
  const marked = new Set();

  // --- Step 1: Each marker, and the block under it ---
  for (const start of text.matchAll(/<!--\s*sample\b/g)) {
    const line = lineAt(start.index);
    const block = /^<!-- sample: (\S+) -->\n((?:<!-- check: [^\n]* -->\n)?)```(?:cpp|xml)\n([\s\S]*?\n)```\n/.exec(text.slice(start.index));
    if (block === null) throw new Error(`line ${line}: a sample marker is <!-- sample: <file> -->, with a cpp or xml block under it`);
    const [, path, check, code] = block;
    if (!SAMPLE_PATH.test(path)) throw new Error(`line ${line}: '${path}' is not a file of the project or samples/<name>.inc`);
    if (samples.has(path)) throw new Error(`line ${line}: a second sample for '${path}'`);
    samples.set(path, code);
    marked.add(start.index + block[0].indexOf('```', `<!-- sample: ${path} -->\n${check}`.length));
  }

  // --- Step 2: No C++ on the page goes uncompiled ---
  for (const fence of text.matchAll(/^[ \t]*```(?:cpp|c\+\+|c|ino|arduino)\b/gm)) {
    if (!marked.has(fence.index)) {
      throw new Error(`line ${lineAt(fence.index)}: a C++ block with no sample marker, so nothing would compile it`);
    }
  }
  return samples;
}

/** Every file under a directory, relative to it with `/`; hidden ones left out. */
function filesUnder(root, folder = '') {
  const absolute = join(root, folder);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.')) return [];
    const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
    return entry.isDirectory() ? filesUnder(root, path) : [path];
  });
}

/**
 * Every file the folder should hold.
 * @param {object} cli  the CLI's modules, as examples.mjs's loadCli() returns them
 * @param {string} text  the page's Markdown
 * @returns {Promise<Map<string, string>>} each file's text by its path in the folder
 * @throws when the page's samples cannot be read, or its project does not generate
 */
export async function expectedFiles(cli, text) {
  const files = new Map();

  // --- Step 1: The project file, as the page's init command writes it ---
  const init = INIT.exec(text);
  if (init === null) throw new Error('the page no longer has a `u8g2gl init <name> --arduino --display <setup>` line');
  const [, name, display] = init;
  // 'plain' holds the same project files as 'arduino', and reads only the setup's name.
  const project = cli.layoutFiles('plain', name, { setup: display }, name);
  files.set(`${PROJECT}/u8g2gl.xml`, project.find((file) => file.path === 'u8g2gl.xml').text);

  // --- Step 2: The samples; a piece of sketch says where it came from ---
  for (const [path, code] of pageSamples(text)) {
    const note = path.startsWith('samples/') ? `// From ${PAGE}. Change it there, then run: ${REFRESH}\n` : '';
    files.set(path, note + code);
  }

  // --- Step 3: What the CLI generates, from a copy no build can see ---
  const scratch = mkdtempSync(join(tmpdir(), 'u8g2gl-cpp-guide-'));
  try {
    for (const [path, content] of files) {
      mkdirSync(dirname(join(scratch, path)), { recursive: true });
      writeFileSync(join(scratch, path), content);
    }
    const loaded = cli.loadProject(join(scratch, PROJECT));
    const compiledAssets = await cli.compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
    const generated = cli.generate({
      ...loaded.model,
      generatorVersion: EXAMPLE_GENERATOR_VERSION,
      compiledAssets,
      bdfLicenceFiles: loaded.bdfLicenceFiles,
    });
    const problems = [...(loaded.diagnostics ?? []), ...generated.diagnostics];
    if (problems.length > 0 || generated.files.length === 0) {
      throw new Error(`the page's project does not generate cleanly: ${problems.map((d) => d.message).join('; ')}`);
    }
    for (const file of generated.files) files.set(`${PROJECT}/generated/${file.path}`, file.content);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return files;
}

/**
 * What is wrong with the folder.
 * @param {Map<string, string>} expected  from expectedFiles()
 * @param {string} folder  its absolute path
 * @returns {string[]} one line per file that differs, is missing or is extra; none when it is current
 */
export function compareFolder(expected, folder) {
  const findings = [];
  for (const [path, content] of expected) {
    if (!existsSync(join(folder, path))) findings.push(`missing: ${path}`);
    else if (readFileSync(join(folder, path), 'utf8') !== content) findings.push(`differs: ${path}`);
  }
  for (const path of filesUnder(folder)) {
    if (!expected.has(path)) findings.push(`extra: ${path}`);
  }
  return findings.sort();
}

// main
// Refreshes the folder, or with --check reports every difference and exits 1.
async function main(argv) {
  const unknown = argv.filter((arg) => arg !== '--check');
  if (unknown.length > 0) {
    console.error(`Unknown argument: ${unknown[0]}\nUsage: ${REFRESH} [--check]`);
    return 2;
  }
  const expected = await expectedFiles(await loadCli(), readFileSync(join(REPO, PAGE), 'utf8'));
  const folder = join(REPO, OUTPUT);
  const findings = compareFolder(expected, folder);
  if (argv.includes('--check')) {
    if (findings.length === 0) {
      console.log(`${OUTPUT}/ is current (${expected.size} files).`);
      return 0;
    }
    console.error(`${OUTPUT}/ is not what ${PAGE} says:\n${findings.map((line) => `  ${line}`).join('\n')}`);
    console.error(`Run \`${REFRESH}\`, then build and run the C++ suite.`);
    return 1;
  }
  for (const line of findings) {
    const [kind, path] = line.split(': ');
    if (kind === 'extra') {
      rmSync(join(folder, path));
      continue;
    }
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), expected.get(path));
  }
  console.log(findings.length === 0 ? `${OUTPUT}/ was already current.` : `${OUTPUT}/ refreshed:\n${findings.map((line) => `  ${line}`).join('\n')}`);
  return 0;
}

// Run only as a script, not when imported (process.argv[1] is unset under `node -e`).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (status) => { process.exitCode = status; },
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}
