/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/project-vocabulary.ts
 * Purpose: The vocabulary of the two project files, `u8g2gl.xml` (§5.1) and
 *          `globals.xml` (§5.3), as data: every element and every attribute
 *          the parsers read, with its type, its default and help in plain
 *          words. Before this table the vocabulary existed only as parser
 *          code and TypeScript interfaces, which nothing else could enumerate.
 *          The designer builds its project-file forms from it, and tests hold
 *          the parsers and those forms to it, so a schema addition cannot
 *          leave the editor behind ("complete by construction", ui_spec §2
 *          principle 8). It is beside STYLE_PROPERTIES because it is the same
 *          pattern, and a `<style>`'s attributes are that table, folded in by
 *          reference.
 * Description: One `VocabularyElement` per element, keyed by a stable id (a
 *              tag alone is not unique: `<int>` is a constant in `<consts>`
 *              and a subject in `<subjects>`). An element names its parent by
 *              id, and whether it repeats. Each attribute has one name and one
 *              place, and the parsers refuse any other (V-1 WO2b). The pin
 *              attributes and `<bus>` are not here: schema 0.7 removed them,
 *              and the parser refuses them ([D-22]). Isomorphic and
 *              dependency-free apart from the schema's own tables and the
 *              `<convert>` modes.
 *
 * Exports:
 * - VocabularyFile:         The two project files
 * - ReferenceKind:          What a reference attribute names
 * - VocabularyValueType:    An attribute's type
 * - VocabularyAttribute:    One attribute
 * - VocabularyElement:      One element
 * - ROTATION_VALUES:        The rotations a target accepts, as written
 * - ROTATION_DEGREES:       Each rotation's angle in degrees
 * - Rotation:               A rotation in U8G2's spelling, R0…R3 or a mirror
 * - MIRROR_ROTATIONS:       The two mirror rotations, which schema 0.7 added
 * - normaliseRotation():    The U8G2 rotation any accepted spelling means
 * - MAX_STRING_LEN_DEFAULT: A string subject's capacity when `max_len` is absent
 * - MAX_STRING_LEN_LIMIT:   The longest a string subject may be
 * - stringCapacity():       What a string subject holds, declared or by default
 * - integerRangeProblem():  What is wrong with an integer outside its attribute's range
 * - PROJECT_VOCABULARY:     Every element of both files
 * - vocabularyElement():    One element by id
 * - vocabularyChildren():   An element's child elements, in table order
 * - vocabularyRoots():      The root element of each file
 */

import { CONVERT_MODES } from '../images/convert-decl.js';
import { DEFAULT_THRESHOLD } from '../images/png-to-xbm.js';
import {
  BITMAP_MODE_VALUES,
  COLOR_VALUES,
  FONT_MODE_VALUES,
  SERIES_MAX_LENGTH,
  SERIES_MIN_LENGTH,
  SERIES_READING_TYPES,
  STYLE_PROPERTIES,
  TIME_MAX,
  TEXT_ALIGN_VALUES,
  TEXT_VALIGN_VALUES,
  type StyleProperty,
  type StylePropertyKey,
} from './globals.js';

/** The two project files the vocabulary describes. */
export type VocabularyFile = 'u8g2gl.xml' | 'globals.xml';

/**
 * What a reference attribute names: a catalogued display setup (§5.2), a font,
 * subject, style or image the project declares, or a path inside the project.
 */
export type ReferenceKind = 'display-setup' | 'font' | 'subject' | 'style' | 'image' | 'path';

/** An attribute's value type. */
export type VocabularyValueType =
  | { readonly kind: 'string' }
  | { readonly kind: 'int'; readonly min?: number; readonly max?: number }
  | { readonly kind: 'bool' }
  | { readonly kind: 'enum'; readonly values: readonly string[] }
  | { readonly kind: 'reference'; readonly to: ReferenceKind };

