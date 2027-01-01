/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/demo-generate.test.ts
 * Purpose: The demo's generator (H-1 H4), in Node: for each bundled sample,
 *          and for a project with `<bdf>` fonts and an `<xbm>` image (so
 *          bdfconv's Wasm runs), `generateProject` on the files in memory
 *          gives exactly the `generated/` that the built CLI's
 *          `u8g2gl generate` writes for a copy of them, byte for byte. The
 *          browser does the same in `e2e/static/demo-download.static.ts`; this
 *          one runs with the unit suite, so a drift is caught without a build.
 * Description: The CLI is `cli/dist/node/cli.js` (`npm run build` in `cli/`),
 *              run on a copy under the test's output folder. The version
 *              stamped is the CLI's `package.json` version, as in the page.
 *              A refused project is refused with the CLI's errors.
 */

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { generatedPaths, generateProject } from '../../src/static/demo-generate';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');
const VERSION = (JSON.parse(readFileSync(join(REPO, 'cli', 'package.json'), 'utf8')) as { version: string }).version;

/** The bundled samples' projects, and the asset fixture. */
const PROJECTS: ReadonlyArray<readonly [string, string]> = [
  ['smoke', join(REPO, 'test', 'scenarios', 'smoke', 'project')],
  ['settings', join(REPO, 'test', 'scenarios', 'settings', 'project')],
  ['departures', join(REPO, 'test', 'scenarios', 'departures', 'project')],
  ['alarm', join(REPO, 'test', 'samples', 'alarm', 'project')],
  ['sliders', join(REPO, 'test', 'samples', 'sliders', 'project')],
  ['menu', join(REPO, 'test', 'samples', 'menu', 'project')],
  ['gauges', join(REPO, 'test', 'samples', 'gauges', 'project')],
  ['charts', join(REPO, 'test', 'samples', 'charts', 'project')],
  ['icons', join(REPO, 'test', 'samples', 'icons', 'project')],
  ['bdf-and-xbm', join(REPO, 'cli', 'test', 'integration', 'fixtures', 'valid-project')],
];

// filesOf
// Every file under a folder, by `/` path relative to it.
//   root — the folder
function filesOf(root: string): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.set(relative(root, path).split(sep).join('/'), new Uint8Array(readFileSync(path)));
    }
  };
  walk(root);
  return files;
}

test.beforeAll(() => {
  expect(existsSync(CLI), "the built CLI (run 'npm run build' in cli/)").toBe(true);
});

for (const [id, source] of PROJECTS) {
  test(`${id}: generated in memory equals u8g2gl generate, byte for byte`, async () => {
    // --- The CLI, on a copy ---
    const copy = test.info().outputPath(id);
    mkdirSync(copy, { recursive: true });
    cpSync(source, copy, { recursive: true });
    execFileSync(process.execPath, [CLI, 'generate', copy], { stdio: 'pipe' });
    const cli = filesOf(join(copy, 'generated'));

    // --- The demo's generator, on the original files ---
    const outcome = await generateProject(filesOf(source), VERSION);
    expect(outcome.ok, JSON.stringify(outcome)).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.outputDir).toBe('generated');
    const encoder = new TextEncoder();
    const mine = new Map(outcome.files.map((file) => [file.path, encoder.encode(file.content)]));
    expect([...mine.keys()].sort()).toEqual([...cli.keys()].sort());
    for (const [path, bytes] of cli) {
      expect(Buffer.from(mine.get(path) ?? []).equals(Buffer.from(bytes)), `${id}: generated/${path}`).toBe(true);
    }
  });
}

test('a project the CLI refuses is refused, with its errors', async () => {
  const files = filesOf(join(REPO, 'test', 'scenarios', 'smoke', 'project'));
  files.set('screens/screen_main.xml', new TextEncoder().encode('<screen name="main"><label text="no name"/></screen>\n'));
  const outcome = await generateProject(files, VERSION);
  expect(outcome.ok).toBe(false);
  if (!outcome.ok) expect(outcome.errors).toBeGreaterThan(0);
});

test('a project with no u8g2gl.xml is refused in a sentence, and no version refuses outright', async () => {
  const outcome = await generateProject(new Map(), VERSION);
  expect(outcome.ok).toBe(false);
  if (!outcome.ok) expect(outcome.diagnostics[0]?.message).toBe("The project has no 'u8g2gl.xml'.");
  await expect(generateProject(new Map(), '')).rejects.toThrow(/no generator version/);
});

test('generated code is written to the output directory and the editor target beside it', () => {
  const project = (dir: string): Map<string, Uint8Array> =>
    new Map([['u8g2gl.xml', new TextEncoder().encode(`<u8g2gl schema="1.0" name="p" version="1.0.0">${dir}</u8g2gl>`)]]);
  expect(generatedPaths(project(''))).toEqual(['generated', 'generated_editor']);
});
