/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/test-run/widget-stage.ts
 * Purpose: Lets Run check a widget on its own (ui_spec §7.2): the frame the
 *          canvas previews a widget in is a synthetic screen that no project
 *          file holds, so for the firmware target to draw it, a copy of the
 *          project must hold it. This module writes that copy: the project
 *          with its screens replaced by one synthetic screen per frame, each
 *          the very screen the preview draws (`previewScreen()`), so the
 *          harness builds and runs exactly what the canvas shows. The project
 *          itself is never written, as for any test run.
 * Description: Params: `widget` is `{ tag, frames: [{ width, height, values,
 *              staticChildren }] }`, one frame for the single view or one per
 *              gallery tile. The copy is `<project cache>/staged-widget/`,
 *              synchronised from the staged project (the text the canvas
 *              showed) like that one is: a file is written only when its bytes
 *              differ, and one the copy no longer needs is removed, so object
 *              keys stay stable from run to run. Every `screens/` file is left
 *              out; frame `i` becomes `screens/screen_widget_frame_<i>.xml`,
 *              screen `widget_frame_<i>`, counted from 1, each holding the
 *              instance `preview` at 0,0 at the frame's size.
 *
 * Exports:
 * - MAX_WIDGET_FRAMES:      The most frames one run takes
 * - TestRunWidgetFrame:     One frame, as the designer sends it
 * - TestRunWidget:          The widget and its frames
 * - widgetFrameScreen():    The synthetic screen name of frame i
 * - parseTestRunWidget():   Validate a request's `widget`
 * - stageWidgetProject():   Write the copy
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { previewScreen, previewScreenXml } from '../../../core/preview/index.js';
import type { StaticChild } from '../../../core/schema/widget-node.js';
import { projectCacheDir } from '../build/prepare-build.js';
import { DiskProject } from '../disk-project.js';

/** The most frames one run takes: each is a screen the harness runs. */
export const MAX_WIDGET_FRAMES = 32;

/** The largest frame side a run takes; a frame is never larger than a target's display. */
const MAX_SIDE = 4096;

/** A name the XML can carry as an element or attribute: §13.4's identifiers. */
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** One frame, as the designer sends it. */
export interface TestRunWidgetFrame {
  readonly width: number;
  readonly height: number;
  /** Prop values by name, as an instance attribute writes them; a prop not here takes its default. */
  readonly values: Readonly<Record<string, string>>;
  /** Static children of a usage frame (`<column>`, §6.5), in order; none for any other frame. */
  readonly staticChildren: readonly { readonly tag: string; readonly attributes: Readonly<Record<string, string>> }[];
}

/** A widget and the frames to run it in. */
export interface TestRunWidget {
  readonly tag: string;
  readonly frames: readonly TestRunWidgetFrame[];
}

/** @brief The synthetic screen name of frame `index` (from 0): `widget_frame_1` for the first. */
export function widgetFrameScreen(index: number): string {
  return `widget_frame_${index + 1}`;
}

/**
 * @brief Validates a request's `widget`.
 *
 * @return The widget, undefined when absent, or a sentence saying what is wrong.
 */
export function parseTestRunWidget(value: unknown): TestRunWidget | undefined | string {
  if (value === undefined) return undefined;
  if (!isRecord(value) || typeof value.tag !== 'string' || !IDENTIFIER.test(value.tag) || !Array.isArray(value.frames)) {
    return 'widget must be { "tag", "frames" }, the tag a widget name';
  }
  if (value.frames.length === 0 || value.frames.length > MAX_WIDGET_FRAMES) return `widget must have 1 to ${MAX_WIDGET_FRAMES} frames`;
  const frames: TestRunWidgetFrame[] = [];
  for (const frame of value.frames as unknown[]) {
    if (!isRecord(frame) || !isSide(frame.width) || !isSide(frame.height)) return `each frame needs a whole width and height from 1 to ${MAX_SIDE}`;
    if (!isRecord(frame.values) || !Object.entries(frame.values).every(([name, text]) => IDENTIFIER.test(name) && typeof text === 'string')) {
      return 'each frame needs values: prop names to strings';
    }
    const statics = frame.staticChildren ?? [];
    if (!Array.isArray(statics) || !statics.every(isStaticChild)) return 'staticChildren must be a list of { tag, attributes }';
    frames.push({ width: frame.width, height: frame.height, values: frame.values as Record<string, string>, staticChildren: statics });
  }
  return { tag: value.tag, frames };
}

