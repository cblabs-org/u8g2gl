/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/preview/widget-preview.ts
 * Purpose: A widget is edited on the canvas as a screen is (ui_spec §7.2, the
 *          element context), but a widget has no display of its own: its
 *          `#parent_*` and `right=` are measured against whatever frame it is
 *          placed in. This module draws a widget in a frame without inventing
 *          a second renderer: it builds a **synthetic screen** holding one
 *          instance of the widget at 0,0, on a display the frame's size, and
 *          runs it through the very pipeline a screen takes (ui_spec §7.2) —
 *          parse output, expansion, resolution, realisation, validation and the
 *          scene description the editor Wasm applies. What the canvas shows is
 *          therefore exactly what that instance would draw on a screen.
 * Description: `previewWidget()` is isomorphic and pure: it writes nothing,
 *              and the synthetic screen exists only in the model it builds,
 *              never in the project model `generate` reads, so generated output
 *              cannot change. It returns:
 *              - the scene, when the model can be described;
 *              - each drawn element in draw order, with its placement and the
 *                element **as written in the manifest** it belongs to (the
 *                element itself, or the outermost instance written in the
 *                manifest it was expanded through), so the designer hit-tests,
 *                selects and edits by manifest location, never by a mangled
 *                identifier;
 *              - the diagnostics located in the manifest that the template
 *                itself fixes (ui_spec §7.2). One that names the synthetic
 *                instance is about the preview's frame, not the widget, and is
 *                dropped, unless the caller names the frame (`frameLabel`):
 *                then an element placed past the frame's edge is reported,
 *                at the element's line and naming that frame, as an overflow
 *                on a screen is; a saved frame is a fixed size, so its overflow
 *                is the author's to see. One fixed by the template reads word
 *                for word as the project's own run reports it, so a caller
 *                merging the two reports it once.
 *
 *              The frame is clamped by `previewFrameCap()`: at least 1×1, and
 *              at most the largest width and the largest height among the
 *              displays the project's targets declare, oriented, so a free
 *              frame can never ask the editor Wasm for a buffer no target
 *              could need. With no known display the cap is
 *              {@link FALLBACK_FRAME_CAP}; such a project has no scene anyway.
 *
 *              The synthetic names are {@link PREVIEW_SCREEN_NAME} and
 *              {@link PREVIEW_INSTANCE_NAME}. They are valid §13.4 names, so
 *              the identifier checks raise nothing about them, and they cannot
 *              collide with an author's: the synthetic model holds no screen
 *              but this one, so there is no other screen or screen-level
 *              element to collide with, and the widget's own elements are
 *              prefixed by the instance's name as on any screen.
 *
 * Exports:
 * - PREVIEW_SCREEN_NAME, PREVIEW_INSTANCE_NAME: The synthetic names
 * - FALLBACK_FRAME_CAP:   The cap when no target's display is known
 * - WidgetFrame:          A preview frame's size
 * - PreviewElement:       One drawn element of a preview, located in the manifest
 * - WidgetPreviewInput:   What a preview needs
 * - WidgetPreview:        What it produces
 * - previewFrameCap():    The largest frame a project's targets allow
 * - clampFrame():         A frame held to the cap
 * - previewWidget():      Build and run the synthetic screen for one widget
 * - previewScreen():      That synthetic screen, on its own
 * - previewScreenXml():   A synthetic screen as a screen file's text, for a test run
 * - ContentExtent:        How far a widget's own elements reach in its frame
 * - contentExtent():      That extent, for growing a free frame and sizing a drop
 */

