/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/check-scenario-ui-only.mjs
 * Purpose: Enforces the scenario tests' UI-only rule (S-1 PLAN, "Rules every
 *          scenario keeps", rule 2) by a check rather than by intent. A
 *          scenario acts only as a person does: clicks, keys, typing and real
 *          drag-and-drop. The designer's test hook (`window.__u8g2gl`)
 *          publishes the whole workspace, so its type cannot make it
 *          read-only; this check is what does.
 * Description: Three rules over `designer/e2e/scenarios/` and the scenario
 *              support modules, each finding printed as `file:line: reason`,
 *              exit 1 on any:
 *              1. A scenario file (anything under `e2e/scenarios/`) never
 *                 names the hook or a way into the page's script
 *                 (`__u8g2gl`, `TestHandle`, `test-hooks`, `evaluate`,
 *                 `addInitScript`, `exposeFunction`, `exposeBinding`,
 *                 `waitForFunction`), and imports only from Playwright,
 *                 Node's built-ins and the three scenario support modules.
 *              2. The step and end-state modules (`scenario-steps.ts`,
 *                 `scenario-end.ts`), which act for the scenarios, obey the
 *                 same denylist and may import only Playwright, Node,
 *                 `design-session.ts` and each other or `scenario-read.ts`:
 *                 never `shell.ts`, whose caret helper acts through the hook.
 *              3. `scenario-read.ts` is the one file that may reach the hook,
 *                 and every place it does must be a read on the allow-list
 *                 below: Problems, a document's text, an open model's value.
 *              `--self-test` runs the rules over planted text, and fails if a
 *              planted violation is not caught or a clean file is.
 *              Usage: node scripts/check-scenario-ui-only.mjs [--self-test]
 *
 * Exports:
 * - checkScenarioFile():  Findings for one scenario file's text
 * - checkActingModule():  Findings for a step or end-state module's text
 * - checkReadModule():    Findings for scenario-read.ts's text
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Where the scenarios live. */
const SCENARIOS = join(REPO, 'designer', 'e2e', 'scenarios');
/** Where their support modules live. */
const SUPPORT = join(REPO, 'designer', 'e2e', 'support');

