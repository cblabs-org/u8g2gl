/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/parser/file-vocabulary.test.ts
 * Purpose: Holds every tag of every project file to one rule: what the CLI
 *          does not read, it refuses. After 1.0 a refusal added later breaks
 *          projects, so a tag that escaped the check could never be fixed.
 * Description: Walks FILE_VOCABULARY. For each tag it writes the smallest
 *              document that holds it, with one stray attribute, then one
 *              stray child, then stray text, through the file's real parser,
 *              and expects each to be reported once, where it is. Two scans of
 *              the parsers' source then hold the table to them the other way:
 *              every attribute and child tag a parser reads by name is in it.
 *              Last, each retired word names what to write now, and a value
 *              that is neither true nor false is refused, not guessed. A border
 *              was three words and is one, so its old ones say the width to write,
 *              wherever a border can be.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseGlobalsFile, parseProjectFile, parseScreenFile, parseWidgetManifestFile } from '../../src/core/parser/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import { FILE_VOCABULARY, elementChildRule, type TagRule, FRAMEWORK_API_ATTRIBUTES, FRAMEWORK_BIND_ATTRIBUTES, FRAMEWORK_PROP_ATTRIBUTES } from '../../src/core/schema/file-vocabulary.js';
import { problemsOf } from '../helpers/small-project.js';

/** Each file's root rule and parser. A manifest is parsed as the framework's, which may hold a `<variant>`. */
const PARSERS: Readonly<Record<string, (xml: string) => { readonly diagnostics: readonly Diagnostic[] }>> = {
  project: (xml) => parseProjectFile(xml, 'f.xml'),
  globals: (xml) => parseGlobalsFile(xml, 'f.xml'),
  screen: (xml) => parseScreenFile(xml, 'f.xml'),
  widget: (xml) => parseWidgetManifestFile(xml, 'f.xml', { mayDeclareVariants: () => true }),
};

const RULES = [...FILE_VOCABULARY.values()];
const tagOf = (rule: TagRule): string => (rule.id === 'condition' ? 'bind_flag_if_eq' : rule.tag);

/** Every way down to a tag: the tags above it, from a file's root. */
function placesOf(rule: TagRule): readonly { readonly root: string; readonly above: readonly string[] }[] {
  if (rule.id in PARSERS) return [{ root: rule.id, above: [] }];
  if (elementChildRule(tagOf(rule)) === rule) {
    return ['screen', 'widget'].map((root) => ({ root, above: [root, 'view', 'u8g2gl_box'] }));
  }
  return RULES.filter((parent) => parent.children.includes(rule.id)).flatMap((parent) =>
    placesOf(parent).map(({ root, above }) => ({ root, above: [...above, tagOf(parent)] })),
  );
}

/** What parsing a file reports as not read, holding `written` below `above`. */
function strays(root: string, above: readonly string[], written: string): readonly string[] {
  const xml = `${above.map((tag) => `<${tag}>`).join('')}${written}${[...above].reverse().map((tag) => `</${tag}>`).join('')}`;
  return PARSERS[root]!(xml)
    .diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE || d.code === DIAGNOSTIC_CODES.MALFORMED_XML)
    .map((d) => `${d.code} ${d.severity} ${d.offendingText ?? ''} ${xml.slice(d.column - 1).startsWith(`<${tagWhere(written)}`) ? 'tag' : 'inside'}`);
}

// tagWhere
// The tag a written fragment starts with.
function tagWhere(written: string): string {
  return /^<(\w+)/.exec(written)?.[1] ?? '';
}

