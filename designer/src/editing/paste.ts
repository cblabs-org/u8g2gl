/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/paste.ts
 * Purpose: What copying elements puts on the clipboard and what pasting them
 *          writes (ui_spec §8), on text alone. The clipboard is XML as plain
 *          text, so a paste may come from this screen, another project, or
 *          anything the author copied anywhere.
 * Description: A paste is refused only when it is impossible: the text is not
 *              well-formed XML, holds something that is not an element for a
 *              screen (a `<screen>`, a `<style>`), the document has no `<view>`,
 *              or a widget would be inside itself. Anything else is written,
 *              and the errors it adds (`added-errors.ts`) are named for the
 *              author. That includes a widget the project lacks: only the
 *              author knows whether to bring the widget or drop the element.
 *
 *              **Names**: one nothing in the project uses is kept, so cut and
 *              paste keeps them; any other gets a fresh one, as a duplicate
 *              does. The kept ones are claimed first, so a fresh name never
 *              takes a name written later in the same paste.
 *
 *              **Place**: each element goes last in the container it was copied
 *              from when that is in the document, else in the `<view>`. A paste
 *              that would land on its original is moved by the canvas's own
 *              rules (`placement-rules.ts`), so an axis that is bound, centred
 *              or an expression stays where it is.
 *
 * Exports:
 * - Copied:           Elements as the clipboard takes them
 * - copyElements():   The selected elements as XML
 * - PasteRequest:     What a paste reads
 * - PastePlan:        The edit, the new names and the problems, or the refusal
 * - planPaste():      Plan one paste
 * - pasteMessage():   What the canvas says about a paste with problems
 */

import {
  applyEdits,
  BOM,
  insertAttribute,
  insertElement,
  parseCst,
  replaceAttributeValue,
  type CstDocument,
  type CstElement,
  type TextEdit,
} from '@u8g2gl/core/cst/index.js';
import type { ManifestRegistry } from '@u8g2gl/core/manifest/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import { elementChildRule, FILE_VOCABULARY } from '@u8g2gl/core/schema/file-vocabulary.js';
import { nextElementName, projectNames } from '../documents/element-names';
import { elementScope } from '../documents/element-scope';
import type { CompiledAssets, TextPipelineResult } from '../pipeline/live-pipeline';
import { projectStaticChildNames } from '../project/project-model';
import { addedErrors, runAgain } from './added-errors';
import { findElement, moveEdits, planMove, type MovePlan } from './placement-rules';
import { childElements, topSelected, unindentedText } from './structure-edits';

/** Elements as the clipboard takes them. */
export interface Copied {
  /** The XML, one element after another, each as written. */
  readonly xml: string;
  /** Their names, in the order they are in `xml`. */
  readonly names: readonly string[];
  /** The name of the element each was in; undefined for one at the top of the `<view>`. */
  readonly containers: readonly (string | undefined)[];
}

/** What a paste reads. */
export interface PasteRequest {
  /** The clipboard's text. */
  readonly xml: string;
  /** The file the canvas shows: a screen, or a widget's manifest. */
  readonly file: string;
  /** Where each element of `xml` is to go, as {@link Copied} has it; absent for the `<view>`. */
  readonly containers?: readonly (string | undefined)[];
  /** Device pixels right and down of where the XML places them. */
  readonly offset: number;
  /** Every project document's current text. */
  readonly texts: ReadonlyMap<string, string>;
  /** The canvas's latest run, for its target and frame; its texts may be older. */
  readonly base: TextPipelineResult;
  /** The compiled assets that run used. */
  readonly assets: CompiledAssets | undefined;
}

/** The outcome of a paste: one edit, the elements' names and the problems it brings; or why it is impossible. */
export type PastePlan =
  | { readonly kind: 'paste'; readonly text: string; readonly edits: readonly TextEdit[]; readonly names: readonly string[]; readonly problems: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: string };

/** The element pasted XML is parsed inside, since a document has one root and a paste may have several. */
const WRAPPER = 'pasted';

/** Problems named in a message before the rest are counted: more would hide the canvas. */
const NAMED_PROBLEMS = 6;

/** What each code says is missing; the diagnostic's `offendingText` is its name. */
const MISSING: ReadonlyMap<string, string> = new Map([
  [DIAGNOSTIC_CODES.UNKNOWN_FONT, 'font'],
  [DIAGNOSTIC_CODES.UNKNOWN_IMAGE, 'image'],
  [DIAGNOSTIC_CODES.UNKNOWN_STYLE, 'style'],
  [DIAGNOSTIC_CODES.UNKNOWN_SUBJECT, 'subject'],
  [DIAGNOSTIC_CODES.UNKNOWN_CONSTANT, 'constant'],
  [DIAGNOSTIC_CODES.UNKNOWN_SCREEN, 'screen'],
]);

// attributeOf
// An element's attribute by name, if written.
function attributeOf(element: CstElement, name: string): string | undefined {
  return element.attributes.find((attr) => attr.name === name)?.value;
}

/**
 * @brief The selected elements as XML for the clipboard, without any that is
 *        inside another of them.
 *
 * @param cst   The document they are in.
 * @param names The selected names.
 * @return The copy; its `names` are empty when none is in the document.
 */
