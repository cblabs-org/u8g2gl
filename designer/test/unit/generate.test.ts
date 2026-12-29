/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/generate.test.ts
 * Purpose: Generate in the local designer (U-5 WO2), the page's half: it saves
 *          before it asks, asks for nothing when an edit cannot be saved, runs
 *          one at a time, tells the server nothing of where to write, and puts
 *          every outcome in Output, which comes to the front for a refusal alone.
 *          And the question before an edited file is replaced: asked of what the
 *          writer found, again when that has changed, and no answer but yes writes.
 * Description: The workspace is a record of what was called, in order; the
 *              server is a scripted `fetch`, put back after each test.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import type { EditedFile } from '@u8g2gl/core/generator/write-plan.js';
import type { ProjectGenerated, ProjectGenerator } from '../../src/host/designer-host';
import { ServedHost } from '../../src/host/served-host';
import { generatedBriefly, LocalGenerate } from '../../src/project/generate';
import { ReplaceGuard, namedAndCounted } from '../../src/project/replace-guard';
import type { Workspace } from '../../src/workspace';

const realFetch = globalThis.fetch;
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

const WRITTEN: ProjectGenerated = {
  ok: true,
  outputDir: 'generated',
  target: 'main',
  warnings: 0,
  changes: [
    { path: 'ui.hpp', action: 'updated' },
    { path: 'ui.cpp', action: 'unchanged' },
    { path: 'ui_new.cpp', action: 'created' },
    { path: 'ui_old.cpp', action: 'deleted' },
  ],
};

// scene
// A LocalGenerate over a workspace and a server that record every step.
//   conflicts — paths changed on disk while edited
//   saves     — what each save did
//   answer    — the server's
function scene(given: { conflicts?: string[]; saves?: Record<string, string>; answer?: (replace: readonly EditedFile[]) => Promise<ProjectGenerated> } = {}) {
  const steps: string[] = [];
  const workspace = {
    documents: { unsavedConflicts: async () => (steps.push('look'), given.conflicts ?? []) },
    saveAll: async () => (steps.push('save'), new Map(Object.entries(given.saves ?? {}))),
    log: (line: string) => void steps.push(`log ${line}`),
    showOutput: () => void steps.push('show Output'),
    replaceGuard: new ReplaceGuard(),
  } as unknown as Workspace;
  const generator: ProjectGenerator = { generate: (replace) => (steps.push('ask'), (given.answer ?? (async () => WRITTEN))(replace)) };
  return { steps, guard: workspace.replaceGuard, generate: new LocalGenerate(workspace, generator) };
}

test('it saves, then asks, then says what was created, updated, unchanged and deleted', async () => {
  const { steps, generate } = scene({ saves: { 'globals.xml': 'saved', 'u8g2gl.xml': 'unchanged' } });
  await generate.run();
  expect(steps).toEqual([
    'look', 'save', 'ask',
    'log updated generated/ui.hpp', 'log created generated/ui_new.cpp', 'log deleted generated/ui_old.cpp',
    "log Generated into generated/ for target 'main': 1 created, 1 updated, 1 unchanged, 1 deleted.",
  ]);
  expect(generate.outcome.get()).toMatchObject({ ok: true, changes: WRITTEN.ok ? WRITTEN.changes : [] });
  expect(generate.busy.get()).toBe(false);
});

test('a conflict stops it before anything is saved, and an edit that cannot be saved before anything is asked', async () => {
  const conflict = scene({ conflicts: ['globals.xml'] });
  await conflict.generate.run();
  expect(conflict.steps).toEqual(['look', expect.stringMatching(/^log Nothing was written: globals\.xml changed or was deleted on disk/), 'show Output']);
  for (const outcome of ['conflict', 'failed']) {
    const { steps, generate } = scene({ saves: { 'globals.xml': outcome } });
    await generate.run();
    expect(steps).toEqual(['look', 'save', 'log Nothing was generated: globals.xml could not be saved; see Output.', 'show Output']);
  }
});

test("a refusal is in Output with the project's diagnostics, and a lost server claims nothing", async () => {
  const diagnostics = [{ code: 'X', severity: 'error', file: 'screens/screen_main.xml', line: 4, column: 9, message: 'no such element' }] as const;
  const refused = scene({ answer: async () => ({ ok: false, message: 'Generation refused.', diagnostics }) });
  await refused.generate.run();
  expect(refused.steps.slice(3)).toEqual(['log screens/screen_main.xml:4:9: error: no such element', 'log Generation refused.', 'show Output']);
  const lost = scene({ answer: () => Promise.reject(new Error('Failed to fetch')) });
  await lost.generate.run();
  expect(lost.steps.slice(3)).toEqual(['log Generate stopped: Failed to fetch', 'show Output']);
  expect(lost.generate.busy.get()).toBe(false);
  expect(lost.generate.outcome.get()?.ok).toBe(false);
});

test('in few words: what was written and deleted, or that nothing changed', () => {
  const file = (action: 'created' | 'updated' | 'unchanged' | 'deleted') => ({ path: 'ui.cpp', action });
  const words = (...actions: Parameters<typeof file>[0][]): string => generatedBriefly({ changes: actions.map(file) });
  expect(words('unchanged', 'unchanged')).toBe('Generated: nothing changed');
  expect(words('created')).toBe('Generated: 1 file written');
  expect(words('created', 'updated', 'unchanged', 'deleted')).toBe('Generated: 2 files written, 1 deleted');
  expect(words('deleted')).toBe('Generated: 1 file deleted');
});