/** One attribute. */
export interface VocabularyAttribute {
  readonly name: string;
  readonly type: VocabularyValueType;
  /** Whether the parser or validator refuses a document without it. */
  readonly required: boolean;
  /** What applies when it is absent, as it would be written; undefined when nothing does. */
  readonly default?: string;
  /**
   * What a new element writes for this required attribute when it has no
   * default and its type's plainest value would be refused: an enum subject's
   * `values`, which needs two names.
   */
  readonly seed?: string;
  /** What it means, in plain words (design_spec §5.1–§5.3, §8, §10, §14). */
  readonly help: string;
  /** Shown, never edited in a form: changing it is a migration, not an edit (§15.4). */
  readonly readOnly?: boolean;
}

/** One element of a project file. */
export interface VocabularyElement {
  /** Stable, unique key: `<int>` in `<consts>` and in `<subjects>` differ. */
  readonly id: string;
  readonly file: VocabularyFile;
  readonly tag: string;
  /** What a form calls one: "Target", "String subject". */
  readonly label: string;
  /** The parent element's id; undefined for a file's root. */
  readonly parent: string | undefined;
  /** Whether a parent may hold more than one. */
  readonly repeats: boolean;
  /** For a repeating element: the fewest a project may have, when that is more than none. */
  readonly minimum?: number;
  /** Why it has that minimum, for a refused removal to say. */
  readonly minimumReason?: string;
  readonly help: string;
  /**
   * The schema version that added the element, e.g. "1.2", as a manifest's
   * `since` is for an element of a screen (§15.4). Absent when 1.0 has it.
   */
  readonly since?: string;
  readonly attributes: readonly VocabularyAttribute[];
}

/**
 * U8G2's two mirror rotations, `U8G2_MIRROR` (left–right) and
 * `U8G2_MIRROR_VERTICAL` (top–bottom), which schema 0.7 added. Like R0 and R2
 * they leave the display's size alone, so layout is unchanged; they exist for
 * panels seen through reflective or head-up-display glass.
 */
export const MIRROR_ROTATIONS: readonly string[] = ['MIRROR', 'MIRROR_VERTICAL'];

/**
 * The rotations a target accepts as written (§5.1): U8G2's `U8G2_R0`…`R3`, the
 * angle in degrees, or one of the mirrors. Pass 1
 * refuses anything else.
 */
export const ROTATION_VALUES: readonly string[] = ['R0', 'R1', 'R2', 'R3', '0', '90', '180', '270', ...MIRROR_ROTATIONS];

/** Each turning rotation's clockwise angle in degrees, for showing `R1` as 90°. A mirror has none. */
export const ROTATION_DEGREES: Readonly<Record<string, number>> = {
  R0: 0,
  R1: 90,
  R2: 180,
  R3: 270,
  '0': 0,
  '90': 90,
  '180': 180,
  '270': 270,
};

/**
 * A rotation in U8G2's own spelling without the `U8G2_` prefix: `R0`…`R3`, or
 * `MIRROR` / `MIRROR_VERTICAL`, so `U8G2_${rotation}` is always U8G2's macro.
 */
export type Rotation = 'R0' | 'R1' | 'R2' | 'R3' | 'MIRROR' | 'MIRROR_VERTICAL';

/**
 * Each written spelling's U8G2 rotation. The one table that equates `90` with
 * `R1`, so no consumer of a rotation compares spellings for itself.
 */
const ROTATION_BY_SPELLING: ReadonlyMap<string, Rotation> = new Map<string, Rotation>([
  ['R0', 'R0'],
  ['R1', 'R1'],
  ['R2', 'R2'],
  ['R3', 'R3'],
  ['0', 'R0'],
  ['90', 'R1'],
  ['180', 'R2'],
  ['270', 'R3'],
  ['MIRROR', 'MIRROR'],
  ['MIRROR_VERTICAL', 'MIRROR_VERTICAL'],
]);

/**
 * @brief The U8G2 rotation a target's `rotation` attribute means.
 *
 * The parser keeps the text as written, so the form still shows what the author
 * wrote; everything that *acts* on a rotation reads it through here instead.
 *
 * @param rotation The attribute's text, or undefined when it is absent.
 * @return `R0`…`R3` for any of the eight turning spellings, a mirror
 *         unchanged, `R0` when the
 *         attribute is absent (U8G2's own default), and undefined for anything
 *         else. Pass 1 reports an invalid value, so a caller given undefined
 *         need not say so again.
 */
