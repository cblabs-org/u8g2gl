/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/gen-reference.test.mjs
 * Purpose: Proves the reference under docs/reference/ says only what the CLI
 *          accepts. The element pages are generated, so the test proves they
 *          are current and deterministic; every XML example on every page the
 *          reference owns is run through the built CLI's `validate`, so an
 *          example that stops passing fails here rather than in a reader's
 *          project; and every link resolves.
 * Description: An example is a fenced ```xml block preceded by a marker:
 *
 *                <!-- check: KIND [expect=CODE,CODE] -->
 *
 *              KIND says what the block is:
 *              - `globals`: a whole globals.xml. It becomes the page's
 *                globals for the blocks after it.
 *              - `project`: a whole u8g2gl.xml, likewise for the project file.
 *              - `widget`: a whole widget manifest, kept for the blocks after
 *                it, so a screen can instantiate it.
 *              - `screen`: a whole screen file, kept too, so a later
 *                `<screen_load_event>` can name it.
 *              - `view`: the inside of a screen's `<view>`, checked alone.
 *              - `none (reason)`: shown, never run: a fragment, said so.
 *              Each is validated in a project of its own under
 *              tmp/gen-reference-test/, with the page's globals, project,
 *              widgets and screens so far, and the diagnostics reported in its
 *              own file must be exactly the `expect` codes: none, without one.
 *              An unmarked xml block fails the test, so an example cannot
 *              join a page unrun. Files an example names by `src=` are
 *              supplied: an 8×8 XBM, a 16×16 PNG from test/generated_fixture/,
 *              and U8G2's own 6x10.bdf.
 *              Needs the built CLI (`cd cli && npm run build`).
 *              Usage: node --test scripts/gen-reference.test.mjs
 */

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENTS_DIR, loadCli, renderReference, staleFiles } from './gen-reference.mjs';
import { manifestPaths } from './runtime-manifests.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REFERENCE_DIR = join(REPO_ROOT, 'docs', 'reference');
const CLI = join(REPO_ROOT, 'cli', 'dist', 'node', 'cli.js');
const WORK = join(REPO_ROOT, 'tmp', 'gen-reference-test');

/** The pages this test owns the examples of: all of docs/reference/ but the CLI reference, whose examples are console runs. */
const EXAMPLE_PAGES = () => referencePages().filter((page) => page !== 'cli.md');

const DEFAULT_PROJECT = [
  '<u8g2gl schema="0.7" name="reference" version="0.1.0">',
  '    <targets>',
  '        <target name="main"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>',
  '    </targets>',
  '</u8g2gl>',
].join('\n');
const DEFAULT_GLOBALS = '<globals>\n</globals>';
const EMPTY_SCREEN = '<screen name="main">\n    <view>\n    </view>\n</screen>';
const XBM = '#define icon_width 8\n#define icon_height 8\nstatic unsigned char icon_bits[] = {\n  0x18, 0x3c, 0x7e, 0xff, 0xff, 0x7e, 0x3c, 0x18 };\n';

let cli;
before(async () => {
  cli = await loadCli();
  rmSync(WORK, { recursive: true, force: true });
});
after(() => rmSync(WORK, { recursive: true, force: true }));

// referencePages
// Every Markdown page under docs/reference/, as paths relative to it, sorted.
function referencePages() {
  const pages = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.name.endsWith('.md')) {
        pages.push(relative(REFERENCE_DIR, path));
      }
    }
  };
  walk(REFERENCE_DIR);
  return pages.sort();
}

// examplesOf
// The xml blocks of one page, each with its marker, in page order.
//   text — the page's Markdown
function examplesOf(text) {
  const lines = text.split('\n');
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== '```xml') {
      continue;
    }
    const end = lines.indexOf('```', i + 1);
    assert.ok(end > i, `an xml block at line ${i + 1} is never closed`);
    const marker = /^<!-- check: (\w+)(?: (.*?))? -->$/.exec((lines[i - 1] ?? '').trim());
    blocks.push({
      line: i + 1,
      kind: marker?.[1],
      options: marker?.[2] ?? '',
      xml: lines.slice(i + 1, end).join('\n'),
    });
    i = end;
  }
  return blocks;
}

