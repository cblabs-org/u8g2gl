/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/size-change.ts
 * Purpose: What an image changing size does to the project: every element that
 *          must be the image's size, in screens and widget templates, and the
 *          `width` and `height` to write on it. Or why it cannot be done, so
 *          that nothing is written at all.
 * Description: Pure over the project's texts. The uses come from the CLI's
 *              reference finder. An element must be the image's size when its
 *              manifest marks the prop `exact_size`. Refused, naming the
 *              element: a width or height that is bound, from a constant or a
 *              prop, or an expression; an element that takes the image itself
 *              from a widget's prop; and a file that cannot be read. Undo
 *              asks for the rest to be planned all the same (`leave`).
 *
 * Exports:
 * - FileResize:       One file's edits and the elements they are on
 * - SizeChange:       The edits, or why there are none
 * - planSizeChange(): The plan for an image's new size
 */

import { parseCst, type CstElement, type TextEdit } from '@u8g2gl/core/cst/index.js';
import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { indexReferences, type Reference } from '@u8g2gl/core/references/find-references.js';
import { exactImageProp } from '@u8g2gl/core/schema/widget-manifest.js';

/** One file's part: its edits, as one undo stop in it. */
export interface FileResize {
  /** Project path. */
  readonly file: string;
  /** The elements changed, by name, in document order. */
  readonly elements: readonly string[];
  /** In the coordinates of the text planned against, in document order. */
  readonly edits: readonly TextEdit[];
}

/** The plan, or why there can be none. */
export type SizeChange = { readonly ok: true; readonly files: readonly FileResize[] } | { readonly ok: false; readonly reason: string };

/** What the plan reads. */
export interface SizeChangeInput {
  /** Every project document's text, by project path. */
  readonly texts: ReadonlyMap<string, string>;
  readonly manifests: Pick<ManifestRegistry, 'get'>;
  /** The declared names of the image: more than one may name the file. */
  readonly names: readonly string[];
  /** The image's new size, in pixels. */
  readonly width: number;
  readonly height: number;
  /**
   * Given: an element that cannot be changed is reported here and left, and
   * the rest are planned. Absent: one such element refuses the whole change.
   */
  readonly leave?: (reason: string) => void;
}

// elementsOf
// An element and every element inside it.
function elementsOf(element: CstElement): CstElement[] {
  return [element, ...element.children.flatMap((child) => (child.kind === 'element' ? elementsOf(child) : []))];
}

// attributeOf
// An element's attribute, by name.
function attributeOf(element: CstElement, name: string): CstElement['attributes'][number] | undefined {
  return element.attributes.find((attribute) => attribute.name === name);
}

// nameOf
// What an element is called in a message.
function nameOf(element: CstElement): string {
  return attributeOf(element, 'name')?.value ?? `<${element.name}>`;
}

// valueProblem
// Why a written size cannot be replaced, or undefined when it is a plain number.
function valueProblem(element: CstElement, side: 'width' | 'height'): string | undefined {
  if (attributeOf(element, `bind_${side}`) !== undefined) return `its ${side} is bound to a subject`;
  const value = attributeOf(element, side)?.value;
  if (value === undefined) return `it has no ${side} written on it`;
  if (/^\s*\d+\s*$/.test(value)) return undefined;
  if (value.includes('$')) return `its ${side}, “${value}”, comes from a prop`;
  if (value.includes('#')) return `its ${side}, “${value}”, comes from a constant`;
  return `its ${side}, “${value}”, is not a plain number`;
}

// templateUse
// The element of a widget's template that must be the size of the image given
// to one of the widget's props, following the prop into widgets it is passed to.
//   input  — the project
//   widget — the widget's tag
//   prop   — its prop
//   seen   — what has been followed, so that a loop ends
function templateUse(input: SizeChangeInput, widget: string, prop: string, seen: Set<string>): string | undefined {
  if (seen.has(`${widget}.${prop}`)) return undefined;
  seen.add(`${widget}.${prop}`);
  for (const [file, text] of input.texts) {
    const root = parseCst(text, file).cst.root;
    if (root?.name !== 'widget' || attributeOf(root, 'name')?.value !== widget) continue;
    const view = root.children.find((child): child is CstElement => child.kind === 'element' && child.name === 'view');
    for (const element of view === undefined ? [] : elementsOf(view)) {
      const manifest = input.manifests.get(element.name);
      for (const attribute of element.attributes) {
        if (attribute.value.trim() !== `$${prop}` || manifest === undefined) continue;
        if (exactImageProp(manifest.api.props)?.name === attribute.name) return `'${nameOf(element)}' in ${file}`;
        const inner = manifest.api.props.some((p) => p.name === attribute.name && p.type === 'image')
          ? templateUse(input, element.name, attribute.name, seen)
          : undefined;
        if (inner !== undefined) return inner;
      }
    }
  }
  return undefined;
}