export function normaliseRotation(rotation: string | undefined): Rotation | undefined {
  if (rotation === undefined) {
    return 'R0';
  }
  return ROTATION_BY_SPELLING.get(rotation);
}

/**
 * A string subject's length in bytes when `max_len` is absent (§5.3): the
 * runtime's `U8G2GL_MAX_STRING_LEN`, which the generator names rather than
 * copies, so this is the value shown, not one emitted.
 */
export const MAX_STRING_LEN_DEFAULT = '32';

/**
 * @brief The bytes of text a string subject holds: its `max_len`, or the default.
 * @param maxLen The `max_len` declared, if one is.
 */
export function stringCapacity(maxLen: number | undefined): number {
  return maxLen ?? Number(MAX_STRING_LEN_DEFAULT);
}

/**
 * The longest a string subject may be: the runtime counts `max_len + 1` bytes
 * in a `uint16_t`.
 */
export const MAX_STRING_LEN_LIMIT = 65534;

/**
 * @brief Why an integer is outside its attribute's range, as "must be at least
 *        1"; undefined when it is inside, or the attribute has none.
 *
 * @param type  The attribute's value type.
 * @param value The integer written.
 */
export function integerRangeProblem(type: VocabularyValueType, value: number): string | undefined {
  if (type.kind !== 'int') return undefined;
  const { min, max } = type;
  if ((min === undefined || value >= min) && (max === undefined || value <= max)) return undefined;
  if (min !== undefined && max !== undefined) return `must be from ${min} to ${max}`;
  return min !== undefined ? `must be at least ${min}` : `must be at most ${max}`;
}

// --- Shared attribute shapes ------------------------------------------------

// nameAttribute
// The `name` every declaration in globals.xml carries: how screens and styles
// refer to it.
//   what — what is named, for the help ("subject", "font")
function nameAttribute(what: string, referredAs: string): VocabularyAttribute {
  return {
    name: 'name',
    type: { kind: 'string' },
    required: true,
    help: `The ${what}'s name, unique in the project. ${referredAs}`,
  };
}

// --- u8g2gl.xml (§5.1) -------------------------------------------------------