// supplyAssets
// Writes every file an example names by src=, so validate finds it.
//   dir — the project directory
//   xml — every XML text in the project
function supplyAssets(dir, xml) {
  for (const [, src] of xml.matchAll(/src="([^"#$]+)"/g)) {
    const target = join(dir, src);
    mkdirSync(dirname(target), { recursive: true });
    if (src.endsWith('.xbm')) {
      writeFileSync(target, XBM);
    } else if (src.endsWith('.png')) {
      copyFileSync(join(REPO_ROOT, 'test', 'generated_fixture', 'assets', 'logo_mark.png'), target);
    } else if (src.endsWith('.bdf')) {
      copyFileSync(join(REPO_ROOT, 'extern', 'u8g2', 'tools', 'font', 'bdf', '6x10.bdf'), target);
    }
  }
}

// screenNameOf
// The name a whole screen file declares.
function screenNameOf(xml) {
  const match = /<screen\s+name="([^"]+)"/.exec(xml);
  assert.ok(match, 'a screen example has no <screen name>');
  return match[1];
}

// widgetNameOf
// The name a whole widget manifest declares.
function widgetNameOf(xml) {
  const match = /<widget\s+name="([^"]+)"/.exec(xml);
  assert.ok(match, 'a widget example has no <widget name>');
  return match[1];
}

// validateProject
// Runs the built CLI's validate on a project; its diagnostics.
function validateProject(dir) {
  const run = spawnSync(process.execPath, [CLI, 'validate', dir, '--json'], { encoding: 'utf8' });
  assert.ok(run.status === 0 || run.status === 1, `validate exited ${run.status}: ${run.stderr}`);
  return JSON.parse(run.stdout).diagnostics;
}

// checkPage
// Validates every marked example of one page; the problems found, as text.
//   page — a path relative to docs/reference/
function checkPage(page) {
  const problems = [];
  const state = { project: DEFAULT_PROJECT, globals: DEFAULT_GLOBALS, widgets: new Map(), screens: new Map() };
  const blocks = examplesOf(readFileSync(join(REFERENCE_DIR, page), 'utf8'));
  blocks.forEach((block, index) => {
    const where = `${page}:${block.line}`;
    if (block.kind === undefined) {
      problems.push(`${where}: an xml block with no <!-- check: ... --> marker`);
      return;
    }
    if (block.kind === 'none') {
      if (!/^\(.+\)$/.test(block.options)) {
        problems.push(`${where}: 'check: none' needs a reason in parentheses`);
      }
      return;
    }

    // --- Step 1: Lay the block into the page's project so far ---
    const next = { project: state.project, globals: state.globals, widgets: new Map(state.widgets), screens: new Map(state.screens) };
    let ownFile;
    switch (block.kind) {
      case 'project':
        next.project = block.xml;
        ownFile = 'u8g2gl.xml';
        break;
      case 'globals':
        next.globals = block.xml;
        ownFile = 'globals.xml';
        break;
      case 'widget': {
        const name = widgetNameOf(block.xml);
        next.widgets.set(name, block.xml);
        ownFile = `widgets/${name}/${name}.xml`;
        break;
      }
      case 'screen': {
        const name = screenNameOf(block.xml);
        next.screens.set(name, block.xml);
        ownFile = `screens/screen_${name}.xml`;
        break;
      }
      case 'view': {
        const name = `check_${index}`;
        const body = block.xml.split('\n').map((line) => `        ${line}`).join('\n');
        next.screens.set(name, `<screen name="${name}">\n    <view>\n${body}\n    </view>\n</screen>`);
        ownFile = `screens/screen_${name}.xml`;
        break;
      }
      default:
        problems.push(`${where}: unknown check kind '${block.kind}'`);
        return;
    }

    // --- Step 2: Write it out, with an empty screen if it has none yet ---
    const dir = join(WORK, page.replace(/[^A-Za-z0-9]+/g, '_'), String(block.line));
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, 'screens'), { recursive: true });
    const files = new Map([
      ['u8g2gl.xml', next.project],
      ['globals.xml', next.globals],
    ]);
    for (const [name, xml] of next.widgets) {
      files.set(`widgets/${name}/${name}.xml`, xml);
    }
    const screens = next.screens.size > 0 ? next.screens : new Map([['main', EMPTY_SCREEN]]);
    for (const [name, xml] of screens) {
      files.set(`screens/screen_${name}.xml`, xml);
    }
    for (const [path, xml] of files) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), `<?xml version="1.0" encoding="UTF-8"?>\n${xml}\n`);
    }
    supplyAssets(dir, [...files.values()].join('\n'));

    // --- Step 3: Its own diagnostics must be exactly what it expects ---
    const expected = (/expect=([A-Z0-9_,]+)/.exec(block.options)?.[1] ?? '').split(',').filter((c) => c !== '').sort();
    const own = validateProject(dir).filter((d) => d.file === ownFile || d.file === '');
    const codes = [...new Set(own.map((d) => d.code))].sort();
    if (codes.join(',') !== expected.join(',')) {
      const detail = own.map((d) => `      ${d.code} ${d.file}:${d.line}: ${d.message}`).join('\n');
      problems.push(`${where}: expected ${expected.length > 0 ? expected.join(', ') : 'no diagnostics'}, got:\n${detail || '      none'}`);
    }

    // --- Step 4: A clean globals, project, widget or screen carries forward ---
    if (block.kind !== 'view' && expected.length === 0) {
      Object.assign(state, next);
    }
  });
  return problems;
}

