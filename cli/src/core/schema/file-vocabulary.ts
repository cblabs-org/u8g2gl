/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/file-vocabulary.ts
 * Purpose: What each tag of every project file may hold, as one table, so one
 *          check can refuse everything else (V-1 WO2b). Before it, a stray
 *          attribute in `globals.xml`, a screen or a manifest was dropped with
 *          nothing said: `<int valeu="40">` started at 0. After 1.0 that could
 *          never be refused, and giving a word a meaning could change a file
 *          that already held it.
 * Description: One TagRule per tag and place. `u8g2gl.xml` and `globals.xml`
 *              come from PROJECT_VOCABULARY, which the designer's forms use
 *              too; a screen's and a manifest's own tags are listed here, and
 *              the events and conditions come from the tables that define them.
 *              A tag the parser reads but this table lacks is refused as
 *              unknown where it is written, so a new tag cannot be left out.
 *              The elements inside a `<view>` are not here: their attributes
 *              are their manifests' to declare, and Pass 4 checks them; only
 *              the words they no longer take are.
 *
 *              The RETIRED tables hold the second spellings and places once
 *              also read, so that each is refused with what to write instead.
 *
 * Exports:
 * - TagRule:             What one tag may hold where it is written
 * - FILE_VOCABULARY:     Every rule, by id
 * - tagRule():           One rule by id
 * - elementChildRule():  The rule for a view element's child that is not itself an element
 * - RetiredWord:         A word once read, and what to write now
 * - movedAttributes():   The attributes of a tag that are written on a child of it now
 * - retiredAttribute():  The retired attribute of a tag, if it is one
 * - retiredElement():    The retired child of a tag, if it is one
 * - retiredValue():      What to write for a value an attribute no longer takes
 */

import { SCREEN_CALLBACK_ATTRIBUTES } from './screen.js';
import { ACTION_TAGS, FLAG_CONDITION_PREFIX } from './widget-node.js';
import { PROJECT_VOCABULARY, vocabularyChildren } from './project-vocabulary.js';
import { PALETTE_METADATA_KEYS } from './widget-manifest.js';

/** What one tag may hold where it is written. */
export interface TagRule {
  /** Unique: `<style>` declares a style in `<styles>` and applies one inside an element. */
  readonly id: string;
  readonly tag: string;
  readonly attributes: readonly string[];
  /** The ids of the tags it may hold. */
  readonly children: readonly string[];
  /** Whether it also holds elements: any tag not among `children` is one. */
  readonly holdsElements?: boolean;
}

/** `u8g2gl.xml` and `globals.xml`, from the vocabulary the designer's forms are built on. */
const PROJECT_RULES: readonly TagRule[] = PROJECT_VOCABULARY.map((element) => ({
  id: element.id,
  tag: element.tag,
  attributes: element.attributes.map((attribute) => attribute.name),
  children: vocabularyChildren(element.id).map((child) => child.id),
}));

/** A screen file's own tags. Its `<styles>` is the one `globals.xml` has. */
const SCREEN_RULES: readonly TagRule[] = [
  { id: 'screen', tag: 'screen', attributes: ['name', ...SCREEN_CALLBACK_ATTRIBUTES.map(({ attribute }) => attribute)], children: ['styles', 'view'] },
  { id: 'view', tag: 'view', attributes: [], children: ['focus_ring'], holdsElements: true },
  { id: 'focus_ring', tag: 'focus_ring', attributes: ['wrap'], children: ['focus'] },
  { id: 'focus', tag: 'focus', attributes: ['name'], children: [] },
];

/** What an element may hold besides other elements (§8.4, §10, §12.3). */
const ELEMENT_CHILD_RULES: readonly TagRule[] = [
  { id: 'style-ref', tag: 'style', attributes: ['name'], children: [] },
  { id: 'condition', tag: FLAG_CONDITION_PREFIX, attributes: ['subject', 'ref_value', 'flag'], children: [] },
  ...Object.entries(ACTION_TAGS).map(([tag, attributes]) => ({ id: tag, tag, attributes, children: [] })),
];