const PROJECT_ELEMENTS: readonly VocabularyElement[] = [
  {
    id: 'project',
    file: 'u8g2gl.xml',
    tag: 'u8g2gl',
    label: 'Project',
    parent: undefined,
    repeats: false,
    help: "The project file: the project's identity, the displays it targets, and where generated code goes.",
    attributes: [
      {
        name: 'schema',
        type: { kind: 'string' },
        required: true,
        readOnly: true,
        help:
          'The version of the XML vocabulary this project is written in. The CLI refuses a version it does not know and names ' +
          'the changes an older one needs, so it changes only by migrating the project, never by editing this field.',
      },
      {
        name: 'name',
        type: { kind: 'string' },
        required: true,
        help: "The project's name, as the designer's title, the Explorer and generated file headers show it.",
      },
      {
        name: 'version',
        type: { kind: 'string' },
        required: true,
        help: "The project's own version, for you to manage. It is recorded, not interpreted.",
      },
    ],
  },
  {
    id: 'targets',
    file: 'u8g2gl.xml',
    tag: 'targets',
    label: 'Targets',
    parent: 'project',
    repeats: false,
    help: 'The hardware this project can be built for. The first target is the default.',
    attributes: [],
  },
  {
    id: 'target',
    file: 'u8g2gl.xml',
    tag: 'target',
    label: 'Target',
    parent: 'targets',
    repeats: true,
    minimum: 1,
    minimumReason: 'A project needs at least one target: it is what generate builds for and what the designer draws.',
    help:
      'One display the project can be built for. Its geometry, controller and bus all come from the display setup, never ' +
      'typed by hand. The first target is the default; the designer can show any of them.',
    attributes: [
      {
        name: 'name',
        type: { kind: 'string' },
        required: true,
        help: 'The target\'s name, unique in the project: what `generate --target` and the designer\'s target switcher use.',
      },
      {
        name: 'ram_budget',
        type: { kind: 'int', min: 0 },
        required: false,
        help:
          "RAM in bytes this target can spare for the UI. The budget report compares the project's static RAM with it " +
          'and says when it is over. With none, the report gives the figures without a verdict.',
      },
    ],
  },
  {
    id: 'display',
    file: 'u8g2gl.xml',
    tag: 'display',
    label: 'Display',
    parent: 'target',
    repeats: false,
    help: "The display the target drives, and how it is mounted. Its pins and bus are your firmware's board's to set, not U8G2GL's.",
    attributes: [
      {
        name: 'setup',
        type: { kind: 'reference', to: 'display-setup' },
        required: true,
        help:
          "The U8G2 full-buffer constructor for the display, such as U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI. It is the single " +
          'source of truth for the target: width, height, controller and bus are derived from U8G2\'s own tables.',
      },
      {
        name: 'rotation',
        type: { kind: 'enum', values: ROTATION_VALUES },
        required: false,
        default: 'R0',
        help:
          'How the display is mounted: R0 to R3, or 0, 90, 180 or 270 degrees clockwise; R1 and R3 swap its width and height. ' +
          'MIRROR and MIRROR_VERTICAL flip it left–right or top–bottom without changing its size, for a panel ' +
          'seen through reflective or head-up-display glass. U8G2 cannot know it, so it is yours to set. It is the rotation ' +
          "the board constructs the display with (U8G2GL_TARGET_ROTATION), not the controller's flip mode (setFlipMode()), " +
          "which is the firmware's to use at run time.",
      },
    ],
  },
  {
    id: 'output',
    file: 'u8g2gl.xml',
    tag: 'output',
    label: 'Output',
    parent: 'project',
    repeats: false,
    help: 'Where `generate` writes the C++ it produces.',
    attributes: [
      {
        name: 'dir',
        type: { kind: 'reference', to: 'path' },
        required: false,
        default: 'generated',
        help:
          'The directory generated files go to, inside the project. Generation never writes outside it, and removes stale ' +
          'generated files anywhere beneath it. The editor target uses this name with _editor after it.',
      },
      {
        name: 'prefix',
        type: { kind: 'string' },
        required: false,
        default: 'ui_',
        help:
          'The prefix of every generated identifier and file name. It is fixed at ui_, so the generated code reads ' +
          'against your XML; any other value is refused.',
      },
    ],
  },
];

// --- globals.xml (§5.3) ------------------------------------------------------

/**
 * Each §10 style property's help, by key. A `Record` over StylePropertyKey, so
 * a property added to STYLE_PROPERTIES without help does not compile.
 */
const STYLE_PROPERTY_HELP: Readonly<Record<StylePropertyKey, string>> = {
  font: 'The font text is drawn in: one declared in Fonts.',
  drawColor: 'The pixel value drawn: 1 sets pixels, 0 clears them, xor inverts what is beneath.',
  invert: 'Inverts the element\'s whole box, as a selection highlight does.',
  padding: 'Space in pixels between a button\'s side and its text, when the text is left or right aligned. Other elements ignore it.',
  border: 'Width in pixels of a frame on the element\'s box; 0 draws none, also on a button or a progress bar, which otherwise have one of 1. Half the box or more fills it.',
  radius: 'Rounds the corners, in pixels. Twice the radius may not exceed the smaller of the element\'s width and height.',
  align: 'Horizontal alignment of text within the element\'s width.',
  valign: 'Vertical alignment of text within the element\'s height: top, center or bottom. Labels and glyphs draw by it; other elements ignore it.',
  fontMode: 'Text background: solid paints the glyph box, transparent only the glyphs.',
  bitmapMode: 'Bitmap background: solid paints the whole image, transparent only its set pixels.',
};