export function copyElements(cst: CstDocument, names: readonly string[]): Copied {
  const placed = topSelected(cst, names);
  return {
    xml: placed.map(({ element }) => unindentedText(cst.text, element)).join('\n'),
    names: placed.map(({ element }) => attributeOf(element, 'name') ?? ''),
    containers: placed.map(({ parent }) => attributeOf(parent, 'name')),
  };
}

// parsePasted
// The clipboard's text as elements inside the wrapper, or why it is not that.
//   xml      — the clipboard's text
//   registry — the project's elements
//   statics  — every manifest's static child tags
function parsePasted(xml: string, registry: ManifestRegistry, statics: ReadonlyMap<string, ReadonlySet<string>>): CstDocument | string {
  // --- Step 1: Its XML, without what only a whole file starts with ---
  const body = (xml.startsWith(BOM) ? xml.slice(BOM.length) : xml).replace(/^\s*<\?xml\s[^>]*\?>/, '').replace(/\r\n?/g, '\n');
  if (body.trim() === '') return 'the clipboard holds no text';
  const { cst, diagnostics } = parseCst(`<${WRAPPER}>\n${body}\n</${WRAPPER}>`, 'the clipboard');
  const content = cst.root?.children ?? [];
  if (!content.some((node) => node.kind === 'element')) return 'the clipboard does not hold XML elements';
  if (diagnostics[0] !== undefined) return `the clipboard is not well-formed XML: ${diagnostics[0].message}`;

  // --- Step 2: Nothing but elements for a screen, and comments ---
  for (const node of content) {
    if (node.kind === 'whitespace' || node.kind === 'comment') continue;
    if (node.kind !== 'element') return 'the clipboard holds text outside its elements';
    if (registry.has(node.name)) continue;
    const other = elementChildRule(node.name) !== undefined || [...FILE_VOCABULARY.values()].some((rule) => rule.tag === node.name) || [...statics.values()].some((tags) => tags.has(node.name));
    if (other) return `<${node.name}> is not an element a <view> can hold`;
  }
  return cst;
}

// topElements
// The pasted elements themselves.
function topElements(pasted: CstDocument): CstElement[] {
  return (pasted.root?.children ?? []).filter((node): node is CstElement => node.kind === 'element');
}

// named
// The pasted XML with every element named: its own name where that is free, a
// fresh one where it is taken or missing.
//   pasted   — the parsed XML
//   taken    — every name the project uses; the paste's are added
//   registry — the project's elements
//   statics  — every manifest's static child tags, which take no name
function named(pasted: CstDocument, taken: Set<string>, registry: ManifestRegistry, statics: ReadonlyMap<string, ReadonlySet<string>>): CstDocument {
  // --- Step 1: Every element that takes a name ---
  // What an unknown widget may hold is not known either, so a child of one is
  // taken for an element only when the project has that element.
  const elements: CstElement[] = [];
  const collect = (element: CstElement): void => {
    elements.push(element);
    const known = registry.has(element.name);
    for (const child of childElements(element)) {
      if (statics.get(element.name)?.has(child.name) === true || (!known && !registry.has(child.name))) continue;
      collect(child);
    }
  };
  topElements(pasted).forEach(collect);

  // --- Step 2: The free names first, then fresh ones for the rest ---
  const kept = new Set<CstElement>();
  for (const element of elements) {
    const name = attributeOf(element, 'name') ?? '';
    if (name === '' || taken.has(name)) continue;
    taken.add(name);
    kept.add(element);
  }
  const edits: TextEdit[] = [];
  for (const element of elements) {
    if (kept.has(element)) continue;
    const fresh = nextElementName(element.name, taken);
    taken.add(fresh);
    const attr = element.attributes.find((a) => a.name === 'name');
    edits.push(...(attr === undefined ? insertAttribute(pasted, element, 'name', fresh) : replaceAttributeValue(attr, fresh)));
  }
  return parseCst(applyEdits(pasted.text, edits), pasted.file).cst;
}

// heldUnknown
// The tags that only ever appear inside a pasted widget the project lacks. The
// project lacks them too, but as that widget's own children, most likely its
// static ones: adding the widget is what settles them, so they are not named.
//   pasted   — the pasted XML
//   registry — the project's elements
function heldUnknown(pasted: CstDocument, registry: ManifestRegistry): Set<string> {
  const held = new Set<string>();
  const own = new Set<string>();
  const walk = (element: CstElement, inUnknown: boolean): void => {
    const known = registry.has(element.name);
    if (!known) (inUnknown ? held : own).add(element.name);
    for (const child of childElements(element)) walk(child, !known);
  };
  for (const element of topElements(pasted)) walk(element, false);
  return new Set([...held].filter((tag) => !own.has(tag)));
}

