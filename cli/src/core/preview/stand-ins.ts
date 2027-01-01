/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/preview/stand-ins.ts
 * Purpose: A screen that names something the project does not have cannot be
 *          drawn as written. That is ordinary while designing, after a paste
 *          from another project or a deleted subject, and a canvas that stopped
 *          for it would hide the rest of the screen too. This module makes the
 *          model that is **drawn** instead:
 *          - an unknown element, or one whose image is missing, is a box of its
 *            size, labelled with what is missing;
 *          - a binding or a condition on a missing subject, a missing style and
 *            an event that loads a missing screen are as if not written;
 *          - a missing constant is 0.
 * Description: For the designer's preview only. Validation has already judged
 *              the model as written, and `generate` never comes here, so each
 *              stays the error it was.
 *
 *              It works on the expanded tree, where a subject handed to a
 *              widget's prop has already reached the binding that reads it,
 *              and then resolves and realises that tree with the functions the
 *              pipeline itself uses.
 *
 *              A stand-in has a class nothing has, which the editor Wasm draws
 *              as a box labelled with its tag; for a missing image the label is
 *              the tag and the image's name. What was written inside it is left
 *              out: only the missing widget would know where its children go. An
 *              unknown child of an element that takes static children is left
 *              out as well, since it is most likely one of those misspelt, with
 *              no box to draw.
 *
 * Exports:
 * - STAND_IN_SIZE:  The size a stand-in takes on an axis that gives none
 * - DrawnModel:     What to draw in place of the model as written
 * - drawnModel():   Build it, when something is missing
 */

import type { EffectiveManifest, ManifestRegistry } from '../manifest/index.js';
import { ROOT_CLASS_MANIFEST } from '../manifest/manifest-registry.js';
import { realiseScreens, type RealisationResult } from '../realise/index.js';
import type { ExpandedElement, ExpandedScreen, ExpansionResult } from '../resolver/expand.js';
import { createResolverContext, displayContainer, resolveElements, type OrientedDisplay, type ResolvedScreen } from '../resolver/resolve.js';
import { BUILTIN_CONSTANTS, constantTokens } from '../resolver/expression.js';
import { splitImages } from '../schema/choice-options.js';
import type { ConstDecl, Globals } from '../schema/globals.js';
import { isElementNode, type WidgetNode, type WidgetNodeChild } from '../schema/widget-node.js';

/** The size, in pixels, a stand-in takes on an axis its element places nowhere: enough to see and to select. */
export const STAND_IN_SIZE = { width: 24, height: 16 } as const;

/** The attributes that settle an axis's size, so a stand-in is given none of its own. */
const SIZED_BY = { width: ['width', 'right'], height: ['height', 'bottom'] } as const;

/** Between a tag and a missing image's name in a stand-in's label; no tag can hold one. */
const LABEL_SEPARATOR = ' ';

/** What to draw in place of the model as written. */
export interface DrawnModel {
  /** The project's elements, and a stand-in for any other tag. */
  readonly manifests: ManifestRegistry;
  /** Every screen as realised, stand-ins and all. */
  readonly realisation: RealisationResult;
  /** Those screens' geometry. */
  readonly resolved: readonly ResolvedScreen[];
}

/** What {@link drawnModel} reads. */
export interface DrawnModelInput {
  readonly globals: Globals;
  readonly manifests: ManifestRegistry;
  /** Every screen's name in the project, for the events that load one. */
  readonly screens: readonly string[];
  /** The screens to draw as written, expanded. */
  readonly expansion: ExpansionResult;
  /** The display they are laid out on. */
  readonly display: OrientedDisplay | undefined;
}

/** What revising a tree reads, and whether it changed anything. */
interface Revision {
  readonly manifests: ManifestRegistry;
  readonly subjects: ReadonlySet<string>;
  readonly styles: ReadonlySet<string>;
  readonly images: ReadonlySet<string>;
  readonly screens: ReadonlySet<string>;
  /** The constants there are, with each one found missing added. */
  readonly constants: Set<string>;
  changed: boolean;
}

// withStandIns
// The registry, with a manifest for every tag it lacks: under that tag, with no
// class behind it, the attributes of the element whose image is missing, so
// what the canvas may do to it is unchanged, or else the root class's.
function withStandIns(manifests: ManifestRegistry): ManifestRegistry {
  const root = manifests.get(ROOT_CLASS_MANIFEST);
  if (root === undefined) return manifests;
  const standIn = (tag: string): EffectiveManifest => {
    const base = manifests.get(tag.split(LABEL_SEPARATOR)[0] ?? tag) ?? root;
    return { ...base, name: tag, extends: base.name, origin: 'project', declared: { ...base.declared, name: tag, extends: base.name }, chain: [tag, ...base.chain] };
  };
  return {
    get: (tag) => manifests.get(tag) ?? standIn(tag),
    has: (tag) => manifests.has(tag),
    tags: manifests.tags,
    declaredComposites: manifests.declaredComposites,
    declaredWidgets: manifests.declaredWidgets,
    diagnostics: manifests.diagnostics,
  };
}