// styleValueType
// A style property's value type, from how the parser reads it (STYLE_PROPERTIES'
// `kind`) and the one list of values each enumerated one takes.
function styleValueType(property: StyleProperty): VocabularyValueType {
  switch (property.key) {
    case 'font':
      return { kind: 'reference', to: 'font' };
    case 'drawColor':
      return { kind: 'enum', values: COLOR_VALUES };
    case 'align':
      return { kind: 'enum', values: TEXT_ALIGN_VALUES };
    case 'valign':
      return { kind: 'enum', values: TEXT_VALIGN_VALUES };
    case 'fontMode':
      return { kind: 'enum', values: FONT_MODE_VALUES };
    case 'bitmapMode':
      return { kind: 'enum', values: BITMAP_MODE_VALUES };
    default:
      return property.kind === 'bool' ? { kind: 'bool' } : { kind: 'int', ...property.range };
  }
}

// styleAttribute
// One §10 property as a `<style>` attribute, read through STYLE_PROPERTIES so
// the vocabulary never holds a second copy of the list.
function styleAttribute(property: StyleProperty): VocabularyAttribute {
  return {
    name: property.attribute,
    type: styleValueType(property),
    required: false,
    help: STYLE_PROPERTY_HELP[property.key],
  };
}

// subjectElement
// One subject type of §8.1: its tag, the type its value takes, and for a
// string its capacity.
function subjectElement(tag: 'int' | 'string' | 'bool' | 'time', label: string, valueType: VocabularyValueType, valueHelp: string): VocabularyElement {
  const attributes: VocabularyAttribute[] = [
    nameAttribute('subject', 'Bindings name it bare (`bind_text="station"`), and the firmware sets it through ui_set_<name>().'),
    {
      name: 'value',
      type: valueType,
      required: false,
      help: `The value the firmware boots with, compiled in. ${valueHelp}`,
    },
  ];
  if (tag === 'string') {
    attributes.push({
      name: 'max_len',
      type: { kind: 'int', min: 1, max: MAX_STRING_LEN_LIMIT },
      required: false,
      default: MAX_STRING_LEN_DEFAULT,
      help:
        'How many bytes of text the string holds, not counting its terminator: a letter such as é, or °, takes two. The framework owns the buffer and allocates ' +
        'max_len + 1 bytes, which the budget report counts; a longer value is cut short at run time.',
    });
  }
  return {
    id: `subject-${tag}`,
    file: 'globals.xml',
    tag,
    label,
    parent: 'subjects',
    repeats: true,
    help: `A ${tag} subject: a value the firmware sets at run time, which bound elements redraw from.`,
    attributes,
  };
}

// constElement
// One constant type of §7.2.
function constElement(tag: 'int' | 'string', label: string, valueType: VocabularyValueType): VocabularyElement {
  return {
    id: `const-${tag}`,
    file: 'globals.xml',
    tag,
    label,
    parent: 'consts',
    repeats: true,
    help: `A ${tag} constant, resolved at build time. Nothing of it ships to the device.`,
    attributes: [
      nameAttribute('constant', 'Any attribute refers to it as #name.'),
      { name: 'value', type: valueType, required: true, help: 'The value #name stands for wherever it is written.' },
    ],
  };
}

// groupElement
// A container directly under `<globals>`.
function groupElement(tag: string, label: string, help: string): VocabularyElement {
  return { id: tag, file: 'globals.xml', tag, label, parent: 'globals', repeats: false, help, attributes: [] };
}

// enumSubjectElement
// An `<enum>` subject (§8.1): an int subject whose values have names. It is not
// a fifth subject type: at run time it is an int subject holding its value's
// index, which is why it is described apart from subjectElement().
function enumSubjectElement(): VocabularyElement {
  return {
    id: 'subject-enum',
    file: 'globals.xml',
    tag: 'enum',
    label: 'Enum subject',
    parent: 'subjects',
    repeats: true,
    help:
      'An enum subject: one of a fixed list of named values, which the firmware sets with ' +
      'ui_set_<name>(UI_<NAME>_<VALUE>). It is held as an int, the index of its value, so it binds wherever an ' +
      'int subject does and costs what one costs.',
    attributes: [
      nameAttribute('subject', 'Bindings name it bare (`bind_index="weather"`), and the firmware sets it through ui_set_<name>().'),
      {
        name: 'values',
        type: { kind: 'string' },
        required: true,
        seed: 'off,on',
        help:
          'Its values, comma-separated, in order: at least two, each a C identifier, none twice. A value is held as ' +
          'its index, so the first is 0; reordering them changes what each index means.',
      },
      {
        name: 'value',
        type: { kind: 'string' },
        required: false,
        help: 'The value the firmware boots with, compiled in: one of its values. When absent, the first.',
      },
    ],
  };
}

