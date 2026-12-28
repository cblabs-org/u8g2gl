/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/render/draw-screens.ts
 * Purpose: Draws a built project's screens in the framework's editor Wasm: the
 *          part of `u8g2gl render` between a build that succeeded and files on
 *          disk.
 * Description: The scene, the declared values, the order the module is called
 *              in, font and image injection and the elements' rectangles are
 *              all core's (`src/core/canvas/`), which the designer's canvas
 *              uses too, so a drawn frame is the canvas's.
 *
 *              Time: a screen is drawn at 0 ms, then at every millisecond up
 *              to the one asked for. The device's loop runs the screen again
 *              at each moment something is due, to the millisecond, and a
 *              scrolling label moves one step per run, so a coarser step would
 *              leave fast scrolling behind where a device has it. The wall
 *              clock is never read.
 *
 *              Focus: with an element to focus, the module runs the device's
 *              own input code before the first frame. The screen takes the
 *              focus as it does when it appears, and "next" events move it, so
 *              the highlight is the runtime's, and an element that cannot take
 *              the focus is one the runtime passes over.
 *
 * Exports:
 * - DrawInput:        A built project, the data to show and the time to draw
 * - ElementStatus:    Whether an element was drawn
 * - DrawnElement:     One element written in a screen: where it is, and whether it was drawn
 * - DrawnScreen:      One screen's frame, its elements and what to say about it
 * - CannotFocusError: The element to focus is hidden or disabled
 * - drawScreens():    Draw them
 */

import { injectAssets, projectFonts } from '../../core/canvas/inject-assets.js';
import { screenSteps, selectable, type Rect } from '../../core/canvas/drawn-elements.js';
import type { EditorModule } from '../../core/canvas/editor-module.js';
import { applyScreen, declaredValues, describeProjectScenes } from '../../core/canvas/screen-scene.js';
import type { ProjectModel } from '../../core/generator/check-project.js';
import { placeScreen } from '../../core/generator/emit/screen-model.js';
import type { RealisedScreen } from '../../core/realise/index.js';
import type { ResolvedScreen } from '../../core/resolver/index.js';
import { collectionDataJson, sampleValuesJson, type AppliedSampleSet } from '../../core/samples/sample-set.js';
import { sampleShapeOf } from '../../core/samples/sample-shape.js';
import type { GeneratedBuild } from '../build-generated.js';
import type { Frame } from './png.js';

/** `U8G2GL_EVENT_BUTTON_NEXT` (src/core/u8g2gl_types.h): moves the focus on, and does nothing else. */
const BUTTON_NEXT = 7;

/** A built project, the data to show and the time to draw. */
export interface DrawInput {
  readonly model: ProjectModel;
  /** Its build, which must have no errors. */
  readonly build: GeneratedBuild;
  /** The screens to draw, by name. */
  readonly screens: readonly string[];
  /** The element to give the focus, in the ring of each of `screens`; none has it when undefined. */
  readonly focus: string | undefined;
  readonly samples: AppliedSampleSet;
  /** Milliseconds after the screen appears. */
  readonly at: number;
  /** A built-in font's bytes by its U8G2 name. */
  readonly builtinFont: (name: string) => Uint8Array | undefined;
}

/**
 * Whether an element was drawn: `hidden` when the runtime left it out, and
 * `placeholder` when its drawing is the project's own C++, which the framework's
 * module does not have, so its box was drawn instead.
 */
export type ElementStatus = 'drawn' | 'hidden' | 'placeholder';

/** One element written in a screen: where it is, and whether it was drawn. */
export interface DrawnElement {
  readonly name: string;
  readonly tag: string;
  /** Its rectangle in display pixels; null for one with no extent. */
  readonly rect: Rect | null;
  readonly status: ElementStatus;
}

/** One screen's frame, its elements and what to say about it. */
export interface DrawnScreen {
  readonly name: string;
  /** The file it is written in. */
  readonly source: string;
  readonly frame: Frame;
  /** In draw order. */
  readonly elements: readonly DrawnElement[];
  /** What the picture does not show as the device would, one sentence each. */
  readonly notes: readonly string[];
}

/** The element to focus is hidden or disabled with the data drawn, so a device passes over it. */
export class CannotFocusError extends Error {}

/**
 * @brief Draws screens, one after another, in a started module.
 *
 * @param module The framework's editor Wasm.
 * @param input  What to draw.
 * @throws CannotFocusError when `focus` is hidden or disabled.
 * @throws Error when the module refuses a screen the build accepted, which is
 *         a fault in U8G2GL.
 */