/** A widget manifest's tags (§6.5, §13.1). Its `<view>` is a screen's. */
const MANIFEST_RULES: readonly TagRule[] = [
  { id: 'widget', tag: 'widget', attributes: ['name', 'extends'], children: ['api', 'view'] },
  {
    id: 'api',
    tag: 'api',
    attributes: [...PALETTE_METADATA_KEYS, 'icon', 'unused'],
    children: ['prop', 'bind', 'element', 'event', 'data', 'buffer', 'variant', 'range', 'constant', 'choice'],
  },
  {
    id: 'prop',
    tag: 'prop',
    attributes: ['name', 'type', 'default', 'required', 'min', 'max', 'values', 'emit', 'setter', 'draw', 'fixed_width', 'exact_size', 'excludes', 'help'],
    children: [],
  },
  { id: 'bind', tag: 'bind', attributes: ['name', 'type', 'setter', 'prop', 'fmt', 'help'], children: [] },
  { id: 'element', tag: 'element', attributes: ['name', 'access', 'help'], children: ['arg'] },
  { id: 'arg', tag: 'arg', attributes: ['name', 'type', 'values', 'emit', 'max_len', 'help'], children: [] },
  { id: 'event', tag: 'event', attributes: ['name', 'help'], children: [] },
  { id: 'data', tag: 'data', attributes: ['name', 'access', 'capacity', 'help'], children: ['field'] },
  { id: 'field', tag: 'field', attributes: ['name', 'type', 'min', 'max', 'values', 'max_len', 'repeat', 'help'], children: [] },
  { id: 'buffer', tag: 'buffer', attributes: ['name', 'bytes', 'help'], children: [] },
  // A framework manifest's only: the check refuses them in a project's.
  { id: 'variant', tag: 'variant', attributes: ['class', 'when', 'values', 'props'], children: [] },
  { id: 'choice', tag: 'choice', attributes: ['options', 'value', 'bind', 'rows', 'icons'], children: [] },
  { id: 'range', tag: 'range', attributes: ['setter', 'min', 'max', 'step', 'value'], children: [] },
  { id: 'constant', tag: 'constant', attributes: ['setter', 'type', 'draw', 'props'], children: [] },
];

/**
 * The `<prop>` attributes only a framework manifest may write, so they are no
 * part of the schema. See PropDef.
 */
export const FRAMEWORK_PROP_ATTRIBUTES: ReadonlySet<string> = new Set([
  'overlaps', 'since', 'values_since', 'multiline', 'number_format', 'used_when', 'needs', 'drawn_in',
]);

/** The `<bind>` attributes only a framework manifest may write: `column_each`. See BindDef. */
export const FRAMEWORK_BIND_ATTRIBUTES: ReadonlySet<string> = new Set(['column_each']);

/** The `<api>` attributes only a framework manifest may write: `since` and the starting size. See ApiBlock. */
export const FRAMEWORK_API_ATTRIBUTES: ReadonlySet<string> = new Set(['since', 'start_width', 'start_height']);

/** The `<api>` children only a framework manifest may write. See ApiBlock. */
export const FRAMEWORK_API_CHILDREN: ReadonlySet<string> = new Set(['variant', 'range', 'constant', 'choice']);

/** Every rule, by id. */
export const FILE_VOCABULARY: ReadonlyMap<string, TagRule> = new Map(
  [...PROJECT_RULES, ...SCREEN_RULES, ...ELEMENT_CHILD_RULES, ...MANIFEST_RULES].map((rule) => [rule.id, rule]),
);

/**
 * @brief One rule by id.
 * @throws Error for an id the table lacks: ids are constants in this codebase.
 */
export function tagRule(id: string): TagRule {
  const rule = FILE_VOCABULARY.get(id);
  if (rule === undefined) throw new Error(`no vocabulary for '${id}'`);
  return rule;
}

/**
 * @brief The rule for a tag inside a view element that is not itself an
 *        element: a style it applies, a condition, or an event.
 *
 * Every `bind_flag_if_…` tag gets the condition's rule; whether the runtime
 * has that comparison is Pass 5's question.
 *
 * @return The rule, or undefined when the tag is an element's.
 */
export function elementChildRule(tag: string): TagRule | undefined {
  if (tag.startsWith(FLAG_CONDITION_PREFIX)) return tagRule('condition');
  return ELEMENT_CHILD_RULES.find((rule) => rule.tag === tag);
}

/** A word once read as another, or in a second place, and what to write now. */
export interface RetiredWord {
  /** The rule ids it was read on, or a framework element's tag. */
  readonly on: readonly string[];
  readonly name: string;
  /** What to do, completing "Unknown attribute 'x' on <y>: ". */
  readonly remedy: string;
  /** The word to write in its place, when putting that there is the whole fix. */
  readonly instead?: string;
  /** The child tag it is written on now, for a word that moved and kept its name. */
  readonly movedTo?: string;
}

