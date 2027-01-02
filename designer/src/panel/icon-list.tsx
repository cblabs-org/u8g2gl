/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/icon-list.tsx
 * Purpose: The icons of an element that chooses between several: one beside
 *          each caption, chosen by its picture, so that no list of names or
 *          characters is typed.
 * Description: One control for both ways an element may have its icons
 *              (`<choice icons>`): the project's images, or the characters of
 *              a font. Each is a picture with a name that is written. Clicking
 *              a caption's icon opens every picture there is; clicking one
 *              writes it there. With none written it offers to start, and the
 *              characters of a font start with the font they are in.
 *
 * Exports:
 * - IconListEditor: The control
 */

import { useEffect, useState } from 'react';
import type { Observable } from '../state/observable';
import { useObservable } from '../ui/use-observable';
import { useWorkspace } from '../ui/workspace-context';
import { fontGlyph } from '../fonts/font-glyph';
import { fontEncodings } from '../fonts/font-view-model';
import type { CommitField } from './editors';
import type { FieldState } from './field-state';
import { characterName, setIcon, splitIcons } from './option-edits';
import type { FieldSpec } from './panel-layout';
import type { PanelOptions } from './panel-controller';
import { PixelThumbnail } from './pixel-thumbnail';

/** The most characters of a font offered: one of thousands is for text, not icons. */
const PICTURE_LIMIT = 512;

/** Part of the name of a U8G2 font whose characters are pictures. */
const ICON_FONT = /iconic|siji|twelvedings|streamline|waffle|emoticons|cursor|weather/;

/** One picture an icon can be: what is written for it, and how it is called. */
interface Picture {
  readonly written: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: ArrayLike<number>;
}

// useCharacters
// A font's characters as pictures, once its bytes have come; undefined until
// then, and for no font.
//   font — the font's declared name
function useCharacters(font: string | undefined): readonly Picture[] | undefined {
  const workspace = useWorkspace();
  const run = useObservable(workspace.loop.lastRun);
  const kind = run?.result.model.globals.fonts.find((candidate) => candidate.name === font)?.kind;
  const assets = run?.assets;
  const [read, setRead] = useState<{ readonly font: string; readonly pictures: readonly Picture[] } | undefined>(undefined);
  useEffect(() => {
    let live = true;
    if (font === undefined || kind === undefined) return;
    void workspace.loop.injector.fontBytes(kind, font, assets).then((bytes) => {
      if (!live || bytes === undefined) return;
      // 32 and below are a space and what no keyboard types.
      const codes = fontEncodings(bytes).filter((code) => code > 32);
      const pictures = codes.slice(0, PICTURE_LIMIT).flatMap((code): Picture[] => {
        const picture = fontGlyph(bytes, code);
        const written = String.fromCodePoint(code);
        return picture === undefined || picture.width === 0 ? [] : [{ ...picture, written, name: characterName(written) }];
      });
      setRead({ font, pictures });
    });
    return () => {
      live = false;
    };
  }, [workspace, font, kind, assets]);
  return read?.font === font ? read?.pictures : undefined;
}

/** @brief The icons of an element that chooses: one for each caption. */
export function IconListEditor({
  spec,
  field,
  commit,
  disabled,
  options,
}: {
  readonly spec: FieldSpec;
  readonly field: FieldState;
  readonly commit: CommitField;
  readonly disabled: boolean;
  readonly options: Observable<PanelOptions>;
}): React.JSX.Element {
  const { images, fonts } = useObservable(options);
  const [open, setOpen] = useState<number | undefined>(undefined);
  const fromFont = spec.drawnIn;

  // --- Step 1: The pictures: the font's that is written, or one to start with ---
  const font = field.drawnIn ?? (fonts.find((candidate) => ICON_FONT.test(candidate.name)) ?? fonts[0])?.name;
  const characters = useCharacters(fromFont === undefined ? undefined : font);
  const pictures: readonly Picture[] | undefined = fromFont === undefined ? images.map((image) => ({ ...image, written: image.name })) : characters;
  const captions = field.choices?.labels ?? [];
  const text = field.value ?? '';
  const icons = splitIcons(text, spec.type);

  // --- Step 2: None written: a way to start, with an icon for every caption ---
  const start = (): void => {
    const [first] = pictures ?? [];
    if (first === undefined) return;
    // Characters start as the font's first ones; images may be of any size, so as one of them.
    const list = captions.reduce((text, _, index) => setIcon(text, spec.type, index, (fromFont === undefined ? first : (pictures?.[index] ?? first)).written), '');
    commit(list, fromFont === undefined || font === undefined ? {} : { [fromFont]: font });
  };
  if (icons.length === 0) {
    const why = captions.length === 0 ? 'Write the options first: each has an icon.' : pictures?.length === 0 ? 'The project declares no images.' : undefined;
    return (
      <div className="field-actions">
        <button type="button" className="action" disabled={disabled || why !== undefined || pictures === undefined} title={why} onClick={start}>
          {fromFont === undefined ? 'Use images' : 'Use characters of a font'}
        </button>
      </div>
    );
  }

  // --- Step 3: One for each caption, and one for any icon too many ---
  const rows = Array.from({ length: Math.max(captions.length, icons.length) }, (_, index) => index);
  const choose = (index: number, written: string): void => {
    commit(setIcon(text, spec.type, index, written));
    setOpen(undefined);
  };
  return (
    <ol className="icon-list" aria-label={spec.key}>
      {rows.map((index) => {
        const icon = icons[index];
        const caption = captions[index] ?? 'No option';
        const picture = pictures?.find((candidate) => candidate.written === icon);
        return (
          <li key={index}>
            <button
              type="button"
              className="icon-choice"
              aria-label={`Icon for ${caption}`}
              aria-expanded={open === index}
              title={icon === undefined ? 'Choose an icon' : (picture?.name ?? icon)}
              disabled={disabled}
              onClick={() => setOpen(open === index ? undefined : index)}
            >
              {picture === undefined ? '?' : <PixelThumbnail picture={picture} name={picture.name} />}
              <span>{caption}</span>
            </button>
            {open === index && (
              <div className="image-picker" role="group" aria-label={`Icons for ${caption}`}>
                {(pictures ?? []).map((choice) => (
                  <button
                    key={choice.written}
                    type="button"
                    aria-pressed={choice.written === icon}
                    aria-label={choice.name}
                    title={`${choice.name}, ${choice.width}×${choice.height}`}
                    onClick={() => choose(index, choice.written)}
                  >
                    <PixelThumbnail picture={choice} name={choice.name} />
                  </button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
