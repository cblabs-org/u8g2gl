/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/ways-in.ts
 * Purpose: Every way of adding an image: the drop and the paste on the canvas,
 *          and *Import a picture…* in the forms. Each opens the one window, and
 *          what it hands back is added by {@link addImage}.
 * Description: An add, in order: the canvas's refusal, if the element is to be
 *              placed, before anything is written; free file names; the files
 *              (`image-files.ts`); then the `<xbm>` in `globals.xml`, as the
 *              form's own add writes it; then the element, planned with the new
 *              image's size, since no compile has seen the file yet. One undo
 *              step in each document. A failed write changes no XML.
 *
 * Exports:
 * - Place:             Where on the display a new element goes
 * - importOnCanvas():  Open the window; add the image and an element
 * - importImage():     Open the window; add the image alone
 * - whenSized():       Resolves once a run knows an image's size
 * - listenForFileDrops(): Take files dropped anywhere in the designer
 */

import { applyEdits } from '@u8g2gl/core/cst/index.js';
import { formEdit } from '../forms/form-edits';
import { CanvasEditor } from '../editing/canvas-editor';
import { ensureGlobals, GLOBALS_PATH, globalsText, listOfKind } from '../forms/globals-file';
import { EDITING_OFF_REASON } from '../editing/canvas-commands';
import { planInsert, type InsertPlan } from '../editing/insert-element';
import type { XbmImage } from '@u8g2gl/core/images/index.js';
import type { Workspace } from '../workspace';
import { loadMonaco } from '../monaco/monaco';
import { freeStem, writeNewImage } from './image-files';
import { FILES_DROPPED, type FilesDropped, type ImportResult, type ImportSource } from './image-import';
import { SNIFF_BYTES, sniffFormat } from './picture-header';

/** The element that draws an image. */
const IMAGE_TAG = 'u8g2gl_xbm';

/** The display assumed while none is drawn, which only a form's import can be. */
const NO_DISPLAY = { width: 128, height: 64 };

/** A drop point in device pixels, or the middle of the screen, as for a paste. */
export type Place = { readonly x: number; readonly y: number } | 'middle';

/** @brief The display an image is for: the one drawn, or a common size while none is. */
export function displayOf(workspace: Workspace): { readonly width: number; readonly height: number } {
  return workspace.loop.frameState.get().display ?? NO_DISPLAY;
}

/** @brief Lets a write run on its own, and tells the author if it throws. */
export function orTell(workspace: Workspace, work: Promise<unknown>): void {
  work.catch((error: unknown) => {
    const reason = error instanceof Error ? error.message : String(error);
    workspace.log(`images: ${reason}`);
    workspace.imageImport.tell('Something went wrong with the image', reason);
  });
}

// declaredNames
// Every image name globals.xml declares now.
function declaredNames(workspace: Workspace): string[] {
  const list = listOfKind(globalsText(workspace.documents.textOf(GLOBALS_PATH)), 'image-xbm');
  return (list?.items ?? []).map((item) => item.fields.find((field) => field.attribute.name === 'name')?.value ?? '');
}

// declare
// `<xbm>` added to globals.xml as one undo stop, as the form's own add writes
// it, creating the file if the project has none. False when it cannot be.
async function declare(workspace: Workspace, name: string, src: string): Promise<boolean> {
  if (!(await ensureGlobals(workspace.documents))) return false;
  const editor = new CanvasEditor((path) => workspace.documents.open(path));
  return editor.apply(GLOBALS_PATH, (text) => {
    const list = listOfKind(text, 'image-xbm');
    return list === undefined ? [] : formEdit(GLOBALS_PATH, text, { kind: 'add', list: list.key, itemKind: 'image-xbm', values: { name, src } }).edits;
  });
}

// declareRefusal
// Why globals.xml cannot take an image now, or undefined.
function declareRefusal(workspace: Workspace): string | undefined {
  const readOnly = workspace.documents.readOnly.get();
  if (readOnly !== undefined) return readOnly;
  return listOfKind(globalsText(workspace.documents.textOf(GLOBALS_PATH)), 'image-xbm') === undefined ? `${GLOBALS_PATH} cannot be read` : undefined;
}

// withImage
// globals.xml's text with an image declared, as the form's add writes it;
// the text unchanged if it already is.
function withImage(workspace: Workspace, name: string, src: string): string {
  const text = globalsText(workspace.documents.textOf(GLOBALS_PATH));
  const list = listOfKind(text, 'image-xbm');
  if (list === undefined || declaredNames(workspace).includes(name)) return text;
  const result = formEdit(GLOBALS_PATH, text, { kind: 'add', list: list.key, itemKind: 'image-xbm', values: { name, src } });
  return applyEdits(text, result.edits);
}