// drawnAttributes
// A node's attributes as they are drawn: without a binding whose subject, or a
// style whose declaration, does not exist. Each missing constant they name is
// noted on the way.
function drawnAttributes(node: WidgetNode, revision: Revision): WidgetNode['attributes'] {
  const props = revision.manifests.get(node.tag)?.api.props ?? [];
  const isMissing = (name: string, value: string): boolean => {
    if (name.startsWith('bind_')) return !name.endsWith('_fmt') && !revision.subjects.has(value);
    return (name === 'focus_style' || props.some((prop) => prop.name === name && prop.type === 'style')) && !revision.styles.has(value);
  };
  const missing = new Set<string>();
  for (const [name, value] of Object.entries(node.attributes)) {
    if (typeof value !== 'string') continue;
    if (isMissing(name, value)) missing.add(name);
    // Prose that happens to hold `#word` names a constant nothing then reads.
    if (!value.includes('#')) continue;
    for (const constant of constantTokens(value) ?? []) {
      if (revision.constants.has(constant.name)) continue;
      revision.constants.add(constant.name);
      revision.changed = true;
    }
  }
  if (missing.size === 0) return node.attributes;
  revision.changed = true;
  return Object.fromEntries(Object.entries(node.attributes).filter(([name]) => !missing.has(name))) as WidgetNode['attributes'];
}

// missingImage
// The image an element draws, when the project does not declare it.
function missingImage(node: WidgetNode, revision: Revision): string | undefined {
  for (const prop of revision.manifests.get(node.tag)?.api.props ?? []) {
    const value = node.attributes[prop.name];
    if (typeof value !== 'string' || (prop.type !== 'image' && prop.type !== 'images')) continue;
    const missing = (prop.type === 'images' ? splitImages(value) : [value]).find((name) => !revision.images.has(name));
    if (missing !== undefined) return missing;
  }
  return undefined;
}

// isDrawn
// Whether a child that is not an element is kept: a condition whose subject, a
// style whose declaration and an event whose screen exist, and anything else.
function isDrawn(child: Exclude<WidgetNodeChild, WidgetNode>, revision: Revision): boolean {
  if (child.kind === 'binding') return revision.subjects.has(child.subject);
  if (child.kind === 'style') return revision.styles.has(child.name);
  return child.kind !== 'event' || child.type !== 'screen_load_event' || revision.screens.has(child.screen ?? '');
}

// revised
// One element as it is drawn, or undefined to leave it out.
//   element  — the element, expanded
//   parent   — the element it is in, if any
//   revision — what exists, and whether anything was changed
function revised(element: ExpandedElement, parent: WidgetNode | undefined, revision: Revision): ExpandedElement | undefined {
  const { node } = element;
  const attributes = drawnAttributes(node, revision);

  // --- Step 1: An unknown element or image: a box of its size, holding nothing ---
  const image = missingImage(node, revision);
  if (image !== undefined || !revision.manifests.has(node.tag)) {
    revision.changed = true;
    if (image === undefined && parent !== undefined && (revision.manifests.get(parent.tag)?.api.elements.length ?? 0) > 0) return undefined;
    const sized: Record<string, unknown> = { ...attributes };
    for (const axis of ['width', 'height'] as const) {
      if (!SIZED_BY[axis].some((name) => sized[name] !== undefined)) sized[axis] = String(STAND_IN_SIZE[axis]);
    }
    const directives = node.children.filter((child) => !isElementNode(child) && child.kind === 'binding' && isDrawn(child, revision));
    const tag = image === undefined ? node.tag : `${node.tag}${LABEL_SEPARATOR}${image}`;
    return { ...element, node: { ...node, tag, attributes: sized as WidgetNode['attributes'], children: directives }, children: [] };
  }

  // --- Step 2: Any other: its own children, each as it is drawn ---
  const children: ExpandedElement[] = [];
  const nodes = new Map<WidgetNode, WidgetNode>();
  for (const child of element.children) {
    const drawn = revised(child, node, revision);
    if (drawn === undefined) continue;
    children.push(drawn);
    nodes.set(child.node, drawn.node);
  }
  const kept = node.children.flatMap((child): WidgetNodeChild[] => {
    if (isElementNode(child)) {
      const drawn = nodes.get(child);
      return drawn === undefined ? [] : [drawn];
    }
    if (isDrawn(child, revision)) return [child];
    revision.changed = true;
    return [];
  });
  return { ...element, node: { ...node, attributes, children: kept }, children };
}

/**
 * @brief The model to draw when something the screens name is missing.
 *
 * @param input The globals, the registry, the screens and the display.
 * @return The model with stand-ins; undefined when nothing is missing, and the
 *         model as written is the one to draw.
 */
export function drawnModel(input: DrawnModelInput): DrawnModel | undefined {
  // --- Step 1: Every screen's tree, revised ---
  const { globals } = input;
  const names = (list: readonly { readonly name: string }[]): Set<string> => new Set(list.map((entry) => entry.name));
  const declared = names(globals.consts);
  const revision: Revision = {
    manifests: input.manifests,
    subjects: names(globals.subjects),
    styles: names(globals.styles),
    images: names(globals.images),
    screens: new Set(input.screens),
    constants: new Set([...BUILTIN_CONSTANTS, ...declared]),
    changed: false,
  };
  const screens = input.expansion.screens.map(
    ({ screen, elements }): ExpandedScreen => ({ screen, elements: elements.flatMap((element) => revised(element, undefined, revision) ?? []) }),
  );
  if (!revision.changed) return undefined;

  // --- Step 2: Resolved and realised as the pipeline does ---
  const manifests = withStandIns(input.manifests);
  const zeros = [...revision.constants].filter((name) => !BUILTIN_CONSTANTS.includes(name) && !declared.has(name)).map((name): ConstDecl => ({ name, type: 'int', value: '0' }));
  const context = createResolverContext({ ...globals, consts: [...globals.consts, ...zeros] }, manifests, input.display);
  const container = displayContainer(context);
  return {
    manifests,
    realisation: realiseScreens({ globals, manifests, expansion: { screens, diagnostics: [] } }),
    resolved: screens.map(({ screen, elements }) => ({
      screen,
      container,
      elements: resolveElements(elements.map((element) => element.node), container, context).elements,
    })),
  };
}
