/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/import-model.ts
 * Purpose: What the import window holds and what each control does to it, with
 *          no React, so that the rules for sizes, crops and names are tested
 *          without a browser. The window only shows it.
 * Description: `PictureModel` for a picture, `ArrayModel` for pasted C. Each
 *              bumps `version` on a change; `image()` is the finished image for
 *              the state as it is. While width and height are linked, a change
 *              of crop fits the crop's shape into a box: the display until a
 *              size is chosen, and the chosen size after.
 *
 * Exports:
 * - MAX_SIDE:     The largest width or height an image may be given
 * - LAYOUTS:      The pasted layouts and their names on screen
 * - CropHandle:   Which part of the crop box is dragged
 * - dragCrop():   The crop after a drag
 * - nameProblem(): Why a name cannot be used, or undefined
 * - guessArraySize(): A size for an array the text names none for
 * - ImportModel:  What both models share
 * - PictureStart: How a picture model starts
 * - PictureModel: A picture's crop, size and adjustments
 * - ArrayModel:   A pasted array's choice, size and layout
 */

import { arrayToXbm, type ByteLayout, type PastedArray, type XbmImage } from '@u8g2gl/core/images/index.js';
import { identifierFromText } from '@u8g2gl/core/resolver/index.js';
import { derivedName, fileKindOf } from '../forms/file-chooser-model';
import { Observable } from '../state/observable';
import { guessSettings, type DisplaySize } from './guess';
import { fingerprint, type CropRect, type ImportSettings, type SettingsFile } from './import-settings';
import { reduce } from './reduce';
import { cropFits, resample, type GreyPicture, type RgbaPicture } from './resample';

/** The largest width or height offered: no display is near it, and it stays quick. */
export const MAX_SIDE = 1024;

/** The pasted layouts, in the order listed. */
export const LAYOUTS: ReadonlyArray<{ readonly layout: ByteLayout; readonly name: string }> = [
  { layout: 'row-lsb', name: 'Rows, left pixel in the lowest bit (XBM, as U8g2 draws)' },
  { layout: 'row-msb', name: 'Rows, left pixel in the highest bit (common in Adafruit examples)' },
  { layout: 'column-lsb', name: 'Columns of eight pixels (an SSD1306’s own memory)' },
];

/** The part of the crop box being dragged: all of it, an edge or a corner. */
export type CropHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

/** What a name derived from pasted C usually ends in, and the image file adds again. */
const ARRAY_SUFFIX = /_(bits|bmp|data|bitmap)$/;

// clamp
// A whole number held to a range.
//   value — any number; min, max — inclusive
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * @brief The crop after dragging part of it, kept whole, at least 1 by 1 and
 *        inside the picture.
 *
 * @param crop   The crop when the drag began.
 * @param handle The part dragged.
 * @param dx     Pixels of the picture moved across since then.
 * @param dy     Likewise down.
 * @param width  The picture's width.
 * @param height The picture's height.
 */
export function dragCrop(crop: CropRect, handle: CropHandle, dx: number, dy: number, width: number, height: number): CropRect {
  if (handle === 'move') {
    return { ...crop, x: clamp(crop.x + dx, 0, width - crop.width), y: clamp(crop.y + dy, 0, height - crop.height) };
  }
  let { x: left, y: top } = crop;
  let right = crop.x + crop.width;
  let bottom = crop.y + crop.height;
  if (handle.includes('w')) left = clamp(left + dx, 0, right - 1);
  if (handle.includes('e')) right = clamp(right + dx, left + 1, width);
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - 1);
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + 1, height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * @brief Why an image cannot be declared under a name.
 *
 * The rule is the validator's, by way of core's `identifierFromText()`, which
 * leaves a valid name alone apart from trailing underscores.
 *
 * @param name  As typed.
 * @param taken Names already declared.
 * @return Words for the window, or undefined.
 */
