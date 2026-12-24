/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/ci-changes.mjs
 * Purpose: Lets CI skip its heavy jobs (the C++, Wasm, designer end-to-end,
 *          scenario, package, xtensa and determinism jobs) on a change that
 *          touches documentation only, which would otherwise wait half an
 *          hour for tests its files cannot affect.
 * Description: Lists the files changed between a base commit and HEAD and
 *              decides `code=true|false`. It is fail-safe: `false` only when
 *              the list is non-empty and every file is documentation; any
 *              other file, an empty list, or a base that is missing, all
 *              zeros or not a commit here gives `true`, so the heavy jobs run.
 *              The decision and its reason are printed, and appended to
 *              $GITHUB_OUTPUT when that is set. Exits 0 on every decision;
 *              non-zero only on a genuine script error, which the workflow
 *              also treats as `true`.
 *              Usage: node scripts/ci-changes.mjs [--base <commit>]
 *
 * Exports:
 * - classify():     Whether a list of changed files holds any code, and why
 * - isDocsPath():   Whether one repo-relative path is documentation
 * - decide():       The decision for a base, from git, with its reason
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Directories whose Markdown is code: a source asset, a fixture or test data,
 * or a vendored file. A `.md` change under one of these runs everything.
 */
const MARKDOWN_IS_CODE_UNDER = [
  'cli/src/',
  'cli/test/',
  'designer/src/',
  'designer/e2e/',
  'src/',
  'include/',
  'wasm/',
  'test/',
  'extern/',
];

/** Trees that are documentation whatever their files are (images included). */
const DOCS_TREES = ['docs/', '.agents/'];

/** Root files that are documentation. */
const DOCS_ROOT_FILES = ['ChangeLog', 'LICENSE'];

/**
 * Whether one repo-relative path is documentation, so that changing it alone
 * cannot change what any heavy job tests.
 * @param {string} path Repo-relative, `/`-separated, as `git diff --name-only` prints it
 * @returns {boolean}
 */
export function isDocsPath(path) {
  if (DOCS_TREES.some((tree) => path.startsWith(tree))) return true;
  if (DOCS_ROOT_FILES.includes(path)) return true;
  if (path.endsWith('.md')) {
    return !MARKDOWN_IS_CODE_UNDER.some((dir) => path.startsWith(dir));
  }
  return false;
}

/**
 * Whether a list of changed files holds any code. Fail-safe: an empty list is
 * code, because "nothing changed" more likely means the diff went wrong.
 * @param {string[]} files Repo-relative changed paths
 * @returns {{ code: boolean, reason: string }}
 */
export function classify(files) {
  if (files.length === 0) {
    return { code: true, reason: 'no changed files were found, so everything runs' };
  }
  const first = files.find((file) => !isDocsPath(file));
  if (first !== undefined) {
    return { code: true, reason: `${first} is not documentation` };
  }
  return { code: false, reason: `all ${files.length} changed file(s) are documentation` };
}

/**
 * The decision for a base commit, diffing `<base>..HEAD` in the repository at
 * `cwd`. A base that cannot be used decides `code=true` with the reason why.
 * @param {string | undefined} base A commit or ref; missing on a push to main
 * @param {string} [cwd] The repository; the current directory by default
 * @returns {{ code: boolean, reason: string }}
 */
export function decide(base, cwd = process.cwd()) {
  // --- Step 1: A base we can diff against, or code=true ---
  if (!base) {
    return { code: true, reason: 'no base commit (a push, not a pull request), so everything runs' };
  }
  if (/^0+$/.test(base)) {
    return { code: true, reason: 'the base is all zeros (a new branch), so everything runs' };
  }
  try {
    execFileSync('git', ['cat-file', '-e', `${base}^{commit}`], { cwd, stdio: 'ignore' });
  } catch {
    return { code: true, reason: `the base ${base} is not a commit in this repository, so everything runs` };
  }

  // --- Step 2: The changed files, both sides of any rename ---
  // --no-renames lists a moved file at its old path too, so moving a source
  // file into docs/ is still seen as a code change.
  const output = execFileSync('git', ['diff', '--name-only', '--no-renames', `${base}..HEAD`], { cwd })
    .toString();
  const files = output.split('\n').filter((line) => line.length > 0);

  // --- Step 3: Classify ---
  return classify(files);
}

/** The value of `--base`, or undefined when it is absent or has no value. */
function baseArgument(argv) {
  const index = argv.indexOf('--base');
  if (index === -1) return undefined;
  const value = argv[index + 1];
  return value === undefined || value.startsWith('--') ? undefined : value;
}

// main
// Prints the decision and its reason, appends `code=…` to $GITHUB_OUTPUT when
// it is set, and exits 0. An uncaught error exits non-zero; the workflow then
// runs the heavy jobs anyway.
function main() {
  const { code, reason } = decide(baseArgument(process.argv.slice(2)));
  console.log(`code=${code}`);
  console.log(`reason: ${reason}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `code=${code}\n`);
  }
}

// Run only as a script, not when imported (process.argv[1] is unset under `node -e`).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