/**
 * @brief Writes the widget's copy of a staged project: its files, with its
 *        screens replaced by one synthetic screen per frame.
 *
 * @param stagedRoot  The staged project (`stageProject()`): the text the canvas showed.
 * @param cacheRoot   The editor build cache.
 * @param projectRoot The user's project, whose cache directory holds the copy.
 * @param widget      The widget and its frames, checked by {@link parseTestRunWidget}.
 * @return The copy's root, and the synthetic screens' names in frame order.
 */
export function stageWidgetProject(stagedRoot: string, cacheRoot: string, projectRoot: string, widget: TestRunWidget): { readonly root: string; readonly screens: readonly string[] } {
  const root = join(projectCacheDir(cacheRoot, new DiskProject(projectRoot).root), 'staged-widget');
  const staged = new DiskProject(stagedRoot);

  // --- Step 1: Every file but the screens, then one synthetic screen per frame ---
  const wanted = new Map<string, Uint8Array>();
  for (const path of staged.listFiles()) {
    if (!path.startsWith('screens/')) wanted.set(path, readFileSync(staged.absolutePath(path)));
  }
  const screens = widget.frames.map((frame, index) => {
    const name = widgetFrameScreen(index);
    const statics: StaticChild[] = frame.staticChildren.map((child) => ({ kind: 'static', tag: child.tag, attributes: child.attributes, attributeLocs: {}, attributeNameLocs: {} }));
    const screen = previewScreen(widget.tag, frame, new Map(Object.entries(frame.values)), name, statics);
    wanted.set(`screens/screen_${name}.xml`, new TextEncoder().encode(previewScreenXml(screen)));
    return name;
  });

  // --- Step 2: Write what differs, remove what is no longer wanted ---
  for (const [path, bytes] of wanted) {
    const target = join(root, ...path.split('/'));
    if (existsSync(target) && Buffer.from(readFileSync(target)).equals(bytes)) continue;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  for (const path of listFiles(root)) {
    if (!wanted.has(path)) unlinkSync(join(root, ...path.split('/')));
  }
  removeEmptyDirectories(root);
  return { root, screens };
}

// listFiles
// Every file under a directory, relative and `/`-separated.
function listFiles(root: string, prefix = ''): string[] {
  const dir = prefix === '' ? root : join(root, ...prefix.split('/'));
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = prefix === '' ? name : `${prefix}/${name}`;
    return statSync(join(dir, name)).isDirectory() ? listFiles(root, path) : [path];
  });
}

// removeEmptyDirectories
// Deletes directories left empty, deepest first; keeps the root.
function removeEmptyDirectories(dir: string, isRoot = true): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const child = join(dir, name);
    if (statSync(child).isDirectory()) removeEmptyDirectories(child, false);
  }
  if (!isRoot && readdirSync(dir).length === 0) rmdirSync(dir);
}

// isSide
// A frame side: a whole number of pixels from 1 to MAX_SIDE.
function isSide(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_SIDE;
}

// isStaticChild
// One static child as sent: an identifier tag and string attributes with identifier names.
function isStaticChild(value: unknown): value is TestRunWidgetFrame['staticChildren'][number] {
  return (
    isRecord(value) &&
    typeof value.tag === 'string' &&
    IDENTIFIER.test(value.tag) &&
    isRecord(value.attributes) &&
    Object.entries(value.attributes).every(([name, text]) => IDENTIFIER.test(name) && typeof text === 'string')
  );
}

// isRecord
// Whether a parsed value is a plain JSON object.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