import type { CompileProjectAssetsResult } from '../assets/index.js';
import { checkProject, type ProjectModel } from '../generator/check-project.js';
import { describeScenes } from '../generator/emit/scene.js';
import { placeScreen, type Placement } from '../generator/emit/screen-model.js';
import { GENERATE_REFUSAL_POLICY } from '../generator/generate.js';
import { computeCapacities, realiseScreens, type RealisationResult, type RealisedScreen } from '../realise/index.js';
import { createScreenPipeline, type ScreenPipeline } from '../resolver/pipeline.js';
import { drawnExtent } from '../resolver/drawn-extent.js';
import { findOrientedDisplay, isCentringOn, type OrientedDisplay, type ResolvedElement } from '../resolver/resolve.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import type { Target } from '../schema/project.js';
import type { Screen } from '../schema/screen.js';
import type { SourceLocation } from '../schema/source-location.js';
import type { StaticChild, WidgetNode } from '../schema/widget-node.js';
import { drawnModel } from './stand-ins.js';

/** The synthetic screen's name. Never written, never shown in the project. */
export const PREVIEW_SCREEN_NAME = 'widget_preview';

/** The synthetic instance's name, which prefixes the widget's elements' identifiers. */
export const PREVIEW_INSTANCE_NAME = 'preview';

/** The frame cap when no target declares a display the catalogue knows. */
export const FALLBACK_FRAME_CAP: WidgetFrame = { width: 256, height: 256 };

/** A preview frame's size in pixels. */
export interface WidgetFrame {
  readonly width: number;
  readonly height: number;
}

/** One element the preview draws, in draw order. */
export interface PreviewElement {
  /** Its identifier in the scene (mangled, §13.4). */
  readonly identifier: string;
  /**
   * The element written in the manifest that it belongs to: itself, or the
   * outermost instance written in the manifest that it was expanded through.
   * Its `name` as written; empty for the synthetic instance, which is the
   * frame and belongs to no manifest element.
   */
  readonly name: string;
  /** Where that element is written in the manifest; absent for the synthetic instance. */
  readonly loc?: SourceLocation;
  /** Whether it is that written element itself, rather than something expanded inside it. */
  readonly own: boolean;
  /** Its placement in the frame's device space, when it was placed. */
  readonly placement?: Placement;
}

/** Everything {@link previewWidget} needs. */
export interface WidgetPreviewInput {
  /** The project as loaded: its manifests, globals and targets. Its screens are not drawn. */
  readonly model: ProjectModel;
  /** The widget's tag, e.g. `status_bar`. */
  readonly widget: string;
  /** The frame to draw it in; clamped to {@link previewFrameCap}. */
  readonly frame: WidgetFrame;
  /**
   * Prop values by prop name, as an instance would write them. A prop not
   * given takes its default, exactly as an instance that omits it.
   */
  readonly values?: ReadonlyMap<string, string>;
  /**
   * Static children for the instance (`<column>`, §6.5), as a usage writes
   * them; none when absent. They configure a widget as its props do.
   */
  readonly staticChildren?: readonly StaticChild[];
  /** The target whose fonts, styles and checks apply; absent draws nothing. */
  readonly target?: Target;
  /** The project's compiled images and fonts, for the scene; absent describes no scene. */
  readonly assets?: Pick<CompileProjectAssetsResult, 'images' | 'fonts'>;
  /** The stamp's generator field in the scene; the scene's readers ignore it. */
  readonly generator?: string;
  /**
   * The frame as an overflow names it, closing the diagnostic's
   * instantiation chain: e.g. `the saved frame 'narrow' of <status_bar>,
   * 96×12`. The preview adds the closing `)` itself. Given, an element placed
   * past the frame's edge is reported at its line, naming this frame;
   * absent, it is dropped with the frame's other diagnostics.
   */
  readonly frameLabel?: string;
}

