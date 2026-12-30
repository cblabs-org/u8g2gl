/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/group.ts
 * Purpose: Putting elements into a container and taking them out of one
 *          without moving anything on the display (ui_spec §8): group, ungroup,
 *          and a drag into or out of a container in the element tree.
 * Description: A group is an ordinary `<u8g2gl_obj>`, so there is nothing new in
 *              the schema and any such container can be ungrouped. An element's
 *              position is relative to its container's corner, so changing the
 *              container rewrites the position by the difference between the
 *              two corners. That is only possible where the position is written
 *              as a number: one that is centred, held from the right or bottom,
 *              bound or calculated is worked out from the container, so moving
 *              it would change the picture or lose what the author wrote. The
 *              command then refuses and says which element and why.
 *
 *              Anything else that depends on the container, such as a width of
 *              `#parent_width`, is caught by the check every plan ends with:
 *              the project is run as it would be, and each element must be
 *              where it was, the same size, with no new error.
 *
 *              Ungrouping loses the container, so it is only for one that does
 *              nothing itself. A border, a style, a condition or an event on it
 *              is work the author would have to do again.
 *
 * Exports:
 * - GROUP_TAG:      The element a group is
 * - RestructureInput: The project a plan is made for
 * - Restructure:    The new text and what to select, or the refusal
 * - planGroup():    Put elements in a new container
 * - planUngroup():  Take a container's elements out of it
 * - planMoveInto(): Move elements to a place in another container
 */

