/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/elements-command.test.ts
 * Purpose: `u8g2gl elements` says what the validator accepts: every element
 *          and part, with the project's own widgets when run in a project.
 * Description: In process, against temporary projects init writes.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PROJECT_PARTS } from '../../src/core/catalogue/element-reference.js';
import { ACTION_ENUMERATORS } from '../../src/core/schema/input-model.js';
import { PROJECT_VOCABULARY } from '../../src/core/schema/project-vocabulary.js';
import { FLAG_COMPARISONS } from '../../src/core/schema/widget-node.js';
import { COMMON_ATTRIBUTES } from '../../src/core/validator/index.js';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { parseElementsArgs, runElementsCommand } from '../../src/node/elements-command.js';
import { runInitCommand } from '../../src/node/init-command.js';
import { makeTempDir, removeTempDirs } from './design/temp-project.js';

afterAll(removeTempDirs);

// run
// Runs the command in `cwd` and collects what it prints.
function run(name: string | undefined, cwd: string, json = false): { code: number; out: string; err: string } {
  const lines: { out: string[]; err: string[] } = { out: [], err: [] };
  const code = runElementsCommand({ name }, { out: (l) => lines.out.push(l), err: (l) => lines.err.push(l), cwd, json });
  return { code, out: lines.out.join('\n'), err: lines.err.join('\n') };
}

// project
// A project with one widget of its own, used once.
function project(): string {
  const cwd = makeTempDir('elements');
  runInitCommand(
    { dir: '.', name: 'board', display: undefined, layout: 'plain' },
    false,
    { out: () => undefined, err: () => undefined },
    cwd,
  );
  mkdirSync(join(cwd, 'widgets'), { recursive: true });
  writeFileSync(
    join(cwd, 'widgets', 'wd_gauge.xml'),
    `<widget name="wd_gauge">
    <api label="Gauge" description="A reading with its unit.">
        <prop name="unit" type="string" required="true" help="Shown after the reading." />
    </api>
    <view>
        <u8g2gl_box name="frame" x="0" y="0" width="10" height="4" />
    </view>
</widget>
`,
  );
  writeFileSync(
    join(cwd, 'screens', 'screen_main.xml'),
    `<screen name="main">
    <view>
        <wd_gauge name="oil" x="0" y="0" width="20" height="8"
                  unit="bar" />
    </view>
</screen>
`,
  );
  return cwd;
}

const EMPTY = makeTempDir('elements-empty');
const TAGS = FRAMEWORK_MANIFESTS.map(({ path }) => path.slice(path.lastIndexOf('/') + 1, -'.xml'.length));