// respelt
// A retired attribute whose whole fix is another name.
function respelt(on: readonly string[], name: string, instead: string): RetiredWord {
  return { on, name, instead, remedy: `write '${instead}'` };
}

/** The subjects with a `value`: all but a series, which starts empty. */
const SUBJECT_IDS: readonly string[] = PROJECT_VOCABULARY.filter(
  (element) => element.parent === 'subjects' && element.attributes.some((attribute) => attribute.name === 'value'),
).map((element) => element.id);

/** For a size written on a `<view>`: never read, but often tried. */
const VIEW_SIZE = "a view has no size of its own: a screen's is the display, and a widget's is the element it is placed as";

const RETIRED_ATTRIBUTES: readonly RetiredWord[] = [
  respelt(SUBJECT_IDS, 'default', 'value'),
  respelt(['subject-string', 'arg'], 'maxLen', 'max_len'),
  respelt(['target'], 'ramBudget', 'ram_budget'),
  respelt(['style'], 'drawColor', 'draw_color'),
  respelt(['style'], 'fontMode', 'font_mode'),
  respelt(['style'], 'bitmapMode', 'bitmap_mode'),
  respelt(['condition'], 'value', 'ref_value'),
  respelt(['condition'], 'refValue', 'ref_value'),
  { on: ['target'], name: 'setup', movedTo: 'display', remedy: "write it on the target's <display>" },
  { on: ['target'], name: 'rotation', movedTo: 'display', remedy: "write it on the target's <display>" },
  { on: ['display'], name: 'ram_budget', remedy: 'write it on the <target>' },
  { on: ['display'], name: 'ramBudget', remedy: "write it on the <target>, as 'ram_budget'" },
  { on: ['style'], name: 'truncate', remedy: "'truncate' is removed: use long_mode=\"clip\"" },
  { on: ['view'], name: 'width', remedy: VIEW_SIZE },
  { on: ['view'], name: 'height', remedy: VIEW_SIZE },
  respelt(['u8g2gl_button'], 'border_width', 'border'),
  { on: ['u8g2gl_progress_bar'], name: 'frame', instead: 'border', remedy: "write 'border', a width in pixels: 0 for none, 1 as it starts" },
  { on: ['widget', 'prop'], name: 'animated', remedy: 'remove it, as it never had any effect' },
];

const RETIRED_ELEMENTS: readonly RetiredWord[] = [
  { on: ['focus_ring'], name: 'entry', instead: 'focus', remedy: 'write <focus>' },
  { on: ['project'], name: 'target', remedy: 'write it inside <targets>' },
  { on: ['screen'], name: 'focus_ring', remedy: 'write it inside <view>' },
];

/** @brief The retired attribute @p name of the tag with rule @p id, or of the framework element @p id; or undefined. */
export function retiredAttribute(id: string, name: string): RetiredWord | undefined {
  return RETIRED_ATTRIBUTES.find((word) => word.name === name && word.on.includes(id));
}

/** @brief The attributes once read on the tag with rule @p id and now on its child @p tag, in order. */
export function movedAttributes(id: string, tag: string): readonly string[] {
  return RETIRED_ATTRIBUTES.filter((word) => word.movedTo === tag && word.on.includes(id)).map((word) => word.name);
}

/** @brief The retired child @p tag of the tag with rule @p id, or undefined. */
export function retiredElement(id: string, tag: string): RetiredWord | undefined {
  return RETIRED_ELEMENTS.find((word) => word.name === tag && word.on.includes(id));
}

/** `border` was a switch until CLI 0.47.43: what each of its values is as a width. */
const BORDER_WIDTHS: ReadonlyMap<string, string> = new Map([
  ['true', '1'],
  ['false', '0'],
]);

/**
 * @brief What to write for a value an attribute no longer takes: `border`'s
 *        `true` and `false`, on an element, in a `<style>` or as `style_border`.
 *
 * Asked only where the attribute has been found to need a number.
 *
 * @param attribute As written, `style_` included.
 * @param value     As written.
 * @return The value to write, and why, to follow the attribute's name in a
 *         message; undefined for any other attribute or value.
 */
export function retiredValue(attribute: string, value: string): { readonly instead: string; readonly why: string } | undefined {
  const instead = attribute === 'border' || attribute === 'style_border' ? BORDER_WIDTHS.get(value) : undefined;
  return instead === undefined
    ? undefined
    : { instead, why: `is a width in pixels: write ${attribute}="${instead}", not ${attribute}="${value}"` };
}