// pasteEdits
// The edits that put the pasted elements last in their containers, each with
// the comments before it, and those after the last with that one.
//   cst        — the document
//   view       — its <view>
//   pasted     — the named XML
//   containers — each element's container by name; the view where absent or gone
function pasteEdits(cst: CstDocument, view: CstElement, pasted: CstDocument, containers: readonly (string | undefined)[]): TextEdit[] {
  const into = new Map<CstElement, string[]>();
  let comments: string[] = [];
  let last: string[] | undefined;
  let index = 0;
  for (const node of pasted.root?.children ?? []) {
    if (node.kind === 'comment') comments.push(unindentedText(pasted.text, node));
    if (node.kind !== 'element') continue;
    const name = containers[index++];
    const parent = (name === undefined ? undefined : findElement(cst, name)) ?? view;
    last = into.get(parent) ?? [];
    last.push(...comments, unindentedText(pasted.text, node));
    into.set(parent, last);
    comments = [];
  }
  last?.push(...comments);
  return [...into].flatMap(([parent, parts]) => insertElement(cst, parent, parent.children.filter((child) => child.kind === 'element').length, parts.join('\n')));
}

// isUnknownTag
// Whether an error is about an element the project does not have.
function isUnknownTag(error: Diagnostic): boolean {
  return error.code === DIAGNOSTIC_CODES.UNKNOWN_WIDGET || error.code === DIAGNOSTIC_CODES.UNKNOWN_COMPONENT;
}

// problemOf
// One added error in a few words: what is missing by name, else the message.
function problemOf(error: Diagnostic): string {
  const subject = error.offendingText ?? '';
  const what = MISSING.get(error.code);
  if (what !== undefined && subject !== '') return `no ${what} "${subject.replace(/^#/, '')}"`;
  if (isUnknownTag(error) && subject !== '') {
    return `no widget <${subject}> (add it to the project, or remove the element)`;
  }
  return error.message.replace(/\.$/, '');
}

/**
 * @brief Plans one paste.
 *
 * @param request The clipboard's text, where it goes and the project now.
 * @return The edits against the file's text with the pasted elements' names and
 *         the problems they bring; or why the paste is impossible.
 */
export function planPaste(request: PasteRequest): PastePlan {
  const { file, texts, base, assets } = request;
  const refused = (reason: string): PastePlan => ({ kind: 'refused', reason });

  // --- Step 1: The document, and the elements to paste ---
  const text = texts.get(file);
  const cst = text === undefined ? undefined : parseCst(text, file).cst;
  const scope = elementScope(cst?.root);
  const view = scope?.name === 'view' ? scope : scope?.children.find((child): child is CstElement => child.kind === 'element' && child.name === 'view');
  if (text === undefined || cst === undefined || view === undefined) return refused(`${file} has no <view> to paste into`);
  // Run afresh: the canvas's own run may be from before a cut a moment ago.
  const before = runAgain(base, assets, file, texts);
  const registry = before.model.manifests;
  const statics = projectStaticChildNames(texts);
  const parsed = parsePasted(request.xml, registry, statics);
  if (typeof parsed === 'string') return refused(parsed);

  // --- Step 2: Named and written where the XML places them ---
  const containers = request.containers ?? [];
  const inPlace = named(parsed, projectNames(before.model), registry, statics);
  const names = topElements(inPlace).map((element) => attributeOf(element, 'name') ?? '');
  const pasteOf = (pasted: CstDocument): { edits: TextEdit[]; run: TextPipelineResult } => {
    const edits = pasteEdits(cst, view, pasted, containers);
    return { edits, run: runAgain(base, assets, file, new Map(texts).set(file, applyEdits(text, edits))) };
  };
  let { edits, run } = pasteOf(inPlace);

  // --- Step 3: Moved off the original, from where that run placed them ---
  if (request.offset !== 0) {
    const plans = names.map((name) => planMove(inPlace, name, run.placements.get(name))).filter((plan): plan is MovePlan => plan !== undefined);
    const moved = applyEdits(inPlace.text, moveEdits(inPlace, plans, request.offset, request.offset));
    ({ edits, run } = pasteOf(parseCst(moved, inPlace.file).cst));
  }

  // --- Step 4: Refused if impossible, else its problems, each once ---
  if (before.wellFormed && !run.wellFormed) return refused('the clipboard is not well-formed XML');
  const added = addedErrors(before, run);
  const cycle = added.find((error) => error.code === DIAGNOSTIC_CODES.CIRCULAR_REFERENCE);
  if (cycle !== undefined) return refused(`it would put <${cycle.offendingText ?? 'a widget'}> inside itself`);
  const held = heldUnknown(inPlace, registry);
  const told = added.filter((error) => !(isUnknownTag(error) && held.has(error.offendingText ?? '')));
  return { kind: 'paste', text, edits, names, problems: [...new Set(told.map(problemOf))] };
}

/**
 * @brief What the canvas says about a paste that brought problems.
 *
 * @param problems The plan's problems; at least one.
 * @return E.g. `Pasted with 2 problems: no font "small_9", no style "alert"`.
 */
export function pasteMessage(problems: readonly string[]): string {
  const more = problems.length - NAMED_PROBLEMS;
  return `Pasted with ${problems.length} problem${problems.length === 1 ? '' : 's'}: ${problems.slice(0, NAMED_PROBLEMS).join(', ')}${more > 0 ? `, and ${more} more in Problems` : ''}`;
}