/** Words that reach the hook or run script in the page; a scenario or step names none of them. */
const DENIED = [
  { pattern: /__u8g2gl/, reason: 'names the test hook (__u8g2gl): scenarios act through the UI only' },
  { pattern: /\bTestHandle\b/, reason: 'names TestHandle, the hook’s type' },
  { pattern: /test-hooks/, reason: 'imports or names test-hooks' },
  { pattern: /\.evaluate(Handle|All)?\s*\(/, reason: 'runs script in the page (evaluate): read through support/scenario-read.ts' },
  { pattern: /\baddInitScript\b/, reason: 'injects script into the page (addInitScript)' },
  { pattern: /\bexpose(Function|Binding)\b/, reason: 'exposes a function to the page' },
  { pattern: /\bwaitForFunction\b/, reason: 'runs script in the page (waitForFunction)' },
];

/** What a scenario file may import: Playwright, Node, and the scenario support modules. */
const SCENARIO_IMPORTS = [/^@playwright\/test$/, /^node:/, /^\.\.\/support\/scenario-(read|steps|end)(\.js|\.ts)?$/];
/** What a step or end-state module may import. */
const ACTING_IMPORTS = [
  /^@playwright\/test$/,
  /^node:/,
  /^\.\/design-session(\.js|\.ts)?$/,
  /^\.\/scenario-(read|steps|end)(\.js|\.ts)?$/,
];

/**
 * The reads scenario-read.ts may make through the hook: each occurrence of
 * `__u8g2gl` must be followed by one of these member chains.
 */
const READ_ALLOW_LIST = [
  // The hook's declared type, narrowed to the reads below (scenario-read.ts).
  { pattern: /^__u8g2gl: ReadOnlyWorkspace;/, what: 'the ReadOnlyWorkspace declaration' },
  { pattern: /^__u8g2gl\.problems\.get\(\)/, what: 'problems.get()' },
  { pattern: /^__u8g2gl\.documents\.textOf\(/, what: 'documents.textOf()' },
  { pattern: /^__u8g2gl\.documents\.dirty\.get\(\)/, what: 'documents.dirty.get()' },
];

// lineOf
// The 1-based line of an offset in a text.
function lineOf(text, offset) {
  return text.slice(0, offset).split('\n').length;
}

// importsOf
// Every module specifier a TypeScript or JavaScript text imports or
// re-exports, statically or dynamically, with its offset.
function importsOf(text) {
  const found = [];
  const patterns = [/\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g, /\brequire\s*\(\s*['"`]([^'"`]+)['"`]/g];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) found.push({ specifier: match[1], offset: match.index ?? 0 });
  }
  return found;
}

// denied
// Findings for every denied word in a text.
function denied(text) {
  const findings = [];
  for (const { pattern, reason } of DENIED) {
    const global = new RegExp(pattern.source, 'g');
    for (const match of text.matchAll(global)) findings.push({ line: lineOf(text, match.index ?? 0), reason });
  }
  return findings;
}

// importsOutside
// Findings for every import outside an allow-list.
function importsOutside(text, allowed, who) {
  return importsOf(text)
    .filter(({ specifier }) => !allowed.some((pattern) => pattern.test(specifier)))
    .map(({ specifier, offset }) => ({ line: lineOf(text, offset), reason: `imports '${specifier}', which ${who} may not` }));
}

/**
 * @brief Findings for one scenario file.
 *
 * @param text The file's text.
 * @return Each violation's line and reason; empty when it keeps the rule.
 */
export function checkScenarioFile(text) {
  return [...denied(text), ...importsOutside(text, SCENARIO_IMPORTS, 'a scenario')].sort((a, b) => a.line - b.line);
}

/**
 * @brief Findings for a module that acts for the scenarios: the steps and the end-state checks.
 *
 * @param text The module's text.
 * @return Each violation's line and reason.
 */
export function checkActingModule(text) {
  return [...denied(text), ...importsOutside(text, ACTING_IMPORTS, 'a scenario step or end-state module')].sort((a, b) => a.line - b.line);
}

/**
 * @brief Findings for scenario-read.ts: every reach into the hook must be an allow-listed read.
 *
 * @param text The module's text.
 * @return Each violation's line and reason.
 */
export function checkReadModule(text) {
  const findings = [];
  for (const match of text.matchAll(/__u8g2gl/g)) {
    const rest = text.slice(match.index ?? 0);
    if (!READ_ALLOW_LIST.some(({ pattern }) => pattern.test(rest))) {
      findings.push({
        line: lineOf(text, match.index ?? 0),
        reason: `reaches the hook other than by an allowed read (${READ_ALLOW_LIST.map(({ what }) => what).join(', ')})`,
      });
    }
  }
  for (const { specifier, offset } of importsOf(text)) {
    if (/scenario-(steps|end)|shell/.test(specifier)) {
      findings.push({ line: lineOf(text, offset), reason: `imports '${specifier}': the read module acts on nothing` });
    }
  }
  return findings;
}

// filesUnder
// Every file under a directory, recursively, sorted; none if it does not exist.
function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...filesUnder(path));
    else files.push(path);
  }
  return files;
}

// checkTree
// Every finding in the working tree, as `file:line: reason`.
function checkTree() {
  const out = [];
  const report = (path, findings) => {
    for (const { line, reason } of findings) out.push(`${relative(REPO, path).split('\\').join('/')}:${line}: ${reason}`);
  };
  for (const path of filesUnder(SCENARIOS)) {
    // Markdown is prose about the rule, which names what it forbids.
    if (path.endsWith('.md')) continue;
    report(path, checkScenarioFile(readFileSync(path, 'utf8')));
  }
  for (const name of ['scenario-steps.ts', 'scenario-end.ts']) {
    const path = join(SUPPORT, name);
    if (existsSync(path)) report(path, checkActingModule(readFileSync(path, 'utf8')));
  }
  const read = join(SUPPORT, 'scenario-read.ts');
  if (existsSync(read)) report(read, checkReadModule(readFileSync(read, 'utf8')));
  return out;
}

// selfTest
// The rules over planted text: each violation must be caught, each clean
// text must pass. Returns the failures.
function selfTest() {
  const failures = [];
  const expectFindings = (what, findings, wanted) => {
    if ((findings.length > 0) !== wanted) failures.push(`${what}: expected ${wanted ? 'a finding' : 'none'}, got ${JSON.stringify(findings)}`);
  };
  const clean = "import { test } from '@playwright/test';\nimport { join } from 'node:path';\nimport { saveAll } from '../support/scenario-steps';\n";
  expectFindings('a clean scenario', checkScenarioFile(clean), false);
  expectFindings('a scenario naming the hook', checkScenarioFile(`${clean}await page.evaluate(() => window.__u8g2gl.save('a'));\n`), true);
  expectFindings('a scenario calling evaluate', checkScenarioFile(`${clean}await page.evaluate(() => 1);\n`), true);
  expectFindings('a scenario importing shell.ts', checkScenarioFile(`${clean}import { placeCaret } from '../support/shell';\n`), true);
  expectFindings('a scenario importing the hook type', checkScenarioFile(`${clean}import type { TestHandle } from '../../src/test-hooks';\n`), true);
  expectFindings('a scenario importing dynamically', checkScenarioFile(`${clean}const m = await import('../support/shell');\n`), true);
  expectFindings('a scenario with an init script', checkScenarioFile(`${clean}await page.addInitScript(() => 0);\n`), true);
  expectFindings('a clean step module', checkActingModule("import { expect } from '@playwright/test';\nimport { startDesign } from './design-session';\nimport { problems } from './scenario-read';\n"), false);
  expectFindings('a step module importing shell.ts', checkActingModule("import { dropTag } from './shell';\n"), true);
  expectFindings('a step module saving through the hook', checkActingModule("await page.evaluate(() => window.__u8g2gl.saveAll());\n"), true);
  expectFindings('an allowed read', checkReadModule('w.__u8g2gl.problems.get().map((r) => r.code);\nw.__u8g2gl.documents.textOf(p);\n'), false);
  expectFindings('a write in the read module', checkReadModule("w.__u8g2gl.save('globals.xml');\n"), true);
  expectFindings('a model edit in the read module', checkReadModule('w.__u8g2gl.documents.modelOf(p)?.setValue("x");\n'), true);
  expectFindings('an indirect reach in the read module', checkReadModule('const h = w.__u8g2gl;\nh.saveAll();\n'), true);
  expectFindings('the narrowed declaration', checkReadModule('interface HookedWindow {\n  readonly __u8g2gl: ReadOnlyWorkspace;\n}\n'), false);
  expectFindings('a wider declaration', checkReadModule("interface HookedWindow {\n  readonly __u8g2gl: import('../../src/workspace').Workspace;\n}\n"), true);
  return failures;
}

// main
// Runs the self-test or checks the tree; exit 1 on any finding.
function main() {
  if (process.argv.includes('--self-test')) {
    const failures = selfTest();
    for (const failure of failures) console.error(`self-test: ${failure}`);
    if (failures.length > 0) process.exit(1);
    console.log('check-scenario-ui-only self-test: every planted violation caught, every clean text passed.');
    return;
  }
  const findings = checkTree();
  if (findings.length > 0) {
    console.error('Scenario tests must act through the UI only (designer/e2e/scenarios/README.md):');
    for (const finding of findings) console.error(`  ${finding}`);
    process.exit(1);
  }
  console.log('check-scenario-ui-only: the scenarios act through the UI only, and read the hook only through the allow-list.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
