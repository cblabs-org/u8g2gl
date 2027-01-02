/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/parser/parse-widget-manifest.ts
 * Purpose: Transforms raw XML AST into typed WidgetManifest models (§6.4, §13.1).
 * Description: Parses widget metadata (`name`, `extends`), public property descriptors —
 *              each resolving to a `setter=` or `draw=` emission target ([D-18]) — reactive
 *              binding slots, child collection element definitions, and the
 *              events the element fires (`<event>`, §6.5, D-1 WO2b).
 *
 *              PR-3R WO9 folded the former `parse-component.ts` in here: [D-18]
 *              leaves one element vocabulary, so a composite is parsed by this
 *              same function, distinguished only by an optional `<view>` child
 *              — not by a second root tag or a second parser. A `<component>`
 *              root (the tag this replaces) is a hard, named error rather than
 *              a generic "unexpected root element" diagnostic, because the
 *              fix is always the same three-step migration and the CLI can
 *              say so instead of making the author work it out.
 *
 *              Schema 0.5's palette metadata — `label`, `category` and
 *              `description` on `<api>` — is read here, trimmed, and nothing
 *              else: whether a value is allowed (its length, an empty value,
 *              a 0.4 project using it at all) is the schema pass's question,
 *              so this parser keeps whatever was written for that pass to
 *              judge. Schema 0.6's `icon` on `<api>` is read the same way,
 *              trimmed and located; whether the name exists is again the
 *              schema pass's question.
 *
 *              Schema 0.7's `<data>` blocks — the rows a collection widget
 *              takes at run time, each a `<field>` per argument of its access
 *              method — are read the same way: every attribute kept as
 *              written and located, so the schema pass can judge a count or a
 *              bound against the widget's props. An attribute or child this
 *              parser does not read is an error rather than dropped.
 *
 *              Schema 0.7's `<buffer>`s — bytes the framework owns for each
 *              instance (§9.7) — are read the same way, `bytes` kept as
 *              written for the schema pass to resolve.
 *
 *              A framework manifest may also declare a `<variant>`: a second
 *              class the element compiles to. It is read only for the names the
 *              caller says are the framework's; in a project's widget it is
 *              an unknown element, so it is no part of the schema.
 *
 * Exports:
 * - ManifestParseOptions: ParseOptions, and which manifests may declare a `<variant>`
 * - parseWidgetManifest: Transform a parsed RawXmlElement into a WidgetManifest model
 * - parseWidgetManifestFile: Parse a raw XML string into a ParseResult<WidgetManifest>
 */

import {
  PALETTE_METADATA_KEYS,
  type ApiBlock,
  type BindDef,
  type ClassVariant,
  type VariantCondition,
  type ElementArgDef,
  type ElementDef,
  type EventDef,
  type PaletteMetadataKey,
  type PaletteMetadataLocations,
  type PropDef,
  type PropType,
  type ChoiceDef,
  type ConstantDef,
  type RangeDef,
  type WidgetBuffer,
  type WidgetData,
  type WidgetDataField,
  type WidgetManifest,
} from '../schema/widget-manifest.js';
import type { AttributeLocation } from '../schema/source-location.js';
import type { View } from '../schema/screen.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import {
  getAttributeLocation,
  getAttributeValue,
  getBooleanAttribute,
  getChild,
  getChildren,
  getNumberAttribute,
  requireAttribute,
  takeSection,
  withholdsModel,
  type RawXmlElement,
} from './raw-xml.js';
import { checkVocabulary } from './check-vocabulary.js';
import { tagRule } from '../schema/file-vocabulary.js';
import { parseWidgetTree } from './parse-widget-tree.js';
import type { ParseOptions, SourceEdit } from './name-policy.js';
import { parseFocusRing } from './parse-screen.js';
import { tokenizeXml } from './cst-adapter.js';
import type { ParseResult } from './index.js';

/**
 * The specific, named fix for both `<component>`-removal hard errors ([D-18],
 * design_spec §15.4). Shared by the root-tag check below and by
 * `read-project.ts`'s `components/`-directory check, so the two diagnostics
 * a migrating author can hit read as one instruction rather than two
 * independently-worded guesses.
 */