describe('every tag of every file refuses what the CLI does not read', () => {
  const cases = RULES.flatMap((rule) => placesOf(rule).map(({ root, above }) => ({ rule, root, above, where: [...above, tagOf(rule)].join(' > ') })));

  it('reaches every rule in the table', () => {
    expect(new Set(cases.map((c) => c.rule.id))).toEqual(new Set(FILE_VOCABULARY.keys()));
  });

  it.each(cases)('$where', ({ rule, root, above }) => {
    const tag = tagOf(rule);
    // --- Alone it is known, whatever else is missing ---
    expect(strays(root, above, `<${tag} />`)).toEqual([]);
    for (const name of rule.attributes) expect(strays(root, above, `<${tag} ${name}="1" />`), name).toEqual([]);
    // --- A stray attribute, child and text are each refused once ---
    expect(strays(root, above, `<${tag} zzzzzzzz="1" />`)).toEqual([`${DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE} error zzzzzzzz inside`]);
    expect(strays(root, above, `<${tag}>stray text</${tag}>`)).toEqual([`${DIAGNOSTIC_CODES.MALFORMED_XML} error stray text tag`]);
    if (rule.holdsElements !== true) {
      expect(strays(root, above, `<${tag}><zzzzzzzz/></${tag}>`)).toEqual([`${DIAGNOSTIC_CODES.MALFORMED_XML} error zzzzzzzz inside`]);
    }
  });

  it('refuses text inside an element, which would draw nothing', () => {
    const [found] = parseScreenFile('<screen name="s"><view><u8g2gl_label name="l">Hello</u8g2gl_label></view></screen>', 'f.xml').diagnostics;
    expect(found?.message).toBe("<u8g2gl_label> holds text, 'Hello', which nothing reads: write it as an attribute, or in a comment");
  });

  it.each([...FRAMEWORK_PROP_ATTRIBUTES])('refuses %s on a prop of a project’s own widget', (attribute) => {
    const text = `<widget name="wd_x" extends="u8g2gl_obj"><api><prop name="p" type="int" ${attribute}="1.1" /></api></widget>`;
    expect(parseWidgetManifestFile(text, 'f.xml').diagnostics.map((d) => d.message)).toEqual([
      expect.stringContaining(`'${attribute}'`),
    ]);
  });

  it.each([...FRAMEWORK_BIND_ATTRIBUTES])('refuses %s on a binding of a project’s own widget', (attribute) => {
    const text = `<widget name="wd_x" extends="u8g2gl_obj"><api><bind name="b" type="series" ${attribute}="a=b" /></api></widget>`;
    expect(parseWidgetManifestFile(text, 'f.xml').diagnostics.map((d) => d.message)).toEqual([
      expect.stringContaining(`'${attribute}'`),
    ]);
  });

  it.each([...FRAMEWORK_API_ATTRIBUTES])('refuses %s on the <api> of a project’s own widget', (attribute) => {
    const text = `<widget name="wd_x" extends="u8g2gl_obj"><api ${attribute}="1" /></widget>`;
    expect(parseWidgetManifestFile(text, 'f.xml').diagnostics.map((d) => d.message)).toEqual([expect.stringContaining(`'${attribute}'`)]);
  });

  it('refuses a <variant> in a project’s own widget', () => {
    const found = parseWidgetManifestFile('<widget name="wd_x" extends="u8g2gl_obj"><api><variant class="c" /></api></widget>', 'f.xml');
    expect(found.diagnostics.map((d) => d.message)).toEqual(["Unknown element '<variant>' in <api>"]);
  });
});

