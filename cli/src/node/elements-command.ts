/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/elements-command.ts
 * Purpose: `u8g2gl elements` — what a screen can hold and what each thing
 *          takes, from the installed package, so an author or an agent looks a
 *          name up instead of guessing it.
 * Description: `parseElementsArgs` turns the command line into options.
 *              `runElementsCommand` lists every element and part, or describes
 *              one. In a project's folder it knows the project's own widgets
 *              too; one of those has no example in the reference, so it shows
 *              the first place the project uses it. A project that cannot be
 *              read costs only its widgets, and stderr says so. The content is
 *              core/catalogue/element-reference.ts's; this file is its layout.
 *
 * Exports:
 * - ElementsArgs:         The parsed command line
 * - parseElementsArgs():  Parse it, or say why it is wrong
 * - ElementsContext:      Where output goes, and where the command runs
 * - runElementsCommand(): Run it; returns the exit code
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { findClosest } from '../core/catalogue/edit-distance.js';
import {
  describeElement,
  findPart,
  PROJECT_PARTS,
  type AttributeDescription,
  type ElementDescription,
  type ElementExample,
  type PartDescription,
} from '../core/catalogue/element-reference.js';
import { buildManifestRegistry, parseFrameworkManifests, type ManifestRegistry } from '../core/manifest/index.js';
import { compareCodeUnits } from '../core/order.js';
import { PROJECT_FILE } from '../core/project-fs/project-folder.js';
import { DIAGNOSTIC_CODES } from '../core/schema/diagnostic.js';
import { isElementNode, type WidgetNode, type WidgetNodeChild } from '../core/schema/widget-node.js';
import { FRAMEWORK_MANIFESTS } from '../data/manifests.js';
import { findProject } from './find-project.js';
import { jsonDiagnostics } from './json-diagnostics.js';
import { loadProject, type LoadedProject } from './load-project.js';

/** The parsed `elements` command line. */
export interface ElementsArgs {
  /** The element or part to describe; the list of all when undefined. */
  readonly name: string | undefined;
}

/** Where the command's output goes, and where it runs. */
export interface ElementsContext {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  /** The folder whose project's widgets are included. */
  readonly cwd: string;
  readonly json: boolean;
}

/**
 * @brief Parses `elements [name]`. A name may be typed as a tag, `<u8g2gl_box>`.
 *
 * @param args Subcommand arguments, global flags already removed.
 * @return The options, or `{ error }` with the message for a usage error.
 */
export function parseElementsArgs(args: readonly string[]): ElementsArgs | { readonly error: string } {
  const option = args.find((arg) => arg.startsWith('-'));
  if (option !== undefined) return { error: `Unknown option for elements: ${option}` };
  if (args.length > 1) return { error: `elements takes one name; got '${args[0]}' and '${args[1]}'.` };
  return { name: args[0]?.replace(/^<\/?|\/?>$/g, '') };
}

/**
 * @brief Lists what a screen can hold, or describes one element or part.
 *
 * @param args    From {@link parseElementsArgs}.
 * @param context Where output goes, and the folder the command runs in.
 * @return The exit status: 0, or 1 when nothing has the name asked for.
 */
export function runElementsCommand(args: ElementsArgs, context: ElementsContext): number {
  const project = projectHere(context);
  const registry =
    project?.model.manifests ??
    buildManifestRegistry({ framework: parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests, project: [] });

  if (args.name === undefined) {
    list(registry, context);
    return 0;
  }

  // --- An element first: every tag of a part is spelt unlike an element's ---
  const element = describeElement(registry, args.name);
  if (element !== undefined) {
    const example = element.example ?? projectExample(project, element.name);
    const described = example === undefined ? element : { ...element, example };
    context.out(context.json ? JSON.stringify({ element: described }, null, 2) : elementText(described));
    return 0;
  }
  const parts = findPart(args.name);
  if (parts.length > 0) {
    context.out(context.json ? JSON.stringify({ parts }, null, 2) : parts.map(partText).join('\n\n'));
    return 0;
  }
  return refuseUnknown(args.name, registry, context);
}

