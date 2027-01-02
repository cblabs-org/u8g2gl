/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/insert-element.ts
 * Purpose: What dropping a Palette tag on the canvas writes: one new element,
 *          in the right container, at the drop point, with a valid generated
 *          name and just enough attributes to validate and be seen — or, when
 *          no such element would validate, a refusal saying why. Deciding this
 *          apart from the pointer lets every rule be tested on text.
 * Description: The plan, in order:
 *              - **Container:** the innermost element under the drop point
 *                that already has element children in the XML — children that
 *                are elements the registry knows, not `<style>` or bindings —
 *                else the screen's `<view>` (a widget manifest's, in widget
 *                context). Deterministic and needing no
 *                manifest flag: a label never gains a child from a drop.
 *              - **Position:** the drop point relative to that container's
 *                corner — the corner its existing children are placed from —
 *                rounded to integers by the caller.
 *              - **Attributes:** `name` (`element-names.ts`); `x`, `y`,
 *                `width`, `height` where the manifest declares them, the size
 *                at its manifest default; for a project widget, its first
 *                usage's size, else its content's reach (ui_spec §7.2); for
 *                an element written with a font, that font's height, so its
 *                text shows whole; for a built-in whose manifest gives a
 *                starting size, that; else {@link INSERT_SIZE}; then every
 *                prop the manifest marks required, at its default or the
 *                simplest value of its type (`font`: the first global font;
 *                `image`, `style`, `subject`: the first declared, else left
 *                out so the validator says why).
 *              - **A font, when the project declares none:**
 *                `DEFAULT_LABEL_FONT`, which the plan also declares in
 *                `globals.xml` (`declareFont`), so the label is accepted rather
 *                than refused for an undeclared font. That is two edits in two
 *                documents, the `<builtin>` first, each undone in its own
 *                document (ui_spec §14), as *Browse fonts…* does; globals.xml
 *                is created if the project has none.
 *              - **Options:** an element that chooses from options starts with
 *                {@link INSERT_OPTIONS}, and a list is tall enough for them.
 *              - **Endpoints and radii:** a required `int` the resolver reads
 *                as a point or a length (its extras, not a list of names) is
 *                seeded so the element spans {@link INSERT_SIZE} from the drop
 *                point; any other required `int` is 0.
 *              - **Validation:** the project with the insert is run through the
 *                live pipeline (`added-errors.ts`); an error the current text
 *                does not already have refuses the drop, with that error's
 *                message as the reason.
 *              - **Focus:** a control dropped on a screen joins the end of its
 *                focus ring, in the same edit, so one undo takes back both.
 *              The element goes in as its container's last child, so it is
 *              drawn on top, through the CST's `insertElement`, which copies
 *              the siblings' indentation.
 *
 * Exports:
 * - INSERT_SIZE:      The size an inserted element gets when its manifest gives none
 * - INSERT_OPTIONS:   The options an inserted selector or list starts with
 * - INSERT_POINTS:    The corners an inserted polygon starts with
 * - InsertRequest:    What a drop reads
 * - InsertPlan:       The edit and the new name, or the refusal
 * - planInsert():     Plan one drop
 */