describe('the table has every word the parsers read', () => {
  const dir = resolve(__dirname, '../../src/core/parser');
  const source = readdirSync(dir)
    .filter((name) => name.startsWith('parse-'))
    .map((name) => readFileSync(join(dir, name), 'utf8'))
    .join('\n');
  // names
  // The string literals a set of calls is given as its second argument.
  const names = (calls: string): readonly string[] =>
    [...source.matchAll(new RegExp(`\\b(?:${calls})\\(\\s*[\\w.]+\\s*,\\s*'([^']+)'`, 'g'))].map((match) => match[1]!);

  it('every attribute', () => {
    const read = names('getAttribute|getAttributeValue|getNumberAttribute|getBooleanAttribute|requireAttribute|getAttributeLocation');
    const known = new Set([...RULES.flatMap((rule) => rule.attributes), ...FRAMEWORK_PROP_ATTRIBUTES, ...FRAMEWORK_BIND_ATTRIBUTES, ...FRAMEWORK_API_ATTRIBUTES]);
    expect(read.length).toBeGreaterThan(40);
    expect(read.filter((name) => !known.has(name))).toEqual([]);
  });

  it('every child tag', () => {
    const read = [...names('getChild|getChildren|takeSection'), ...[...source.matchAll(/child\.name === '([^']+)'/g)].map((match) => match[1]!)];
    const known = new Set(RULES.map((rule) => rule.tag));
    expect(read.length).toBeGreaterThan(20);
    expect(read.filter((name) => !known.has(name))).toEqual([]);
  });
});

describe('a retired word is refused with what to write now', () => {
  // found
  // The first stray word of a file, as its message and suggestions.
  const found = (root: string, xml: string): readonly [string | undefined, readonly string[] | undefined] => {
    const d = PARSERS[root]!(xml).diagnostics.find((x) => /^Unknown/.test(x.message));
    return [d?.message, d?.suggestions];
  };

  it.each([
    ['globals', '<globals><subjects><int name="a" default="4" /></subjects></globals>', "Unknown attribute 'default' on <int>: write 'value'.", ['value']],
    ['globals', '<globals><subjects><enum name="a" values="x,y" default="x" /></subjects></globals>', "Unknown attribute 'default' on <enum>: write 'value'.", ['value']],
    ['globals', '<globals><styles><style name="a" drawColor="1" /></styles></globals>', "Unknown attribute 'drawColor' on <style>: write 'draw_color'.", ['draw_color']],
    ['project', '<u8g2gl><targets><target name="a" setup="S" /></targets></u8g2gl>', `Unknown attribute 'setup' on <target>: write <display setup="S" /> inside the <target> and remove it here.`, undefined],
    ['project', '<u8g2gl><target name="a" /></u8g2gl>', "Unknown element '<target>' in <u8g2gl>: write it inside <targets>", undefined],
    ['screen', '<screen name="s"><view><focus_ring><entry name="a" /></focus_ring></view></screen>', "Unknown element '<entry>' in <focus_ring>: write <focus>", ['focus']],
    ['screen', '<screen name="s"><view><u8g2gl_box name="b"><bind_flag_if_eq subject="a" value="1" flag="hidden" /></u8g2gl_box></view></screen>', "Unknown attribute 'value' on <bind_flag_if_eq>: write 'ref_value'.", ['ref_value']],
    ['widget', '<widget name="w" extends="u8g2gl_obj"><api><prop name="a" type="int" animated="true" /></api></widget>', "Unknown attribute 'animated' on <prop>: remove it, as it never had any effect.", undefined],
  ])('%s: %s', (root, xml, message, suggestions) => {
    expect(found(root, xml)).toEqual([message, suggestions]);
  });
});

describe('a display written on its <target>, as init wrote it before 1.0', () => {
  // read
  // The one target of a project, and everything the parser says of it.
  const read = (target: string) => {
    const { value, diagnostics } = parseProjectFile(`<u8g2gl schema="1.0" name="p" version="1"><targets>${target}</targets></u8g2gl>`, 'u8g2gl.xml');
    return { target: value?.targets[0], messages: diagnostics.map((d) => d.message) };
  };

  it.each([
    ['setup alone', '<target name="a" setup="S" />', `Unknown attribute 'setup' on <target>: write <display setup="S" /> inside the <target> and remove it here.`, 'S', undefined],
    ['both, in either order', '<target rotation="R2" name="a" setup="S" />', `Unknown attributes 'rotation' and 'setup' on <target>: write <display setup="S" rotation="R2" /> inside the <target> and remove them here.`, 'S', 'R2'],
    ['a value is written as XML again', '<target name="a" setup="S&amp;&quot;" />', `Unknown attribute 'setup' on <target>: write <display setup="S&amp;&quot;" /> inside the <target> and remove it here.`, 'S&"', undefined],
    ['beside a <display> without it', '<target name="a" setup="S"><display rotation="R1" /></target>', `Unknown attribute 'setup' on <target>: replace the <target>'s <display> with <display rotation="R1" setup="S" /> and remove it here.`, 'S', 'R1'],
    ['beside a <display> that says it, which wins', '<target name="a" setup="S" rotation="R2"><display setup="T" rotation="R1" /></target>', `Unknown attributes 'setup' and 'rotation' on <target>: remove them, as the <target>'s <display> says them already.`, 'T', 'R1'],
  ])('%s: one error, and the display is still understood', (_name, xml, message, setup, rotation) => {
    const { target, messages } = read(xml);
    expect(messages).toEqual([message]);
    expect([target?.setup, target?.rotation]).toEqual([setup, rotation]);
  });
});

describe('a true or false value that is neither is refused, not guessed', () => {
  it.each([
    ['screen', '<screen name="s"><view><focus_ring wrap="no" /></view></screen>', 'wrap'],
    ['widget', '<widget name="w" extends="u8g2gl_obj"><api><prop name="a" type="int" required="yes" /></api></widget>', 'required'],
    ['widget', '<widget name="w" extends="u8g2gl_obj"><api><prop name="a" type="font" fixed_width="1" /></api></widget>', 'fixed_width'],
  ])('%s: %s', (root, xml, name) => {
    const [d, ...rest] = PARSERS[root]!(xml).diagnostics;
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ code: DIAGNOSTIC_CODES.INVALID_ENUM_VALUE, severity: 'error', suggestions: ['true', 'false'] });
    expect(d?.message).toContain(`'${name}'`);
  });
});

