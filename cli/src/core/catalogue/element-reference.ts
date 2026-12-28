/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/catalogue/element-reference.ts
 * Purpose: The answer to "what can I write, and how?" as data, for an author or
 *          an agent with the CLI and no manual. Everything in it is read from
 *          what the validator reads, so it cannot offer an attribute that
 *          `validate` then refuses.
 * Description: An element is described from its effective manifest, the common
 *              attributes from the validator's list, events and conditions from
 *              the input model and the runtime's comparison table, and the
 *              project files from the project vocabulary. The words and examples
 *              none of those hold come from element-help.json, which
 *              src/node/build-element-help.ts copies from the reference.
 *              Not re-exported by the catalogue's index, so the designer does
 *              not carry the help file. No Node imports.
 *
 * Exports:
 * - ElementExample, PartHelp, ElementHelp: The shape of element-help.json
 * - PartFile:            Where a part is written
 * - AttributeDescription, BindingDescription, EventDescription,
 *   StaticChildDescription, ElementDescription: One element, described
 * - PartDescription:     Something an author writes that is not an element
 * - describeElement():   One element, by tag
 * - PROJECT_PARTS:       Every part, in the order an author meets them
 * - findPart():          The part a name or one of its tags belongs to
 */

import elementHelp from '../../data/element-help.json' with { type: 'json' };
import { BINDING_FLAGS, isDrawingElement, OBJECT_ONLY_FLAGS, type ManifestRegistry } from '../manifest/manifest-registry.js';
import { isRectangular } from '../resolver/index.js';
import { STYLE_ATTRIBUTES } from '../schema/globals.js';
import { ACTION_ENUMERATORS, EVENT_TRIGGERS, isPressTrigger, producesValueChanged } from '../schema/input-model.js';
import { PROJECT_VOCABULARY, vocabularyChildren, type VocabularyElement, type VocabularyValueType } from '../schema/project-vocabulary.js';
import { FLAG_COMPARISONS } from '../schema/widget-node.js';
import { COMMON_ATTRIBUTES } from '../validator/index.js';

/** XML that validates: what goes in a `<view>`, and what it needs in globals.xml. */
export interface ElementExample {
  readonly globals?: readonly string[];
  readonly view: readonly string[];
}

/** Where a part is written. */
export type PartFile = 'screen' | 'globals.xml' | 'u8g2gl.xml' | 'widgets/<name>/<name>.xml' | 'samples/<set>.json';

/** A name and what it means. */
interface NamedHelp {
  readonly name: string;
  readonly help: string;
}

/** Names a part has that are not tags: a type, or a key of a JSON file. */
interface PartMembers {
  readonly title: string;
  readonly rows: readonly NamedHelp[];
}

/** Something an author writes that is not an element, as the reference describes it. */
export interface PartHelp {
  readonly name: string;
  readonly file: PartFile;
  readonly description: string;
  readonly tags: readonly NamedHelp[];
  /** Attributes every one of the tags takes. */
  readonly attributes: readonly NamedHelp[];
  readonly members?: PartMembers;
  readonly example: readonly string[];
}

/** The shape of `src/data/element-help.json`. */
export interface ElementHelp {
  readonly commonAttributes: readonly (NamedHelp & { readonly values: string })[];
  readonly elementExamples: Readonly<Record<string, ElementExample>>;
  readonly parts: readonly PartHelp[];
  /** One example of each section of the two project files, by tag. */
  readonly projectExamples: Readonly<Record<string, readonly string[]>>;
}

/** One attribute. */
export interface AttributeDescription {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  /** What applies when it is not written; absent when nothing does. */
  readonly default?: string;
  /** Every value it takes, when that is a fixed list. */
  readonly values?: readonly string[];
  readonly min?: string;
  readonly max?: string;
  readonly help: string;
}

/** One `bind_*` attribute. */
export interface BindingDescription {
  readonly name: string;
  /** The subject types it takes. An enum subject binds wherever an int does. */
  readonly subjects: readonly string[];
  /** The attribute holding its printf format, when it has one. */
  readonly format?: string;
  readonly help: string;
}

/** One trigger an event child of the element can name. */
export interface EventDescription {
  readonly trigger: string;
  /** True when it reaches the element only while it has the focus. */
  readonly needsFocus: boolean;
}

