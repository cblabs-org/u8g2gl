#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/build-element-help.ts
 * Purpose: Carries into the CLI the parts of the element reference that no
 *          manifest and no schema table holds, so `u8g2gl elements` can say
 *          them where there is no manual: an example of each element, the help
 *          of the attributes every element takes, what the events, the
 *          conditions and the focus ring do, and what goes in a widget's file
 *          and a sample set. It copies what the reference
 *          already says, so the two cannot disagree.
 * Description: Element examples and common-attribute help come from the tables
 *              scripts/gen-reference.mjs exports. The rest is read from the
 *              reference's pages: a table's rows, and the first checked
 *              example under a heading. Every example used here is one
 *              scripts/gen-reference.test.mjs validates. A heading, table or
 *              example that has gone stops the build. Markdown links become
 *              their words. test/data/element-help.test.ts fails when
 *              src/data/element-help.json is not what this would write.
 *
 * Exports:
 * - buildElementHelp(): What element-help.json should hold
 *
 * Usage:
 *   npm run build:element-help
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { ElementExample, ElementHelp, PartHelp } from '../core/catalogue/element-reference.js';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..', '..');
const OUTPUT = resolve(SCRIPT_DIR, '..', 'data', 'element-help.json');

/** What this uses of scripts/gen-reference.mjs, which has no types of its own. */
interface ReferenceTables {
  readonly ELEMENT_EXAMPLES: Readonly<Record<string, ElementExample>>;
  readonly COMMON_ATTRIBUTE_HELP: Readonly<Record<string, { readonly values: string; readonly help: string }>>;
}

// plain
// Markdown prose as one line of plain text: bracketed links go, other links
// become their words, bold marks go. Code spans keep their backticks.
//   text — the Markdown
function plain(text: string): string {
  return text
    .replace(/\s*\((?:\[[^\]]*\]\([^)]*\)(?:,\s*)?)+\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// section
// A page's text under one `##` heading, up to the next.
//   page    — path under docs/reference/
//   heading — the heading's words
function section(page: string, heading: string): string {
  const text = readFileSync(resolve(REPO_ROOT, 'docs', 'reference', page), 'utf8');
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start < 0) throw new Error(`docs/reference/${page} has no '## ${heading}'.`);
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}

// rows
// Every table row whose first cell matches: the name in it, its second cell,
// and any cells after that.
//   text  — a section
//   first — the first cell, with the name to keep as its one group
function rows(text: string, first: RegExp): { name: string; help: string; rest: string[] }[] {
  const found = text.split('\n').flatMap((line) => {
    const cells = line.split(' | ').map((cell) => cell.replace(/^\| | \|$/g, ''));
    const name = first.exec(cells[0] ?? '')?.[1];
    return name === undefined || cells[1] === undefined ? [] : [{ name, help: plain(cells[1]), rest: cells.slice(2).map(plain) }];
  });
  if (found.length === 0) throw new Error(`No table row matches ${String(first)}.`);
  return found;
}

// firstExample
// The first example of a section that the reference test validates cleanly.
//   text — a section
//   kind — the check marker's kind
function firstExample(text: string, kind: string): string[] {
  const block = new RegExp(`<!-- check: ${kind} -->\\n\`\`\`xml\\n([\\s\\S]*?)\\n\`\`\``).exec(text)?.[1];
  if (block === undefined) throw new Error(`No '${kind}' example where one was expected.`);
  return block.split('\n');
}

// projectSections
// Each direct child of a project file's root in the reference's example of that
// file, by tag, its indentation removed.
//   lines — the file, indented four spaces a level as every example is
function projectSections(lines: readonly string[]): Record<string, string[]> {
  const sections: Record<string, string[]> = {};
  let tag: string | undefined;
  for (const line of lines.slice(1, -1)) {
    tag = /^ {4}<([a-z]+)/.exec(line)?.[1] ?? tag;
    if (tag !== undefined) (sections[tag] ??= []).push(line.slice(4));
  }
  return sections;
}

// subsection
// A section's text under one `###` heading, up to the next.
//   text    — the section
//   heading — the heading's words
function subsection(text: string, heading: string): string {
  const found = text.split('\n### ').find((part) => part.startsWith(`${heading}\n`));
  if (found === undefined) throw new Error(`No '### ${heading}' where one was expected.`);
  return `\n${found}`;
}