describe('a border is a width in pixels, and each word it had before 1.0 says so', () => {
  const AT = 'name="a" x="0" y="0" width="40" height="12"';
  const FONT = 'font="u8g2_font_6x10_tr"';
  const FONTS = '<fonts><builtin name="u8g2_font_6x10_tr" /></fonts>';
  const width = (attribute: string, value: string) => (value === 'true' ? `write ${attribute}="1", not ${attribute}="true".` : `write ${attribute}="0", not ${attribute}="false".`);

  it.each([
    [`<u8g2gl_button ${AT} ${FONT} border_width="2" />`, "Unknown attribute 'border_width' on <u8g2gl_button>: write 'border'."],
    [`<u8g2gl_progress_bar ${AT} frame="false" />`, "Unknown attribute 'frame' on <u8g2gl_progress_bar>: write 'border', a width in pixels: 0 for none, 1 as it starts."],
  ])('%s', (view, message) => {
    expect(problemsOf({ globals: FONTS, view })).toEqual([`UNKNOWN_ATTRIBUTE: ${message}`]);
  });

  it.each(['true', 'false'])('border="%s", on an element, over a style, and in a style', (value) => {
    expect(problemsOf({ view: `<u8g2gl_obj ${AT} border="${value}" />` })).toEqual([
      `TYPE_MISMATCH: 'border' on <u8g2gl_obj> 'a' is a width in pixels: ${width('border', value)}`,
    ]);
    expect(problemsOf({ view: `<u8g2gl_obj ${AT} style_border="${value}" />` })).toEqual([
      `TYPE_MISMATCH: 'style_border' on <u8g2gl_obj> 'a' is a width in pixels: ${width('style_border', value)}`,
    ]);
    expect(problemsOf({ globals: `<styles><style name="s" border="${value}" /></styles>` })).toEqual([
      `TYPE_MISMATCH: 'border' on <style> is a width in pixels: ${width('border', value)}`,
    ]);
  });
});
