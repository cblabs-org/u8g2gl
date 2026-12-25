/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/parser/repeated-sections.test.ts
 * Purpose: Holds the rule that a section written twice is refused rather than
 *          half read. Every parser used to keep one of the two and drop the
 *          other in silence, so a pasted `<subjects>` block took every subject
 *          of the real one out of the generated code with nothing reported.
 * Description: Each section a file may hold once, written twice in an inline
 *              document: one error, at the second, naming the first's line,
 *              and a model holding what both say, so nothing that refers to
 *              either is reported as well. `<targets>` is not among them: its
 *              targets have always been read from every one written.
 */

import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseProjectFile, parseScreenFile, parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { checkProject, type ProjectModel } from '../../src/core/generator/check-project.js';
import { buildManifestRegistry, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';

/** One repeat's report, as the tests compare it. */
interface Repeat {
  readonly tag: string;
  readonly line: number;
  readonly column: number;
  readonly first: number;
}

/** The repeats reported; fails if anything else was, or a message leaves out the first's line. */
function repeats(diagnostics: readonly Diagnostic[]): Repeat[] {
  return diagnostics.map((d) => {
    expect(d.code, d.message).toBe(DIAGNOSTIC_CODES.DUPLICATE_SECTION);
    expect(d.severity).toBe('error');
    const first = /the first is at line (\d+)/.exec(d.message)?.[1];
    expect(first, d.message).toBeDefined();
    return { tag: d.offendingText ?? '', line: d.line, column: d.column, first: Number(first) };
  });
}

describe('a section written twice in globals.xml', () => {
  const sections = [
    { tag: 'consts', key: 'consts', item: (n: string) => `<int name="${n}" value="1" />` },
    { tag: 'subjects', key: 'subjects', item: (n: string) => `<int name="${n}" />` },
    { tag: 'styles', key: 'styles', item: (n: string) => `<style name="${n}" invert="true" />` },
    { tag: 'fonts', key: 'fonts', item: (n: string) => `<bdf name="${n}" src="${n}.bdf" />` },
    { tag: 'images', key: 'images', item: (n: string) => `<xbm name="${n}" src="${n}.xbm" />` },
  ] as const;

  it.each(sections)('<$tag>: one error at the second, and the items of both are kept', ({ tag, key, item }) => {
    const result = parseGlobalsFile(
      `<globals>\n  <${tag}>\n    ${item('one')}\n  </${tag}>\n  <${tag}>\n    ${item('two')}\n  </${tag}>\n</globals>\n`,
      'globals.xml',
    );
    expect(repeats(result.diagnostics)).toEqual([{ tag, line: 5, column: 3, first: 2 }]);
    expect((result.value?.[key] ?? []).map((entry) => entry.name)).toEqual(['one', 'two']);
  });

  it('is reported at every one after the first, each against the first', () => {
    const block = '  <subjects />\n';
    expect(repeats(parseGlobalsFile(`<globals>\n${block}${block}${block}</globals>\n`, 'globals.xml').diagnostics)).toEqual([
      { tag: 'subjects', line: 3, column: 3, first: 2 },
      { tag: 'subjects', line: 4, column: 3, first: 2 },
    ]);
  });

  it('still withholds the model for any other error beside it', () => {
    const result = parseGlobalsFile('<globals>\n  <fonts />\n  <fonts><nope /></fonts>\n</globals>\n', 'globals.xml');
    expect(result.diagnostics.map((d) => d.code)).toContain(DIAGNOSTIC_CODES.MALFORMED_XML);
    expect(result.value).toBeUndefined();
  });
});

describe('a section written twice in u8g2gl.xml', () => {
  const file = (target: string, tail: string): string =>
    `<u8g2gl schema="0.7" name="p" version="1.0.0">\n  <targets>\n    <target name="main">\n${target}    </target>\n  </targets>\n${tail}</u8g2gl>\n`;
  const SETUP = '      <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />\n';

  it('<output>: one error, and the first still says where output goes', () => {
    const result = parseProjectFile(file(SETUP, '  <output dir="one" />\n  <output dir="two" prefix="x" />\n'), 'u8g2gl.xml');
    expect(repeats(result.diagnostics)).toEqual([{ tag: 'output', line: 8, column: 3, first: 7 }]);
    expect(result.value?.output).toMatchObject({ dir: 'one', prefix: 'x' });
  });

  it('<display>: one error, and what only the second says is kept', () => {
    const result = parseProjectFile(file(`${SETUP}      <display rotation="180" />\n`, ''), 'u8g2gl.xml');
    expect(repeats(result.diagnostics)).toEqual([{ tag: 'display', line: 5, column: 7, first: 4 }]);
    expect(result.value?.targets[0]).toMatchObject({ setup: 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C', rotation: '180' });
  });

  it('<targets>: no error, because the targets of both are read', () => {
    const more = '  <targets>\n    <target name="other" />\n  </targets>\n';
    const result = parseProjectFile(file(SETUP, more), 'u8g2gl.xml');
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.targets.map((target) => target.name)).toEqual(['main', 'other']);
  });
});

describe('a section written twice in a screen', () => {
  const label = (name: string): string => `<u8g2gl_label name="${name}" />`;

  it('<styles> and <view>: one error each, and both are read', () => {
    const result = parseScreenFile(
      [
        '<screen name="main">',
        '  <styles><style name="a" /></styles>',
        '  <styles><style name="b" /></styles>',
        `  <view>${label('one')}</view>`,
        `  <view>${label('two')}</view>`,
        '</screen>',
      ].join('\n'),
      'screens/screen_main.xml',
    );
    expect(repeats(result.diagnostics)).toEqual([
      { tag: 'styles', line: 3, column: 3, first: 2 },
      { tag: 'view', line: 5, column: 3, first: 4 },
    ]);
    expect(result.value?.styles?.map((style) => style.name)).toEqual(['a', 'b']);
    expect(result.value?.view.children.map((node) => node.attributes.name)).toEqual(['one', 'two']);
  });

  it.each([
    ['both in the view', '  <view>\n<focus_ring><focus name="a" /></focus_ring>\n<focus_ring><focus name="b" /></focus_ring>\n</view>', 4, 3],
    ['one under the screen, before the view', '  <focus_ring><focus name="a" /></focus_ring>\n  <view>\n<focus_ring><focus name="b" /></focus_ring>\n</view>', 4, 2],
    ['one under the screen, after the view', '  <view>\n<focus_ring><focus name="a" /></focus_ring>\n</view>\n  <focus_ring><focus name="b" /></focus_ring>', 5, 3],
  ])('<focus_ring>, %s: one error at the later, and the entries of both', (_where, body, line, first) => {
    const result = parseScreenFile(`<screen name="main">\n${body}\n</screen>`, 'screens/screen_main.xml');
    expect(repeats(result.diagnostics)).toMatchObject([{ tag: 'focus_ring', line, first }]);
    expect(result.value?.view.focusRing?.entries.map((entry) => entry.name)).toEqual(['a', 'b']);
  });
});

describe('a section written twice in a widget manifest', () => {
  it('<api>, <view> and its <focus_ring>: one error each, and both are read', () => {
    const result = parseWidgetManifestFile(
      [
        '<widget name="wd_x">',
        '  <api label="First"><prop name="a" type="int" /></api>',
        '  <api label="Second"><prop name="b" type="int" /></api>',
        '  <view><u8g2gl_label name="one" /><focus_ring><focus name="one" /></focus_ring></view>',
        '  <view><u8g2gl_label name="two" /><focus_ring><focus name="two" /></focus_ring></view>',
        '</widget>',
      ].join('\n'),
      'widgets/wd_x/wd_x.xml',
    );
    expect(repeats(result.diagnostics)).toMatchObject([
      { tag: 'api', line: 3, first: 2 },
      { tag: 'view', line: 5, first: 4 },
      { tag: 'focus_ring', line: 5, first: 4 },
    ]);
    expect(result.value?.api.props.map((prop) => prop.name)).toEqual(['a', 'b']);
    expect(result.value?.api.label).toBe('First');
    expect(result.value?.view?.children.map((node) => node.attributes.name)).toEqual(['one', 'two']);
    expect(result.value?.view?.focusRing?.entries).toHaveLength(2);
  });
});

describe('checkProject() on a project with a section written twice', () => {
  it('reports the repeat and nothing about what refers to either block', () => {
    const project = parseProjectFile(
      '<u8g2gl schema="0.7" name="p" version="1.0.0"><targets><target name="main" setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></targets></u8g2gl>',
      'u8g2gl.xml',
    );
    const globals = parseGlobalsFile(
      '<globals>\n<fonts><builtin name="u8g2_font_6x10_tr" /></fonts>\n<subjects><string name="a" /></subjects>\n<subjects><string name="b" /></subjects>\n</globals>',
      'globals.xml',
    );
    const label = (name: string, y: number): string =>
      `<u8g2gl_label name="l_${name}" x="0" y="${y}" width="60" height="12" font="u8g2_font_6x10_tr" bind_text="${name}" />`;
    const screen = parseScreenFile(`<screen name="main"><view>${label('a', 0)}${label('b', 20)}</view></screen>`, 'screens/screen_main.xml');
    const model: ProjectModel = {
      project: project.value!,
      globals: globals.value!,
      screens: [screen.value!],
      manifests: buildManifestRegistry({ framework: parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests, project: [] }),
      catalogue: CATALOGUE,
      loadDiagnostics: [...project.diagnostics, ...globals.diagnostics, ...screen.diagnostics],
      hasProjectManifest: true,
      projectWithheld: false,
    };
    expect(repeats(checkProject(model, 'error').diagnostics)).toMatchObject([{ tag: 'subjects', line: 4, first: 3 }]);
  });
});