test('a second press while one runs asks for nothing', async () => {
  let finish = (_: ProjectGenerated): void => {};
  const { steps, generate } = scene({ answer: () => new Promise((resolve) => (finish = resolve)) });
  const first = generate.run();
  expect(generate.busy.get()).toBe(true);
  expect(generate.outcome.get(), 'the last result does not stand beside a new run').toBeUndefined();
  await generate.run();
  await expect.poll(() => steps.filter((step) => step === 'ask').length).toBe(1);
  finish(WRITTEN);
  await first;
  expect(steps.filter((step) => step === 'ask')).toHaveLength(1);
});

/** The server, stopped by an edited file. */
const stoppedBy = (...edited: EditedFile[]): ProjectGenerated => ({ ok: false, message: 'edited', diagnostics: [], ask: { outputDir: 'generated', edited } });

test('an edited file is asked about by name; no writes nothing and is no failure', async () => {
  const { steps, guard, generate } = scene({ answer: async () => stoppedBy({ path: 'ui.cpp', version: '1' }) });
  const run = generate.run();
  await expect.poll(() => guard.question.get()).toMatchObject({ files: ['generated/ui.cpp'], again: false });
  expect(generate.busy.get()).toBe(true);
  guard.question.get()?.answer(false);
  await run;
  expect(guard.question.get()).toBeUndefined();
  expect(steps).toEqual(['look', 'save', 'ask', 'log Generate cancelled: your changes are kept, and nothing was generated.']);
  expect(generate.outcome.get()).toMatchObject({ ok: false, cancelled: true, changes: [] });
  expect(generate.busy.get()).toBe(false);
});

test('yes sends the file back as it was seen, and one edited meanwhile is asked about again', async () => {
  const [seen, since] = [{ path: 'ui.cpp', version: '1' }, { path: 'ui.cpp', version: '2' }];
  const sent: (readonly EditedFile[])[] = [];
  const { steps, guard, generate } = scene({
    answer: async (replace) => {
      sent.push(replace);
      return replace[0]?.version === '2' ? WRITTEN : stoppedBy(sent.length === 1 ? seen : since);
    },
  });
  const run = generate.run();
  await expect.poll(() => guard.question.get()?.again).toBe(false);
  guard.question.get()?.answer(true);
  await expect.poll(() => guard.question.get()?.again).toBe(true);
  guard.question.get()?.answer(true);
  await run;
  expect(sent).toEqual([[], [seen], [since]]);
  expect(steps.filter((step) => step === 'save')).toHaveLength(1);
  expect(generate.outcome.get()).toMatchObject({ ok: true });
});

test('a few files are named and the rest counted', () => {
  const files = ['a', 'b', 'c', 'd', 'e'];
  expect(namedAndCounted(files.slice(0, 1))).toEqual({ named: ['a'], more: '' });
  expect(namedAndCounted(files.slice(0, 4))).toMatchObject({ named: ['a', 'b', 'c', 'd'], more: '' });
  expect(namedAndCounted(files)).toEqual({ named: ['a', 'b', 'c'], more: 'and 2 more' });
});

test('the served host sends the edited files to replace, and nothing else', async () => {
  const bodies: unknown[] = [];
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    bodies.push(init?.body);
    return new Response(JSON.stringify({ id: '9', status: 'succeeded', result: WRITTEN }));
  }) as typeof fetch;
  await new ServedHost({ origin: 'http://127.0.0.1:5450', token: 'a'.repeat(64) }).generator.generate([{ path: 'ui.cpp', version: '1' }], () => undefined);
  expect(bodies).toEqual(['{"replace":[{"path":"ui.cpp","version":"1"}]}']);
});

test('the served host sends the token and no body, says once that it waits, and gives the job’s result', async () => {
  const records = [{ status: 'queued' }, { status: 'queued' }, { status: 'running' }, { status: 'succeeded', result: WRITTEN }];
  const requests: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const { Authorization } = init?.headers as Record<string, string>;
    requests.push(`${init?.method ?? 'GET'} ${new URL(String(input)).pathname} ${Authorization} ${String(init?.body)}`);
    return new Response(JSON.stringify({ id: '7', ...(init?.method === 'POST' ? { status: 'queued' } : records.shift()) }));
  }) as typeof fetch;
  const token = 'a'.repeat(64);
  let waits = 0;
  expect(await new ServedHost({ origin: 'http://127.0.0.1:5450', token }).generator.generate([], () => waits++)).toEqual(WRITTEN);
  expect(waits).toBe(1);
  expect(requests[0]).toBe(`POST /api/build/generate Bearer ${token} undefined`);
  expect(new Set(requests.slice(1))).toEqual(new Set([`GET /api/build/7 Bearer ${token} undefined`]));

  globalThis.fetch = (async () => new Response(JSON.stringify({ id: '8', status: 'failed', error: 'generate takes no parameters' }))) as typeof fetch;
  await expect(new ServedHost({ origin: 'http://127.0.0.1:5450', token }).generator.generate([], () => undefined)).rejects.toThrow('generate takes no parameters');
});