/** A child the element's own manifest declares, such as a table's `<column>`. */
export interface StaticChildDescription {
  readonly tag: string;
  readonly help: string;
  readonly attributes: readonly AttributeDescription[];
}

/** One element, described. */
export interface ElementDescription {
  readonly name: string;
  /** `project` for one of the project's own widgets. */
  readonly origin: 'framework' | 'project';
  readonly label?: string;
  readonly category?: string;
  readonly description: string;
  /** The element's own attributes, then those it inherits. */
  readonly attributes: readonly AttributeDescription[];
  /** The attributes every element of its kind takes. */
  readonly commonAttributes: ElementHelp['commonAttributes'];
  /** Style properties it takes inline, written `style_<property>`. */
  readonly styleOverrides: readonly string[];
  readonly bindings: readonly BindingDescription[];
  /** The flags a condition child may set. */
  readonly flags: readonly string[];
  readonly events: readonly EventDescription[];
  readonly children: {
    /** Whether other elements may go inside it. */
    readonly elements: boolean;
    /** The conditions, and the events, it may hold. */
    readonly directives: readonly string[];
    readonly own: readonly StaticChildDescription[];
  };
  readonly example?: ElementExample;
}

/** One tag of a part. */
export interface PartTag {
  readonly tag: string;
  readonly label?: string;
  readonly help: string;
  readonly attributes: readonly AttributeDescription[];
}

/** Something an author writes that is not an element. */
export interface PartDescription {
  readonly name: string;
  readonly file: PartFile;
  readonly description: string;
  readonly tags: readonly PartTag[];
  readonly members?: PartMembers;
  readonly example: readonly string[];
}

// JSON types an optional key as absent in some entries; the interface says so.
const HELP = elementHelp as ElementHelp;

/** The common attributes that place an element by a rectangle it must have. */
const ANCHORS: readonly string[] = ['right', 'bottom', 'hcenter', 'vcenter'];
/** The common attributes that need an object to put a style on. */
const STYLING: readonly string[] = ['style', 'focus_style'];