import { applyEdits, indentStep, parseCst, type CstDocument, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import type { Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import { nextElementName, projectNames } from '../documents/element-names';
import type { CompiledAssets, Rect, TextPipelineResult } from '../pipeline/live-pipeline';
import { addedErrors, runAgain } from './added-errors';
import { blockFragment, blocksOf, drawnChildren, insertBlocks, minimalEdit, removeBlock, topInView, viewOf } from './element-blocks';
import { AXIS_ATTRIBUTES, findElement, planElement, termEdits, type AxisTerm } from './placement-rules';
import type { Placed } from './structure-edits';

/** The element a group is: the plain container. */
export const GROUP_TAG = 'u8g2gl_obj';

/** The attributes of a container that only say what it is called and where it is. */
const PLACING = new Set(['name', 'x', 'y', 'width', 'height', 'overflow']);

/** The project a plan is made for. */
export interface RestructureInput {
  /** The file the canvas shows. */
  readonly file: string;
  /** Every project document's current text. */
  readonly texts: ReadonlyMap<string, string>;
  /** The canvas's latest run, for its target and frame; its texts may be older. */
  readonly base: TextPipelineResult;
  /** The compiled assets that run used. */
  readonly assets: CompiledAssets | undefined;
}

/** A plan's outcome: the edits to the file's text and the names to select, or why nothing is written. */
export type Restructure =
  | { readonly kind: 'done'; readonly text: string; readonly edits: readonly TextEdit[]; readonly names: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: string };

/** A place in device pixels. */
interface Point {
  readonly x: number;
  readonly y: number;
}

/** A reason a plan stops, thrown so the steps below read straight through. */
class Refusal extends Error {}

// nameOf
// An element's written name, or its tag for one with none.
function nameOf(element: CstElement): string {
  return element.attributes.find((attr) => attr.name === 'name')?.value ?? `<${element.name}>`;
}

// attributeOf
// An element's attribute by name, if written.
function attributeOf(element: CstElement, name: string): string | undefined {
  return element.attributes.find((attr) => attr.name === name)?.value;
}

// movableTerms
// The attributes that place an element, each a plain number from its
// container's top left; refuses for any other element.
//   element   — the element
//   placement — where the run placed it
function movableTerms(element: CstElement, placement: Placement | undefined): { readonly horizontal: readonly AxisTerm[]; readonly vertical: readonly AxisTerm[] } {
  const plan = planElement(element, placement);
  const termsOf = (axis: 'horizontal' | 'vertical'): readonly AxisTerm[] => {
    const own = plan[axis];
    if (own.kind === 'refused') throw new Refusal(`in '${nameOf(element)}', ${own.reason}`);
    const { end } = AXIS_ATTRIBUTES[axis];
    if (own.terms.some((term) => term.attribute === end)) throw new Refusal(`'${nameOf(element)}' is placed from its container's ${end} edge by \`${end}\``);
    return own.terms;
  };
  return { horizontal: termsOf('horizontal'), vertical: termsOf('vertical') };
}

// shiftEdits
// The edits that keep an element where it is on the display when its
// container's corner changes.
function shiftEdits(cst: CstDocument, element: CstElement, placement: Placement | undefined, from: Point, to: Point): TextEdit[] {
  const { horizontal, vertical } = movableTerms(element, placement);
  return termEdits(cst, element, [
    ...horizontal.map((term) => ({ term, delta: from.x - to.x })),
    ...vertical.map((term) => ({ term, delta: from.y - to.y })),
  ]);
}

// cornerOf
// A container's top left on the display; undefined when it is not drawn.
function cornerOf(placement: Placement | undefined): Point | undefined {
  const x = placement?.absolute.geometry.x?.value;
  const y = placement?.absolute.geometry.y?.value;
  return x === undefined || y === undefined ? undefined : { x, y };
}

// within
// Whether one rectangle lies wholly inside another.
function within(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
}

// plan
// Runs a plan's steps against the project as it is now, then checks the
// result as the file header says: nothing moved, nothing broke.
//   input — the project
//   gone  — the names the plan removes or adds, which cannot be compared
//   steps — the new text and the names to select, or a thrown refusal
function plan(
  input: RestructureInput,
  steps: (text: string, cst: CstDocument, run: TextPipelineResult) => { readonly text: string; readonly names: readonly string[]; readonly gone?: string },
): Restructure {
  const { file, texts, base, assets } = input;
  const text = texts.get(file);
  if (text === undefined) return { kind: 'refused', reason: `${file} is not open` };
  try {
    // Run afresh: the canvas's own run may be from before an edit a moment ago.
    const before = runAgain(base, assets, file, texts);
    const made = steps(text, parseCst(text, file).cst, before);
    const after = runAgain(base, assets, file, new Map(texts).set(file, made.text));
    const added = addedErrors(before, after)[0];
    if (added !== undefined) return { kind: 'refused', reason: added.message.replace(/\.$/, '') };
    for (const [name, rect] of before.bounds) {
      if (name === made.gone) continue;
      const now = after.bounds.get(name);
      if (now === undefined || now.x !== rect.x || now.y !== rect.y || now.width !== rect.width || now.height !== rect.height) {
        return { kind: 'refused', reason: `'${name}' would move or change size, because it is worked out from its container` };
      }
    }
    return { kind: 'done', text, edits: minimalEdit(text, made.text), names: made.names };
  } catch (error) {
    if (error instanceof Refusal) return { kind: 'refused', reason: error.message };
    throw error;
  }
}

/**
 * @brief Puts the selected elements in a new container the size of what they
 *        draw, drawn where the frontmost of them was.
 *
 * @param input The project.
 * @param names The selected names.
 */
export function planGroup(input: RestructureInput, names: readonly string[]): Restructure {
  return plan(input, (text, cst, run) => {
    // --- Step 1: The elements, in one container ---
    const placed = topInView(cst, names);
    const parent = placed[0]?.parent;
    if (parent === undefined) throw new Refusal('nothing is selected');
    if (placed.some((one) => one.parent !== parent)) throw new Refusal('the elements are not all in the same container');

    // --- Step 2: The smallest box round what they draw ---
    const rects = placed.map(({ element }) => {
      const rect = run.bounds.get(nameOf(element));
      if (rect === undefined) throw new Refusal(`'${nameOf(element)}' is not drawn, so its place is not known`);
      return rect;
    });
    const x = Math.min(...rects.map((rect) => rect.x));
    const y = Math.min(...rects.map((rect) => rect.y));
    const width = Math.max(...rects.map((rect) => rect.x + rect.width)) - x;
    const height = Math.max(...rects.map((rect) => rect.y + rect.height)) - y;

    // --- Step 3: Their positions, from its corner ---
    const placementOf = (one: Placed): Placement | undefined => run.placements.get(nameOf(one.element));
    const origin = placementOf(placed[0]!)?.origin ?? { x: 0, y: 0 };
    const shifted = applyEdits(text, placed.flatMap((one) => shiftEdits(cst, one.element, placementOf(one), origin, { x, y })));

    // --- Step 4: Their text into it, after the frontmost ---
    const next = parseCst(shifted, input.file).cst;
    const inside = topInView(next, names);
    const into = inside[0]!.parent;
    const blocks = blocksOf(shifted, into);
    const taken = inside.map(({ element }) => blocks.find((block) => block.element === element)!);
    const step = indentStep(next);
    const body = taken.flatMap((block) => blockFragment(shifted, block).split('\n')).map((line) => (line === '' ? '' : step + line));
    const name = nextElementName('group', projectNames(run.model));
    // Content that may draw past its own box is cut to its container's: let it
    // through, so the group does not cut what nothing cut before.
    const spills = placed.some(({ element }) => attributeOf(element, 'overflow') === 'visible') ? ' overflow="visible"' : '';
    const open = `<${GROUP_TAG} name="${name}" x="${x - origin.x}" y="${y - origin.y}" width="${width}" height="${height}"${spills}>`;
    const fragment = [open, ...body, `</${GROUP_TAG}>`].join('\n');
    const edits = [...taken.flatMap((block) => removeBlock(next, block)), ...insertBlocks(next, into, blocks.indexOf(taken[taken.length - 1]!) + 1, fragment)];
    return { text: applyEdits(shifted, edits), names: [name] };
  });
}

// keepsOf
// Why a container is worth keeping: the first thing it does itself; undefined
// for one that only holds elements.
//   cst       — the document
//   container — the container
//   run       — the project as it is
function keepsOf(cst: CstDocument, container: CstElement, run: TextPipelineResult): string | undefined {
  const name = nameOf(container);
  if (container.name !== GROUP_TAG) return `'${name}' is a <${container.name}>, not a plain container`;
  const props = run.model.manifests.get(GROUP_TAG)?.api.props ?? [];
  const attribute = container.attributes.find((attr) => !PLACING.has(attr.name) && props.find((prop) => prop.name === attr.name)?.default !== attr.value);
  if (attribute !== undefined) return `'${name}' has \`${attribute.name}="${attribute.value}"\``;
  const other = container.children.find((child): child is CstElement => child.kind === 'element' && !drawnChildren(container).includes(child));
  if (other !== undefined) return `'${name}' has a <${other.name}>`;
  const ring = viewOf(cst)?.children.find((child): child is CstElement => child.kind === 'element' && child.name === 'focus_ring');
  if (ring?.children.some((entry) => entry.kind === 'element' && attributeOf(entry, 'name') === name) === true) return `'${name}' is in the focus ring`;
  if (drawnChildren(container).length === 0) return `'${name}' holds no elements`;
  return undefined;
}

/**
 * @brief Takes a container's elements out of it, drawn where it was.
 *
 * @param input The project.
 * @param name  The container.
 */
export function planUngroup(input: RestructureInput, name: string): Restructure {
  return plan(input, (text, cst, run) => {
    // --- Step 1: A container that does nothing itself ---
    const container = topInView(cst, [name])[0]?.element;
    if (container === undefined) throw new Refusal(`there is no '${name}'`);
    const keeps = keepsOf(cst, container, run);
    if (keeps !== undefined) throw new Refusal(keeps);
    const placement = run.placements.get(name);
    const corner = cornerOf(placement);
    const box = run.bounds.get(name);
    if (placement === undefined || corner === undefined || box === undefined) throw new Refusal(`'${name}' is not drawn, so its place is not known`);
    movableTerms(container, placement);
    const children = drawnChildren(container);
    if (attributeOf(container, 'overflow') !== 'visible') {
      const cut = children.find((child) => {
        const rect = run.bounds.get(nameOf(child));
        return rect !== undefined && !within(rect, box);
      });
      if (cut !== undefined) throw new Refusal(`'${name}' cuts off part of '${nameOf(cut)}'`);
    }

    // --- Step 2: Their positions, from the container's own container ---
    const shifted = applyEdits(text, children.flatMap((child) => shiftEdits(cst, child, run.placements.get(nameOf(child)), corner, placement.origin)));

    // --- Step 3: The container's tags go, and what is inside moves out a level ---
    const next = parseCst(shifted, input.file).cst;
    const tags = topInView(next, [name])[0]!.element;
    const inner = shifted.slice(tags.openTag.end, tags.closeTag?.start ?? tags.openTag.end);
    const indentAt = (offset: number): string => /^[ \t]*/.exec(shifted.slice(shifted.lastIndexOf('\n', offset - 1) + 1))?.[0] ?? '';
    const from = indentAt(drawnChildren(tags)[0]!.start);
    const to = indentAt(tags.start);
    const lines = inner.trim().split('\n').map((line, i) => (i > 0 && line.startsWith(from) ? to + line.slice(from.length) : line));
    return {
      text: shifted.slice(0, tags.start) + lines.join('\n') + shifted.slice(tags.end),
      names: children.map((child) => attributeOf(child, 'name')).filter((child): child is string => child !== undefined),
      gone: name,
    };
  });
}

/**
 * @brief Moves elements to a place in another container, where they are on
 *        the display.
 *
 * @param input     The project.
 * @param names     The elements.
 * @param container The container's name; undefined for the `<view>` itself.
 * @param before    The element they go before; undefined for last.
 */
export function planMoveInto(input: RestructureInput, names: readonly string[], container: string | undefined, before: string | undefined): Restructure {
  return plan(input, (text, cst, run) => {
    // --- Step 1: Where they go, which is not inside themselves ---
    const placed = topInView(cst, names);
    const target = container === undefined ? viewOf(cst) : findElement(cst, container);
    if (placed.length === 0 || target === undefined) throw new Refusal('the elements are no longer there');
    if (placed.some(({ element }) => element.start <= target.start && target.end <= element.end)) throw new Refusal('an element cannot go inside itself');
    const box = container === undefined ? undefined : run.bounds.get(container);
    // The view's corner is not always the display's: a widget is previewed in a frame.
    const top = viewOf(cst);
    const corner =
      container === undefined
        ? (drawnChildren(top!).map((element) => run.placements.get(nameOf(element))).find((placement) => placement !== undefined)?.origin ?? { x: 0, y: 0 })
        : cornerOf(run.placements.get(container));
    if (corner === undefined || (container !== undefined && box === undefined)) throw new Refusal(`'${container ?? ''}' is not drawn, so its place is not known`);

    // --- Step 2: Each in its place, from the new corner, where it fits ---
    const edits: TextEdit[] = [];
    for (const { element, parent } of placed) {
      if (parent === target) continue;
      const name = nameOf(element);
      const placement = run.placements.get(name);
      const rect = run.bounds.get(name);
      edits.push(...shiftEdits(cst, element, placement, placement?.origin ?? { x: 0, y: 0 }, corner));
      if (box !== undefined && (rect === undefined || !within(rect, box))) throw new Refusal(`'${name}' does not fit inside '${container ?? ''}' where it is on the display`);
    }
    const shifted = applyEdits(text, edits);

    // --- Step 3: Its text, out of one container and into the other ---
    const next = parseCst(shifted, input.file).cst;
    const moving = topInView(next, names).map(({ element, parent }) => blocksOf(shifted, parent).find((block) => block.element === element)!);
    const into = container === undefined ? viewOf(next)! : findElement(next, container)!;
    const siblings = drawnChildren(into);
    const at = siblings.findIndex((element) => nameOf(element) === before);
    const fragment = moving.map((block) => blockFragment(shifted, block)).join('\n');
    const written = [...moving.flatMap((block) => removeBlock(next, block)), ...insertBlocks(next, into, at < 0 ? siblings.length : at, fragment)];
    return { text: applyEdits(shifted, written), names: placed.map(({ element }) => nameOf(element)) };
  });
}
