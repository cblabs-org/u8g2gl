/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/import-settings.ts
 * Purpose: What one image import was set to, and the settings file kept beside
 *          the original so the picture can be adjusted again later. The file
 *          is in the author's project, where it can be edited or half merged,
 *          so reading it is all or nothing: a value that is doubtful gives a
 *          reason, and never settings that are partly the file's.
 * Description: Pure: no DOM or browser API. Keys are written in a fixed order,
 *              so saving unchanged settings changes nothing in the project.
 *
 * Exports:
 * - ImportMethod, IMPORT_METHODS: The four ways to reach one bit
 * - CropRect:          The part of the source picture used
 * - ImportSettings:    Crop, size and adjustments
 * - SettingsFile:      The settings with the original's name and a fingerprint
 * - MAX_PIXELS:        The most pixels a picture or an image may have
 * - SETTINGS_VERSION:  The settings file's format version
 * - defaultSettings(): The whole picture, unadjusted
 * - writeSettings():   A settings file's text
 * - readSettings():    A settings file's text, checked
 * - fingerprint():     Identifies a finished image's size and bytes
 * - flashBytes():      What an image of a size costs in flash
 */

import type { XbmImage } from '@u8g2gl/core/images/index.js';

/** The ways to reach one bit, in the order a chooser lists them. */
export const IMPORT_METHODS = ['threshold', 'floyd-steinberg', 'atkinson', 'ordered'] as const;

/** How grey is reduced to one bit. */
export type ImportMethod = (typeof IMPORT_METHODS)[number];

/** A rectangle of the source picture, in its own pixels. */
export interface CropRect {
  /** Left edge. */
  readonly x: number;
  /** Top edge. */
  readonly y: number;
  /** Pixels across, at least 1. */
  readonly width: number;
  /** Pixels down, at least 1. */
  readonly height: number;
}

/** Everything that decides the finished image, given the original. */
export interface ImportSettings {
  /** The part of the original used. */
  readonly crop: CropRect;
  /** The finished image's width. */
  readonly width: number;
  /** The finished image's height. */
  readonly height: number;
  /** -100..100; 0 leaves the grey values alone. */
  readonly brightness: number;
  /** -100..100; 0 leaves the grey values alone. */
  readonly contrast: number;
  /** 0..255; a grey value at or above it is bright. */
  readonly threshold: number;
  /** How grey becomes one bit. */
  readonly method: ImportMethod;
  /** True to light the dark parts instead of the bright ones. */
  readonly invert: boolean;
}

/** The contents of a settings file. */
export interface SettingsFile {
  /** The kept original's file name, in the folder of the settings file. */
  readonly original: string;
  /** `fingerprint()` of the image these settings made, to notice later hand edits. */
  readonly fingerprint: string;
  /** What the image was made with. */
  readonly settings: ImportSettings;
}

/** The most pixels a picture or an image may have. */
export const MAX_PIXELS = 50_000_000;

/** The settings file's format version. */
export const SETTINGS_VERSION = 1;

/** Every key of a version 1 file, in the order written. */
const FILE_KEYS = [
  'version', 'original', 'fingerprint', 'crop', 'width', 'height',
  'brightness', 'contrast', 'threshold', 'method', 'invert',
] as const;

/** The keys of `crop`, in the order written. */
const CROP_KEYS = ['x', 'y', 'width', 'height'] as const;

/**
 * @brief The starting point before any guess: the whole picture at its own size,
 *        unadjusted, on a threshold of 128.
 *
 * @param width  The source picture's width.
 * @param height The source picture's height.
 * @return New settings.
 */
export function defaultSettings(width: number, height: number): ImportSettings {
  return {
    crop: { x: 0, y: 0, width, height },
    width,
    height,
    brightness: 0,
    contrast: 0,
    threshold: 128,
    method: 'threshold',
    invert: false,
  };
}

/**
 * @brief Writes a settings file.
 *
 * @param file The settings, the original's name and the image's fingerprint.
 * @return JSON in format version 1, keys in a fixed order, ending in a newline.
 */