/** A widget drawn in one frame. */
export interface WidgetPreview {
  /** The frame actually drawn, after the cap. */
  readonly frame: WidgetFrame;
  /** The manifest file the widget is written in; undefined for a framework element. */
  readonly manifestFile: string | undefined;
  /** The synthetic screen, holding one instance of the widget at 0,0. */
  readonly screen: Screen;
  /** That screen's expansion and resolution, against a display the frame's size. */
  readonly pipeline: ScreenPipeline;
  /** What every element of it becomes. */
  readonly realisation: RealisationResult;
  /** The synthetic screen as drawn: as realised, or with stand-ins for what is missing. */
  readonly realised: RealisedScreen | undefined;
  /** The scene the editor Wasm applies; undefined when it cannot be described. */
  readonly scene: { readonly [key: string]: unknown } | undefined;
  /** Each drawn element, in draw order. */
  readonly elements: readonly PreviewElement[];
  /** The manifest's diagnostics the template fixes, deduplicated and in check order. */
  readonly diagnostics: readonly Diagnostic[];
  /** Errors in the whole synthetic model, which decide whether a scene could be described. */
  readonly errors: number;
  /**
   * Whether an element was placed past the frame's edge, in this frame: an
   * overflow about the synthetic instance, reported only with a
   * {@link WidgetPreviewInput.frameLabel} and otherwise dropped.
   */
  readonly frameOverflow: boolean;
}

/**
 * @brief The largest frame a project's targets allow a preview to ask for.
 *
 * @param model The project; its targets' displays are looked up in its catalogue.
 * @return The largest oriented width and the largest oriented height among the
 *         targets' displays, each on its own axis; {@link FALLBACK_FRAME_CAP}
 *         when no target's display is known.
 */
export function previewFrameCap(model: Pick<ProjectModel, 'project' | 'catalogue'>): WidgetFrame {
  const displays = model.project.targets
    .map((target) => findOrientedDisplay(target, model.catalogue))
    .filter((display): display is OrientedDisplay => display !== undefined);
  if (displays.length === 0) return FALLBACK_FRAME_CAP;
  return {
    width: Math.max(...displays.map((display) => display.width)),
    height: Math.max(...displays.map((display) => display.height)),
  };
}

/**
 * @brief A frame held to a cap: whole pixels, at least 1×1, at most the cap.
 *
 * A non-finite size (NaN from an empty stepper, say) takes the cap's.
 */
export function clampFrame(frame: WidgetFrame, cap: WidgetFrame): WidgetFrame {
  const clamp = (value: number, max: number): number => (Number.isFinite(value) ? Math.min(max, Math.max(1, Math.round(value))) : max);
  return { width: clamp(frame.width, cap.width), height: clamp(frame.height, cap.height) };
}

/**
 * @brief Draws one widget in one frame, through the pipeline a screen takes.
 *
 * @param input The project, the widget, the frame, the prop values, the target
 *              and the compiled assets.
 * @return The synthetic screen's pipeline, realisation and scene, the drawn
 *         elements located in the manifest, and the manifest's diagnostics.
 *         Writes nothing and never throws for user input; it throws only if
 *         the scene emitter refuses a model with no error, which is a defect.
 */