export function nameProblem(name: string, taken: readonly string[]): string | undefined {
  if (name === '') return 'Give the image a name.';
  if (!/^[a-z]/.test(name) || name.includes('__') || identifierFromText(name, 'image') !== name.replace(/_$/, '')) {
    return 'A name starts with a small letter and holds small letters, digits and single underscores. It cannot be a C++ word.';
  }
  return taken.includes(name) ? `There is already an image called ${name}.` : undefined;
}

/**
 * @brief A size to start from for an array whose text names none: a common one
 *        that uses its bytes exactly, else something near square.
 *
 * @param bytes How many bytes the array holds.
 */
export function guessArraySize(bytes: number): { readonly width: number; readonly height: number } {
  const common = [
    [8, 8], [16, 16], [24, 24], [32, 32], [48, 48], [64, 32], [64, 64], [128, 32], [128, 64], [256, 64],
  ] as const;
  const found = common.find(([width, height]) => (width / 8) * height === bytes);
  if (found !== undefined) return { width: found[0], height: found[1] };
  const width = clamp(Math.ceil(Math.sqrt(bytes * 8) / 8) * 8, 8, 128);
  return { width, height: clamp(Math.floor(bytes / (width / 8)), 1, MAX_SIDE) };
}

/** What both models share: the name, and a count of changes. */
export abstract class ImportModel {
  /** Goes up on every change. */
  readonly version = new Observable(0);
  /** The name as it stands. */
  name: string;

  /**
   * @param name       The starting name.
   * @param takenNames Names already declared.
   * @param renamable  False when adjusting: the files keep their names.
   */
  protected constructor(
    name: string,
    readonly takenNames: readonly string[],
    readonly renamable: boolean,
  ) {
    this.name = name;
  }

  /** @brief Why the name cannot be used, or undefined. */
  get nameProblem(): string | undefined {
    return this.renamable ? nameProblem(this.name, this.takenNames) : undefined;
  }

  /** @brief Takes a typed name. */
  setName(name: string): void {
    this.name = name;
    this.changed();
  }

  /** @brief The finished image, or why there is none. */
  abstract image(): XbmImage | { readonly reason: string };

  /** @brief Tells the window. */
  protected changed(): void {
    this.version.set(this.version.get() + 1);
  }
}

// nameFor
// The starting name: the file chooser's rule, and not one already taken.
//   file  — a file's or array's name
//   taken — names already declared
function nameFor(file: string, taken: readonly string[]): string {
  const kind = fileKindOf('image-xbm');
  if (kind === undefined) throw new Error('no xbm file kind');
  return derivedName(file, kind, new Set(taken));
}

/** The part of a picture's state that Reset puts back. */
interface PictureState {
  readonly settings: ImportSettings;
  readonly linked: boolean;
  /** The box a linked size is fitted into, or undefined for the display. */
  readonly box: { readonly width: number; readonly height: number } | undefined;
}

/** How a picture model starts. */
export interface PictureStart {
  /** The working copy. */
  readonly copy: RgbaPicture;
  /** The display to fit. */
  readonly display: DisplaySize;
  /** Names already declared. */
  readonly takenNames: readonly string[];
  /** The picture's file name, if it had one. */
  readonly fileName?: string | undefined;
  /** When adjusting: the image's name and its settings file. */
  readonly adjusting?: { readonly name: string; readonly file: SettingsFile } | undefined;
}

/** A picture being imported or adjusted. */
export class PictureModel extends ImportModel {
  /** The working copy everything is made from. */
  readonly copy: RgbaPicture;
  /** True to keep the working copy and settings in the project. */
  keepOriginal = true;
  private state: PictureState;
  private readonly opening: PictureState;
  private readonly display: DisplaySize;
  private readonly originalName: string | undefined;
  /** The last resampled picture, as the sliders and method do not change it. */
  private cache: { readonly key: string; readonly grey: GreyPicture } | undefined;