export function writeSettings(file: SettingsFile): string {
  const { crop, width, height, brightness, contrast, threshold, method, invert } = file.settings;
  const ordered = {
    version: SETTINGS_VERSION,
    original: file.original,
    fingerprint: file.fingerprint,
    crop: { x: crop.x, y: crop.y, width: crop.width, height: crop.height },
    width,
    height,
    brightness,
    contrast,
    threshold,
    method,
    invert,
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

// isRecord
// Whether parsed JSON is an object, not an array or null.
//   value — any parsed value
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// keyProblem
// Names the first missing or unknown key, or returns undefined. Unknown keys are
// refused because saving again would silently drop them.
//   record — the object read
//   keys   — the keys it must have, and no others
//   where  — what to call it in the reason
function keyProblem(record: Record<string, unknown>, keys: readonly string[], where: string): string | undefined {
  const missing = keys.find((key) => !Object.hasOwn(record, key));
  if (missing !== undefined) {
    return `${where} has no '${missing}'`;
  }
  const unknown = Object.keys(record).find((key) => !keys.includes(key));
  return unknown === undefined ? undefined : `${where} has an unknown entry '${unknown}'`;
}

// rangeProblem
// Why a value is not a whole number in a range, or undefined when it is.
//   name, value — the entry
//   min, max    — inclusive limits
function rangeProblem(name: string, value: unknown, min: number, max: number): string | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? undefined
    : `'${name}' must be a whole number from ${min} to ${max}`;
}

// valueProblem
// The first out-of-range entry of a file whose keys are already known good.
//   file — the parsed object
//   crop — its `crop` object
function valueProblem(file: Record<string, unknown>, crop: Record<string, unknown>): string | undefined {
  const { original, width, height } = file;
  // A bare file name: it is joined to a folder and read.
  if (typeof original !== 'string' || original === '' || original === '.' || original === '..' || /[/\\]/.test(original)) {
    return "'original' must be a file name";
  }
  if (typeof file.fingerprint !== 'string' || file.fingerprint === '') {
    return "'fingerprint' must be text";
  }
  const problem =
    rangeProblem('crop.x', crop.x, 0, MAX_PIXELS) ??
    rangeProblem('crop.y', crop.y, 0, MAX_PIXELS) ??
    rangeProblem('crop.width', crop.width, 1, MAX_PIXELS) ??
    rangeProblem('crop.height', crop.height, 1, MAX_PIXELS) ??
    rangeProblem('width', width, 1, MAX_PIXELS) ??
    rangeProblem('height', height, 1, MAX_PIXELS) ??
    rangeProblem('brightness', file.brightness, -100, 100) ??
    rangeProblem('contrast', file.contrast, -100, 100) ??
    rangeProblem('threshold', file.threshold, 0, 255);
  if (problem !== undefined) {
    return problem;
  }
  if ((width as number) * (height as number) > MAX_PIXELS) {
    return `'width' by 'height' is over ${MAX_PIXELS} pixels`;
  }
  if (!IMPORT_METHODS.includes(file.method as ImportMethod)) {
    return `'method' must be one of ${IMPORT_METHODS.join(', ')}`;
  }
  return typeof file.invert === 'boolean' ? undefined : "'invert' must be true or false";
}

/**
 * @brief Reads and checks a settings file.
 *
 * Whether the crop lies inside the original is not checked here, as the file
 * does not say how large the original is; `cropFits()` answers that.
 *
 * @param json The file's text.
 * @return The whole contents, or why the file is refused: not JSON, a newer
 *         version, or a missing, unknown or out-of-range entry. Never throws.
 */
export function readSettings(json: string): SettingsFile | { readonly reason: string } {
  // --- Step 1: JSON, of a version this code knows ---
  let file: unknown;
  try {
    file = JSON.parse(json);
  } catch {
    return { reason: 'the settings file is damaged: it is not JSON' };
  }
  if (!isRecord(file) || typeof file.version !== 'number') {
    return { reason: 'the settings file is damaged: it has no version number' };
  }
  // Before the keys: a newer file may well have others.
  if (file.version > SETTINGS_VERSION) {
    return { reason: 'the settings file was written by a newer version of U8G2GL' };
  }
  if (file.version !== SETTINGS_VERSION) {
    return { reason: `the settings file is damaged: there is no version ${file.version}` };
  }

  // --- Step 2: Every entry present and in range ---
  const { crop } = file;
  const problem =
    keyProblem(file, FILE_KEYS, 'it') ??
    (isRecord(crop) ? (keyProblem(crop, CROP_KEYS, "'crop'") ?? valueProblem(file, crop)) : "'crop' is not a rectangle");
  if (problem !== undefined) {
    return { reason: `the settings file is damaged: ${problem}` };
  }

  // --- Step 3: Copied out only now that all of it is good ---
  const checked = file as unknown as ImportSettings & { original: string; fingerprint: string };
  return {
    original: checked.original,
    fingerprint: checked.fingerprint,
    settings: {
      crop: { ...checked.crop },
      width: checked.width,
      height: checked.height,
      brightness: checked.brightness,
      contrast: checked.contrast,
      threshold: checked.threshold,
      method: checked.method,
      invert: checked.invert,
    },
  };
}

/**
 * @brief Identifies an image by its size and bytes, to tell whether the file on
 *        disk is still the one the settings made.
 *
 * @param image The image.
 * @return `<width>x<height>-<hex>`, the hex being 64-bit FNV-1a of the bytes. It
 *         detects edits; it is no defence against a forged file.
 */
export function fingerprint(image: XbmImage): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of image.bytes) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return `${image.width}x${image.height}-${hash.toString(16).padStart(16, '0')}`;
}

/**
 * @brief Flash used by an image: one bit a pixel, each row in whole bytes.
 *
 * @param width  Pixels across.
 * @param height Pixels down.
 * @return Bytes.
 */
export function flashBytes(width: number, height: number): number {
  return Math.ceil(width / 8) * height;
}