import { applyEdits, encodeAttributeValue, insertElement, parseCst, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import type { EffectiveManifest, ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { createScreenPipeline, findOrientedDisplay, type ResolvedElement } from '@u8g2gl/core/resolver/index.js';
import { contentExtent, previewFrameCap, previewWidget, widgetUsages } from '@u8g2gl/core/preview/index.js';
import type { Globals } from '@u8g2gl/core/schema/globals.js';
import type { ImageSizes } from '@u8g2gl/core/images/index.js';
import { exactImageProp, propBoundsOf, type PropDef } from '@u8g2gl/core/schema/widget-manifest.js';
import { DEFAULT_LABEL_FONT } from '@u8g2gl/core/fonts/index.js';
import { addedErrors, runAgain } from './added-errors';
import { nextElementName, projectNames } from '../documents/element-names';
import { fontHeight } from '../fonts/font-height';
import { withControlsJoined } from '../panel/focus-ring';
import { GLOBALS_PATH, withBuiltinFont } from '../forms/globals-file';
import type { CompiledAssets, Rect, TextPipelineResult } from '../pipeline/live-pipeline';
import { pickTarget } from '../project/active-target';
import { ProjectModelCache } from '../project/project-model';

/**
 * The size, in device pixels, an inserted element is given on an axis its
 * manifest gives no default or starting size for: visible, grabbable by its
 * handles, and one 8-pixel tile high. An element written with a font takes the
 * font's height instead.
 */
export const INSERT_SIZE = { width: 16, height: 8 } as const;

/** The options an inserted selector or list starts with, for the author to change. */
export const INSERT_OPTIONS = 'One|Two|Three';

/** What one with an icon for each option starts with: captions, and the font's characters that are a house, a cog and a bell. */
export const INSERT_ICONS = { options: 'Home|Settings|Alerts', characters: 'DBA', font: 'u8g2_font_open_iconic_embedded_4x_t' } as const;

/** The corners an inserted polygon starts with: a pentagon, for the author to pull about. */
export const INSERT_POINTS = '8,0 16,6 13,15 3,15 0,6';

/** The rows of {@link INSERT_OPTIONS} an inserted list shows, and what each adds to the font's height. */
const CHOICE_ROWS = 3;
const CHOICE_ROW_GAP = 2;

// startSize
// The size an element dropped on the canvas takes before its font or image is
// known (ui_spec §7.2). A built-in's is its manifest's starting size, or
// INSERT_SIZE on an axis it gives none for. A project widget's is its first
// usage's, so a second instance matches the first; else the reach its
// <view>'s content takes in a frame the size of the cap, where content tied to
// an edge takes the whole of that axis; else INSERT_SIZE on an axis with
// nothing to measure.
//   tag  — the element dropped
//   base — the run the drop is planned against
function startSize(tag: string, base: TextPipelineResult): { readonly width: number; readonly height: number } {
  // --- Step 1: Only a project's own widget has usages or content to measure ---
  const { model } = base;
  const manifest = model.manifests.get(tag);
  if (manifest?.origin !== 'project') {
    return { width: manifest?.api.startWidth ?? INSERT_SIZE.width, height: manifest?.api.startHeight ?? INSERT_SIZE.height };
  }

  // --- Step 2: Its first usage with a resolved size ---
  const display = findOrientedDisplay(base.target, model.catalogue);
  const pipeline = createScreenPipeline({ globals: model.globals, screens: model.screens, manifests: model.manifests, ...(display !== undefined ? { display } : {}) });
  const usage = widgetUsages(pipeline, model.manifests, tag).find((candidate) => candidate.width !== undefined && candidate.height !== undefined);
  if (usage?.width !== undefined && usage.height !== undefined) return { width: usage.width, height: usage.height };

  // --- Step 3: Its content's reach in a frame the size of the cap ---
  if (manifest.view === undefined) return INSERT_SIZE;
  const cap = previewFrameCap(model);
  const extent = contentExtent(previewWidget({ model, widget: tag, frame: cap, ...(base.target !== undefined ? { target: base.target } : {}) }));
  return {
    width: extent.anchored.horizontal ? cap.width : extent.right > 0 ? extent.right : INSERT_SIZE.width,
    height: extent.anchored.vertical ? cap.height : extent.bottom > 0 ? extent.bottom : INSERT_SIZE.height,
  };
}

/** What a drop reads. */
export interface InsertRequest {
  /** The tag dropped. */
  readonly tag: string;
  /** The file the canvas draws: a screen, or a widget manifest in widget context. */
  readonly file: string;
  /** The drop point in device pixels, integers. */
  readonly x: number;
  readonly y: number;
  /** Every project document's current text. */
  readonly texts: ReadonlyMap<string, string>;
  /** The latest pipeline run of those texts: its model, diagnostics, rectangles and placements. */
  readonly base: TextPipelineResult;
  /** The compiled assets that run used. */
  readonly assets: CompiledAssets | undefined;
  /** The locked elements' names: the canvas passes over them, so none takes the new element. */
  readonly locked?: ReadonlySet<string>;
}

/**
 * The outcome of a drop: one edit and the element's name, or why not. An
 * insert that uses a font the project does not declare names it in
 * `declareFont`: the caller adds it to `globals.xml` before the edit.
 */
export type InsertPlan =
  | { readonly kind: 'insert'; readonly name: string; readonly text: string; readonly edits: readonly TextEdit[]; readonly declareFonts: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: string };

// widgetChildren
// An element's children that are elements the registry knows: what makes it a
// container in the XML. `<style>`, bindings and events are not.
function widgetChildren(element: CstElement, registry: ManifestRegistry): CstElement[] {
  return element.children.filter((child): child is CstElement => child.kind === 'element' && registry.has(child.name));
}

// nameOf
// An element's written `name`, if any.
function nameOf(element: CstElement): string | undefined {
  return element.attributes.find((attr) => attr.name === 'name')?.value;
}

// contains
// Whether device pixel (x, y) is inside `rect`, half-open as it is drawn.
function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height;
}

// innermostContainer
// The deepest element under (x, y) that already has element children, or
// undefined for none. Depth-first, so a nested container wins over its parent.
//   element  — the subtree's root (the `<view>` to start)
//   registry — what counts as an element child
//   bounds   — the drawn rectangles by name
//   locked   — the locked names, which hold nothing new
function innermostContainer(element: CstElement, registry: ManifestRegistry, bounds: ReadonlyMap<string, Rect>, locked: ReadonlySet<string>, x: number, y: number): CstElement | undefined {
  let found: CstElement | undefined;
  for (const child of widgetChildren(element, registry)) {
    const name = nameOf(child);
    if (name !== undefined && locked.has(name)) continue;
    const rect = name === undefined ? undefined : bounds.get(name);
    const inner = innermostContainer(child, registry, bounds, locked, x, y);
    if (inner !== undefined) found = inner;
    else if (rect !== undefined && contains(rect, x, y) && widgetChildren(child, registry).length > 0) found = child;
  }
  return found;
}

// simplestValue
// A required prop's value with no manifest default: the simplest of its type.
// Undefined when the project declares nothing of a kind it names, so the
// attribute is left out and the validator says what is missing.
//   prop    — the prop
//   globals — the project's declarations
function simplestValue(prop: PropDef, globals: Globals): string | undefined {
  switch (prop.type) {
    case 'int':
    case 'time':
      // The number nearest 0 that the prop takes.
      return String(Math.max(0, propBoundsOf(prop).min ?? 0));
    case 'bool':
      return 'false';
    case 'enum':
      return prop.values?.split(',')[0]?.trim() ?? '';
    case 'color':
      // Drawn lit: on a monochrome display 1 is the colour that shows.
      return '1';
    case 'font':
      // With none declared, the default, which the insert declares too.
      return globals.fonts[0]?.name ?? DEFAULT_LABEL_FONT;
    case 'image':
      return globals.images[0]?.name;
    case 'style':
      return globals.styles[0]?.name;
    case 'subject':
      return globals.subjects[0]?.name;
    case 'points':
      return INSERT_POINTS;
    default:
      return '';
  }
}

// attributesFor
// The new element's attributes in the order they are written: name, the
// rectangle the manifest declares, then its required props. One written with a
// font is that font's height, since a label or a button shows nothing outside
// its box; a font whose height is not known leaves `size`.
//   manifest — the element's effective manifest
//   name     — its generated name
//   x, y     — its position in its container
//   globals  — the project's declarations
//   size     — the size when the manifest declares no default (startSize())
//   assets   — the compiled assets, which a `<bdf>` font's height is read from
//   images   — the declared images' sizes, which an image element takes
function attributesFor(
  manifest: EffectiveManifest,
  name: string,
  x: number,
  y: number,
  globals: Globals,
  size: { readonly width: number; readonly height: number },
  assets: CompiledAssets | undefined,
  images: ImageSizes | undefined,
): [string, string][] {
  const declared = (attribute: string): PropDef | undefined => manifest.api.props.find((prop) => prop.name === attribute);
  // The required props first: the font among them decides the height.
  const required: [string, string][] = [];
  let { width, height } = size;
  for (const prop of manifest.api.props) {
    if (prop.required !== true || ['name', 'x', 'y', 'width', 'height'].includes(prop.name)) continue;
    const value = prop.default ?? simplestValue(prop, globals);
    if (value === undefined) continue;
    required.push([prop.name, value]);
    if (prop.type === 'font' && manifest.origin !== 'project' && manifest.api.startHeight === undefined) height = fontHeight(value, globals.fonts, assets) ?? height;
    // An image element is its image's size.
    const image = prop === exactImageProp(manifest.api.props) ? images?.get(value) : undefined;
    if (image !== undefined) ({ width, height } = image);
  }
  // One that chooses from options starts with some: a list, which may hold rows
  // instead, is tall enough for all of them.
  const { choice } = manifest.api;
  const characters = manifest.api.props.find((prop) => prop.drawnIn !== undefined && choice?.icons?.includes(prop.name) === true);
  if (choice?.options !== undefined && characters?.drawnIn !== undefined && manifest.origin !== 'project') {
    required.push([choice.options, INSERT_ICONS.options], [characters.name, INSERT_ICONS.characters], [characters.drawnIn, INSERT_ICONS.font]);
  } else if (choice?.options !== undefined && manifest.origin !== 'project') {
    required.push([choice.options, INSERT_OPTIONS]);
    if (choice.rows !== undefined) height = CHOICE_ROWS * (height + CHOICE_ROW_GAP);
  }
  const attributes: [string, string][] = [['name', name]];
  const rectangle: [string, string][] = [
    ['x', String(x)],
    ['y', String(y)],
    ['width', declared('width')?.default ?? String(width)],
    ['height', declared('height')?.default ?? String(height)],
  ];
  for (const [attribute, value] of rectangle) if (declared(attribute) !== undefined) attributes.push([attribute, value]);
  return [...attributes, ...required];
}

// findResolved
// The resolved element written with `name`, at any depth.
function findResolved(elements: readonly ResolvedElement[], name: string): ResolvedElement | undefined {
  for (const element of elements) {
    if (element.node.attributes.name === name) return element;
    const inner = findResolved(element.children, name);
    if (inner !== undefined) return inner;
  }
  return undefined;
}

// seedExtras
// Required endpoints and radii, written as 0 in a first draft, set from what
// the resolver reads them as: points spread over INSERT_SIZE from (x, y) — the
// first at the drop point, the next at the far corner, the third back under
// the first, so a line runs corner to corner and a triangle is not collinear —
// and lengths at half the size along the axes they span.
//   texts      — the project with the draft
//   targetName — the active target, whose display the extras are spread over
//   name       — the new element
//   x, y     — its position in its container
//   seeded   — the attributes written as 0 that may be seeded; rewritten in place
function seedExtras(texts: ReadonlyMap<string, string>, targetName: string | undefined, name: string, x: number, y: number, seeded: [string, string][]): void {
  const model = new ProjectModelCache().build(texts);
  const display = findOrientedDisplay(pickTarget(model.project.targets, targetName), model.catalogue);
  const pipeline = createScreenPipeline({ globals: model.globals, screens: model.screens, manifests: model.manifests, ...(display !== undefined ? { display } : {}) });
  const resolved = pipeline.resolution.screens.map((screen) => findResolved(screen.elements, name)).find((element) => element !== undefined);
  const index = { horizontal: 0, vertical: 0 };
  for (const extra of resolved?.extras ?? []) {
    const entry = seeded.find(([attribute]) => attribute === extra.attribute);
    if (entry === undefined) continue;
    if (extra.kind === 'point' && extra.axis !== undefined) {
      const i = index[extra.axis]++;
      entry[1] = extra.axis === 'horizontal' ? String(x + (i % 2 === 1 ? INSERT_SIZE.width - 1 : 0)) : String(y + (i === 0 ? 0 : INSERT_SIZE.height - 1));
    } else if (extra.kind === 'length') {
      const spans = extra.spans ?? [];
      const half = Math.min(...spans.map((axis) => (axis === 'horizontal' ? INSERT_SIZE.width : INSERT_SIZE.height) / 2));
      entry[1] = String(Number.isFinite(half) ? half : INSERT_SIZE.height / 2);
    }
  }
}

/**
 * @brief Plans one drop of a Palette tag on the canvas.
 *
 * @param request The tag, the drop point and the project as it is now.
 * @return The edit to the screen's text and the element's name, or the reason
 *         nothing is inserted.
 */
export function planInsert(request: InsertRequest): InsertPlan {
  // --- Step 1: The element, and the screen it is dropped on ---
  const { tag, file, base } = request;
  const registry = base.model.manifests;
  const manifest = registry.get(tag);
  if (manifest === undefined) return { kind: 'refused', reason: `<${tag}> is not an element this project knows` };
  const text = request.texts.get(file);
  const cst = text === undefined ? undefined : parseCst(text, file).cst;
  // A screen's <view>, or a widget manifest's in widget context (ui_spec §7.2).
  const root = cst?.root;
  const view = root?.name === 'screen' || root?.name === 'widget' ? root.children.find((child): child is CstElement => child.kind === 'element' && child.name === 'view') : undefined;
  if (text === undefined || cst === undefined || view === undefined) return { kind: 'refused', reason: `${file} has no <view> to insert into` };

  // --- Step 2: The container, and the corner its children are placed from ---
  const container = innermostContainer(view, registry, base.bounds, request.locked ?? new Set(), request.x, request.y) ?? view;
  let origin = { x: 0, y: 0 };
  if (container !== view) {
    const sibling = widgetChildren(container, registry)
      .map((child) => nameOf(child))
      .map((name) => (name === undefined ? undefined : base.placements.get(name)))
      .find((placement) => placement !== undefined);
    const own = base.bounds.get(nameOf(container) ?? '');
    origin = sibling?.origin ?? (own === undefined ? origin : { x: own.x, y: own.y });
  }
  // One that starts at a size of its own is kept whole inside what it is dropped
  // in, so a menu as large as the display can be dropped anywhere on it.
  const display = findOrientedDisplay(base.target, base.model.catalogue);
  const room = container === view ? (root?.name === 'screen' ? display : undefined) : base.bounds.get(nameOf(container) ?? '');
  const starts = manifest.origin !== 'project' && (manifest.api.startWidth !== undefined || manifest.api.startHeight !== undefined);
  const wanted = startSize(tag, base);
  const size = !starts || room === undefined ? wanted : { width: Math.min(wanted.width, room.width), height: Math.min(wanted.height, room.height) };
  const fitted = (at: number, length: number, limit: number | undefined): number => (!starts || limit === undefined ? at : Math.max(0, Math.min(at, limit - length)));
  const x = fitted(request.x - origin.x, size.width, room?.width);
  const y = fitted(request.y - origin.y, size.height, room?.height);

  // --- Step 3: The attributes, a draft of the text, and its seeded extras ---
  const name = nextElementName(tag, projectNames(base.model));
  const attributes = attributesFor(manifest, name, x, y, base.model.globals, size, request.assets, base.model.imageSizes);
  // Last, so that it is drawn on top, but before the view's focus ring, which is no element.
  const children = container.children.filter((child): child is CstElement => child.kind === 'element');
  const ringAt = children.findIndex((child) => child.name === 'focus_ring');
  const index = ringAt < 0 ? children.length : ringAt;
  const editsFor = (): TextEdit[] =>
    insertElement(cst, container, index, `<${tag} ${attributes.map(([attribute, value]) => `${attribute}="${encodeAttributeValue(value, '"')}"`).join(' ')} />`);
  // A font the element starts with and the project does not declare is
  // declared too: globals.xml with it is part of what is checked.
  const isFontProp = (attribute: string): boolean => manifest.api.props.some((prop) => prop.name === attribute && prop.type === 'font');
  const declared = new Set(base.model.globals.fonts.map((font) => font.name));
  const declareFonts = [...new Set(attributes.flatMap(([attribute, value]) => (isFontProp(attribute) && !declared.has(value) ? [value] : [])))];
  let globals: string | undefined;
  for (const font of declareFonts) {
    globals = withBuiltinFont(globals ?? request.texts.get(GLOBALS_PATH), font);
    if (globals === undefined) return { kind: 'refused', reason: `globals.xml cannot be read, so ${font} cannot be declared in it` };
  }
  const textsWith = (edits: readonly TextEdit[]): Map<string, string> =>
    new Map([...request.texts, ...(globals === undefined ? [] : ([[GLOBALS_PATH, globals]] as const)), [file, applyEdits(text, edits)]]);
  const required = attributes.filter(([attribute]) => manifest.api.props.some((prop) => prop.name === attribute && prop.required === true && prop.type === 'int' && prop.default === undefined));
  // The active target: the one the base run, and so the canvas, was resolved against.
  const targetName = base.target?.name;
  if (required.length > 0) seedExtras(textsWith(editsFor()), targetName, name, x, y, required);
  const edits = withControlsJoined(text, file, editsFor(), registry);

  // --- Step 4: Refused if the project with it has an error it does not have now ---
  const [added] = addedErrors(base, runAgain(base, request.assets, file, textsWith(edits)));
  if (added !== undefined) return { kind: 'refused', reason: added.message };
  return { kind: 'insert', name, text, edits, declareFonts };
}