  /**
   * @throws RangeError when the settings' crop is not inside the copy.
   */
  constructor({ copy, display, takenNames, fileName, adjusting }: PictureStart) {
    super(adjusting?.name ?? nameFor(fileName ?? 'image', takenNames), takenNames, adjusting === undefined);
    this.copy = copy;
    this.display = display;
    this.originalName = adjusting?.file.original;
    const saved = adjusting?.file.settings;
    if (saved !== undefined && !cropFits(saved.crop, copy.width, copy.height)) {
      throw new RangeError('the crop is not inside the picture');
    }
    const settings =
      saved === undefined
        ? guessSettings(copy, display)
        : { ...saved, width: Math.min(saved.width, MAX_SIDE), height: Math.min(saved.height, MAX_SIDE) };
    const linked = Math.abs(settings.height - (settings.width * settings.crop.height) / settings.crop.width) <= 1;
    this.opening = { settings, linked, box: saved === undefined ? undefined : { width: settings.width, height: settings.height } };
    this.state = this.opening;
  }

  /** @brief Crop, size and adjustments as they stand. */
  get settings(): ImportSettings {
    return this.state.settings;
  }

  /** @brief Whether width and height keep the crop's shape. */
  get linked(): boolean {
    return this.state.linked;
  }

  /** @brief Changes adjustments: not crop or size, which have their own rules. */
  adjust(change: Partial<Pick<ImportSettings, 'brightness' | 'contrast' | 'threshold' | 'method' | 'invert'>>): void {
    this.put({ settings: { ...this.settings, ...change } });
  }

  /** @brief Sets the crop, held inside the picture; a linked size follows its shape. */
  setCrop(wanted: CropRect): void {
    const x = clamp(wanted.x, 0, this.copy.width - 1);
    const y = clamp(wanted.y, 0, this.copy.height - 1);
    const crop = { x, y, width: clamp(wanted.width, 1, this.copy.width - x), height: clamp(wanted.height, 1, this.copy.height - y) };
    this.put({ settings: { ...this.settings, crop, ...(this.linked ? this.fitted(crop) : {}) } });
  }

  /** @brief Sets one side of the size; the other follows while they are linked. */
  setSide(side: 'width' | 'height', value: number): void {
    const { crop } = this.settings;
    const set = clamp(value, 1, MAX_SIDE);
    const other = side === 'width' ? 'height' : 'width';
    const followed = this.linked ? { [other]: clamp((set * crop[other]) / crop[side], 1, MAX_SIDE) } : {};
    const settings = { ...this.settings, [side]: set, ...followed };
    this.put({ settings, box: { width: settings.width, height: settings.height } });
  }

  /** @brief Links or unlinks width and height; linking takes the height from the width. */
  setLinked(linked: boolean): void {
    this.put({ linked });
    if (linked) this.setSide('width', this.settings.width);
  }

  /** @brief The largest size of the crop's shape that fits the display, linked again. */
  fitDisplay(): void {
    const size = this.sizeIn(this.settings.crop, this.display, true);
    this.put({ linked: true, box: size, settings: { ...this.settings, ...size } });
  }

  /** @brief Back to how the window opened. The name and the tick are left. */
  reset(): void {
    this.state = this.opening;
    this.changed();
  }

  /** @brief Ticks or unticks keeping the original. */
  setKeepOriginal(keep: boolean): void {
    this.keepOriginal = keep;
    this.changed();
  }

  /** @brief The crop resized and reduced, as the settings say. */
  image(): XbmImage {
    const { crop, width, height } = this.settings;
    const key = `${crop.x},${crop.y},${crop.width},${crop.height},${width},${height}`;
    if (this.cache?.key !== key) this.cache = { key, grey: resample(this.copy, crop, width, height) };
    return reduce(this.cache.grey, this.settings);
  }

  /** @brief The settings file for the image as it stands, under the name as it stands. */
  settingsFile(image: XbmImage): SettingsFile {
    return { original: this.originalName ?? `${this.name}.png`, fingerprint: fingerprint(image), settings: this.settings };
  }