export function previewWidget(input: WidgetPreviewInput): WidgetPreview {
  const { model, widget } = input;

  // --- Step 1: The frame, held to what the project's displays allow ---
  const frame = clampFrame(input.frame, previewFrameCap(model));
  const manifestFile = model.manifests.get(widget)?.loc?.file;

  // --- Step 2: One instance at 0,0 the frame's size, on a synthetic screen ---
  const screen = previewScreen(widget, frame, input.values, PREVIEW_SCREEN_NAME, input.staticChildren);
  const synthetic: ProjectModel = { ...model, screens: [screen] };

  // --- Step 3: Expand and resolve against a display the frame's size ---
  const display: OrientedDisplay = { width: frame.width, height: frame.height, rotation: 'R0', native: { ...frame } };
  const pipeline = createScreenPipeline({ globals: model.globals, screens: [screen], manifests: model.manifests, display });
  const realisation = realiseScreens({ globals: model.globals, manifests: model.manifests, expansion: pipeline.expansion });

  // --- Step 4: Validate the synthetic model as the live pipeline validates a project ---
  const checked = checkProject(synthetic, GENERATE_REFUSAL_POLICY, input.target, pipeline, realisation);
  const diagnostics = manifestDiagnostics(checked.diagnostics, manifestFile, widget, input.frameLabel);
  const frameOverflow = checked.diagnostics.some((d) => d.code === DIAGNOSTIC_CODES.OUT_OF_BOUNDS && d.message.endsWith(syntheticSuffix(widget)));

  // --- Step 5: The scene, and each drawn element located in the manifest ---
  // Drawn with stand-ins for a missing element or subject (stand-ins.ts),
  // which the diagnostics above have already reported.
  const drawn = checked.errors === 0 ? undefined : drawnModel({ globals: model.globals, manifests: model.manifests, screens: model.screens.map((s) => s.name), expansion: pipeline.expansion, display });
  const manifests = drawn?.manifests ?? model.manifests;
  const realisedScreens = (drawn?.realisation ?? realisation).screens;
  const resolvedScreens = drawn?.resolved ?? pipeline.resolution.screens;
  const realised = realisedScreens[0];
  const resolved = resolvedScreens[0];
  let scene: { readonly [key: string]: unknown } | undefined;
  let elements: PreviewElement[] = [];
  if (input.target !== undefined && input.assets !== undefined && realised !== undefined && resolved !== undefined) {
    try {
      const capacities = computeCapacities({
        globals: model.globals,
        screens: realisedScreens,
        resolved: resolvedScreens,
        manifests,
      });
      scene = describeScenes({
        project: {
          project: model.project,
          globals: model.globals,
          screens: [screen],
          capacities,
          manifests,
          images: input.assets.images,
          compiledFonts: input.assets.fonts,
          bdfLicenceFiles: new Map(),
          stamp: '',
        },
        realised: realisedScreens,
        resolved: resolvedScreens,
        manifests,
        generated: { source: 'u8g2gl.xml', schema: model.project.schema, generator: input.generator ?? 'preview', target: input.target.name },
      });
      elements = drawnElements(realised, placeScreen(realised, resolved, manifests).placements);
    } catch (error) {
      // As the live pipeline: only a model with errors may be refused.
      if (checked.errors === 0) throw error;
      scene = undefined;
      elements = [];
    }
  }

  return { frame, manifestFile, screen, pipeline, realisation, realised, scene, elements, diagnostics, errors: checked.errors, frameOverflow };
}

/**
 * @brief The synthetic screen a preview draws: one instance of the widget at
 *        0,0, the frame's size, with the prop values given.
 *
 * The frame's geometry is written after the prop values, so a prop named like
 * a geometry attribute cannot move the instance off the frame. Shared with
 * the collections' lookup (`previewCollections()`) and a test run of a widget,
 * so all three see the one instance the canvas draws.
 *
 * @param widget The widget's tag.
 * @param frame  The frame, already clamped.
 * @param values Prop values by name; a prop not given takes its default.
 * @param name   The screen's name; {@link PREVIEW_SCREEN_NAME} by default.
 * @param staticChildren The instance's static children, as a usage writes them; none by default.
 */
export function previewScreen(
  widget: string,
  frame: WidgetFrame,
  values: ReadonlyMap<string, string> = new Map(),
  name: string = PREVIEW_SCREEN_NAME,
  staticChildren: readonly StaticChild[] = [],
): Screen {
  const attributes: Record<string, string> = { name: PREVIEW_INSTANCE_NAME };
  for (const [prop, value] of values) attributes[prop] = value;
  Object.assign(attributes, { x: '0', y: '0', width: String(frame.width), height: String(frame.height) });
  const instance: WidgetNode = { tag: widget, attributes: attributes as WidgetNode['attributes'], styleOverrides: {}, children: [...staticChildren] };
  return { name, view: { children: [instance] } };
}

/**
 * @brief A synthetic screen as a screen file's text: what a test run of a
 *        widget writes into its staged copy of the project, so the firmware
 *        target generates exactly the instance the canvas previews.
 *
 * The attributes are written in the screen's own order (`previewScreen()`
 * puts the name first, then the prop values, then the frame's geometry), each
 * escaped, and each static child as an element of its own.
 *
 * @param screen A synthetic screen from {@link previewScreen}.
 * @return The file's text, with an XML declaration and a final newline.
 */