// plan
// The insert of an element drawing an image that may be neither declared nor
// compiled yet: both are added to what the insert is planned against.
//   image — its name, its file and its pixels
//   place — where
function plan(workspace: Workspace, image: { name: string; src: string; pixels: XbmImage }, place: Place): (InsertPlan & { readonly file: string }) | { readonly kind: 'refused'; readonly reason: string } {
  const file = workspace.canvasFile.get();
  const run = workspace.loop.lastRun.get();
  if (file === undefined || run === undefined) return { kind: 'refused', reason: 'no screen is drawn on the canvas' };

  // --- Step 1: Where it goes ---
  const { name, src, pixels } = image;
  const display = displayOf(workspace);
  const middle = (space: number, size: number): number => Math.max(0, Math.floor((space - size) / 2));
  const point = place === 'middle' ? { x: middle(display.width, pixels.width), y: middle(display.height, pixels.height) } : place;

  // --- Step 2: The project as it will be, with the image declared and compiled ---
  const { model } = run.result;
  const decl = { kind: 'xbm', name, src } as const;
  const base = {
    ...run.result,
    model: {
      ...model,
      // The first image declared is the one a new element takes.
      globals: { ...model.globals, images: [decl, ...model.globals.images.filter((other) => other.name !== name)] },
      imageSizes: new Map(model.imageSizes).set(name, { width: pixels.width, height: pixels.height }),
    },
  };
  const assets = run.assets === undefined ? undefined : { ...run.assets, images: new Map(run.assets.images).set(name, pixels) };
  const texts = workspace.documents.texts().set(GLOBALS_PATH, withImage(workspace, name, src));
  const made = planInsert({ tag: IMAGE_TAG, file, x: point.x, y: point.y, texts, base, assets, locked: workspace.lockedIn(file) });
  return made.kind === 'insert' ? { ...made, file } : made;
}

// canvasRefusal
// Why the canvas would not take an image there, as far as is known before
// there is one: the same answers the canvas gives a Palette drop.
function canvasRefusal(workspace: Workspace, place: Place): string | undefined {
  const declare = declareRefusal(workspace);
  if (declare !== undefined) return declare;
  if (workspace.loop.preview.get() !== undefined) return 'the input preview is running';
  if (!workspace.loop.canvasEditing.get()) return EDITING_OFF_REASON;
  if (workspace.loop.frameState.get().noDisplay !== undefined) return 'choose a display first';
  // A trial insert of one pixel, under a name nothing has.
  const pixels: XbmImage = { width: 1, height: 1, bytes: [0] };
  const trial = plan(workspace, { name: 'image_trial', src: 'images/image_trial.xbm', pixels }, place);
  return trial.kind === 'refused' ? trial.reason : undefined;
}

// refuse
// Says over the canvas why nothing was added, and keeps it in Output.
function refuse(workspace: Workspace, what: string, reason: string): void {
  const note = `${what}: ${reason}`;
  workspace.commands.note.set(note);
  workspace.log(note);
}

// open
// Opens the window for a new image.
function open(workspace: Workspace, source: ImportSource, onResult: (result: ImportResult) => void, note?: string): void {
  workspace.imageImport.open({
    source,
    display: displayOf(workspace),
    takenNames: declaredNames(workspace),
    onResult,
    ...(note === undefined ? {} : { note }),
  });
}

// addImage
// The window's result written into the project, and, given a place, drawn there.
// Returns the declared name, or undefined when it was not declared.
async function addImage(workspace: Workspace, result: ImportResult, place: Place | undefined): Promise<string | undefined> {
  const { documents, imageImport } = workspace;
  const { name, image, original } = result;
  const fail = (...lines: string[]): undefined => {
    workspace.log(`images: ${lines.join(' ')}`);
    imageImport.tell('The image was not added', ...lines);
  };

  // No document takes an edit until Monaco is in, and the online designer
  // fetches it after the first frame: wait, or the files would be written and
  // the image never declared.
  await loadMonaco();

  // --- Step 1: File names, and whether the canvas takes it, before writing ---
  const free = await freeStem(documents.fileSystem, name);
  if ('reason' in free) return fail(`The project could not be listed: ${free.reason}`);
  const src = `images/${free.stem}.xbm`;
  const refusal = declareRefusal(workspace);
  if (refusal !== undefined) return fail(refusal);
  if (place !== undefined) {
    const trial = plan(workspace, { name, src, pixels: image }, place);
    if (trial.kind === 'refused') return fail(trial.reason);
  }

  // --- Step 2: The files, none over one that exists ---
  const written = await writeNewImage(documents.fileSystem, free.stem, image, original);
  if (!written.ok) {
    return fail(
      `${written.path} could not be written: ${written.reason}.`,
      'Nothing was added to the project’s XML.',
      written.written.length === 0 ? 'No file was written.' : `These files were written, and are still there: ${written.written.join(', ')}.`,
    );
  }

  // --- Step 3: The declaration, as the form's add makes it ---
  const added = await declare(workspace, name, src);
  if (!added) return fail(`${GLOBALS_PATH} could not take the image. Its files were written, and are still there: ${src}.`);
  if (place === undefined) return name;

  // --- Step 4: The element, planned against the project as it now is ---
  const made = plan(workspace, { name, src, pixels: image }, place);
  if (made.kind === 'refused') {
    fail(`'${name}' was added to ${GLOBALS_PATH} but could not be placed: ${made.reason}.`);
    return name;
  }
  if (!workspace.canvasEditor.apply(made.file, (text) => (text === made.text ? made.edits : []))) {
    fail(`'${name}' was added to ${GLOBALS_PATH} but could not be placed: ${made.file} did not take the element.`);
    return name;
  }
  workspace.selection.select(made.file, [made.name], 'canvas');
  return name;
}

