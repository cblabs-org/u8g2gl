/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/adjust.ts
 * Purpose: *Adjust image…*: opens the window on an image's kept picture and
 *          settings, and on Save replaces the image and its settings.
 * Description: Every write names the version read when the window opened, so a
 *              file changed meanwhile is never lost. An image changed by hand
 *              since it was made is replaced only once the author says so. A
 *              changed size also changes every element that must match it
 *              (`size-change.ts`): refused before any write if one cannot,
 *              listed and confirmed before the image is written, and then one
 *              undo step in each document, which `size-undo.ts` records so
 *              that undoing it in one puts everything back.
 *
 * Exports:
 * - adjustImage():  Adjust a declared image
 */

import { writeXbm } from '@u8g2gl/core/images/index.js';
import type { TextFile } from '@u8g2gl/core/project-fs/project-file-system.js';
import { CanvasEditor } from '../editing/canvas-editor';
import { GLOBALS_PATH, globalsText, listOfKind } from '../forms/globals-file';
import type { Workspace } from '../workspace';
import { loadMonaco } from '../monaco/monaco';
import { readAdjustable, type Adjustable } from './image-files';
import type { ImportResult } from './image-import';
import { fingerprint, writeSettings } from './import-settings';
import { displayOf, orTell } from './ways-in';
import { planSizeChange, type SizeChange } from './size-change';
import { SizeUndo, type Stepped } from './size-undo';

// Each session's recorded size changes. Another project is another page, and so
// another workspace: nothing is carried to it.
const undone = new WeakMap<Workspace, SizeUndo>();

// undoOf
// The session's record, made on its first size change.
function undoOf(workspace: Workspace): SizeUndo {
  let record = undone.get(workspace);
  if (record === undefined) {
    record = new SizeUndo({
      documents: workspace.documents,
      tell: (title, ...lines) => {
        workspace.log(`images: ${lines.join(' ')}`);
        workspace.imageImport.tell(title, ...lines);
      },
    });
    undone.set(workspace, record);
  }
  return record;
}

// declarations
// globals.xml's <xbm> elements now: name and file.
function declarations(workspace: Workspace): { name: string; src: string }[] {
  const list = listOfKind(globalsText(workspace.documents.textOf(GLOBALS_PATH)), 'image-xbm');
  return (list?.items ?? [])
    .filter((item) => item.element.id === 'image-xbm')
    .map((item) => {
      const value = (attribute: string): string => item.fields.find((field) => field.attribute.name === attribute)?.value ?? '';
      return { name: value('name'), src: value('src') };
    });
}

/**
 * @brief Opens the window on a declared image that has settings; says why when
 *        it cannot.
 *
 * @param name The image's declared name.
 */
export async function adjustImage(workspace: Workspace, name: string): Promise<void> {
  const { documents, imageImport } = workspace;
  const refuse = (reason: string): void => {
    workspace.log(`images: '${name}' cannot be adjusted: ${reason}`);
    imageImport.tell('This image cannot be adjusted', reason);
  };
  const src = declarations(workspace).find((decl) => decl.name === name)?.src;
  const readOnly = documents.readOnly.get();
  if (src === undefined || readOnly !== undefined) return refuse(readOnly ?? `${GLOBALS_PATH} declares no <xbm> of that name.`);
  const found = await readAdjustable(documents.fileSystem, src);
  if ('reason' in found) return refuse(found.reason);
  imageImport.open({
    source: { kind: 'adjust', name, original: found.original, settings: found.settings },
    display: displayOf(workspace),
    takenNames: [],
    onResult: (result) => orTell(workspace, save(workspace, src, found, result)),
  });
}

// plan
// The elements' new sizes, from the documents as they are.
function plan(workspace: Workspace, src: string, width: number, height: number, leave?: (reason: string) => void): SizeChange {
  const manifests = workspace.loop.lastRun.get()?.result.model.manifests;
  if (manifests === undefined) return { ok: false, reason: 'The project has not been read yet.' };
  const names = declarations(workspace)
    .filter((decl) => decl.src === src)
    .map((decl) => decl.name);
  return planSizeChange({ texts: workspace.documents.texts(), manifests, names, width, height, ...(leave === undefined ? {} : { leave }) });
}

// asRead
// The image's two files, if both are as they were read; else the first that is
// not. An `.xbm` that had gone, and still has, has no content.
async function asRead(
  workspace: Workspace,
  src: string,
  read: Adjustable,
): Promise<{ readonly changed: string } | { readonly changed?: undefined; readonly xbm: TextFile | undefined; readonly settings: TextFile }> {
  const { fileSystem } = workspace.documents;
  const xbm = await fileSystem.read(src);
  if ((xbm.ok ? xbm.version : null) !== read.xbmVersion) return { changed: src };
  const settings = await fileSystem.read(read.settingsPath);
  return settings.ok && settings.version === read.settingsVersion ? { xbm: xbm.ok ? xbm : undefined, settings } : { changed: read.settingsPath };
}

