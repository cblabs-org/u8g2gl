/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/image-size-undo.test.ts
 * Purpose: When a size change's record is kept and when it is forgotten, and
 *          what a failed write says: what a browser cannot see or cannot time.
 *          Following an undo through documents and files is
 *          `e2e/image-import.spec.ts`.
 * Description: The documents over the in-memory file system, with a stand-in
 *              for Monaco's model that keeps an undo and a redo stack and gives
 *              an undo position again when it is returned to, as Monaco does.
 *
 * Exports: none; Playwright runner tests.
 */

import { contentVersion } from '@u8g2gl/core/project-fs/content-version.js';
import { InMemoryProjectFileSystem } from '@u8g2gl/core/project-fs/in-memory-project-file-system.js';
import { expect, test } from '@playwright/test';
import { ProjectDocuments } from '../../src/documents/project-documents';
import { SizeUndo, type KeptText } from '../../src/image-import/size-undo';
import { monacoReady, type Monaco } from '../../src/monaco/monaco';

const ONE = 'screens/screen_one.xml';
const TWO = 'screens/screen_two.xml';
const IMAGE = 'images/logo.xbm';

interface State {
  readonly text: string;
  readonly at: number;
}
type Listener = (event: { changes: never[]; isUndoing: boolean; isRedoing: boolean }) => void;

// fakeModel
// A model's text, undo positions and both stacks. `type` is one undo step.
function fakeModel(initial: string) {
  let now: State = { text: initial, at: 1 };
  let made = 1;
  const undos: State[] = [];
  const redos: State[] = [];
  const listeners: Listener[] = [];
  const tell = (isUndoing: boolean, isRedoing: boolean): void => {
    for (const listener of listeners) listener({ changes: [], isUndoing, isRedoing });
  };
  const step = (from: State[], to: State[], undoing: boolean): void => {
    const next = from.pop();
    if (next === undefined) return;
    to.push(now);
    now = next;
    tell(undoing, !undoing);
  };
  return {
    getValue: () => now.text,
    getAlternativeVersionId: () => now.at,
    onDidChangeContent: (listener: Listener) => listeners.push(listener),
    type: (text: string): void => {
      undos.push(now);
      redos.length = 0;
      now = { text, at: ++made };
      tell(false, false);
    },
    undo: () => step(undos, redos, true),
    redo: () => step(redos, undos, false),
    canRedo: () => redos.length > 0,
    dispose: () => undefined,
  };
}

test.beforeAll(() => {
  monacoReady.set({ editor: { createModel: (text: string) => fakeModel(text), getEditors: () => [] }, Uri: { from: (parts: unknown) => parts } } as unknown as Monaco);
});
test.afterAll(() => monacoReady.set(undefined));

const kept = (text: string): KeptText => ({ text, bom: false, version: contentVersion(new TextEncoder().encode(text)) });

// changed
// Two open screens, each stepped once by a recorded change of one image file.
async function changed() {
  const fs = new InMemoryProjectFileSystem({ [ONE]: '<screen name="one"/>', [TWO]: '<screen name="two"/>', [IMAGE]: 'new' });
  const documents = new ProjectDocuments(fs);
  await documents.load();
  const told: string[] = [];
  const sizeUndo = new SizeUndo({ documents, tell: (...lines) => told.push(lines.join(' ')) });
  const models = [ONE, TWO].map((file) => documents.open(file) as unknown as ReturnType<typeof fakeModel>);
  const steps = [ONE, TWO].map((file, i) => {
    const before = models[i]!.getAlternativeVersionId();
    models[i]!.type(`<screen name="${file}" resized="true"/>`);
    return { file, before, after: models[i]!.getAlternativeVersionId() };
  });
  sizeUndo.add({ files: [{ path: IMAGE, old: kept('old'), new: kept('new') }], steps, plan: () => ({ ok: true, files: [] }) });
  const onDisk = async (): Promise<string> => {
    await sizeUndo.whenIdle();
    const read = await fs.read(IMAGE);
    return read.ok ? read.text : read.message;
  };
  return { fs, documents, sizeUndo, one: models[0]!, two: models[1]!, told, onDisk };
}

test('an undo in one document undoes the others and writes the file; redo and a quick run end the same way', async () => {
  const { sizeUndo, one, two, onDisk } = await changed();
  one.undo();
  expect(await onDisk()).toBe('old');
  expect(two.canRedo()).toBe(true);
  two.redo();
  expect(await onDisk()).toBe('new');
  expect(one.canRedo()).toBe(false);
  for (let i = 0; i < 3; i += 1) {
    one.undo();
    one.redo();
  }
  two.undo();
  expect(await onDisk()).toBe('old');
  expect(one.canRedo()).toBe(true);
  expect(sizeUndo.count).toBe(1);
});

test('the record is kept while any document can still redo, and forgotten once none can', async () => {
  const { sizeUndo, one, two, onDisk } = await changed();
  one.undo();
  await onDisk();
  one.type('<screen name="one" typed="true"/>');
  expect(sizeUndo.count).toBe(1);
  two.type('<screen name="two" typed="true"/>');
  expect(sizeUndo.count).toBe(0);
  one.undo();
  expect(await onDisk()).toBe('old');
});

test('a file that cannot be written says so', async () => {
  const { fs, one, told, onDisk } = await changed();
  fs.write = async (path) => ({ ok: false, path, code: 'unavailable', message: 'the disk is full' });
  one.undo();
  await onDisk();
  expect(told).toEqual([expect.stringContaining(`${IMAGE} could not be written: the disk is full`)]);
});