/**
 * @brief A picture or pasted C dropped or pasted on the canvas: opens the
 *        window, and on Add declares the image and inserts an element,
 *        selected. Refused first, with the reason, where the canvas would
 *        refuse an insert.
 *
 * @param place Where the element goes.
 * @param what  How a refusal starts: "Not added", "Not pasted".
 * @param note  Said in the window.
 */
export function importOnCanvas(workspace: Workspace, source: ImportSource, place: Place, what: string, note?: string): void {
  const refusal = canvasRefusal(workspace, place);
  if (refusal !== undefined) {
    refuse(workspace, what, refusal);
    return;
  }
  open(workspace, source, (result) => orTell(workspace, addImage(workspace, result, place)), note);
}

/**
 * @brief *Import a picture…*: opens the window, and on Add writes the image's
 *        files and declares it.
 *
 * @param added Called with the declared name.
 */
export function importImage(workspace: Workspace, source: ImportSource, added: (name: string) => void = () => undefined): void {
  const refusal = declareRefusal(workspace);
  if (refusal !== undefined) {
    workspace.imageImport.tell('A picture cannot be imported', refusal);
    return;
  }
  open(workspace, source, (result) => orTell(workspace, addImage(workspace, result, undefined).then((name) => name !== undefined && added(name))));
}

/** How long a new image is given to be compiled, in milliseconds. */
const SIZE_WAIT = 10_000;

/**
 * @brief Waits for a run to know an image's size, which is once it has been
 *        compiled: what setting an element's image needs to set its size too.
 *
 * @return True once it is known; false if it is not within ten seconds.
 */
export function whenSized(workspace: Workspace, name: string): Promise<boolean> {
  const known = (): boolean => workspace.loop.lastRun.get()?.result.model.imageSizes?.has(name) === true;
  if (known()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (sized: boolean): void => {
      clearTimeout(timer);
      stop();
      resolve(sized);
    };
    const timer = setTimeout(() => finish(false), SIZE_WAIT);
    const stop = workspace.loop.lastRun.subscribe(() => {
      if (known()) finish(true);
    });
  });
}

// isPicture
// Whether a file's first bytes are a format the window reads.
async function isPicture(file: Blob): Promise<boolean> {
  return typeof sniffFormat(new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer())) === 'string';
}

// dropped
// Files dropped on the display: the first picture among them.
async function dropped(workspace: Workspace, { files, x, y }: FilesDropped): Promise<void> {
  let picture: File | undefined;
  for (const file of files) {
    if (await isPicture(file)) {
      picture = file;
      break;
    }
  }
  if (picture === undefined) {
    sayWhatDrops(workspace);
    return;
  }
  const note = files.length > 1 ? `${files.length} files were dropped. Only the first picture, ${picture.name}, is used.` : undefined;
  if (note !== undefined) workspace.log(`images: ${note}`);
  importOnCanvas(workspace, { kind: 'picture', file: picture, fileName: picture.name }, { x, y }, 'Not added', note);
}

// sayWhatDrops
// The message for a drop the designer cannot use.
function sayWhatDrops(workspace: Workspace): void {
  workspace.imageImport.tell('That cannot be dropped here', 'A PNG, JPEG, BMP or GIF picture can be dropped on the display.');
}

/**
 * @brief Takes every file dropped anywhere in the designer, so that the
 *        browser never leaves the page to open one. A picture dropped on the
 *        display is imported; anything else says what can be dropped.
 *
 * @return Stops listening.
 */
export function listenForFileDrops(workspace: Workspace): () => void {
  // In the capture phase, so that nothing under the pointer can miss it.
  const take = (event: DragEvent): void => {
    if (!(event.dataTransfer?.types.includes('Files') ?? false)) return;
    event.preventDefault();
    // The display's own gestures handle it, and send it back with its place.
    const onDisplay = event.target instanceof Element && event.target.closest('.canvas-frame') !== null;
    if (onDisplay) return;
    event.stopPropagation();
    if (event.type !== 'drop' || workspace.imageImport.request.get() !== undefined) return;
    sayWhatDrops(workspace);
  };
  const onFiles = (event: Event): void => void dropped(workspace, (event as CustomEvent<FilesDropped>).detail);
  window.addEventListener('dragover', take, { capture: true });
  window.addEventListener('drop', take, { capture: true });
  window.addEventListener(FILES_DROPPED, onFiles);
  return () => {
    window.removeEventListener('dragover', take, { capture: true });
    window.removeEventListener('drop', take, { capture: true });
    window.removeEventListener(FILES_DROPPED, onFiles);
  };
}
