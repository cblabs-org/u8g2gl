/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/project-documents.test.ts
 * Purpose: Saving never loses an edit or replaces a file unseen, in the cases
 *          the end-to-end suites cannot time: two saves of one file at once,
 *          a file deleted under an unsaved buffer, and the check Generate
 *          makes before it saves. And a read-only project opens nothing for
 *          editing.
 * Description: On the in-memory file system, with the few parts of Monaco's
 *              model the documents use standing in for it.
 *
 * Exports: none; Playwright runner tests.
 */

import { InMemoryProjectFileSystem } from '@u8g2gl/core/project-fs/in-memory-project-file-system.js';
import { expect, test } from '@playwright/test';
import { ProjectDocuments } from '../../src/documents/project-documents';
import { monacoReady, type Monaco } from '../../src/monaco/monaco';

const PATH = 'screens/screen_main.xml';
const xml = (y: number): string => `<screen><u8g2gl_label name="label_1" x="0" y="${y}" text="a"/></screen>\n`;

// fakeModel
// The parts of a Monaco text model the documents use: a value, an undo
// position that moves with each edit, and a content event.
function fakeModel(initial: string): { getValue(): string; type(text: string): void } {
  let value = initial;
  let at = 1;
  const listeners: Array<(event: { changes: never[] }) => void> = [];
  const type = (text: string): void => {
    value = text;
    at += 1;
    for (const listener of listeners) listener({ changes: [] });
  };
  const model = {
    getValue: () => value,
    getAlternativeVersionId: () => at,
    onDidChangeContent: (listener: (event: { changes: never[] }) => void) => listeners.push(listener),
    getFullModelRange: () => ({}),
    pushEditOperations: (_: unknown, edits: Array<{ text: string }>) => type(edits[0]?.text ?? ''),
    dispose: () => undefined,
    type,
  };
  return model;
}

test.beforeAll(() => {
  monacoReady.set({
    editor: { createModel: (text: string) => fakeModel(text), getEditors: () => [] },
    Uri: { from: (parts: unknown) => parts },
  } as unknown as Monaco);
});
test.afterAll(() => monacoReady.set(undefined));

// opened
// Loaded documents with the screen open, and what they logged.
async function opened(): Promise<{ fs: InMemoryProjectFileSystem; documents: ProjectDocuments; type(text: string): void; log: string[] }> {
  const fs = new InMemoryProjectFileSystem({ 'u8g2gl.xml': '<u8g2gl/>', [PATH]: xml(0) });
  const log: string[] = [];
  const documents = new ProjectDocuments(fs, (line) => log.push(line));
  await documents.load();
  const model = documents.open(PATH) as unknown as { type(text: string): void };
  return { fs, documents, type: (text) => model.type(text), log };
}

// onDisk
// The screen's text in the file system.
async function onDisk(fs: InMemoryProjectFileSystem): Promise<string | undefined> {
  const read = await fs.read(PATH);
  return read.ok ? read.text : undefined;
}

test('two saves at once both land: the second is not a conflict with the first', async () => {
  const { fs, documents, type } = await opened();
  // Each write is held a while before it lands: the second save is asked for
  // while the first is on its way, and must not name the version it replaces.
  const write = fs.write.bind(fs);
  let started = 0;
  fs.write = async (...args) => {
    started += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return write(...args);
  };
  type(xml(1));
  const first = documents.save(PATH);
  await expect.poll(() => started, { intervals: [1] }).toBe(1);
  type(xml(2));
  expect(await Promise.all([first, documents.save(PATH)])).toEqual(['saved', 'saved']);
  expect(await onDisk(fs)).toBe(xml(2));
  expect(documents.conflicts.get().size).toBe(0);
  expect(documents.dirty.get().size).toBe(0);
});

test('a file deleted under an unsaved buffer keeps the buffer, says so, and a save writes it again', async () => {
  const { fs, documents, type, log } = await opened();
  type(xml(1));
  fs.simulateExternalRemove(PATH);
  await expect.poll(() => log.join('\n')).toContain('was deleted on disk. Your unsaved edits are still here');
  expect(documents.dirty.get().has(PATH)).toBe(true);
  expect(await documents.unsavedConflicts()).toEqual([PATH]);
  expect(await documents.save(PATH)).toBe('saved');
  expect(await onDisk(fs)).toBe(xml(1));
});

test('but a file that came back meanwhile is a conflict, and is not replaced', async () => {
  const { fs, documents, type } = await opened();
  type(xml(1));
  fs.simulateExternalRemove(PATH);
  await expect.poll(() => documents.textOf(PATH) === xml(1) && !documents.texts().has(PATH)).toBe(true);
  // Written, with the documents not yet told: the save must find out for itself.
  const saving = documents.save(PATH);
  fs.simulateExternalWrite(PATH, xml(9));
  expect(await saving).toBe('conflict');
  expect(await onDisk(fs)).toBe(xml(9));
});

test('unsavedConflicts() finds a change no event told of, and names nothing that can be saved', async () => {
  const { fs, documents, type } = await opened();
  type(xml(1));
  expect(await documents.unsavedConflicts()).toEqual([]);
  // The change is there before its event is handled.
  fs.simulateExternalWrite(PATH, xml(9));
  expect(await documents.unsavedConflicts()).toEqual([PATH]);
  expect(documents.conflicts.get().get(PATH)?.text).toBe(xml(9));
  expect(await onDisk(fs)).toBe(xml(9));
});

test('a read-only project opens nothing for editing, creates nothing, and says why', async () => {
  const { fs, documents, log } = await opened();
  documents.close(PATH);
  documents.readOnly.set('a newer schema');
  expect(documents.open(PATH)).toBeUndefined();
  expect(documents.textOf(PATH)).toBe(xml(0));
  expect(await documents.create('screens/screen_b.xml', xml(0))).toBe('failed');
  expect(log.at(-1)).toContain('a newer schema');
  expect(await fs.list()).toMatchObject({ files: [PATH, 'u8g2gl.xml'] });
});
