/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/fingerprint.test.ts
 * Purpose: What makes Generate ask before it replaces a file: any edit to a
 *          generated file is noticed, and nothing else is, neither git's line
 *          endings nor a file from before fingerprints. And that what is
 *          committed or shipped as generated is never taken for edited.
 * Description: The C++ and the JSON form, the pinned value that authors'
 *              committed files depend on, the write plan's own rules, and the
 *              Arduino library's examples, whose fingerprints a script that
 *              cannot load the CLI works out for itself.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isEdited, stampFingerprint } from '../../src/core/generator/fingerprint.js';
import { formatHeaderStamp, GENERATED_JSON_MARKER_KEY, GENERATED_JSON_MARKER_VALUE, GENERATED_MARKER } from '../../src/core/generator/header.js';
import { allAgreed, editedFiles, planOutput } from '../../src/core/generator/write-plan.js';

const REPO = resolve(__dirname, '../../..');

const STAMP = formatHeaderStamp({ source: 'u8g2gl.xml', schema: '0.7', generator: '1.0.0', target: 'main' });
const CPP = stampFingerprint(`${STAMP}\n#include "ui.hpp"\n// caf\u00e9 \u2603\n`);
const JSON_FILE = stampFingerprint(`${JSON.stringify({ [GENERATED_JSON_MARKER_KEY]: GENERATED_JSON_MARKER_VALUE, format: 'x', list: [1] }, null, 2)}\n`);

describe('the fingerprint', () => {
  it('is one line, after the stamp of a C++ file and after the marker of a JSON one', () => {
    // Pinned: a value that moved would make every author's committed files look edited.
    expect(CPP).toBe(`${STAMP}// fingerprint: ${CPP.split('// fingerprint: ')[1]?.split('\n')[0]}\n\n#include "ui.hpp"\n// caf\u00e9 \u2603\n`);
    expect(CPP.split('\n')[5]).toMatchInlineSnapshot(`"// fingerprint: 5ab6a5366583bfab-b1"`);
    expect(JSON_FILE.split('\n')[2]).toMatchInlineSnapshot(`"  "u8g2gl_fingerprint": "8edac3de9abb8e1b-89","`);
    expect(Object.keys(JSON.parse(JSON_FILE) as object)).toEqual(['u8g2gl_generated', 'u8g2gl_fingerprint', 'format', 'list']);
  });

  it.each([['C++', CPP], ['JSON', JSON_FILE]])('notices any edit to a %s file, and no line endings', (_language, text) => {
    expect(isEdited(text)).toBe(false);
    expect(isEdited(text.replaceAll('\n', '\r\n'))).toBe(false);
    // Git, or an editor, can leave a file with some of each.
    expect(isEdited(text.replace('\n', '\r\n'))).toBe(false);
    for (const edited of [`${text} `, `${text}\n`, text.slice(0, -1), text.replace('x', 'y').replace('ui.hpp', 'my.hpp'), text.replace('main', 'other').replace('[', '[0,'), `// mine\n${text}`]) {
      expect(isEdited(edited), edited).toBe(true);
      expect(isEdited(edited.replaceAll('\n', '\r\n')), edited).toBe(true);
    }
    // The line itself, damaged, is an edit too.
    expect(isEdited(text.replace(/(fingerprint"?: "?)[0-9a-f]+/, '$1'))).toBe(true);
  });

  it('says nothing of a file with none, and refuses to be put in a file with nowhere for it', () => {
    expect(isEdited(`${STAMP}// mine\n`)).toBe(false);
    expect(isEdited('// mine\n')).toBe(false);
    expect(isEdited('')).toBe(false);
    expect(() => stampFingerprint('// mine\n')).toThrow(/stamp or marker/);
    expect(() => stampFingerprint(`${GENERATED_MARKER}\n`)).toThrow(/stamp or marker/);
  });
});

describe('the edited files of a plan', () => {
  const next = stampFingerprint(`${STAMP}new\n`);
  // found
  // What a write of `files` into a directory holding `held` would ask about.
  const found = (files: Record<string, string>, held: Record<string, string>) => {
    const generated = Object.entries(files).map(([path, content]) => ({ path, content }));
    const textOf = (path: string): string | undefined => held[path];
    return editedFiles(planOutput(generated, { files: () => Object.keys(held).sort(), textOf }), generated, textOf);
  };

  it('are those it would replace or delete, never one it leaves or one that already says what it would write', () => {
    const held = { 'a.cpp': `${CPP}x`, 'gone.cpp': `${CPP}x`, 'clean.cpp': CPP, 'mine.cpp': '// mine\n' };
    expect(found({ 'a.cpp': next, 'clean.cpp': next, 'new.cpp': next }, held).map(({ path }) => path)).toEqual(['a.cpp', 'gone.cpp']);
    expect(found({ 'a.cpp': `${CPP}x` }, { 'a.cpp': `${CPP}x` })).toEqual([]);
    // Edited by hand to what the project now generates: only the fingerprint would change.
    expect(found({ 'a.cpp': next }, { 'a.cpp': next.replace(/fingerprint: .*/, 'fingerprint: 0-0').replaceAll('\n', '\r\n') })).toEqual([]);
  });

  it('are agreed to only as they were seen', () => {
    const [seen, other] = [found({ 'a.cpp': next }, { 'a.cpp': `${CPP}x` }), found({ 'a.cpp': next }, { 'a.cpp': `${CPP}y` })];
    expect(allAgreed([], [])).toBe(true);
    expect(allAgreed(seen, [])).toBe(false);
    expect(allAgreed(seen, seen)).toBe(true);
    expect(allAgreed(other, seen)).toBe(false);
    expect(allAgreed([...seen, { path: 'b.cpp', version: '1' }], seen)).toBe(false);
  });
});

describe('what is committed and shipped as generated', () => {
  it("the Arduino library's examples, stamped with another version there, do not look edited", async () => {
    const script = pathToFileURL(resolve(REPO, 'scripts/build-arduino-library.mjs')).href;
    const { libraryFiles } = (await import(script)) as { libraryFiles: () => { files: { path: string; bytes: Buffer }[] } };
    const generated = libraryFiles().files.filter(({ path }) => /^examples\/.*\/generated\//.test(path));
    expect(generated.length).toBeGreaterThan(20);
    for (const { path, bytes } of generated) {
      const text = bytes.toString('utf8');
      expect(text, path).toMatch(/^\/\/ fingerprint: [0-9a-f]{16}-[0-9a-f]+$/m);
      expect(text, path).not.toBe(readFileSync(resolve(REPO, path), 'utf8'));
      expect(isEdited(text), path).toBe(false);
    }
  });
});