// seriesSubjectElement
// A `<series>` subject (§8.1): readings, not one value, so it has a type and a
// length where the others have a value.
function seriesSubjectElement(): VocabularyElement {
  return {
    id: 'subject-series',
    file: 'globals.xml',
    tag: 'series',
    label: 'Series',
    parent: 'subjects',
    repeats: true,
    since: '1.2',
    help:
      'A list of readings, such as a day of temperatures. The firmware adds one with ui_add_<name>(), and the oldest ' +
      'drops off when it is full; ui_set_<name>() replaces them all and ui_clear_<name>() removes them. It starts empty.',
    attributes: [
      nameAttribute('series', 'Bindings name it bare, and the firmware fills it through ui_add_<name>() and ui_set_<name>().'),
      {
        name: 'type',
        type: { kind: 'enum', values: SERIES_READING_TYPES },
        required: true,
        seed: 'int16',
        help:
          'How each reading is stored: int8 and uint8 take 1 byte, int16 takes 2 and int32 takes 4. Readings are whole ' +
          'numbers, so hold 21.5 as 215. One outside the type becomes the nearest it holds. uint8 holds 0 to 255 and ' +
          'cannot hold a missing reading; the others can.',
      },
      {
        name: 'length',
        type: { kind: 'int', min: SERIES_MIN_LENGTH, max: SERIES_MAX_LENGTH },
        required: true,
        seed: '64',
        help: 'How many readings it holds. Each takes RAM all the time, which the budget report counts.',
      },
    ],
  };
}