// slugsOf
// The anchors GitHub gives a Markdown page's headings.
function slugsOf(text) {
  const slugs = new Set();
  const counts = new Map();
  let fenced = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('```')) {
      fenced = !fenced;
    }
    const heading = /^#{1,6} (.*)$/.exec(line);
    if (fenced || heading === null) {
      continue;
    }
    const base = heading[1]
      .toLowerCase()
      .replace(/<[^>]*>/g, (tag) => tag.replace(/[<>]/g, ''))
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .replace(/ /g, '-');
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    slugs.add(seen === 0 ? base : `${base}-${seen}`);
  }
  return slugs;
}

describe('the generated element reference', () => {
  test('is deterministic', () => {
    const first = renderReference(cli);
    const second = renderReference(cli);
    assert.deepEqual([...first], [...second]);
  });

  test('is current: the committed pages are what the manifests generate', () => {
    const stale = staleFiles(renderReference(cli), ELEMENTS_DIR);
    assert.deepEqual(stale, { changed: [], missing: [], extra: [] }, 'run node scripts/gen-reference.mjs and commit the result');
  });

  test('staleFiles finds a changed, a missing and an unexpected page', () => {
    const pages = renderReference(cli);
    const dir = join(WORK, 'stale');
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const [path, text] of pages) {
      writeFileSync(join(dir, path), text);
    }
    writeFileSync(join(dir, 'u8g2gl_label.md'), `${pages.get('u8g2gl_label.md')}edited by hand\n`);
    rmSync(join(dir, 'u8g2gl_box.md'));
    writeFileSync(join(dir, 'u8g2gl_gone.md'), 'an element that no longer exists\n');
    assert.deepEqual(staleFiles(pages, dir), {
      changed: ['u8g2gl_label.md'],
      missing: ['u8g2gl_box.md'],
      extra: ['u8g2gl_gone.md'],
    });
  });

  test('--check exits 0 on the committed pages', () => {
    const run = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts', 'gen-reference.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });

  test('has a page for every manifest, and nothing else but the index and common.md', () => {
    const manifests = manifestPaths().map((path) => path.split('/').pop().replace(/\.xml$/, '.md'));
    assert.deepEqual([...renderReference(cli).keys()].sort(), ['README.md', 'common.md', ...manifests].sort());
  });
});

