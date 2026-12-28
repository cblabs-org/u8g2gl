/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/new-project.test.ts
 * Purpose: A new project in a folder (H-1 B4), where no browser is needed:
 *          the files are the ones the built CLI's `u8g2gl init` writes, byte
 *          for byte, a refusal changes nothing, a failure takes back what was
 *          made, and a release's build pins the runtime it was released with.
 * Description: On the CLI tests' disk in memory. That disk fails and races on
 *              demand, which a real folder does not; new-folder.static.ts is
 *              the same on a browser's own handles.
 *
 * Exports: none; Playwright runner tests.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { MemoryDisk } from '../../../cli/test/project-fs/memory-directory.js';
import { runtimeTagOfBuild } from '../../scripts/runtime-tag';
import { createProject, starterOf, type NewProjectLayout } from '../../src/static/new-project';
import { asksForFolder, asksForNewFolder, newFolderUrl, openFolderUrl } from '../../src/static/static-start';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = join(REPO, 'cli', 'dist', 'node', 'cli.js');

const contents = (disk: MemoryDisk): Record<string, string | undefined> => Object.fromEntries(disk.paths().map((path) => [path, disk.text(path)]));

// byInit
// What the built CLI writes in a folder of a name.
function byInit(folder: string, layout: NewProjectLayout): Record<string, string> {
  const root = test.info().outputPath(layout, folder);
  mkdirSync(dirname(root), { recursive: true });
  execFileSync(process.execPath, [CLI, 'init', folder, `--${layout}`], { cwd: dirname(root), stdio: 'pipe' });
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  return files;
}

for (const layout of ['arduino', 'platformio'] as const) {
  for (const folder of ['sketch', 'My-Board.v2', '2nd']) {
    test(`--${layout} in “${folder}”: init's files, byte for byte, and the project opened`, async () => {
      const disk = new MemoryDisk();
      const outcome = await createProject(disk.root(folder), layout);
      if (!outcome.ok) throw new Error(outcome.message);
      expect(contents(disk)).toEqual(byInit(folder, layout));
      expect(disk.paths()).toContain(starterOf(layout, folder));
    });
  }
}

test('a name the Arduino IDE refuses is refused for a sketch, and only for one', async () => {
  for (const name of ['my board', '-x', '.x', 'é', 'a'.repeat(64)]) {
    const disk = new MemoryDisk();
    const refused = await createProject(disk.root(name), 'arduino');
    expect(refused).toMatchObject({ ok: false, message: expect.stringContaining(`“${name}”`) });
    expect([...disk.paths(), ...disk.folders()]).toEqual([]);
    expect((await createProject(disk.root(name), 'platformio')).ok).toBe(true);
  }
});

test('a project already there, at the root or in src/u8g2gl, is offered rather than touched', async () => {
  for (const path of ['u8g2gl.xml', 'src/u8g2gl/u8g2gl.xml']) {
    const disk = new MemoryDisk({ [path]: '<u8g2gl/>' });
    expect(await createProject(disk.root(), 'arduino')).toMatchObject({ ok: false, existing: true });
    expect(contents(disk)).toEqual({ [path]: '<u8g2gl/>' });
  }
});

test('any file in the way refuses it all, by name', async () => {
  const theirs = { 'platformio.ini': '[env]', 'src/main.cpp': 'int main;' };
  const disk = new MemoryDisk(theirs);
  const refused = await createProject(disk.root(), 'platformio');
  expect(refused).toMatchObject({ ok: false, message: expect.stringMatching(/platformio\.ini.*Nothing was changed\. Move them/) });
  if (!refused.ok) expect(refused.message).toContain('src/main.cpp');
  expect(contents(disk)).toEqual(theirs);
});

test('a failure part-way leaves the folder as it was, and says so', async () => {
  const disk = new MemoryDisk({ 'notes.txt': 'mine' });
  disk.fail('close', 'sketch.ino', 'QuotaExceededError');
  const failed = await createProject(disk.root(), 'arduino');
  expect(failed).toMatchObject({ ok: false, message: expect.stringMatching(/^The project was not created\..*The folder is as it was\.$/) });
  expect(contents(disk)).toEqual({ 'notes.txt': 'mine' });
  expect(disk.folders()).toEqual([]);
});

test('the page has an address of its own, which the folder page’s replaces', () => {
  const url = newFolderUrl('https://design.example/?sample=smoke&utm_source=x');
  expect(url).toBe('https://design.example/?utm_source=x&open=new-folder');
  expect([asksForNewFolder(url), asksForFolder(url)]).toEqual([true, false]);
  expect([asksForNewFolder(openFolderUrl(url)), asksForFolder(openFolderUrl(url))]).toEqual([false, true]);
});

test('runtimeTagOfBuild(): a release’s runtime tag; none for any other build, and a warning when a release has none', async () => {
  // release-version.mjs has its own tests; this is what is made of its answers.
  const answers = async (name: string, script: string): Promise<{ tag: string | undefined; warnings: string[] }> => {
    const repo = test.info().outputPath(name);
    mkdirSync(join(repo, 'scripts'), { recursive: true });
    writeFileSync(join(repo, 'scripts', 'release-version.mjs'), script);
    const warnings: string[] = [];
    return { tag: await runtimeTagOfBuild(repo, (message) => warnings.push(message)), warnings };
  };
  const beside = (answer: string): string => `export const releaseTagsAtHead = () => ['cli-v1.0.0-beta.1', 'cli-v1.0.0'];\nexport const runtimeTagBeside = (tag) => (${answer});\n`;
  expect(await answers('release', beside("{ tag: tag === 'cli-v1.0.0' ? 'runtime-v2.0.0' : 'wrong', refusals: [] }"))).toEqual({ tag: 'runtime-v2.0.0', warnings: [] });
  expect(await answers('untagged', beside('{}').replace(/\[.*?\]/, '[]'))).toEqual({ tag: undefined, warnings: [] });
  expect(await answers('no-git', beside('{}').replace("['cli-v1.0.0-beta.1', 'cli-v1.0.0']", "{ throw new Error('no git'); }"))).toEqual({ tag: undefined, warnings: [] });
  const refused = await answers('unmatched', beside("{ tag: null, refusals: ['tag the runtime first'] }"));
  expect(refused.tag).toBeUndefined();
  expect(refused.warnings.join()).toMatch(/cli-v1\.0\.0: tag the runtime first/);
});