const GLOBALS_ELEMENTS: readonly VocabularyElement[] = [
  {
    id: 'globals',
    file: 'globals.xml',
    tag: 'globals',
    label: 'Globals',
    parent: undefined,
    repeats: false,
    help: 'What every screen shares: subjects, fonts, images, styles and constants.',
    attributes: [],
  },
  groupElement('subjects', 'Subjects', 'The values the firmware sets at run time. Each costs RAM, which the budget counts.'),
  subjectElement('int', 'Int subject', { kind: 'int' }, 'A 32-bit signed integer.'),
  subjectElement('string', 'String subject', { kind: 'string' }, 'It must fit max_len.'),
  subjectElement('bool', 'Bool subject', { kind: 'bool' }, 'true or false.'),
  subjectElement('time', 'Time subject', { kind: 'int', min: 0, max: TIME_MAX }, 'Unix seconds; a clock draws it.'),
  enumSubjectElement(),
  seriesSubjectElement(),
  groupElement('fonts', 'Fonts', 'The fonts styles and elements may use.'),
  {
    id: 'font-builtin',
    file: 'globals.xml',
    tag: 'builtin',
    label: 'Built-in font',
    parent: 'fonts',
    repeats: true,
    help: "One of U8G2's own fonts, linked by name with no compilation step: the default way to get a font.",
    attributes: [
      {
        name: 'name',
        type: { kind: 'string' },
        required: true,
        help: "U8G2's name for the font, such as u8g2_font_6x10_mr. Styles and elements refer to it by this name.",
      },
    ],
  },
  {
    id: 'font-bdf',
    file: 'globals.xml',
    tag: 'bdf',
    label: 'BDF font',
    parent: 'fonts',
    repeats: true,
    help: "A font of your own, compiled from a BDF file by U8G2's bdfconv.",
    attributes: [
      nameAttribute('font', 'Styles and elements refer to it by this name.'),
      {
        name: 'src',
        type: { kind: 'reference', to: 'path' },
        required: true,
        help: 'The BDF file, relative to the project. Any licence file beside it is noted in the generated header.',
      },
      {
        name: 'range',
        type: { kind: 'string' },
        required: false,
        help:
          'Which codepoints to compile: single codepoints and a-b ranges, hexadecimal or decimal, separated by commas ' +
          '(0x20-0x7F,0xE000-0xE01F). Without it every glyph in the file is compiled, and the budget shows the cost.',
      },
    ],
  },
  groupElement('images', 'Images', 'The bitmaps elements may draw.'),
  {
    id: 'image-xbm',
    file: 'globals.xml',
    tag: 'xbm',
    label: 'XBM image',
    parent: 'images',
    repeats: true,
    help: 'A 1-bit XBM bitmap, used as it is.',
    attributes: [
      nameAttribute('image', 'Elements refer to it by this name.'),
      { name: 'src', type: { kind: 'reference', to: 'path' }, required: true, help: 'The .xbm file, relative to the project.' },
    ],
  },
  {
    id: 'image-convert',
    file: 'globals.xml',
    tag: 'convert',
    label: 'Converted image',
    parent: 'images',
    repeats: true,
    help: 'A PNG converted to 1-bit at build time, by threshold or by dithering.',
    attributes: [
      nameAttribute('image', 'Elements refer to it by this name.'),
      { name: 'src', type: { kind: 'reference', to: 'path' }, required: true, help: 'The PNG file, relative to the project.' },
      {
        name: 'width',
        type: { kind: 'int', min: 1 },
        required: true,
        help: 'The image\'s width in pixels. It declares what the file is; a PNG of another size is refused, never resampled.',
      },
      {
        name: 'height',
        type: { kind: 'int', min: 1 },
        required: true,
        help: 'The image\'s height in pixels. It declares what the file is; a PNG of another size is refused, never resampled.',
      },
      {
        name: 'mode',
        type: { kind: 'enum', values: CONVERT_MODES },
        required: false,
        default: 'threshold',
        help: 'threshold sets every pixel darker than the threshold, which suits icons; dither spreads the error, for photographs.',
      },
      {
        name: 'threshold',
        type: { kind: 'int', min: 0, max: 255 },
        required: false,
        default: String(DEFAULT_THRESHOLD),
        help: 'For threshold mode: a pixel whose luminance is below this, 0 to 255, is drawn.',
      },
    ],
  },
  groupElement('styles', 'Styles', `Named sets of the ${STYLE_PROPERTIES.length} style properties, applied with <style name>.`),
  {
    id: 'style',
    file: 'globals.xml',
    tag: 'style',
    label: 'Style',
    parent: 'styles',
    repeats: true,
    help: "A named style. An element's own attributes win over it.",
    attributes: [
      nameAttribute('style', 'Elements apply it with a <style name> child.'),
      ...STYLE_PROPERTIES.map(styleAttribute),
    ],
  },
  groupElement('consts', 'Consts', 'Named values resolved at build time.'),
  constElement('int', 'Int constant', { kind: 'int' }),
  constElement('string', 'String constant', { kind: 'string' }),
];

/**
 * Every element of `u8g2gl.xml` and `globals.xml`, each file's root first and
 * each child after its parent, in the order a form shows them.
 */
export const PROJECT_VOCABULARY: readonly VocabularyElement[] = [...PROJECT_ELEMENTS, ...GLOBALS_ELEMENTS];

/** Each element by id, built once. */
const BY_ID: ReadonlyMap<string, VocabularyElement> = new Map(PROJECT_VOCABULARY.map((element) => [element.id, element]));

/**
 * @brief One element of the vocabulary by id.
 *
 * @param id An element id, such as `target` or `subject-string`.
 * @return The element, or undefined for an id the vocabulary does not have.
 */
export function vocabularyElement(id: string): VocabularyElement | undefined {
  return BY_ID.get(id);
}

/** @brief An element's children, in vocabulary order. */
export function vocabularyChildren(id: string): readonly VocabularyElement[] {
  return PROJECT_VOCABULARY.filter((element) => element.parent === id);
}

/** @brief The root element of a project file. */
export function vocabularyRoots(): ReadonlyMap<VocabularyFile, VocabularyElement> {
  return new Map(PROJECT_VOCABULARY.filter((element) => element.parent === undefined).map((element) => [element.file, element]));
}
