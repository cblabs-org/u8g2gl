/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/image-import-dialog.tsx
 * Purpose: "Import a picture" and "Adjust image": a picture or a pasted C array
 *          to a finished 1-bit image, seen as it is cropped, sized and
 *          adjusted. It writes nothing; Add or Save hands the result back to
 *          whoever opened it (image-import.ts), and Cancel or Escape hands back
 *          nothing.
 * Description: Shown while the workspace's `ImageImport` has a request. Modal,
 *              on the body, as the other boxes are. Every control is a button or
 *              an input, so that the keyboard alone does everything. State is in
 *              import-model.ts; this only shows it. Adjusting has no tick box:
 *              a kept original stays kept. The question box the ways in ask
 *              through (image-question.tsx) is mounted here too.
 *
 * Exports:
 * - ImageImportDialog:  The component
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { decodePng, findByteArrays } from '@u8g2gl/core/images/index.js';
import { useModal } from '../ui/use-modal';
import { useObservable } from '../ui/use-observable';
import { useWorkspace } from '../ui/workspace-context';
import { encodeCopy } from './copy-png';
import { CropStage } from './crop-stage';
import { NumberField, SliderField } from './fields';
import type { ImportRequest, ImportResult } from './image-import';
import { ImageQuestionBox } from './image-question';
import { ArrayModel, LAYOUTS, MAX_SIDE, PictureModel, type ImportModel } from './import-model';
import { IMPORT_METHODS, type ImportMethod } from './import-settings';
import { Preview, useFrameImage } from './preview';
import { readPicture } from './read-picture';
import './image-import.css';

/** The methods' names on screen. */
const METHOD_NAMES: Readonly<Record<ImportMethod, string>> = {
  threshold: 'Threshold',
  'floyd-steinberg': 'Floyd-Steinberg',
  atkinson: 'Atkinson',
  ordered: 'Ordered',
};

/** Where the window has got to. */
type Loaded =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly reason: string }
  | { readonly kind: 'picture'; readonly model: PictureModel; readonly moving: boolean }
  | { readonly kind: 'array'; readonly model: ArrayModel };

// load
// The request's source, read into a model.
//   request — what was asked for
//   wanted  — false once the window has gone
async function load({ source, display, takenNames }: ImportRequest, wanted: () => boolean): Promise<Loaded> {
  const failed = (reason: string): Loaded => ({ kind: 'failed', reason });
  if (source.kind === 'text') {
    const arrays = findByteArrays(source.text);
    return arrays.length === 0
      ? failed('No list of bytes was found in that text. Copy the whole array, with its braces.')
      : { kind: 'array', model: new ArrayModel(arrays, takenNames) };
  }
  if (source.kind === 'picture') {
    const read = await readPicture(source.file, wanted);
    if ('reason' in read) return failed(read.reason);
    const model = new PictureModel({ copy: read.copy, display, takenNames, fileName: source.fileName });
    return { kind: 'picture', model, moving: read.moving };
  }
  // The kept copy is decoded by our own code, so its pixels are the very ones
  // it was made from, in any browser.
  const copy = await decodePng(source.original);
  if ('reason' in copy) return failed(`The kept copy of the picture could not be read: ${copy.reason}.`);
  try {
    const adjusting = { name: source.name, file: source.settings };
    return { kind: 'picture', model: new PictureModel({ copy, display, takenNames, adjusting }), moving: false };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return failed('The kept copy is not the picture these settings were made from.');
  }
}

/** @brief The import window, or nothing while it is closed. */
export function ImageImportDialog(): React.JSX.Element | null {
  const { imageImport } = useWorkspace();
  const request = useObservable(imageImport.request);
  const close = useCallback(() => imageImport.close(), [imageImport]);
  return (
    <>
      {request !== undefined && <ImportWindow request={request} close={close} />}
      <ImageQuestionBox />
    </>
  );
}