// fromProp
// Why a use cannot be followed to a size: a widget is given the image by a prop
// and draws it in an element that must be its size. Undefined when none does.
function fromProp(input: SizeChangeInput, use: Reference): string | undefined {
  let widget = use.tag;
  let prop = use.attribute;
  if (use.shape === 'prop-default') {
    // The default is written on the widget's own <prop>, whose name is the prop.
    const root = parseCst(input.texts.get(use.file) ?? '', use.file).cst.root;
    const declaration = root === undefined ? undefined : elementsOf(root).find((e) => e.name === 'prop' && e.start <= use.range.start && use.range.end <= e.end);
    widget = use.widget ?? '';
    prop = declaration === undefined ? '' : (attributeOf(declaration, 'name')?.value ?? '');
  }
  const found = templateUse(input, widget, prop, new Set());
  return found === undefined ? undefined : `${found} takes the image from the ${widget} prop '${prop}', so its size cannot be set to match`;
}

/**
 * @brief What to change for an image to become `width` by `height`.
 *
 * @return The edits per file, in path order, only where a value differs; or a
 *         refusal naming the element and the reason (with `leave`, never).
 */
export function planSizeChange(input: SizeChangeInput): SizeChange {
  const index = indexReferences({ documents: input.texts, manifests: input.manifests });
  const refused = (reason: string): SizeChange => ({ ok: false, reason });
  // A refusal of one element: the end of the plan, unless the caller takes the rest.
  const skip = (reason: string): SizeChange | undefined => {
    if (input.leave === undefined) return refused(reason);
    input.leave(reason);
    return undefined;
  };
  for (const file of index.unreadable.filter((file) => input.names.some((name) => (input.texts.get(file) ?? '').includes(name)))) {
    const end = skip(`${file} is not well-formed XML, so the elements using the image cannot all be found. Fix it first.`);
    if (end !== undefined) return end;
  }

  const byFile = new Map<string, { elements: string[]; edits: TextEdit[] }>();
  const uses = input.names.flatMap((name) => index.of('image', name).uses);
  uses: for (const use of uses) {
    const manifest = input.manifests.get(use.tag);
    const exact = use.shape === 'prop' && manifest !== undefined && exactImageProp(manifest.api.props)?.name === use.attribute;

    // --- Step 1: A use that only passes the image on must not end in a fixed size ---
    const passed = fromProp(input, use);
    if (passed !== undefined) {
      const end = skip(passed);
      if (end !== undefined) return end;
      continue;
    }
    if (!exact) continue;

    // --- Step 2: The element itself: each side a plain number, changed if it differs ---
    const root = parseCst(input.texts.get(use.file) ?? '', use.file).cst.root;
    const element = root === undefined ? undefined : elementsOf(root).find((candidate) => candidate.start === use.elementRange?.start);
    if (element === undefined) {
      const end = skip(`an element in ${use.file} using the image could not be read`);
      if (end !== undefined) return end;
      continue;
    }
    const edits: TextEdit[] = [];
    for (const side of ['width', 'height'] as const) {
      const problem = valueProblem(element, side);
      if (problem !== undefined) {
        const end = skip(`'${nameOf(element)}' in ${use.file} cannot change size: ${problem}.`);
        if (end !== undefined) return end;
        continue uses;
      }
      const attribute = attributeOf(element, side)!;
      if (Number(attribute.value) !== input[side]) edits.push({ start: attribute.valueRange.start, end: attribute.valueRange.end, text: String(input[side]) });
    }
    if (edits.length === 0) continue;
    const part = byFile.get(use.file) ?? { elements: [], edits: [] };
    part.elements.push(nameOf(element));
    part.edits.push(...edits);
    byFile.set(use.file, part);
  }
  return {
    ok: true,
    files: [...byFile.keys()].sort().map((file) => {
      const part = byFile.get(file)!;
      return { file, elements: part.elements, edits: part.edits.sort((a, b) => a.start - b.start) };
    }),
  };
}