export const COMPONENT_REMOVED_MIGRATION =
  "move 'components/x/' to 'widgets/x/', change its root element to " +
  "'<widget>', and give it a '<view>'";

/**
 * Transforms a raw XML root element into a typed WidgetManifest model.
 *
 * A composite (§6.4) is not a second parse path: it is this same function,
 * recognising an optional `<view>` child on the `<widget>` root. `extends`
 * is left unset when a `<view>` is present, because a composite has no C++
 * class of its own to extend (widget-manifest.ts) — `validate-schema.ts`
 * still requires `extends` on the plain-widget path only.
 */
export function parseWidgetManifest(
  root: RawXmlElement,
  filename: string,
  diagnostics: Diagnostic[],
  options?: ManifestParseOptions,
): WidgetManifest | undefined {
  if (root.name === 'component') {
    // Named hard error, not a generic "unexpected root" — §15.4 requires the
    // 0.4 vocabulary's removal to be diagnosable at the point of use, not
    // just in the one-time 0.3 schema-version refusal (validate-schema.ts).
    diagnostics.push({
      code: DIAGNOSTIC_CODES.MALFORMED_XML,
      severity: 'error',
      file: filename,
      line: root.loc.line,
      column: root.loc.column,
      message: `'<component>' is removed: ${COMPONENT_REMOVED_MIGRATION}.`,
      offendingText: root.name,
    });
    return undefined;
  }

  if (root.name !== 'widget') {
    diagnostics.push({
      code: DIAGNOSTIC_CODES.MALFORMED_XML,
      severity: 'error',
      file: filename,
      line: root.loc.line,
      column: root.loc.column,
      message: `Expected root element <widget>, found <${root.name}>`,
      offendingText: root.name,
    });
    return undefined;
  }

  const nameAttr = requireAttribute(root, 'name', filename, diagnostics);
  const name = nameAttr?.value ?? '';
  const mayDeclareVariants = options?.mayDeclareVariants?.(name) === true;
  checkVocabulary(root, 'widget', filename, diagnostics, { staticChildren: options?.staticChildren, mayDeclareVariants });

  const props: PropDef[] = [];
  const bindings: BindDef[] = [];
  const elements: ElementDef[] = [];
  const events: EventDef[] = [];
  const data: WidgetData[] = [];
  const buffers: WidgetBuffer[] = [];
  const conditions = new Map<string, VariantCondition[]>();
  let range: RangeDef | undefined;
  let constant: ConstantDef | undefined;
  let choice: ChoiceDef | undefined;

  // A composite's own `<api>` props are template parameters (§6.4, §13.6):
  // expansion substitutes them into the `<view>`, and the container is a plain
  // `u8g2gl_obj` with no such method, so nothing may call a setter for one.
  const isComposite = getChild(root, 'view') !== undefined;

  const apiEl = takeSection(root, 'api', filename, diagnostics);
  if (apiEl) {
    for (const child of apiEl.children) {
      if (child.name === 'prop') {
        const propNameAttr = requireAttribute(child, 'name', filename, diagnostics);
        const propTypeAttr = requireAttribute(child, 'type', filename, diagnostics);
        const propName = propNameAttr?.value ?? '';
        const propType = (propTypeAttr?.value ?? 'string') as PropType;
        // [D-18]: a property reaches the display through exactly one emission
        // target — `setter=` (a method on the element's class) or `draw=` (a
        // free `u8g2gl_draw_*` function for a classless drawing element,
        // §6.2). A plain widget's prop naming neither keeps the pre-[D-18]
        // `set_<name>` default rather than silently becoming a draw call. A
        // composite's template parameter gets no invented setter at all (PR-04
        // WO11b, WO10 finding 1): emission used to have to filter
        // `set_title_subject(…)` back out, because it would not compile.
        const setterAttr = getAttributeValue(child, 'setter');
        const drawAttr = getAttributeValue(child, 'draw');
        const setter = setterAttr ?? (drawAttr || isComposite ? undefined : `set_${propName}`);
        const defaultVal = getAttributeValue(child, 'default');
        const required = getBooleanAttribute(child, 'required', filename, diagnostics);
        const emit = getAttributeValue(child, 'emit');
        const values = getAttributeValue(child, 'values');
        const help = getAttributeValue(child, 'help');
        const min = getAttributeValue(child, 'min');
        const max = getAttributeValue(child, 'max');
        const fixedWidth = getBooleanAttribute(child, 'fixed_width', filename, diagnostics);
        const exactSize = getBooleanAttribute(child, 'exact_size', filename, diagnostics);
        const multiline = getAttributeValue(child, 'multiline')?.split(':');
        const valuesSince = versionsOf(getAttributeValue(child, 'values_since'));

        props.push({
          name: propName,
          type: propType,
          setter,
          draw: drawAttr,
          default: defaultVal,
          required,
          emit,
          values,
          help,
          ...withValue('min', min),
          ...withValue('max', max),
          ...(fixedWidth !== undefined ? { fixedWidth } : {}),
          ...(exactSize !== undefined ? { exactSize } : {}),
          ...withValue('excludes', getAttributeValue(child, 'excludes')),
          ...(mayDeclareVariants
            ? {
                ...withValue('overlaps', getAttributeValue(child, 'overlaps')),
                ...withValue('since', getAttributeValue(child, 'since')),
                ...withValue('numberFormat', getAttributeValue(child, 'number_format')),
                ...withValue('usedWhen', getAttributeValue(child, 'used_when')),
                ...withValue('needs', getAttributeValue(child, 'needs')),
                ...withValue('drawnIn', getAttributeValue(child, 'drawn_in')),
                ...(valuesSince === undefined ? {} : { valuesSince }),
                ...(multiline === undefined ? {} : { multiline: { when: multiline[0] ?? '', value: multiline[1] ?? '' } }),
              }
            : {}),
          loc: child.loc,
        });
      } else if (child.name === 'bind') {
        const bindNameAttr = requireAttribute(child, 'name', filename, diagnostics);
        const bindTypeAttr = requireAttribute(child, 'type', filename, diagnostics);
        const bindName = bindNameAttr?.value ?? '';
        const bindType = bindTypeAttr?.value ?? 'string';
        // A `prop=` binding's method is generated under the binding's own
        // name (§13.1), so its setter defaults exactly as a hand-written one's
        // does; writing both is the schema pass's OVERCONSTRAINED.
        const setter = getAttributeValue(child, 'setter') ?? bindName;
        const prop = getAttributeValue(child, 'prop');
        const fmt = getAttributeValue(child, 'fmt');
        const bindHelp = getAttributeValue(child, 'help');
        const nameLoc = getAttributeLocation(child, 'name');
        const typeLoc = getAttributeLocation(child, 'type');
        const setterLoc = getAttributeLocation(child, 'setter');
        const propLoc = getAttributeLocation(child, 'prop');

        bindings.push({
          name: bindName,
          type: bindType,
          setter,
          ...(prop !== undefined ? { prop } : {}),
          fmt,
          ...(bindHelp !== undefined ? { help: bindHelp } : {}),
          ...(mayDeclareVariants ? withValue('columnEach', getAttributeValue(child, 'column_each')) : {}),
          loc: child.loc,
          attributeLocs: {
            ...(nameLoc ? { name: nameLoc } : {}),
            ...(typeLoc ? { type: typeLoc } : {}),
            ...(setterLoc ? { setter: setterLoc } : {}),
            ...(propLoc ? { prop: propLoc } : {}),
          },
        });
      } else if (child.name === 'element') {
        const elemNameAttr = requireAttribute(child, 'name', filename, diagnostics);
        const elemName = elemNameAttr?.value ?? '';
        const access = getAttributeValue(child, 'access') ?? 'add';
        const help = getAttributeValue(child, 'help');

        const args: ElementArgDef[] = [];
        for (const argChild of child.children) {
          if (argChild.name === 'arg') {
            const argNameAttr = requireAttribute(argChild, 'name', filename, diagnostics);
            const argTypeAttr = requireAttribute(argChild, 'type', filename, diagnostics);
            const maxLen = getNumberAttribute(argChild, 'max_len', filename, diagnostics);

            const values = getAttributeValue(argChild, 'values');
            const emit = getAttributeValue(argChild, 'emit');
            const argHelp = getAttributeValue(argChild, 'help');
            args.push({
              name: argNameAttr?.value ?? '',
              type: (argTypeAttr?.value ?? 'string') as PropType,
              maxLen,
              ...(values !== undefined ? { values } : {}),
              ...(emit !== undefined ? { emit } : {}),
              ...(argHelp !== undefined ? { help: argHelp } : {}),
              loc: argChild.loc,
            });
          }
        }

        elements.push({
          name: elemName,
          access,
          args,
          help,
          loc: child.loc,
        });
      } else if (child.name === 'event') {
        // An event the element fires (§6.5, D-1 WO2b). Whether its name is one
        // the runtime has is the schema pass's question.
        const eventNameAttr = requireAttribute(child, 'name', filename, diagnostics);
        const eventHelp = getAttributeValue(child, 'help');
        const eventNameLoc = getAttributeLocation(child, 'name');
        events.push({
          name: eventNameAttr?.value ?? '',
          ...(eventHelp !== undefined ? { help: eventHelp } : {}),
          loc: child.loc,
          ...(eventNameLoc !== undefined ? { nameLoc: eventNameLoc } : {}),
        });
      } else if (child.name === 'data') {
        data.push(parseData(child, filename, diagnostics));
      } else if (child.name === 'buffer') {
        buffers.push(parseBuffer(child, filename, diagnostics));
      } else if (child.name === 'variant' && mayDeclareVariants) {
        const { className, ...condition } = parseVariant(child, filename, diagnostics);
        conditions.set(className, [...(conditions.get(className) ?? []), condition]);
      } else if (child.name === 'range' && mayDeclareVariants) {
        range = parseRange(child, filename, diagnostics);
      } else if (child.name === 'constant' && mayDeclareVariants) {
        constant = parseConstant(child, filename, diagnostics);
      } else if (child.name === 'choice' && mayDeclareVariants) {
        choice = parseChoice(child, filename, diagnostics);
      }
    }
  }

  const variants: ClassVariant[] = [...conditions].map(([className, asked]) => ({ className, conditions: asked }));
  const apiBlock: ApiBlock = {
    props,
    bindings,
    elements,
    events,
    data,
    buffers,
    ...(variants.length > 0 ? { variants } : {}),
    ...(range !== undefined ? { range } : {}),
    ...(constant !== undefined ? { constant } : {}),
    ...(choice !== undefined ? { choice } : {}),
    ...(apiEl && mayDeclareVariants ? { ...withValue('since', getAttributeValue(apiEl, 'since')), ...parseStartSize(apiEl) } : {}),
    ...(apiEl ? parsePaletteMetadata(apiEl) : {}),
    ...(apiEl ? parseIcon(apiEl) : {}),
    ...(apiEl ? parseUnused(apiEl) : {}),
    loc: apiEl?.loc,
  };

  // --- Composite view (§6.4, [D-18]) ---
  // One element vocabulary means a composite is this same `<widget>` root
  // with a `<view>` child, not a second tag. Both shapes keep `extends`
  // exactly as written (PR-04 WO7). A composite normally declares none — it
  // has no C++ class of its own — but one that does is claiming a class, which
  // Pass 8 refuses. Dropping it here made that refusal unreachable
  // from real XML (PR-04 WO5b F1): the author's `extends` vanished silently.
  //
  // No default is filled in here (PR-04 WO2, F2). Defaulting a missing
  // `extends` to 'u8g2gl_obj' made validate-schema.ts's "missing required
  // 'extends'" diagnostic unreachable and made u8g2gl_obj appear to extend
  // itself. The one legitimate default — a composite realises as u8g2gl_obj
  // (§13.12) — is applied by the manifest registry, where it is visible.
  const extendsLoc = getAttributeLocation(root, 'extends');
  const extendsVal = getAttributeValue(root, 'extends');
  const declaredExtends =
    extendsVal !== undefined && extendsLoc !== undefined ? { extends: extendsVal, extendsLoc } : {};
  const viewEl = takeSection(root, 'view', filename, diagnostics);
  if (!viewEl) {
    return {
      name,
      ...declaredExtends,
      api: apiBlock,
      loc: root.loc,
    };
  }

  const viewFocusRingEl = takeSection(viewEl, 'focus_ring', filename, diagnostics);
  const focusRing = viewFocusRingEl
    ? parseFocusRing(viewFocusRingEl, filename, diagnostics)
    : undefined;

  const visualChildren = viewEl.children.filter((child) => child.name !== 'focus_ring');
  const widgetChildren = parseWidgetTree(visualChildren, filename, diagnostics, options);

  const view: View = {
    children: widgetChildren,
    focusRing,
    loc: viewEl.loc,
  };

  return {
    name,
    ...declaredExtends,
    api: apiBlock,
    view,
    loc: root.loc,
  };
}