// widgetsPart
// A project's own elements: the three kinds, the manifest's tags, a prop's
// types, and the reference's layout widget and C++ widget with rows, each with
// its use in a screen.
//   paragraphs — a section's prose
function widgetsPart(paragraphs: (text: string) => string[]): PartHelp {
  const text = section('project-files.md', 'Widgets');
  const layout = subsection(text, 'A layout widget');
  const cpp = subsection(text, 'A C++ widget');
  const kinds = rows(text.slice(0, text.indexOf('\n### ')), /^\*\*(.+)\*\*$/).map(({ name, help }) => `${name} (${help})`);
  return {
    name: 'widgets',
    file: 'widgets/<name>/<name>.xml',
    description: [`${paragraphs(text)[0] ?? ''} ${kinds.join('; ')}.`, paragraphs(layout)[0] ?? ''].join(' '),
    tags: rows(subsection(text, 'The manifest'), /^`<(\w+)>`$/).map(({ name, help, rest }) => ({
      name,
      help: `${rest[0] ?? ''}${help === '—' ? '' : ` Attributes: ${help}.`}`,
    })),
    attributes: [],
    members: { title: "A <prop>'s type", rows: rows(section('elements/common.md', 'Types'), /^`(\w+)`$/).map(({ name, help }) => ({ name, help })) },
    example: [
      ...firstExample(layout, 'widget'),
      '',
      '<!-- In a screen: -->',
      ...firstExample(layout, 'view'),
      '',
      '<!-- One that takes rows, in <data>; its drawing is a C++ class: -->',
      ...firstExample(cpp, 'widget'),
    ],
  };
}

// samplesPart
// A sample set: its members, and the reference's example of one.
//   paragraphs — a section's prose
function samplesPart(paragraphs: (text: string) => string[]): PartHelp {
  const text = section('project-files.md', 'Sample sets');
  const example = /```json\n([\s\S]*?)\n```/.exec(text)?.[1];
  if (example === undefined) throw new Error('No sample set where one was expected.');
  return {
    name: 'samples',
    file: 'samples/<set>.json',
    description: paragraphs(text)[0] ?? '',
    tags: [],
    attributes: [],
    members: { title: 'Members', rows: rows(text, /^`(\w+)`$/).map(({ name, help }) => ({ name, help })) },
    example: example.split('\n'),
  };
}

/**
 * @brief What `src/data/element-help.json` should hold, read from the reference.
 *
 * @return The help, in the reference's own order.
 * @throws Error when a heading, table or example it reads is no longer there.
 */
export async function buildElementHelp(): Promise<ElementHelp> {
  const script = pathToFileURL(resolve(REPO_ROOT, 'scripts', 'gen-reference.mjs')).href;
  const tables = (await import(script)) as ReferenceTables;

  // --- Step 1: The parts of a screen that are not elements ---
  const events = section('elements/common.md', 'Events');
  const conditions = section('elements/common.md', 'Conditions');
  const ring = section('attributes.md', 'Focus ring');
  const paragraphs = (text: string): string[] => text.trim().split('\n\n').slice(1).filter((p) => /^[A-Z`]/.test(p)).map(plain);
  const named = (text: string, first: RegExp): { name: string; help: string }[] => rows(text, first).map(({ name, help }) => ({ name, help }));
  const parts: PartHelp[] = [
    {
      name: 'events',
      file: 'screen',
      description: paragraphs(events).join(' '),
      tags: named(events, /^`<(\w+)>`$/),
      attributes: [],
      example: firstExample(ring, 'view'),
    },
    {
      name: 'conditions',
      file: 'screen',
      description: paragraphs(conditions).join(' ').replace(/:$/, '.'),
      tags: rows(conditions, /^`<(bind_\w+)>`$/).map(({ name, help, rest }) => ({
        name,
        help: `Sets the flag while the ${help}. Subject types: ${rest[0] ?? ''}.`,
      })),
      attributes: named(conditions, /^`(\w+)`$/),
      example: firstExample(section('attributes.md', 'Conditions'), 'view'),
    },
    {
      name: 'focus_ring',
      file: 'screen',
      description: paragraphs(ring)[0] ?? '',
      tags: named(ring, /^`<(\w+) \w+>`$/),
      attributes: [],
      example: firstExample(ring, 'view'),
    },
    widgetsPart(paragraphs),
    samplesPart(paragraphs),
  ];

  // --- Step 2: The project files' sections, one example each ---
  const projectExamples = {
    ...projectSections(firstExample(section('project-files.md', '`u8g2gl.xml`'), 'project')),
    ...projectSections(firstExample(section('project-files.md', '`globals.xml`'), 'globals')),
  };

  return {
    commonAttributes: Object.entries(tables.COMMON_ATTRIBUTE_HELP).map(([name, { values, help }]) => ({ name, values: plain(values), help: plain(help) })),
    elementExamples: tables.ELEMENT_EXAMPLES,
    parts,
    projectExamples,
  };
}

// Only as a script: the staleness test imports the function above.
if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUTPUT, `${JSON.stringify(await buildElementHelp(), null, 2)}\n`, 'utf8');
  console.log(`[u8g2gl] Wrote ${OUTPUT}`);
}