describe('u8g2gl elements', () => {
  it('lists every element, then everything else an author writes', () => {
    const { code, out } = run(undefined, EMPTY);
    expect(code).toBe(0);
    for (const name of [...TAGS, ...PROJECT_PARTS.map((part) => part.name)]) expect(out).toMatch(new RegExp(`^  ${name} +\\S`, 'm'));
    const json = JSON.parse(run(undefined, EMPTY, true).out) as { elements: { name: string }[]; parts: { tags: string[] }[] };
    expect(json.elements.map(({ name }) => name).sort()).toEqual([...TAGS].sort());
  });

  it('knows every event, condition and project-file tag there is', () => {
    const tags = PROJECT_PARTS.flatMap((part) => part.tags.map(({ tag }) => tag));
    for (const tag of [...Object.keys(ACTION_ENUMERATORS), ...Object.keys(FLAG_COMPARISONS), 'focus_ring', 'focus']) expect(tags).toContain(tag);
    const roots = new Set(['project', 'globals']);
    for (const { id, tag, attributes } of PROJECT_VOCABULARY) {
      if (!roots.has(id) && attributes.length > 0) expect(tags).toContain(tag);
    }
    for (const part of PROJECT_PARTS) expect(part.example.length, part.name).toBeGreaterThan(0);
  });

  it.each(TAGS)('describes %s, with an example', (tag) => {
    const { element } = JSON.parse(run(tag, EMPTY, true).out) as { element: { description: string; attributes: { help: string }[]; example: { view: string[] } } };
    expect(element.description).not.toBe('');
    expect(element.attributes.filter(({ help }) => help === '')).toEqual([]);
    expect(element.example.view.join('\n')).toContain(`<${tag} `);
  });

  it('gives each kind of element only what it takes', () => {
    type Described = { element: { commonAttributes: { name: string }[]; flags: string[]; events: { trigger: string }[]; children: { elements: boolean } } };
    const describeTag = (tag: string): Described['element'] => (JSON.parse(run(tag, EMPTY, true).out) as Described).element;
    expect(describeTag('u8g2gl_switch').commonAttributes.map(({ name }) => name)).toEqual([...COMMON_ATTRIBUTES]);
    expect(describeTag('u8g2gl_switch').events.map(({ trigger }) => trigger)).toEqual(['press', 'long_press', 'value_changed']);
    expect(describeTag('u8g2gl_label').events.map(({ trigger }) => trigger)).toEqual(['press', 'long_press']);
    const line = describeTag('u8g2gl_line');
    expect([line.commonAttributes.map(({ name }) => name), line.flags, line.events, line.children.elements]).toEqual([['name'], ['hidden'], [], false]);
  });

  it("includes the project's widgets, each with the project's own use of it", () => {
    const cwd = project();
    expect(run(undefined, cwd).out).toMatch(/^This project's widgets:\n {2}wd_gauge {2}A reading with its unit\.$/m);
    const { out } = run('wd_gauge', cwd);
    expect(out).toContain('unit         (string, required) Shown after the reading.');
    expect(out).toContain('  <wd_gauge name="oil" x="0" y="0" width="20" height="8"\n            unit="bar" />');
    expect(run('wd_gauge', EMPTY).code).toBe(1);
  });

  it('describes a part by its name or by any of its tags', () => {
    expect(run('event_cb', EMPTY).out).toBe(run('events', EMPTY).out);
    const { parts } = JSON.parse(run('string', EMPTY, true).out) as { parts: { name: string }[] };
    expect(parts.map(({ name }) => name).sort()).toEqual(['consts', 'subjects']);
  });

  it('describes a widget file, with a prop\'s types and rows, and a sample set', () => {
    const widgets = run('widgets', EMPTY).out;
    expect(run('field', EMPTY).out).toBe(widgets);
    for (const tag of ['widget', 'api', 'prop', 'bind', 'element', 'arg', 'data', 'field', 'view']) expect(widgets).toContain(`\n<${tag}>  `);
    for (const type of ['int', 'bool', 'string', 'enum', 'font', 'image', 'color', 'subject', 'style']) expect(widgets).toMatch(new RegExp(`^  ${type} +\\S`, 'm'));
    expect(widgets).toContain('<title_bar name="bar"');
    const { parts } = JSON.parse(run('samples', EMPTY, true).out) as { parts: { file: string; members: { rows: { name: string }[] }; example: string[] }[] };
    expect(parts[0]?.file).toBe('samples/<set>.json');
    expect(parts[0]?.members.rows.map(({ name }) => name)).toEqual(Object.keys(JSON.parse(parts[0]?.example.join('\n') ?? '') as object));
  });

  it.each([
    ['label', 'u8g2gl_label'],
    ['lable', 'u8g2gl_label'],
    ['u8g2gl_buton', 'u8g2gl_button'],
    ['subject', 'subjects'],
  ])('refuses %s, suggesting %s', (typed, meant) => {
    const { code, out, err } = run(typed, EMPTY);
    expect([code, out]).toEqual([1, '']);
    expect(err).toContain(`Nothing is named '${typed}'. Did you mean: ${meant}`);
    const json = JSON.parse(run(typed, EMPTY, true).out) as { errors: number; diagnostics: { suggestions: string[] }[] };
    expect([Object.keys(json), json.errors, json.diagnostics[0]?.suggestions[0]]).toEqual([['diagnostics', 'errors', 'warnings'], 1, meant]);
  });

  it('reads its arguments strictly, and a tag as typed in XML', () => {
    expect(parseElementsArgs(['<u8g2gl_box>'])).toEqual({ name: 'u8g2gl_box' });
    expect(parseElementsArgs(['a', 'b'])).toEqual({ error: "elements takes one name; got 'a' and 'b'." });
    expect(parseElementsArgs(['--all'])).toEqual({ error: 'Unknown option for elements: --all' });
  });
});