describe('the common attributes', () => {
  test('are each accepted by the validator on a class-backed element', () => {
    // One label per attribute, positioned so that attribute is the one that
    // places it. focus_style is on a switch the ring lists, since on anything
    // else it can never apply and is a warning.
    const uses = {
      name: 'x="0" y="0" width="40" height="10"',
      right: 'right="0" y="0" width="40" height="10"',
      bottom: 'x="0" bottom="0" width="40" height="10"',
      hcenter: 'hcenter="true" y="20" width="40" height="10"',
      vcenter: 'x="80" vcenter="true" width="40" height="10"',
      style: 'x="0" y="30" width="40" height="10" style="plain"',
      focus_style: 'x="0" y="40" width="40" height="10" focus_style="plain"',
    };
    assert.deepEqual(Object.keys(uses).sort(), [...cli.validator.COMMON_ATTRIBUTES].sort(), 'a common attribute has no use here');
    const dir = join(WORK, 'common');
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, 'screens'), { recursive: true });
    writeFileSync(join(dir, 'u8g2gl.xml'), DEFAULT_PROJECT);
    writeFileSync(
      join(dir, 'globals.xml'),
      '<globals><styles><style name="plain" border="true" /></styles><fonts><builtin name="u8g2_font_6x10_tr" /></fonts></globals>',
    );
    const elements = Object.entries(uses).map(([attribute, placing]) =>
      attribute === 'focus_style'
        ? `<u8g2gl_switch name="by_${attribute}" ${placing} />`
        : `<u8g2gl_label name="by_${attribute}" ${placing} font="u8g2_font_6x10_tr" />`,
    );
    const ring = '<focus_ring><focus name="by_focus_style" /></focus_ring>';
    writeFileSync(join(dir, 'screens', 'screen_main.xml'), `<screen name="main"><view>${elements.join('')}${ring}</view></screen>`);
    assert.deepEqual(validateProject(dir), []);
  });
});

describe('every example on the reference pages', () => {
  for (const page of EXAMPLE_PAGES()) {
    test(`${page} validates as marked`, () => {
      const problems = checkPage(page);
      assert.deepEqual(problems, [], problems.join('\n'));
    });
  }
});

// linkProblems
// The relative links of one page that lead nowhere: to no file, or to a heading
// the file does not have.
//   page — the page's path under docs/reference/
//   text — its Markdown
function linkProblems(page, text) {
  const file = join(REFERENCE_DIR, page);
  const problems = [];
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/.test(target)) {
      continue;
    }
    const [path, anchor] = target.split('#');
    const linked = path === '' ? file : resolve(dirname(file), path);
    if (!existsSync(linked)) {
      problems.push(`${page}: ${target} — no such file`);
    } else if (anchor !== undefined && linked.endsWith('.md') && !slugsOf(path === '' ? text : readFileSync(linked, 'utf8')).has(anchor)) {
      problems.push(`${page}: ${target} — no such heading`);
    }
  }
  return problems;
}

describe('every link on the reference pages', () => {
  test('resolves to a file, and to a heading where it names one', () => {
    const problems = referencePages().flatMap((page) => linkProblems(page, readFileSync(join(REFERENCE_DIR, page), 'utf8')));
    assert.deepEqual(problems, [], problems.join('\n'));
  });

  test('and the check finds a missing file and a missing heading, on the page of messages too', () => {
    const page = 'messages.md';
    assert.ok(referencePages().includes(page));
    const text = readFileSync(join(REFERENCE_DIR, page), 'utf8');
    const planted = `${text}\n[a](no-such-page.md) [b](attributes.md#no-such-heading) [c](#no_such_entry) [d](#off_panel)\n`;
    assert.deepEqual(linkProblems(page, planted), [
      'messages.md: no-such-page.md — no such file',
      'messages.md: attributes.md#no-such-heading — no such heading',
      'messages.md: #no_such_entry — no such heading',
    ]);
  });
});