  // put
  // Replaces part of the state and tells the window.
  //   change — the parts that differ
  private put(change: Partial<PictureState>): void {
    this.state = { ...this.state, ...change };
    this.changed();
  }

  // fitted
  // The size a linked image takes for a new crop.
  //   crop — the new crop
  private fitted(crop: CropRect): { width: number; height: number } {
    const { box } = this.state;
    return box === undefined ? this.sizeIn(crop, this.display, false) : this.sizeIn(crop, box, true);
  }

  // sizeIn
  // The crop's shape fitted into a box.
  //   crop    — the shape
  //   box     — what it must fit
  //   enlarge — false to stop at the crop's own size
  private sizeIn(crop: CropRect, box: { width: number; height: number }, enlarge: boolean): { width: number; height: number } {
    const fit = Math.min(box.width / crop.width, box.height / crop.height);
    const scale = enlarge ? fit : Math.min(1, fit);
    return { width: clamp(crop.width * scale, 1, MAX_SIDE), height: clamp(crop.height * scale, 1, MAX_SIDE) };
  }
}

/** A pasted array being imported. */
export class ArrayModel extends ImportModel {
  /** Which array is chosen. */
  index = 0;
  /** The size the bytes are read at. */
  width = 1;
  height = 1;
  /** How the bytes map to pixels. */
  layout: ByteLayout = 'row-lsb';
  /** True to swap lit and dark. */
  invert = false;
  /** True once a name is typed, which choosing an array then leaves. */
  private typedName = false;

  /**
   * @param arrays     What `findByteArrays()` found, at least one.
   * @param takenNames Names already declared.
   */
  constructor(
    readonly arrays: readonly PastedArray[],
    takenNames: readonly string[],
  ) {
    super('', takenNames, true);
    // Start on the first that can be used.
    this.choose(Math.max(0, arrays.findIndex((array) => array.reason === undefined)));
  }

  /** @brief Chooses an array, taking its size and, unless one was typed, its name. */
  choose(index: number): void {
    const array = this.arrays[index];
    if (array === undefined) return;
    this.index = index;
    const size = array.size ?? guessArraySize(array.bytes.length);
    this.width = clamp(size.width, 1, MAX_SIDE);
    this.height = clamp(size.height, 1, MAX_SIDE);
    if (!this.typedName) this.name = nameFor((array.name ?? 'image').toLowerCase().replace(ARRAY_SUFFIX, ''), this.takenNames);
    this.changed();
  }

  override setName(name: string): void {
    this.typedName = true;
    super.setName(name);
  }

  /** @brief Sets one side of the size; pixels are never resampled. */
  setSide(side: 'width' | 'height', value: number): void {
    this[side] = clamp(value, 1, MAX_SIDE);
    this.changed();
  }

  /** @brief Reads the bytes another way. */
  setLayout(layout: ByteLayout): void {
    this.layout = layout;
    this.changed();
  }

  /** @brief Swaps lit and dark. */
  setInvert(invert: boolean): void {
    this.invert = invert;
    this.changed();
  }

  /** @brief Bytes in the chosen array that the size does not use. */
  get extraBytes(): number {
    const made = this.convert();
    return 'reason' in made ? 0 : made.extraBytes;
  }

  /** @brief The chosen array as an image, or why it cannot be one. */
  image(): XbmImage | { readonly reason: string } {
    const made = this.convert();
    if ('reason' in made) return made;
    const { width, height } = made;
    const stride = Math.ceil(width / 8);
    // The bits past the width in each row's last byte stay clear.
    const last = 0xff >> (stride * 8 - width);
    const bytes = this.invert ? made.bytes.map((byte, i) => byte ^ (i % stride === stride - 1 ? last : 0xff)) : made.bytes;
    return { width, height, bytes };
  }

  // convert
  // The chosen array in the chosen size and layout.
  private convert() {
    const array = this.arrays[this.index] as PastedArray;
    return array.reason === undefined ? arrayToXbm(array.bytes, this.width, this.height, this.layout) : { reason: array.reason };
  }
}
