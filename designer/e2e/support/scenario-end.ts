/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/support/scenario-end.ts
 * Purpose: A scenario's end state, pinned (S-1 PLAN, "The end-state is pinned
 *          twice"): the project the UI built is compared, file by file, with
 *          the scenario's committed fixture, `test/scenarios/<name>/project/`;
 *          the built CLI validates it with no error and no warning and
 *          generates it; and the canvas's final frame is compared, pixel for
 *          pixel, with `test/scenarios/<name>/final.pbm` (or, for a scenario of
 *          several screens, each screen's with `final-<screen>.pbm`). The C++ side of the
 *          pin (the fixture's committed generated output, compiled, with the
 *          editor-parity check) is ctest's, over the same fixture.
 * Description: The fixture comparison is normalised, so it fails on what a
 *              file says and not on how it is laid out: XML is compared as
 *              its elements, attributes (in any order), non-blank text and
 *              comments; JSON as parsed, keys in any order; anything else as
 *              text with line endings normalised. A difference names the file
 *              and its first differing line, in the normalised form.
 *
 *              `U8G2GL_SCENARIO_UPDATE=1` is the only way a fixture or frame
 *              changes: it rewrites the scenario's `project/` and final frames
 *              from this run, then regenerates its committed generated output
 *              (`cli/test/generator/refresh-goldens.mjs --scenario <name>`),
 *              instead of comparing. It is never set by the suite; review the
 *              diff it leaves.
 *
 * Exports:
 * - UPDATE_FLAG:            The environment variable that rewrites the goldens
 * - scenarioDir():          A scenario's committed directory
 * - normalise():            A project file's text in its normalised form
 * - firstDifference():      The first difference between two projects' files
 * - frameDifference():      How two frames differ, if they do
 * - EndOptions:             Which screens' final frames endState pins
 * - endState():             All of the end-state checks, or the update
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { REPO } from './design-session';
import { frameIsStale, fromPbm, ONLINE, projectFiles, readFrame, toPbm, unsavedFiles, type Frame } from './scenario-read';
import { BUILD_TIMEOUT, freezeCanvas, openScreen, type Scenario } from './scenario-steps';

/** The environment variable that rewrites a scenario's fixture and frame instead of comparing. */
export const UPDATE_FLAG = 'U8G2GL_SCENARIO_UPDATE';
/** The built CLI. */
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
/**
 * What a project holds that the author did not make: build output, and the
 * design server's lock (`.u8g2gl-design.lock`, its pid and session token),
 * which exists only while the server runs.
 */
const NOT_AUTHORED = ['generated', 'generated_editor', '.u8g2gl-design.lock'];

/** @brief A scenario's committed directory: `test/scenarios/<name>/`. */
export function scenarioDir(name: string): string {
  return join(REPO, 'test', 'scenarios', name);
}

// xmlLines
// An XML text as one line per element, closing tag, non-blank text run and
// comment, indented by depth, each element's attributes sorted by name. The
// declaration is kept as written; whitespace between tokens is dropped.
function xmlLines(text: string): string[] {
  const lines: string[] = [];
  let depth = 0;
  const token = /<!--([\s\S]*?)-->|<\?([\s\S]*?)\?>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)([^>]*?)(\/?)>|([^<]+)/g;
  for (const match of text.matchAll(token)) {
    const [, comment, declaration, closing, opening, attributes, selfClosing, body] = match;
    const indent = '  '.repeat(depth);
    if (comment !== undefined) lines.push(`${indent}<!-- ${comment.trim()} -->`);
    else if (declaration !== undefined) lines.push(`<?${declaration.trim()}?>`);
    else if (closing !== undefined) {
      depth = Math.max(0, depth - 1);
      lines.push(`${'  '.repeat(depth)}</${closing}>`);
    } else if (opening !== undefined) {
      const pairs = [...(attributes ?? '').matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)]
        .map((pair) => `${pair[1]}="${pair[3] ?? pair[4] ?? ''}"`)
        .sort();
      lines.push(`${indent}<${[opening, ...pairs].join(' ')}${selfClosing === '/' ? ' /' : ''}>`);
      if (selfClosing !== '/') depth++;
    } else if (body !== undefined && body.trim() !== '') lines.push(`${indent}${body.trim()}`);
  }
  return lines;
}