// ImportWindow
// The open window; a component of its own so that it has the keyboard, and
// holds its buffers, only while it shows.
//   request — what was asked for
//   close   — closes it, handing nothing back
function ImportWindow({ request, close }: { readonly request: ImportRequest; readonly close: () => void }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'reading' });
  useModal(box, loaded.kind, close);

  useEffect(() => {
    let wanted = true;
    // After a frame, so that "Reading…" is on screen before the work starts.
    const frame = requestAnimationFrame(() => {
      load(request, () => wanted).then(
        (result) => {
          if (wanted) setLoaded(result);
        },
        (error: unknown) => {
          console.error(error);
          if (wanted) setLoaded({ kind: 'failed', reason: 'This picture could not be read.' });
        },
      );
    });
    return () => {
      wanted = false;
      cancelAnimationFrame(frame);
    };
  }, [request]);

  const title = request.source.kind === 'adjust' ? 'Adjust image' : 'Import a picture';
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off image-import" role="dialog" aria-modal="true" aria-labelledby="image-import-title">
        <h4 id="image-import-title">{title}</h4>
        {request.note !== undefined && <p className="ii-note">{request.note}</p>}
        {loaded.kind === 'picture' ? (
          <PictureBody model={loaded.model} moving={loaded.moving} request={request} close={close} />
        ) : loaded.kind === 'array' ? (
          <ArrayBody model={loaded.model} request={request} close={close} />
        ) : (
          <>
            <p className={loaded.kind === 'failed' ? 'ii-problem' : undefined} role={loaded.kind === 'failed' ? 'alert' : 'status'}>
              {loaded.kind === 'failed' ? loaded.reason : 'Reading…'}
            </p>
            <div className="hand-off-actions">
              <button type="button" className="action" data-first-focus onClick={close}>
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** What each body takes. */
interface BodyProps<M> {
  /** The state shown and changed. */
  readonly model: M;
  /** What the window was opened with. */
  readonly request: ImportRequest;
  /** Closes the window, handing nothing back. */
  readonly close: () => void;
}

// NameField
// The image's name, and why it cannot be used.
//   model — holds both
function NameField({ model }: { readonly model: ImportModel }) {
  const id = useId();
  const problem = model.nameProblem;
  return (
    <div className="ii-name">
      <label htmlFor={id}>Name</label>
      <input
        id={id}
        type="text"
        maxLength={64}
        spellCheck={false}
        autoComplete="off"
        value={model.name}
        readOnly={!model.renamable}
        aria-invalid={problem !== undefined}
        aria-describedby={`${id}-problem`}
        onChange={(event) => model.setName(event.target.value)}
      />
      <p id={`${id}-problem`} className="ii-problem" role="status">
        {problem}
      </p>
    </div>
  );
}

// Actions
// Cancel, and Add or Save.
//   label — of the button that finishes
//   ready — false while there is nothing to hand back
function Actions({ label, ready, onAdd, close }: { label: string; ready: boolean; onAdd: () => void; close: () => void }) {
  return (
    <div className="hand-off-actions">
      <button type="button" className="action" onClick={close}>
        Cancel
      </button>
      <button type="button" className="action primary" disabled={!ready} onClick={onAdd}>
        {label}
      </button>
    </div>
  );
}

// PictureBody
// The window for a picture.
//   moving — true when only a GIF's first frame is used
function PictureBody({ model, moving, request, close }: BodyProps<PictureModel> & { readonly moving: boolean }) {
  useObservable(model.version);
  const image = useFrameImage(model);
  const [adding, setAdding] = useState(false);
  const [failure, setFailure] = useState<string>();
  // Cleared when the window goes, so that a Cancel during Add hands back nothing.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const { settings, name, keepOriginal } = model;
  const methods = useId();

  // add
  // Makes the result from the state as it is now, not from the last frame drawn.
  const add = async (): Promise<void> => {
    setAdding(true);
    setFailure(undefined);
    let result: ImportResult;
    try {
      const made = model.image();
      const file = model.settingsFile(made);
      result = keepOriginal
        ? { name, image: made, original: { png: await encodeCopy(model.copy), settings: file } }
        : { name, image: made };
    } catch (error) {
      setAdding(false);
      setFailure(`The image could not be made: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    if (!open.current) return;
    close();
    request.onResult(result);
  };

  return (
    <>
      <div className="ii-columns">
        <div className="ii-column">
          <CropStage model={model} />
          {moving ? <p className="ii-note">This GIF moves. Only its first frame is used.</p> : null}
        </div>
        <div className="ii-column">
          <Preview image={image} display={request.display} />
          <div className="ii-row" role="group" aria-label="Size">
            <NumberField first label="Width" value={settings.width} min={1} max={MAX_SIDE} onSet={(width) => model.setSide('width', width)} />
            <button type="button" className="action" aria-pressed={model.linked} onClick={() => model.setLinked(!model.linked)}>
              {model.linked ? 'Linked' : 'Link'}
              <span className="visually-hidden"> width and height</span>
            </button>
            <NumberField label="Height" value={settings.height} min={1} max={MAX_SIDE} onSet={(height) => model.setSide('height', height)} />
            <button type="button" className="action" onClick={() => model.fitDisplay()}>
              Fit the display
            </button>
          </div>
          <fieldset className="ii-row">
            <legend>Method</legend>
            {IMPORT_METHODS.map((method) => (
              <label key={method}>
                <input type="radio" name={methods} checked={settings.method === method} onChange={() => model.adjust({ method })} />
                {METHOD_NAMES[method]}
              </label>
            ))}
          </fieldset>
          <SliderField label="Threshold" value={settings.threshold} min={0} max={255} onSet={(threshold) => model.adjust({ threshold })} />
          <SliderField label="Brightness" value={settings.brightness} min={-100} max={100} onSet={(brightness) => model.adjust({ brightness })} />
          <SliderField label="Contrast" value={settings.contrast} min={-100} max={100} onSet={(contrast) => model.adjust({ contrast })} />
          <div className="ii-row">
            <label>
              <input type="checkbox" checked={settings.invert} onChange={(event) => model.adjust({ invert: event.target.checked })} />
              Invert
            </label>
            <button type="button" className="action" onClick={() => model.reset()}>
              Reset
            </button>
          </div>
        </div>
      </div>
      <div className="ii-columns ii-foot">
        <div className="ii-column">
          {request.source.kind !== 'adjust' && (
            <>
              <label className="ii-keep">
                <input type="checkbox" checked={keepOriginal} onChange={(event) => model.setKeepOriginal(event.target.checked)} />
                Keep the original, to adjust it later
              </label>
              <p className="ii-note">
                {keepOriginal ? (
                  <>
                    A copy at most 1024 pixels on its long side, with no camera details, and these settings are kept in your project, in{' '}
                    <code>images/originals/</code>.
                  </>
                ) : (
                  <>Only the finished image is kept, so it cannot be adjusted later.</>
                )}
              </p>
            </>
          )}
        </div>
        <div className="ii-column">
          <NameField model={model} />
        </div>
      </div>
      {failure === undefined ? null : (
        <p className="ii-note" role="alert">
          {failure}
        </p>
      )}
      <Actions
        label={request.source.kind === 'adjust' ? 'Save' : 'Add'}
        ready={!adding && model.nameProblem === undefined}
        onAdd={() => void add()}
        close={close}
      />
    </>
  );
}

// ArrayBody
// The window for pasted C: no crop or adjustments, and no original to keep.
function ArrayBody({ model, request, close }: BodyProps<ArrayModel>) {
  useObservable(model.version);
  const image = useFrameImage(model);
  const choices = useId();
  const layouts = useId();
  const extra = model.extraBytes;

  // add
  // Hands back the array as it is now.
  const add = (): void => {
    const made = model.image();
    if ('reason' in made) return;
    close();
    request.onResult({ name: model.name, image: made });
  };

  return (
    <>
      <div className="ii-columns">
        <div className="ii-column">
          {model.arrays.length > 1 ? (
            <fieldset className="ii-list">
              <legend>Array</legend>
              {model.arrays.map((array, index) => (
                <label key={index}>
                  <input type="radio" name={choices} checked={model.index === index} onChange={() => model.choose(index)} />
                  <code>{array.name ?? `list ${index + 1}`}</code>
                  <span className="ii-note">{array.reason === undefined ? `${array.bytes.length} bytes` : 'unusable'}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          <fieldset className="ii-list">
            <legend>Layout</legend>
            {LAYOUTS.map(({ layout, name }) => (
              <label key={layout}>
                <input type="radio" name={layouts} checked={model.layout === layout} onChange={() => model.setLayout(layout)} />
                {name}
              </label>
            ))}
          </fieldset>
          <div className="ii-row" role="group" aria-label="Size">
            <NumberField first label="Width" value={model.width} min={1} max={MAX_SIDE} onSet={(width) => model.setSide('width', width)} />
            <NumberField label="Height" value={model.height} min={1} max={MAX_SIDE} onSet={(height) => model.setSide('height', height)} />
          </div>
          <div className="ii-row">
            <label>
              <input type="checkbox" checked={model.invert} onChange={(event) => model.setInvert(event.target.checked)} />
              Invert
            </label>
          </div>
        </div>
        <div className="ii-column">
          <Preview image={image} display={request.display} />
          {extra > 0 ? <p className="ii-note">The array holds {extra} more bytes than this size uses. They are left out.</p> : null}
          <NameField model={model} />
        </div>
      </div>
      <Actions label="Add" ready={!('reason' in image) && model.nameProblem === undefined} onAdd={add} close={close} />
    </>
  );
}