// projectHere
// The project the command runs in, or undefined when there is none or it cannot
// be read, which stderr then says.
function projectHere(context: ElementsContext): LoadedProject | undefined {
  const { path } = findProject(undefined, context.cwd);
  const folder = resolve(context.cwd, path);
  if (!existsSync(resolve(folder, PROJECT_FILE))) return undefined;
  try {
    return loadProject(folder, { label: path });
  } catch (error) {
    context.err(`This project's own widgets are left out: ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

// projectExample
// The first place a project's screens use an element, as written there.
//   project — the project, if any
//   tag     — the element
function projectExample(project: LoadedProject | undefined, tag: string): ElementExample | undefined {
  const find = (children: readonly WidgetNodeChild[]): WidgetNode | undefined => {
    for (const child of children) {
      if (!isElementNode(child)) continue;
      const found = child.tag === tag ? child : find(child.children);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  for (const screen of project?.model.screens ?? []) {
    const node = find(screen.view?.children ?? []);
    const text = node?.loc === undefined ? undefined : project?.fileContents.get(node.loc.file);
    if (node?.range === undefined || text === undefined) continue;
    // Continuation lines keep the file's indentation; take off what the first line has.
    const start = node.range.start;
    const indent = /[ \t]*$/.exec(text.slice(0, start))?.[0] ?? '';
    const lines = text.slice(start, node.range.end).split(/\r?\n/);
    return { view: lines.map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line)) };
  }
  return undefined;
}

// refuseUnknown
// Reports a name nothing has, with the nearest; returns the exit status.
function refuseUnknown(name: string, registry: ManifestRegistry, context: ElementsContext): number {
  const names = [...registry.tags, ...PROJECT_PARTS.flatMap((part) => [part.name, ...part.tags.map(({ tag }) => tag)])];
  // `label` for `u8g2gl_label` is the likeliest slip, so a tag is compared without
  // its prefix too, and one that differs by nothing else is the whole answer.
  const short = new Map(registry.tags.map((tag) => [tag.replace(/^u8g2gl_/, ''), tag]));
  const exact = short.get(name);
  const nearest = [...findClosest(name, [...short.keys()], 2).map((key) => short.get(key) ?? key), ...findClosest(name, names)];
  const suggestions = exact !== undefined ? [exact] : [...new Set(nearest)].slice(0, 3);
  const hint = suggestions.length > 0 ? `Did you mean: ${suggestions.join(', ')}?` : "Run 'u8g2gl elements' for them all.";
  const message = `Nothing is named '${name}'. ${hint}`;
  if (context.json) {
    const diagnostic = { code: DIAGNOSTIC_CODES.UNKNOWN_WIDGET, severity: 'error' as const, file: '', line: 1, column: 1, message, suggestions };
    context.out(JSON.stringify({ element: null, diagnostics: jsonDiagnostics([diagnostic]), errors: 1, warnings: 0 }, null, 2));
  } else {
    context.err(`Error: ${message}`);
  }
  return 1;
}

// firstSentence
// Enough of a description for a list.
function firstSentence(text: string): string {
  return /^.*?[.:](?= |$)/.exec(text)?.[0].replace(/:$/, '.') ?? text;
}

// table
// Two columns, the first as wide as its longest entry, indented by two.
function table(rows: readonly (readonly [string, string])[]): string[] {
  const width = Math.max(0, ...rows.map(([name]) => name.length));
  return rows.map(([name, text]) => `  ${name.padEnd(width)}  ${text}`.trimEnd());
}

// list
// Every element, the project's own first, then every part.
function list(registry: ManifestRegistry, context: ElementsContext): void {
  const elements = [...registry.tags]
    .sort(compareCodeUnits)
    .flatMap((tag) => describeElement(registry, tag) ?? [])
    .map(({ name, origin, description }) => ({ name, origin, description }));
  if (context.json) {
    const parts = PROJECT_PARTS.map(({ name, file, description, tags }) => ({ name, file, description, tags: tags.map(({ tag }) => tag) }));
    context.out(JSON.stringify({ elements, parts }, null, 2));
    return;
  }
  const rowsOf = (origin: string): [string, string][] =>
    elements.filter((element) => element.origin === origin).map(({ name, description }) => [name, firstSentence(description)]);
  const partsOf = (file: string): [string, string][] =>
    PROJECT_PARTS.filter((part) => part.file === file).map((part) => [part.name, firstSentence(part.description)]);
  const own = rowsOf('project');
  context.out(
    [
      ...(own.length > 0 ? ["This project's widgets:", ...table(own), ''] : []),
      'Elements, inside a screen\'s <view>:',
      ...table(rowsOf('framework')),
      '',
      'Also in a screen:',
      ...table(partsOf('screen')),
      '',
      'In files of their own:',
      ...table([...partsOf('widgets/<name>/<name>.xml'), ...partsOf('samples/<set>.json')]),
      '',
      'In globals.xml:',
      ...table(partsOf('globals.xml')),
      '',
      'In u8g2gl.xml:',
      ...table(partsOf('u8g2gl.xml')),
      '',
      "Run 'u8g2gl elements <name>' for what one takes, with an example.",
    ].join('\n'),
  );
}

// attributeRows
// Attributes as table rows: the name, then its type, limits, default and help.
function attributeRows(attributes: readonly AttributeDescription[]): [string, string][] {
  return attributes.map(({ name, type, required, default: fallback, values, min, max, help }) => {
    const range = min !== undefined && max !== undefined ? ` ${min} to ${max}` : min !== undefined ? ` from ${min}` : max !== undefined ? ` up to ${max}` : '';
    const kind = values === undefined ? `${type}${range}` : values.join(' | ');
    const absent = required ? ', required' : fallback === undefined ? '' : `, default ${fallback === '' ? '""' : fallback}`;
    return [name, `(${kind}${absent}) ${help}`];
  });
}

// block
// A titled, indented block with a blank line before it; nothing when it is empty.
function block(title: string, lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : ['', `${title}:`, ...lines];
}

// elementText
// One element, for a terminal.
function elementText(element: ElementDescription): string {
  const { children, example } = element;
  const tags = (names: readonly string[]): string => names.map((name) => `<${name}>`).join(' ');
  const inside = [
    `  ${tags(children.directives)}`,
    ...(children.elements ? ['  Other elements, placed relative to it and clipped to its box'] : []),
  ];
  return [
    `<${element.name}>${element.label === undefined ? '' : `  ${element.label}`}`,
    element.description,
    ...block('Attributes', table(attributeRows(element.attributes))),
    ...block('Attributes it shares with other elements', table(element.commonAttributes.map(({ name, values, help }) => [name, `(${values}) ${help}`]))),
    ...(element.styleOverrides.length > 0 ? ['', `Style properties, inline: ${element.styleOverrides.map((name) => `style_${name}`).join(', ')}`] : []),
    ...block(
      'Bindings, each naming a subject',
      table(element.bindings.map(({ name, subjects, format, help }) => [name, `(${subjects.join(' | ')}${format === undefined ? '' : `; printf format in ${format}`}) ${help}`])),
    ),
    ...block('Events, by trigger', table(element.events.map(({ trigger, needsFocus }) => [trigger, needsFocus ? 'only while it has the focus' : 'when input changes its value']))),
    ...block('May hold', inside),
    ...children.own.flatMap((child) => block(`<${child.tag}>, inside it. ${child.help}`.replace(/\.$/, ''), table(attributeRows(child.attributes)))),
    ...(example === undefined
      ? ['', 'No example: the project does not use it in a screen yet.']
      : [
          ...block('Example, in globals.xml', (example.globals ?? []).map((line) => `  ${line}`)),
          ...block('Example, in a <view>', example.view.map((line) => `  ${line}`)),
        ]),
  ].join('\n');
}

// partText
// One part, for a terminal.
function partText(part: PartDescription): string {
  return [
    `${part.name}, in ${part.file === 'screen' ? 'a screen' : part.file}`,
    part.description,
    ...part.tags.flatMap(({ tag, help, attributes }) => ['', `<${tag}>  ${help}`, ...table(attributeRows(attributes))]),
    ...(part.members === undefined ? [] : block(part.members.title, table(part.members.rows.map(({ name, help }) => [name, help])))),
    ...block('Example', part.example.map((line) => `  ${line}`.trimEnd())),
  ].join('\n');
}
