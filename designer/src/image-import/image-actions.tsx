/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/image-actions.tsx
 * Purpose: The buttons the `globals.xml` form and the property panel's image
 *          field add: *Import a picture…* and *Adjust image…*.
 * Description: *Adjust image…* shows only for an image whose settings file is in
 *              the project, as the listing follows the disk.
 *
 * Exports:
 * - ImportPictureButton:  Pick a file and import it
 * - AdjustImageButton:    Adjust an image that has settings
 * - ImageFieldActions:    Both, for the panel's image field
 */

import { useRef } from 'react';
import { useObservable } from '../ui/use-observable';
import { useWorkspace } from '../ui/workspace-context';
import { settingsPathOf } from './image-files';
import { LOAD_AGAIN, NOT_LOADED } from './image-import';
import { importImage, orTell, whenSized } from './ways-in';

/** What the file picker offers; the window judges by the file's bytes. */
const ACCEPT = 'image/png,image/jpeg,image/bmp,image/gif,.png,.jpg,.jpeg,.bmp,.gif';

/**
 * @brief *Import a picture…*: the browser's file picker, then the window.
 *
 * @param added    Called with the name the image was declared under.
 * @param disabled Whether the button may be pressed.
 */
export function ImportPictureButton({ added, disabled }: { readonly added?: (name: string) => void; readonly disabled?: boolean }): React.JSX.Element {
  const workspace = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={ACCEPT}
        aria-label="Picture to import"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared, so that choosing the same file again is still a change.
          event.target.value = '';
          if (file !== undefined) importImage(workspace, { kind: 'picture', file, fileName: file.name }, added);
        }}
      />
      <button type="button" className="action" data-action="import-picture" disabled={disabled} onClick={() => input.current?.click()}>
        Import a picture…
      </button>
    </>
  );
}

/**
 * @brief *Adjust image…*, when the image has settings; nothing otherwise.
 *
 * @param name The declared name.
 * @param src  Its `.xbm` file.
 */
export function AdjustImageButton({ name, src }: { readonly name: string; readonly src: string }): React.JSX.Element | null {
  const workspace = useWorkspace();
  const files = useObservable(workspace.documents.files);
  const settings = settingsPathOf(src);
  if (settings === undefined || !files.includes(settings)) return null;
  // Loaded on first use, as the window is (image-import-host.tsx).
  const adjust = (): void => {
    import('./adjust').then(
      (script) => orTell(workspace, script.adjustImage(workspace, name)),
      () => workspace.imageImport.tell(NOT_LOADED, LOAD_AGAIN),
    );
  };
  return (
    <button type="button" className="action" data-action="adjust-image" onClick={adjust}>
      Adjust image…
    </button>
  );
}

/**
 * @brief Under the panel's image field: import a picture and set the field to
 *        it, which brings its size, and adjust the image chosen.
 *
 * @param value    The field's image, if one is written.
 * @param commit   Writes the field.
 * @param disabled Whether the field may be edited.
 */
export function ImageFieldActions({
  value,
  commit,
  disabled,
}: {
  readonly value: string | undefined;
  readonly commit: (value: string) => void;
  readonly disabled: boolean;
}): React.JSX.Element {
  const workspace = useWorkspace();
  const run = useObservable(workspace.loop.lastRun);
  const chosen = run?.result.model.globals.images.find((image) => image.name === value && image.kind === 'xbm');
  return (
    <div className="image-actions">
      <ImportPictureButton disabled={disabled} added={(name) => void whenSized(workspace, name).then((sized) => sized && commit(name))} />
      {chosen !== undefined && <AdjustImageButton name={chosen.name} src={chosen.src} />}
    </div>
  );
}