/** What parsing a widget manifest may be told. */
export interface ManifestParseOptions extends ParseOptions {
  /**
   * Whether a manifest of this name may declare `<variant>`: the framework's
   * own may. A loader answers yes for a framework name in a project too, so a
   * copied framework manifest is refused for shadowing the real one, which is
   * what is wrong with it. Absent, none may, and `<variant>` is an unknown
   * element, as in every project manifest that can load.
   */
  readonly mayDeclareVariants?: (name: string) => boolean;
}

// commaNames
// A comma-separated list of names, each trimmed, empty ones dropped.
function commaNames(text: string | undefined): string[] {
  return (text ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
}

// parseUnused
// Reads `unused` from an `<api>`: the props the element does nothing with, and
// where the list was written. Absent leaves both fields absent.
//   apiEl — the `<api>` element
function parseUnused(apiEl: RawXmlElement): Pick<ApiBlock, 'unused' | 'unusedLoc'> {
  const unusedLoc = getAttributeLocation(apiEl, 'unused');
  if (unusedLoc === undefined) return {};
  return { unused: commaNames(getAttributeValue(apiEl, 'unused')), unusedLoc };
}

// parseVariant
// One `<variant>` of a framework manifest: the class, a prop that asks for it,
// with the values that do if only some do, and the props that come with it.
//   el          — the `<variant>` element
//   filename    — for diagnostics
//   diagnostics — collector
function parseVariant(el: RawXmlElement, filename: string, diagnostics: Diagnostic[]): VariantCondition & { readonly className: string } {
  return {
    className: requireAttribute(el, 'class', filename, diagnostics)?.value ?? '',
    when: requireAttribute(el, 'when', filename, diagnostics)?.value ?? '',
    values: commaNames(getAttributeValue(el, 'values')),
    props: commaNames(getAttributeValue(el, 'props')),
  };
}

// parseChoice
// The `<choice>` of a framework manifest: which props hold the value, the
// options, their icons and the rows a sketch fills, and which binding writes the
// value back.
//   el          — the `<choice>` element
//   filename    — for diagnostics
//   diagnostics — collector
function parseChoice(el: RawXmlElement, filename: string, diagnostics: Diagnostic[]): ChoiceDef {
  const icons = getAttributeValue(el, 'icons');
  return {
    value: requireAttribute(el, 'value', filename, diagnostics)?.value ?? '',
    bind: requireAttribute(el, 'bind', filename, diagnostics)?.value ?? '',
    ...withValue('options', getAttributeValue(el, 'options')),
    ...withValue('rows', getAttributeValue(el, 'rows')),
    ...(icons === undefined ? {} : { icons: icons.split(',').map((name) => name.trim()) }),
  };
}

// parseRange
// The `<range>` of a framework manifest: the setter, and which props are the
// lowest value, the highest, the step and the starting value.
//   el          — the `<range>` element
//   filename    — for diagnostics
//   diagnostics — collector
function parseRange(el: RawXmlElement, filename: string, diagnostics: Diagnostic[]): RangeDef {
  return {
    setter: requireAttribute(el, 'setter', filename, diagnostics)?.value ?? '',
    min: requireAttribute(el, 'min', filename, diagnostics)?.value ?? '',
    max: requireAttribute(el, 'max', filename, diagnostics)?.value ?? '',
    ...withValue('step', getAttributeValue(el, 'step')),
    ...withValue('value', getAttributeValue(el, 'value')),
  };
}

// parseConstant
// The `<constant>` of a framework manifest: the setter, the struct, and which
// props are its members.
//   el          — the `<constant>` element
//   filename    — for diagnostics
//   diagnostics — collector
function parseConstant(el: RawXmlElement, filename: string, diagnostics: Diagnostic[]): ConstantDef {
  return {
    setter: requireAttribute(el, 'setter', filename, diagnostics)?.value ?? '',
    type: requireAttribute(el, 'type', filename, diagnostics)?.value ?? '',
    draw: requireAttribute(el, 'draw', filename, diagnostics)?.value ?? '',
    props: commaNames(getAttributeValue(el, 'props')),
  };
}

// attributeLocations
// Where each of `names` was written on `el`, for those that were.
//   el    — the element
//   names — the attributes to look for
function attributeLocations(el: RawXmlElement, names: readonly string[]): Record<string, AttributeLocation> {
  const locs: Record<string, AttributeLocation> = {};
  for (const name of names) {
    const loc = getAttributeLocation(el, name);
    if (loc !== undefined) locs[name] = loc;
  }
  return locs;
}

// parseData
// One `<data>` (schema 0.7): its attributes as written, and its `<field>`s in
// order. Only the shape is read here — `name` and a field's `type` are
// required, as a `<prop>`'s are — and whether a value is allowed (a count that
// names no int prop, `min` above `max`, a field type no row can carry) is the
// schema pass's question, judged against the widget's props.
//   el          — the `<data>` element
//   filename    — for diagnostics
//   diagnostics — collector
function parseData(el: RawXmlElement, filename: string, diagnostics: Diagnostic[]): WidgetData {
  const name = requireAttribute(el, 'name', filename, diagnostics)?.value ?? '';
  const fields: WidgetDataField[] = [];
  for (const child of getChildren(el, 'field')) {
    const fieldName = requireAttribute(child, 'name', filename, diagnostics)?.value ?? '';
    const fieldType = requireAttribute(child, 'type', filename, diagnostics)?.value ?? '';
    const optional = (attr: string): string | undefined => getAttributeValue(child, attr);
    fields.push({
      name: fieldName,
      type: fieldType as PropType,
      ...withValue('min', optional('min')),
      ...withValue('max', optional('max')),
      ...withValue('values', optional('values')),
      ...withValue('maxLen', optional('max_len')),
      ...withValue('repeat', optional('repeat')),
      ...withValue('help', optional('help')),
      loc: child.loc,
      attributeLocs: attributeLocations(child, tagRule('field').attributes),
    });
  }
  return {
    name,
    // No default access: §9.2 names no default method, and guessing `add`
    // would make a missing attribute a compile error in the editor build
    // rather than a diagnostic here. The schema pass requires it.
    access: getAttributeValue(el, 'access') ?? '',
    ...withValue('capacity', getAttributeValue(el, 'capacity')),
    ...withValue('help', getAttributeValue(el, 'help')),
    fields,
    loc: el.loc,
    attributeLocs: attributeLocations(el, tagRule('data').attributes),
  };
}

// parseBuffer
// One `<buffer>` (schema 0.7, §9.7): its attributes as written, located. Only
// the shape is read here: `name` is required, as a `<data>`'s is, and whether
// `bytes` resolves against the widget's int props is the schema pass's
// question (buffer-rules.ts). A `<buffer>` has no children, so any is an error.
//   el          — the `<buffer>` element
//   filename    — for diagnostics
//   diagnostics — collector
function parseBuffer(el: RawXmlElement, filename: string, diagnostics: Diagnostic[]): WidgetBuffer {
  const name = requireAttribute(el, 'name', filename, diagnostics)?.value ?? '';
  return {
    name,
    // No default: a buffer whose size is not written has no size to guess,
    // and the schema pass names the missing attribute.
    bytes: getAttributeValue(el, 'bytes') ?? '',
    ...withValue('help', getAttributeValue(el, 'help')),
    loc: el.loc,
    attributeLocs: attributeLocations(el, tagRule('buffer').attributes),
  };
}

// versionsOf
// A `values_since` list, "wrap:1.1,other:1.2", as each value's version.
//   list — the attribute, or undefined when it was not written
function versionsOf(list: string | undefined): Readonly<Record<string, string>> | undefined {
  if (list === undefined) return undefined;
  return Object.fromEntries(list.split(',').map((entry) => entry.split(':').map((part) => part.trim()) as [string, string]));
}

// withValue
// `{ [key]: value }` when the value was written, `{}` when it was not, so an
// absent attribute leaves its optional field absent rather than undefined.
function withValue<K extends string>(key: K, value: string | undefined): { [P in K]?: string } {
  return value === undefined ? {} : ({ [key]: value } as { [P in K]?: string });
}

/** An `<api>`'s palette metadata as parsed: the values written, and where. */
type ParsedPaletteMetadata = { -readonly [K in PaletteMetadataKey]?: string } & {
  metadataLocs?: PaletteMetadataLocations;
};

// parsePaletteMetadata
// Reads schema 0.5's `label`, `category` and `description` from an `<api>`,
// each trimmed, with where each was written. An attribute that is absent
// leaves its field absent; one written empty (or only whitespace) is kept as
// '' so the schema pass can say the author wrote it and meant nothing by it,
// rather than the parser quietly treating it as never written.
//   apiEl — the `<api>` element
function parsePaletteMetadata(apiEl: RawXmlElement): ParsedPaletteMetadata {
  const parsed: ParsedPaletteMetadata = {};
  const locs: { -readonly [K in PaletteMetadataKey]?: PaletteMetadataLocations[K] } = {};
  for (const key of PALETTE_METADATA_KEYS) {
    const value = getAttributeValue(apiEl, key);
    const loc = getAttributeLocation(apiEl, key);
    if (value === undefined || loc === undefined) continue;
    parsed[key] = value.trim();
    locs[key] = loc;
  }
  if (Object.keys(locs).length > 0) parsed.metadataLocs = locs;
  return parsed;
}

// parseStartSize
// Reads a framework manifest's `start_width` and `start_height`, the size the
// designer drops the element at. One not written leaves its field absent.
//   apiEl — the `<api>` element
function parseStartSize(apiEl: RawXmlElement): Pick<ApiBlock, 'startWidth' | 'startHeight'> {
  const width = getAttributeValue(apiEl, 'start_width');
  const height = getAttributeValue(apiEl, 'start_height');
  return {
    ...(width === undefined ? {} : { startWidth: Number(width) }),
    ...(height === undefined ? {} : { startHeight: Number(height) }),
  };
}

// parseIcon
// Reads schema 0.6's `icon` from an `<api>`, trimmed, with where it was
// written. As with the palette metadata, an empty value is kept as '' for the
// schema pass to refuse, and an absent one leaves both fields absent.
//   apiEl — the `<api>` element
function parseIcon(apiEl: RawXmlElement): Pick<ApiBlock, 'icon' | 'iconLoc'> {
  const value = getAttributeValue(apiEl, 'icon');
  const iconLoc = getAttributeLocation(apiEl, 'icon');
  if (value === undefined || iconLoc === undefined) return {};
  return { icon: value.trim(), iconLoc };
}

/**
 * Parses a widget manifest XML file from raw text into a ParseResult<WidgetManifest>.
 *
 * `options` matters only for a composite's `<view>` tree — a plain widget
 * manifest has no instantiated elements to name — but is threaded through
 * unconditionally so a caller need not know in advance which shape a file
 * will turn out to be, the same reasoning `parseScreenFile` uses.
 */
export function parseWidgetManifestFile(
  xml: string,
  filename: string,
  options?: ManifestParseOptions,
): ParseResult<WidgetManifest> {
  const rawDoc = tokenizeXml(xml, filename);
  const diagnostics = [...rawDoc.diagnostics];

  const nameEdits: SourceEdit[] = options?.nameEdits ?? [];

  if (!rawDoc.root) {
    return { diagnostics, nameEdits };
  }

  const manifest = parseWidgetManifest(rawDoc.root, filename, diagnostics, {
    ...options,
    nameEdits,
  });

  if (withholdsModel(diagnostics) || !manifest) {
    return { diagnostics, nameEdits };
  }

  return {
    value: manifest,
    diagnostics,
    nameEdits,
  };
}
