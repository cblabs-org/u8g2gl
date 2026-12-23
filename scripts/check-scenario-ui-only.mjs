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
 * Description: Five rules over `designer/e2e/scenarios/` and the scenario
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
 *              4. Files are written only by the author's editor (S-1 WO4
 *                 amendment). A scenario writes no file and never asks for
 *                 Open in editor, which launches an external editor; in
 *                 `scenario-steps.ts` a file is written only inside
 *                 `editInAuthorsEditor()`, and only to the widget's
 *                 `<widget>.hpp` and `<widget>.cpp` in its folder of the
 *                 session's project. `scenario-end.ts` is deliberately
 *                 outside this rule: it writes no project file, only the
 *                 scenario's goldens under the update flag, and a throwaway
 *                 copy of the finished project for `generate`.
 *              5. Screenshots are tutorial anchors (D-1 WO3) and their step
 *                 vignettes (D-1 WO5). A scenario takes none itself; in
 *                 `scenario-steps.ts` a screenshot is taken only inside
 *                 `tutorialShot()` or `vignette()`, as bytes (never with a
 *                 `path`, which would write a file this check cannot see).
 *                 The only writes are `tutorialShot()`'s, in the scenario's
 *                 own folder of the tutorial images
 *                 (`docs/tutorials/img/<scenario>/`): the shot to
 *                 `join(dir, file)`, its vignettes to
 *                 `join(dir, `${anchor}.v${index + 1}.png`)`, and the removal
 *                 of its anchor's old vignettes, `unlinkSync(join(dir, stale))`.
 *              `--self-test` runs the rules over planted text, and fails if a
 *              planted violation is not caught or a clean file is.
 *              Usage: node scripts/check-scenario-ui-only.mjs [--self-test]
 *
 * Exports:
 * - checkScenarioFile():  Findings for one scenario file's text
 * - checkActingModule():  Findings for a step or end-state module's text
 * - checkReadModule():    Findings for scenario-read.ts's text
 * - checkWrites():        Findings for file writes and screenshots in a scenario or the step module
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

/** A call that writes, copies, moves or removes a file's contents. */
const WRITE_CALL = /\b(writeFile|writeFileSync|appendFile|appendFileSync|copyFile|copyFileSync|cpSync|renameSync|unlinkSync|truncateSync|createWriteStream|symlinkSync|linkSync)\s*\(/g;
/** Asking the designer to launch an external editor: never a scenario's step. */
const OPEN_IN_EDITOR = /['"`]Open in editor['"`]/g;
/** The one function in scenario-steps.ts that may write files. */
const AUTHORS_EDITOR = 'editInAuthorsEditor';
/** Where its folder must be: the widget's own, in the session's project. */
const AUTHORS_DIR = "const dir = join(scenario.session.project, 'widgets', widget);";
/** The only paths it may write: the widget's header and source, in that folder. */
const AUTHORS_PATHS = [/^join\(dir, `\$\{widget\}\.hpp`\)$/, /^join\(dir, `\$\{widget\}\.cpp`\)$/];
/** A screenshot: in the step module only inside tutorialShot(), and in a scenario never. */
const SCREENSHOT_CALL = /\.screenshot\s*\(/g;
/** The one function in scenario-steps.ts that may take a screenshot and write it. */
const TUTORIAL_SHOT = 'tutorialShot';
/** Where its folder must be: the scenario's own, under the tutorial images. */
const TUTORIAL_DIR = 'const dir = join(TUTORIAL_IMAGES, scenario.name);';
/** The only paths it may write: the shot's file and its vignettes', in that folder. */
const TUTORIAL_PATHS = [/^join\(dir, file\)$/, /^join\(dir, `\$\{anchor\}\.v\$\{index \+ 1\}\.png`\)$/];
/** The only path it may remove: one of its anchor's old vignettes, in that folder. */
const TUTORIAL_REMOVALS = [/^join\(dir, stale\)$/];
/** The step function that takes a vignette's screenshot, as bytes, and writes nothing. */
const VIGNETTE = 'vignette';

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

// firstArgument
// The text of a call's first argument, from just after its opening
// parenthesis to the first top-level comma or the closing parenthesis.
function firstArgument(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) return text.slice(open, i).trim();
      depth--;
    } else if (c === ',' && depth === 0) return text.slice(open, i).trim();
  }
  return text.slice(open).trim();
}

// functionBody
// The body of `function <name>(…): … {`, as offsets of its braces' insides;
// undefined if there is no such function.
function functionBody(text, name) {
  const start = text.search(new RegExp(`\\bfunction ${name}\\s*\\(`));
  if (start < 0) return undefined;
  const signature = /\)\s*:\s*Promise<void>\s*\{/g;
  signature.lastIndex = start;
  const opened = signature.exec(text);
  if (opened === null) return undefined;
  const from = opened.index + opened[0].length;
  let depth = 1;
  for (let i = from; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return { from, to: i };
  }
  return undefined;
}