// save
// The window's result over the image it was opened on.
//   src  — the image's file
//   read — what was there when the window opened
async function save(workspace: Workspace, src: string, read: Adjustable, { image, original }: ImportResult): Promise<void> {
  const { documents, imageImport } = workspace;
  const fail = (...lines: string[]): void => {
    workspace.log(`images: ${lines.join(' ')}`);
    imageImport.tell('The image was not saved', ...lines);
  };
  if (original === undefined) return;
  // No element can be resized until Monaco is in (ways-in.ts says more).
  await loadMonaco();
  const { changed } = await asRead(workspace, src, read);
  if (changed !== undefined) return fail(`${changed} was changed while the window was open, so nothing was written. Press Adjust image… again.`);

  // --- Step 1: An image changed by hand is only replaced if the author says ---
  if (read.xbmVersion !== null && (read.image === undefined || fingerprint(read.image) !== read.settings.fingerprint)) {
    const replace = await imageImport.ask({
      title: 'Replace the changed image?',
      lines: [`${src} has been changed since it was imported, by hand or by another program. Saving replaces it, and those changes are lost.`],
      confirm: 'Replace it',
    });
    if (!replace) return;
  }

  // --- Step 2: A changed size: every element that must follow, or none ---
  const resized = read.image === undefined || read.image.width !== image.width || read.image.height !== image.height;
  if (resized) {
    const first = plan(workspace, src, image.width, image.height);
    if (!first.ok) return fail(first.reason, 'Nothing was written.');
    // Opening a document can write names, which moves offsets: open, then plan.
    for (const { file } of first.files) documents.open(file);
    const opened = plan(workspace, src, image.width, image.height);
    if (!opened.ok) return fail(opened.reason, 'Nothing was written.');
    if (opened.files.length > 0) {
      const go = await imageImport.ask({
        title: 'These elements change size too',
        lines: [`The image will be ${image.width}×${image.height}. Save these files to match the image.`],
        files: opened.files,
        confirm: 'Change them',
      });
      if (!go) return;
    }
  }

  // --- Step 3: The image and then its settings, each only if still as read ---
  const before = await asRead(workspace, src, read);
  if (before.changed !== undefined) return fail(`${before.changed} was changed while the window was open, so nothing was written.`);
  // What the edits' offsets are in: an edit made while the files are written moves them.
  const texts = documents.texts();
  const planned = resized ? plan(workspace, src, image.width, image.height) : undefined;
  if (planned?.ok === false) return fail(planned.reason, 'Nothing was written.');
  const stem = src.slice(src.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');
  const xbmText = writeXbm(stem, image);
  const wrote = await documents.fileSystem.write(src, xbmText, { expectedVersion: read.xbmVersion });
  if (!wrote.ok) return fail(`${src} could not be written: ${wrote.message}`, 'Nothing was changed.');
  const settingsText = writeSettings(original.settings);
  const kept = await documents.fileSystem.write(read.settingsPath, settingsText, { expectedVersion: read.settingsVersion });
  if (!kept.ok) fail(`${read.settingsPath} could not be written: ${kept.message}`, `The image, ${src}, was saved.`);

  // --- Step 4: One undo step in each document ---
  const editor = new CanvasEditor((path) => documents.open(path));
  const steps: Stepped[] = [];
  for (const part of planned?.files ?? []) {
    const model = documents.open(part.file);
    const at = model?.getAlternativeVersionId();
    const applied = editor.apply(part.file, (text) => (text === texts.get(part.file) ? part.edits : []));
    if (applied && model !== undefined && at !== undefined) steps.push({ file: part.file, before: at, after: model.getAlternativeVersionId() });
    else {
      fail(
        `${part.file} was changed while the image was being saved, so these elements kept their old size: ${part.elements.join(', ')}.`,
        `The image, ${src}, was saved at ${image.width}×${image.height}. Set their width and height to match.`,
      );
    }
  }

  // --- Step 5: Kept, so that undoing any of those steps puts everything back ---
  // An `.xbm` that had gone cannot be taken away again, so there is nothing to put back.
  if (before.xbm === undefined || steps.length === 0) return;
  const was = read.image ?? read.settings.settings;
  const settingsWas = { text: before.settings.text, bom: before.settings.bom, version: before.settings.version };
  undoOf(workspace).add({
    files: [
      { path: src, old: { text: before.xbm.text, bom: before.xbm.bom, version: before.xbm.version }, new: { text: xbmText, bom: false, version: wrote.version } },
      { path: read.settingsPath, old: settingsWas, new: kept.ok ? { text: settingsText, bom: false, version: kept.version } : settingsWas },
    ],
    steps,
    plan: (side, leave) => {
      const size = side === 'old' ? was : image;
      return plan(workspace, src, size.width, size.height, leave);
    },
  });
}