// sortedJson
// A parsed JSON value with every object's keys in name order.
function sortedJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedJson);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortedJson((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

/**
 * @brief A project file's text in its normalised form, as lines: XML by its
 *        structure, JSON parsed with its keys sorted, anything else as text.
 *
 * @param path The file's project path, whose extension chooses the form.
 */
export function normalise(path: string, text: string): string[] {
  if (path.endsWith('.xml')) return xmlLines(text);
  if (path.endsWith('.json')) {
    try {
      return JSON.stringify(sortedJson(JSON.parse(text)), null, 2).split('\n');
    } catch {
      return ['(not valid JSON)', ...text.replace(/\r\n/g, '\n').split('\n')];
    }
  }
  return text.replace(/\r\n/g, '\n').split('\n');
}

/**
 * @brief The first difference between two projects, normalised: a file one
 *        has and the other has not, or a file's first differing line.
 *
 * @param expected The committed fixture's files, by project path.
 * @param actual   The built project's files, by project path.
 * @return A sentence naming the file and the difference; undefined if they agree.
 */
export function firstDifference(expected: ReadonlyMap<string, string>, actual: ReadonlyMap<string, string>): string | undefined {
  // --- Step 1: The same files ---
  for (const path of [...expected.keys()].sort()) {
    if (!actual.has(path)) return `${path}: in the fixture, but the UI did not write it`;
  }
  for (const path of [...actual.keys()].sort()) {
    if (!expected.has(path)) return `${path}: written by the UI, but not in the fixture`;
  }

  // --- Step 2: Each file's normalised lines, the first that differs ---
  for (const path of [...expected.keys()].sort()) {
    const want = normalise(path, expected.get(path) ?? '');
    const got = normalise(path, actual.get(path) ?? '');
    for (let i = 0; i < Math.max(want.length, got.length); i++) {
      if (want[i] !== got[i]) {
        return `${path}, normalised line ${i + 1}:\n  fixture: ${want[i] ?? '(end of file)'}\n  built:   ${got[i] ?? '(end of file)'}`;
      }
    }
  }
  return undefined;
}

/**
 * @brief How two frames differ: their sizes, or how many pixels and the first.
 *
 * @return A sentence; undefined if they are identical.
 */
export function frameDifference(expected: Frame, actual: Frame): string | undefined {
  if (expected.width !== actual.width || expected.height !== actual.height) {
    return `the frame is ${actual.width}×${actual.height}, the committed one ${expected.width}×${expected.height}`;
  }
  let count = 0;
  let first = -1;
  for (let i = 0; i < expected.bits.length; i++) {
    if (expected.bits[i] !== actual.bits[i]) {
      count++;
      if (first < 0) first = i;
    }
  }
  if (count === 0) return undefined;
  const x = first % expected.width;
  const y = Math.floor(first / expected.width);
  return `${count} pixel(s) differ from the committed frame; the first at (${x}, ${y}), ${actual.bits[first] === 1 ? 'lit' : 'unlit'} where the committed frame has it ${expected.bits[first] === 1 ? 'lit' : 'unlit'}`;
}

// cliJson
// Runs the built CLI with --json; its exit status and parsed output.
function cliJson(args: readonly string[]): { readonly status: number; readonly json: { readonly errors?: number; readonly warnings?: number; readonly diagnostics?: unknown[] } } {
  const run = spawnSync(process.execPath, [CLI, '--json', ...args], { encoding: 'utf8' });
  let json = {};
  try {
    json = JSON.parse(run.stdout) as object;
  } catch {
    json = { diagnostics: [run.stdout, run.stderr] };
  }
  return { status: run.status ?? -1, json };
}

/** A scenario's final frames, by the file each is committed as: `final.pbm`, or `final-<screen>.pbm` per screen. */
type FinalFrames = ReadonlyMap<string, Frame>;

/** Options for {@link endState}. */
export interface EndOptions {
  /**
   * The screens whose final frame is pinned, each opened from the Explorer
   * and committed as `final-<screen>.pbm`. By default the one frame the
   * canvas shows, as `final.pbm`.
   */
  readonly screens?: readonly string[];
}

// update
// Rewrites the scenario's fixture, frames and generated output from this run.
//   name    — the scenario
//   project — the built project
//   frames  — the final frames, by file name
function update(name: string, project: ReadonlyMap<string, string>, frames: FinalFrames): void {
  const dir = scenarioDir(name);
  rmSync(join(dir, 'project'), { recursive: true, force: true });
  for (const [path, text] of project) {
    const target = join(dir, 'project', ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  for (const [file, frame] of frames) writeFileSync(join(dir, file), toPbm(frame));
  execFileSync(process.execPath, [join('test', 'generator', 'refresh-goldens.mjs'), '--scenario', name], { cwd: join(REPO, 'cli'), stdio: 'inherit' });
  console.log(`${UPDATE_FLAG}=1: rewrote test/scenarios/${name}/ (project/, ${[...frames.keys()].join(', ')}, generated/, generated_editor/). Review the diff.`);
}

// downloadProject
// The project as an online visitor takes it away: the demo bar's zip, unpacked
// with the system's unzip. Returns the archive's one top folder.
async function downloadProject(page: Page): Promise<string> {
  const dir = test.info().outputPath('online');
  mkdirSync(dir, { recursive: true });
  const started = page.waitForEvent('download');
  await page.getByRole('region', { name: 'Demo' }).getByRole('button', { name: 'Download' }).click();
  await page.getByRole('menu', { name: 'Download' }).getByRole('menuitem', { name: 'Project and C++ (.zip)', exact: true }).click();
  const download = await started;
  const file = join(dir, download.suggestedFilename());
  await download.saveAs(file);
  const out = join(dir, 'unpacked');
  execFileSync('unzip', ['-q', file, '-d', out]);
  const tops = readdirSync(out);
  expect(tops, 'the zip has one top folder').toHaveLength(1);
  return join(out, tops[0] ?? '');
}

// renamed
// The online project under the scenario's name: the empty project a visitor
// starts from is called `my_project`, where `init <name>` takes the folder's.
//   files — the project's files, by path
//   name  — the scenario
function renamed(files: ReadonlyMap<string, string>, name: string): Map<string, string> {
  return new Map([...files].map(([path, text]) => [path, path === 'u8g2gl.xml' ? text.replace('name="my_project"', `name="${name}"`) : text]));
}

/**
 * @brief Every end-state check of a finished scenario, in order: nothing is
 *        unsaved; the project matches its fixture; the canvas's final frame,
 *        frozen at t = 0, matches `final.pbm`; `validate` reports 0 errors and
 *        0 warnings; `generate` exits 0. Under {@link UPDATE_FLAG} the fixture
 *        and frame are rewritten instead of compared, and the CLI checks still run.
 *        Online the project is the one downloaded, and the goldens are never rewritten.
 *
 * @param scenario The finished scenario.
 * @param name     Its directory under `test/scenarios/`.
 */
export async function endState(scenario: Scenario, name: string, options: EndOptions = {}): Promise<void> {
  const { page } = scenario;
  expect(ONLINE && process.env[UPDATE_FLAG] === '1', 'goldens are written from the served designer').toBe(false);
  const dir = scenarioDir(name);

  // --- Step 1: What the author made, all of it saved, and each final frame ---
  expect(await unsavedFiles(page), 'every file saved').toEqual([]);
  const project = scenario.session?.project ?? (await downloadProject(page));
  const authored = projectFiles(project, NOT_AUTHORED);
  const built = ONLINE ? renamed(authored, name) : authored;
  await freezeCanvas(page);
  const frames = new Map<string, Frame>();
  if (options.screens === undefined) {
    frames.set('final.pbm', await readFrame(page));
  } else {
    for (const screen of options.screens) {
      // The canvas draws a screen just after the toolbar names it, so a read
      // straight after opening one could take the previous screen's frame:
      // wait, in one poll, for a frame that is not stale and is not the one
      // shown before (every screen draws its own title, so none repeats).
      const shown = await page.locator('.canvas-toolbar .screen-name').textContent();
      const before = shown === screen ? undefined : toPbm(await readFrame(page));
      await openScreen(page, screen);
      await expect
        .poll(
          async () => {
            const stale = await frameIsStale(page);
            const frame = toPbm(await readFrame(page));
            return { stale, changed: before === undefined || frame !== before };
          },
          { timeout: BUILD_TIMEOUT, message: `the canvas shows ${screen}'s frame, not stale` },
        )
        .toEqual({ stale: false, changed: true });
      frames.set(`final-${screen}.pbm`, await readFrame(page));
    }
  }
  expect(scenario.pageErrors, 'the page threw nothing').toEqual([]);

  // --- Step 2: The fixture and the final frames, compared or rewritten ---
  if (process.env[UPDATE_FLAG] === '1') {
    update(name, built, frames);
  } else {
    expect(existsSync(join(dir, 'project')), `test/scenarios/${name}/project/ is committed (make it with ${UPDATE_FLAG}=1)`).toBe(true);
    const difference = firstDifference(projectFiles(join(dir, 'project')), built);
    expect(difference, `the built project matches test/scenarios/${name}/project/`).toBeUndefined();
    for (const [file, frame] of frames) {
      const committed = fromPbm(readFileSync(join(dir, file), 'utf8'));
      expect(frameDifference(committed, frame), `the final frame matches test/scenarios/${name}/${file}`).toBeUndefined();
    }
  }

  // --- Step 3: The CLI's verdict on a copy, so generate writes nothing into the session ---
  const validated = cliJson(['validate', project]);
  expect(validated.json.diagnostics ?? [], 'validate: no diagnostics').toEqual([]);
  expect([validated.status, validated.json.errors, validated.json.warnings], 'validate: exit 0, 0 errors, 0 warnings').toEqual([0, 0, 0]);
  mkdirSync(join(REPO, 'tmp', 'e2e'), { recursive: true });
  const copy = mkdtempSync(join(REPO, 'tmp', 'e2e', `scenario-${name}-generate-`));
  try {
    cpSync(project, copy, { recursive: true, filter: (source) => !source.endsWith('.u8g2gl-design.lock') });
    const generated = cliJson(['generate', copy]);
    expect(generated.json.diagnostics ?? [], 'generate: no diagnostics').toEqual([]);
    expect(generated.status, 'generate exits 0').toBe(0);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}