/**
 * @brief Findings for file writes and screenshots: none at all in a
 *        scenario; in the step module a write only inside
 *        editInAuthorsEditor(), to the widget's two class files, or inside
 *        tutorialShot(), to the shot's file in the scenario's tutorial image
 *        folder, and a screenshot only inside tutorialShot(), as bytes; and
 *        Open in editor asked for in neither.
 *
 * @param text      The file's text.
 * @param stepsFile Whether it is scenario-steps.ts, where the author's editor and the tutorial shot live.
 * @return Each violation's line and reason.
 */
export function checkWrites(text, stepsFile) {
  const findings = [];
  for (const match of text.matchAll(OPEN_IN_EDITOR)) {
    findings.push({ line: lineOf(text, match.index ?? 0), reason: 'asks for Open in editor, which launches an external editor: use editInAuthorsEditor()' });
  }

  // --- The two functions that may write, each to its own folder's files only ---
  const writers = stepsFile
    ? [
        { name: AUTHORS_EDITOR, folder: AUTHORS_DIR, paths: AUTHORS_PATHS, what: "the widget's <widget>.hpp and <widget>.cpp in its folder" },
        { name: TUTORIAL_SHOT, folder: TUTORIAL_DIR, paths: TUTORIAL_PATHS, removals: TUTORIAL_REMOVALS, what: "the shot's and its vignettes' files in the scenario's tutorial image folder" },
      ]
        .map((writer) => ({ ...writer, body: functionBody(text, writer.name) }))
        .filter((writer) => writer.body !== undefined)
        .map((writer) => ({ ...writer, owns: text.slice(writer.body.from, writer.body.to).includes(writer.folder) }))
    : [];
  const inside = (at, writer) => writer.body !== undefined && at >= writer.body.from && at <= writer.body.to;

  // --- Every write, placed and its target checked ---
  for (const match of text.matchAll(WRITE_CALL)) {
    const at = match.index ?? 0;
    const line = lineOf(text, at);
    if (!stepsFile) {
      findings.push({ line, reason: `writes a file (${match[1]}): a scenario changes the project through the UI, or editInAuthorsEditor() for a widget's C++` });
      continue;
    }
    const writer = writers.find((w) => inside(at, w));
    if (writer === undefined) {
      findings.push({ line, reason: `writes a file (${match[1]}) outside ${AUTHORS_EDITOR}() and ${TUTORIAL_SHOT}(), the steps that may` });
      continue;
    }
    const target = firstArgument(text, at + match[0].length);
    const removes = match[1] === 'unlinkSync' && (writer.removals ?? []).some((pattern) => pattern.test(target));
    const writes = match[1] === 'writeFileSync' && writer.paths.some((pattern) => pattern.test(target));
    if (!writer.owns || !(writes || removes)) {
      findings.push({ line, reason: `${writer.name}() may write only ${writer.what} (${writer.folder}), not ${target}` });
    }
  }

  // --- Every screenshot: only the tutorial shot's or a vignette's, and never straight to a file ---
  const shooters = stepsFile
    ? [writers.find((w) => w.name === TUTORIAL_SHOT), { name: VIGNETTE, body: functionBody(text, VIGNETTE) }].filter((w) => w !== undefined && w.body !== undefined)
    : [];
  for (const match of text.matchAll(SCREENSHOT_CALL)) {
    const at = match.index ?? 0;
    const line = lineOf(text, at);
    const shooter = shooters.find((w) => inside(at, w));
    if (shooter === undefined) {
      findings.push({ line, reason: `takes a screenshot outside ${TUTORIAL_SHOT}() and ${VIGNETTE}(): a scenario's screenshots are its tutorial anchors and their vignettes` });
      continue;
    }
    if (/\bpath\b/.test(firstArgument(text, at + match[0].length))) {
      findings.push({ line, reason: `${shooter.name}() takes its screenshot as bytes, never with a path` });
    }
  }
  return findings.sort((a, b) => a.line - b.line);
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
    const text = readFileSync(path, 'utf8');
    report(path, [...checkScenarioFile(text), ...checkWrites(text, false)]);
  }
  for (const name of ['scenario-steps.ts', 'scenario-end.ts']) {
    const path = join(SUPPORT, name);
    if (existsSync(path)) report(path, checkActingModule(readFileSync(path, 'utf8')));
  }
  const steps = join(SUPPORT, 'scenario-steps.ts');
  if (existsSync(steps)) report(steps, checkWrites(readFileSync(steps, 'utf8'), true));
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
  const editor = (body) =>
    `export async function editInAuthorsEditor(scenario: Scenario, widget: string, source: WidgetClassSource): Promise<void> {\n${body}}\n`;
  const folder = "  const dir = join(scenario.session.project, 'widgets', widget);\n";
  const writesBoth = `${folder}  writeFileSync(join(dir, \`\${widget}.hpp\`), source.hpp);\n  writeFileSync(join(dir, \`\${widget}.cpp\`), source.cpp);\n`;
  expectFindings("the author's editor writing the class's two files", checkWrites(editor(writesBoth), true), false);
  expectFindings("the author's editor writing the manifest", checkWrites(editor(`${folder}  writeFileSync(join(dir, \`\${widget}.xml\`), source.hpp);\n`), true), true);
  expectFindings("the author's editor writing outside the widget's folder", checkWrites(editor("  const dir = join(scenario.session.project, 'screens');\n  writeFileSync(join(dir, `${widget}.hpp`), source.hpp);\n"), true), true);
  expectFindings("the author's editor copying a file in", checkWrites(editor(`${folder}  cpSync(other, join(dir, \`\${widget}.cpp\`));\n`), true), true);
  expectFindings('a step writing outside the author\'s editor', checkWrites(`${editor(writesBoth)}export async function saveAll(page: Page): Promise<void> {\n  writeFileSync(path, text);\n}\n`, true), true);
  expectFindings('a step module with no author\'s editor writing', checkWrites("appendFileSync(path, 'x');\n", true), true);
  expectFindings('a scenario writing a file', checkScenarioFile(clean).length === 0 ? checkWrites(`${clean}writeFileSync(join(dir, 'a.xml'), '');\n`, false) : [{ line: 0, reason: 'clean failed' }], true);
  expectFindings('a clean scenario writes nothing', checkWrites(clean, false), false);
  expectFindings('a scenario asking for Open in editor', checkWrites(`${clean}await menu.getByRole('menuitem', { name: 'Open in editor' }).click();\n`, false), true);
  expectFindings('a step asking for Open in editor', checkWrites(`${editor(writesBoth)}await page.getByText("Open in editor").click();\n`, true), true);
  const shot = (body) => `export async function tutorialShot(scenario: Scenario, anchor: string, options: ShotOptions = {}): Promise<void> {\n${body}}\n`;
  const shotFolder = '  const dir = join(TUTORIAL_IMAGES, scenario.name);\n';
  const shoots = `  const image = await page.screenshot({ caret: 'hide' });\n${shotFolder}  writeFileSync(join(dir, file), image);\n`;
  expectFindings('the tutorial shot writing its image', checkWrites(`${editor(writesBoth)}${shot(shoots)}`, true), false);
  expectFindings('the tutorial shot writing elsewhere', checkWrites(shot(`  const dir = join(scenario.session.project, 'screens');\n  writeFileSync(join(dir, file), image);\n`), true), true);
  expectFindings('the tutorial shot writing a project file', checkWrites(shot(`${shotFolder}  writeFileSync(join(scenario.session.project, 'u8g2gl.xml'), image);\n`), true), true);
  expectFindings('the tutorial shot saving straight to a path', checkWrites(shot(`${shotFolder}  await page.screenshot({ path: join(dir, file) });\n`), true), true);
  expectFindings('a step taking a screenshot outside the tutorial shot', checkWrites(`${shot(shoots)}export async function saveAll(page: Page): Promise<void> {\n  await page.screenshot();\n}\n`, true), true);
  expectFindings('a scenario taking a screenshot', checkWrites(`${clean}await page.locator('.canvas').screenshot();\n`, false), true);
  const vignetteFn = (body) => `async function vignette(target: Locator, context?: Locator): Promise<void> {\n${body}}\n`;
  const vignetteWrites = `${shotFolder}  for (const stale of old) unlinkSync(join(dir, stale));\n  writeFileSync(join(dir, \`\${anchor}.v\${index + 1}.png\`), vignetteImage);\n`;
  expectFindings('a vignette taken as bytes', checkWrites(`${shot(shoots)}${vignetteFn("  image = await page.screenshot({ caret: 'hide', clip });\n")}`, true), false);
  expectFindings('a vignette saved straight to a path', checkWrites(`${shot(shoots)}${vignetteFn("  await page.screenshot({ path: 'v.png' });\n")}`, true), true);
  expectFindings('a vignette writing its own file', checkWrites(`${shot(shoots)}${vignetteFn('  writeFileSync(join(dir, file), image);\n')}`, true), true);
  expectFindings('the tutorial shot writing and pruning its vignettes', checkWrites(shot(`${shoots}${vignetteWrites}`), true), false);
  expectFindings('the tutorial shot removing another file', checkWrites(shot(`${shotFolder}  unlinkSync(join(dir, file));\n`), true), true);
  expectFindings('the tutorial shot removing outside its folder', checkWrites(shot("  const dir = join(scenario.session.project, 'screens');\n  unlinkSync(join(dir, stale));\n"), true), true);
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