// oneLine
// Manifest help, which may run over several indented lines, as one.
function oneLine(text: string | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

// splitValues
// A manifest's comma-separated value list.
function splitValues(values: string): string[] {
  return values.split(',').map((value) => value.trim()).filter((value) => value !== '');
}

/**
 * @brief Describes one element.
 *
 * @param registry Every element known: the framework's, and a project's own.
 * @param tag      The element's tag.
 * @return The description, or undefined when nothing declares the tag. An
 *         element of the project's own has no `example`.
 */
export function describeElement(registry: ManifestRegistry, tag: string): ElementDescription | undefined {
  const manifest = registry.get(tag);
  if (manifest === undefined) return undefined;
  const { api, declared } = manifest;
  const drawing = isDrawingElement(declared);
  const rectangular = isRectangular(manifest);

  // --- Step 1: Its own attributes first, so what makes it itself comes first ---
  const isOwn = (index: number): boolean => manifest.propSources[index] === manifest.name;
  const props = [...api.props.filter((_, i) => isOwn(i)), ...api.props.filter((_, i) => !isOwn(i))];

  // --- Step 2: A binding is declared once per subject type; one entry each here ---
  const bindings = new Map<string, { subjects: string[]; helps: string[]; format: string | undefined }>();
  for (const bind of api.bindings) {
    const entry = bindings.get(bind.name) ?? { subjects: [], helps: [], format: bind.fmt };
    entry.subjects.push(bind.type);
    const help = oneLine(bind.help);
    if (help !== '' && !entry.helps.includes(help)) entry.helps.push(help);
    bindings.set(bind.name, entry);
  }

  // --- Step 3: What applies by the element's kind, as the validator applies it ---
  const common = HELP.commonAttributes.filter(
    ({ name }) =>
      COMMON_ATTRIBUTES.includes(name) && (rectangular || !ANCHORS.includes(name)) && (!drawing || !STYLING.includes(name)),
  );
  const changes = producesValueChanged(manifest.chain);
  const events = drawing ? [] : EVENT_TRIGGERS.filter((trigger) => isPressTrigger(trigger) || changes);
  const example = HELP.elementExamples[tag];

  return {
    name: manifest.name,
    origin: manifest.origin,
    ...(declared.api.label !== undefined ? { label: declared.api.label } : {}),
    ...(declared.api.category !== undefined ? { category: declared.api.category } : {}),
    description: oneLine(declared.api.description),
    attributes: props.map((prop) => ({
      name: prop.name,
      type: prop.type,
      required: prop.required === true,
      ...(prop.default !== undefined ? { default: prop.default } : {}),
      ...(prop.values !== undefined ? { values: splitValues(prop.values) } : {}),
      ...(prop.min !== undefined ? { min: prop.min } : {}),
      ...(prop.max !== undefined ? { max: prop.max } : {}),
      help: oneLine(prop.help),
    })),
    commonAttributes: common,
    styleOverrides: drawing
      ? []
      : STYLE_ATTRIBUTES.filter((name) => api.props.some((prop) => prop.name === name && prop.setter !== undefined)),
    bindings: [...bindings].map(([name, { subjects, helps, format }]) => ({
      name,
      subjects,
      ...(format !== undefined ? { format } : {}),
      help: helps.join(' '),
    })),
    flags: BINDING_FLAGS.filter((flag) => !drawing || !OBJECT_ONLY_FLAGS.includes(flag)),
    events: events.map((trigger) => ({ trigger, needsFocus: isPressTrigger(trigger) })),
    children: {
      elements: !drawing,
      directives: [...Object.keys(FLAG_COMPARISONS), ...(drawing ? [] : [...Object.keys(ACTION_ENUMERATORS), 'style'])],
      own: declared.api.elements.map((child) => ({
        tag: child.name,
        help: oneLine(child.help),
        attributes: child.args.map((arg) => ({
          name: arg.name,
          type: arg.type,
          required: false,
          ...(arg.values !== undefined ? { values: splitValues(arg.values) } : {}),
          help: oneLine(arg.help),
        })),
      })),
    },
    ...(example !== undefined ? { example } : {}),
  };
}

// typeName
// A vocabulary attribute's type in a word or two.
function typeName(type: VocabularyValueType): string {
  return type.kind === 'reference' ? (type.to === 'path' ? 'path' : `${type.to} name`) : type.kind;
}

// vocabularyTag
// One element of a project file, as a part's tag.
function vocabularyTag(element: VocabularyElement): PartTag {
  return {
    tag: element.tag,
    label: element.label,
    help: element.help,
    attributes: element.attributes.map((attribute) => ({
      name: attribute.name,
      type: typeName(attribute.type),
      required: attribute.required,
      ...(attribute.default !== undefined ? { default: attribute.default } : {}),
      ...(attribute.type.kind === 'enum' ? { values: attribute.type.values } : {}),
      help: attribute.help,
    })),
  };
}

// descendants
// Every element beneath one of a project file's, parents before children.
function descendants(element: VocabularyElement): VocabularyElement[] {
  return vocabularyChildren(element.id).flatMap((child) => [child, ...descendants(child)]);
}

/** Every part: a screen's, a widget's and a sample set's, then globals.xml's, then u8g2gl.xml's. */
export const PROJECT_PARTS: readonly PartDescription[] = [
  ...HELP.parts.map(
    (part): PartDescription => ({
      name: part.name,
      file: part.file,
      description: part.description,
      tags: part.tags.map(({ name, help }) => ({
        tag: name,
        help,
        attributes: part.attributes.map((attribute) => ({ name: attribute.name, type: 'string', required: true, help: attribute.help })),
      })),
      ...(part.members !== undefined ? { members: part.members } : {}),
      example: part.example,
    }),
  ),
  ...(['globals', 'project'] as const).flatMap((root) =>
    PROJECT_VOCABULARY.filter((element) => element.parent === root).map(
      (element): PartDescription => ({
        name: element.tag,
        file: element.file,
        description: element.help,
        // <output> has attributes of its own; the others only hold tags that do.
        tags: [...(element.attributes.length > 0 ? [element] : []), ...descendants(element)].map(vocabularyTag),
        example: HELP.projectExamples[element.tag] ?? [],
      }),
    ),
  ),
];

/**
 * @brief The part a name belongs to.
 *
 * @param name A part's name (`subjects`) or one of its tags (`event_cb`).
 * @return Every match: `string` is both a constant and a subject.
 */
export function findPart(name: string): readonly PartDescription[] {
  const named = PROJECT_PARTS.filter((part) => part.name === name);
  return named.length > 0 ? named : PROJECT_PARTS.filter((part) => part.tags.some(({ tag }) => tag === name));
}