export function previewScreenXml(screen: Screen): string {
  const attributes = (values: Readonly<Record<string, unknown>>): string =>
    Object.entries(values)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      .map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
      .join('');
  // --- Step 1: The screen and its view ---
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<screen name="${escapeXml(screen.name)}">`, '    <view>'];
  // --- Step 2: Each element, closed at once, or opened around its static children ---
  for (const child of screen.view.children) {
    if ('kind' in child) continue;
    const statics = child.children.filter((c): c is StaticChild => 'kind' in c && c.kind === 'static');
    if (statics.length === 0) {
      lines.push(`        <${child.tag}${attributes(child.attributes)} />`);
      continue;
    }
    lines.push(`        <${child.tag}${attributes(child.attributes)}>`);
    for (const item of statics) lines.push(`            <${item.tag}${attributes(item.attributes)} />`);
    lines.push(`        </${child.tag}>`);
  }
  lines.push('    </view>', '</screen>', '');
  return lines.join('\n');
}

// escapeXml
// A value as an attribute's text: the five characters XML reserves, escaped.
function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// syntheticSuffix
// How a diagnostic raised inside the synthetic instance ends: its chain's
// outermost site, which has no location (provenance.ts).
//   widget — the widget's tag
function syntheticSuffix(widget: string): string {
  return `instance '${PREVIEW_INSTANCE_NAME}' of <${widget}>)`;
}

// manifestDiagnostics
// The synthetic run's diagnostics that belong to the widget: located in its
// manifest, and not about the synthetic instance. A diagnostic raised inside
// an instance names its instantiation chain (provenance.ts), outermost
// instance last; the synthetic instance has no location, so its prose is
// exactly "instance 'preview' of <tag>" closing the message. Anything else in
// the manifest is fixed by the template and reads as the project's run reads it.
// With a frame label, an overflow about the synthetic instance is kept, its
// closing words naming the frame instead: the synthetic name means nothing to
// an author, and the frame is what they must change, or the element.
//   diagnostics  — the synthetic model's, finalised
//   manifestFile — the widget's manifest
//   widget       — its tag
//   frameLabel   — the frame as an overflow names it, if overflows are kept
function manifestDiagnostics(diagnostics: readonly Diagnostic[], manifestFile: string | undefined, widget: string, frameLabel: string | undefined): Diagnostic[] {
  if (manifestFile === undefined) return [];
  const synthetic = syntheticSuffix(widget);
  const kept: Diagnostic[] = [];
  for (const d of diagnostics) {
    if (d.file !== manifestFile) continue;
    if (!d.message.endsWith(synthetic)) kept.push(d);
    else if (frameLabel !== undefined && d.code === DIAGNOSTIC_CODES.OUT_OF_BOUNDS) {
      kept.push({ ...d, message: `${d.message.slice(0, -synthetic.length)}${frameLabel})` });
    }
  }
  return kept;
}

// drawnElements
// Each drawn element in draw order, with the element written in the manifest
// it belongs to. Expanded through the synthetic instance first, an element's
// chain is [preview, …]: the instance at depth 1, when there is one, is the
// outermost instance written in the manifest; otherwise the element is written
// in the manifest itself. The synthetic instance (an empty chain) is the frame.
//   realised   — the synthetic screen's realisation, in draw order
//   placements — placeScreen()'s placements for it
function drawnElements(realised: RealisedScreen, placements: ReadonlyMap<unknown, Placement>): PreviewElement[] {
  return realised.drawOrder.map((step): PreviewElement => {
    const expanded = step.element.element;
    const placement = placements.get(step.element);
    const chain = expanded.instantiation;
    const base = { identifier: step.element.identifier, ...(placement !== undefined ? { placement } : {}) };
    if (chain.length === 0) return { ...base, name: '', own: false };
    const outer = chain[1];
    if (outer !== undefined) {
      return { ...base, name: outer.name, ...(outer.loc ? { loc: outer.loc } : {}), own: false };
    }
    const loc = expanded.source.loc;
    return { ...base, name: expanded.name, ...(loc ? { loc } : {}), own: true };
  });
}

/** How far a widget's own elements reach in the frame they were laid out in. */
export interface ContentExtent {
  /**
   * The rightmost edge, one past the last pixel, of the elements in the
   * `<view>` that are not placed against the frame's width; 0 when none is.
   */
  readonly right: number;
  /** The same, downwards, for those not placed against its height. */
  readonly bottom: number;
  /**
   * Whether any element is placed against the frame on each axis — by
   * `right=`/`bottom=`, centring, or `#parent_*` — and so moves or stretches
   * with that edge rather than reaching a fixed distance.
   */
  readonly anchored: { readonly horizontal: boolean; readonly vertical: boolean };
}