export function drawScreens(module: EditorModule, input: DrawInput): DrawnScreen[] {
  // --- Step 1: The scene, and the fonts and images it names ---
  const { model, build } = input;
  const { realised, resolved, capacities, target } = build.result;
  if (realised === undefined || resolved === undefined || capacities === undefined || target === undefined) {
    throw new Error('The finished build has lost its element choices, geometry, capacities or target: a fault in u8g2gl, not in your project.');
  }
  const scene = JSON.stringify(
    describeProjectScenes({ model, realised, resolved, capacities, assets: build.compiledAssets, target, generator: 'render' }),
  );
  const images = [...build.compiledAssets.images].map(([name, image]) => [name, image.width, image.height, Uint8Array.from(image.bytes)] as const);
  const refusals = injectAssets(module, projectFonts(model.globals, build.compiledAssets, input.builtinFont), images);

  // --- Step 2: Each screen, with its values and rows, up to the time asked for ---
  const values = sampleValuesJson(declaredValues(model.globals), input.samples, sampleShapeOf(model).subjects);
  return input.screens.map((name): DrawnScreen => {
    const index = model.screens.findIndex((screen) => screen.name === name);
    const [realisedScreen, resolvedScreen] = [realised[index], resolved[index]];
    if (realisedScreen === undefined || resolvedScreen === undefined) throw new Error(`The build has no screen '${name}'.`);
    const source = model.screens[index]?.loc?.file ?? '';
    const { applied, rowsRefusal } = applyScreen(module, { scene, screen: name, values, rows: collectionDataJson(input.samples, source) });
    if (!applied) throw new Error(`The module that draws screens refused '${name}': ${module.lastError()}. This is a fault in u8g2gl, not in your project.`);
    if (input.focus !== undefined) giveFocus(module, name, input.focus, model.screens[index]?.view.focusRing?.entries.length ?? 0);
    const frame = frameAt(module, name, input.at);

    // --- Step 3: What was drawn, and what the picture leaves out ---
    const warning = module.lastError();
    const elements = elementsOf(module, model, realisedScreen, resolvedScreen);
    const placeholders = elements.filter((element) => element.status === 'placeholder').map((element) => element.name);
    return {
      name,
      source,
      frame,
      elements,
      notes: [
        ...refusals,
        ...(warning === '' ? [] : [warning]),
        ...(rowsRefusal === undefined ? [] : [`The sample set's rows were not applied: ${rowsRefusal}`]),
        ...(placeholders.length === 0
          ? []
          : [
              `Drawn as empty boxes, because your own C++ draws them: ${placeholders.join(', ')}. ` +
                "'u8g2gl design' draws them, once its toolchain is installed.",
            ]),
      ],
    };
  });
}

// giveFocus
// Moves the focus to an element as a device's buttons do. The input preview is
// left on, because stopping it takes the focus away; the next scene ends it.
//   module — holding the screen and its data, with nothing drawn yet
//   screen — the screen, for an error
//   name   — an element in its ring
//   stops  — how many the ring has, so how many moves can be needed
function giveFocus(module: EditorModule, screen: string, name: string, stops: number): void {
  if (!module.setPreview(true)) throw new Error(`The module that draws screens could not focus '${name}': ${module.lastError()}`);
  for (let moves = 0; moves < stops && module.inputState()?.focused !== name; moves++) {
    if (module.dispatchEvent(BUTTON_NEXT) !== 1) break;
  }
  if (module.inputState()?.focused !== name) {
    throw new CannotFocusError(
      `'${name}' on screen '${screen}' is hidden or disabled with the values drawn, so a device passes over it. ` +
        'Draw it with values that show and enable it: choose a sample set with --samples, or change them in globals.xml.',
    );
  }
}

// frameAt
// The frame a device shows `at` milliseconds after the screen appears, copied
// out of the module.
//   module — holding the screen and its data
//   name   — the screen, for an error
//   at     — milliseconds
function frameAt(module: EditorModule, name: string, at: number): Frame {
  let buffer: Uint8Array | undefined;
  for (let ms = 0; ms <= at; ms++) {
    buffer = module.renderFrame(ms);
    if (buffer === undefined) throw new Error(`The module that draws screens could not draw '${name}' at ${ms} ms: ${module.lastError()}`);
  }
  return { buffer: Uint8Array.from(buffer ?? []), ...module.displaySize() };
}

// elementsOf
// The elements written in a screen, in draw order, with the rectangles the
// designer selects them by. An instance of a widget drawn through its parts is
// one element: a placeholder when any part is, hidden when every part is.
//   module   — holding the drawn frame
//   model    — the project
//   realised — the screen's realisation
//   resolved — its geometry
function elementsOf(module: EditorModule, model: ProjectModel, realised: RealisedScreen, resolved: ResolvedScreen): DrawnElement[] {
  const steps = screenSteps(realised, placeScreen(realised, resolved, model.manifests).placements);
  const { bounds } = selectable(steps);
  const hidden = new Set(module.runtimeHidden() ?? []);
  const placeholders = new Set(module.placeholders().map((placeholder) => placeholder.name));

  const found = new Map<string, { tag: string; hidden: boolean; placeholder: boolean }>();
  steps.forEach((step, i) => {
    const element = realised.drawOrder[i]?.element.element;
    if (element === undefined) return;
    const seen = found.get(step.name);
    found.set(step.name, {
      tag: seen?.tag ?? element.instantiation[0]?.tag ?? element.node.tag,
      hidden: (seen?.hidden ?? true) && hidden.has(step.identifier),
      placeholder: (seen?.placeholder ?? false) || placeholders.has(step.identifier),
    });
  });
  return [...found].map(([name, element]) => ({
    name,
    tag: element.tag,
    rect: bounds.get(name) ?? null,
    status: element.hidden ? 'hidden' : element.placeholder ? 'placeholder' : 'drawn',
  }));
}