/** The attributes that tie an element to its container's width, and to its height. */
const EDGE_TIES = {
  horizontal: { anchor: 'right', centre: 'hcenter', size: '#parent_width' },
  vertical: { anchor: 'bottom', centre: 'vcenter', size: '#parent_height' },
} as const;

/**
 * @brief How far a widget's own elements reach in a preview's frame: what
 *        grows a free frame to fit an edit, and sizes a widget dropped on a
 *        screen with no usage to copy (ui_spec §7.2).
 *
 * Only the `<view>`'s top-level elements count: a nested element is placed
 * inside one of them. An element tied to the frame's edge on an axis counts
 * on that axis as anchored, never as a reach, so it can never grow the frame
 * it follows.
 *
 * @param preview A preview, in any frame.
 * @return The reach of the untied elements, and which axes have tied ones.
 */
export function contentExtent(preview: WidgetPreview): ContentExtent {
  const instance = preview.pipeline.resolution.screens[0]?.elements[0];
  let right = 0;
  let bottom = 0;
  const anchored = { horizontal: false, vertical: false };
  for (const child of instance?.children ?? []) {
    const extent = reachOf(child, preview);
    for (const axis of ['horizontal', 'vertical'] as const) {
      if (tiedToEdge(child, axis)) {
        anchored[axis] = true;
        continue;
      }
      const end = extent[axis];
      if (end === undefined) continue;
      if (axis === 'horizontal') right = Math.max(right, end);
      else bottom = Math.max(bottom, end);
    }
  }
  return { right, bottom, anchored };
}

// tiedToEdge
// Whether an element's placement on an axis depends on its container's size:
// an anchor, centring, or a geometry value written against `#parent_*`.
//   element — a resolved top-level element of the view
//   axis    — the axis
function tiedToEdge(element: ResolvedElement, axis: 'horizontal' | 'vertical'): boolean {
  const ties = EDGE_TIES[axis];
  const attributes = element.node.attributes;
  if (typeof attributes[ties.anchor] === 'string') return true;
  if (isCentringOn(attributes[ties.centre])) return true;
  return Object.values(attributes).some((value) => typeof value === 'string' && value.includes(ties.size));
}

// reachOf
// One past the last pixel an element covers on each axis, in the frame: its
// rectangle when it has one, else what it draws.
//   element — a resolved top-level element of the view
//   preview — the preview, for the element's manifest
function reachOf(element: ResolvedElement, preview: WidgetPreview): { horizontal?: number; vertical?: number } {
  const { x, y, width, height } = element.geometry;
  if (x !== undefined && y !== undefined && width !== undefined && height !== undefined) {
    return { horizontal: x.value + width.value, vertical: y.value + height.value };
  }
  const drawn = drawnExtent(element, preview.pipeline.context.manifests.get(element.node.tag));
  return {
    ...(drawn.horizontal !== undefined ? { horizontal: drawn.horizontal.max.value + 1 } : {}),
    ...(drawn.vertical !== undefined ? { vertical: drawn.vertical.max.value + 1 } : {}),
  };
}
