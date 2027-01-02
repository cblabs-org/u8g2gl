/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/status-golden.test.ts
 * Purpose: The battery and the signal from XML to C++ (§6.3): the goldens of the
 *          `status-project` fixture, that only the kind of signal a design names
 *          is linked, and what is reported about each.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { generate } from '../../src/core/generator/index.js';
import { parseScreenFile } from '../../src/core/parser/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/status-project');
const SCREEN = 'screens/screen_home.xml';
const loaded = loadProject(fixtureDir);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });

// generateWith
// The fixture generated, or the same project with one element as its screen.
//   tag        — the element's
//   attributes — its own, after its name and place
function generateWith(tag?: string, attributes = ''): ReturnType<typeof generate> {
  const text = `<screen name="home"><view><${tag} name="c" x="0" y="0" width="24" height="17" ${attributes} /></view></screen>`;
  const screens = tag === undefined ? loaded.model.screens : [parseScreenFile(text, SCREEN).value!];
  return generate({ ...loaded.model, screens, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

// found
// What is reported about one element, as "CODE message".
function found(tag: string, attributes: string): string[] {
  return generateWith(tag, attributes).diagnostics.map((d) => `${d.code.replace('U8G2GL_', '')} ${d.message}`);
}

const generated = generateWith();

describe('the battery and the signal: the generated C++', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', () => {
    expect(generated.diagnostics).toEqual([]);
    const editor = emitEditorFiles({
      project: loaded.model.project,
      globals: loaded.model.globals,
      screens: loaded.model.screens,
      realised: generated.realised!,
      resolved: generated.resolved!,
      manifests: loaded.model.manifests,
      capacities: generated.capacities!,
      images: compiledAssets.images,
      compiledFonts: compiledAssets.fonts,
      bdfLicenceFiles: loaded.bdfLicenceFiles,
      generatorVersion: GOLDEN_GENERATOR_VERSION,
      target: generated.target!,
    });
    for (const [folder, files] of [['expected', generated.files], ['expected_editor', editor.files]] as const) {
      const directory = join(fixtureDir, folder);
      expect(files.map((file) => file.path).sort()).toEqual(readdirSync(directory).sort());
      for (const file of files) {
        expect(file.content, file.path).toBe(readFileSync(join(directory, file.path), 'utf8'));
      }
    }
  });

  it('names only the kind of signal the XML asks for, so the other is not linked', () => {
    const screen = (type: string): string =>
      generateWith('u8g2gl_signal', `type="${type}" bind_value="wifi_strength"`).files.find((file) => file.path === 'ui_screen_home.cpp')!.content;
    expect(screen('wifi')).toContain('set_type(u8g2gl_signal_wifi)');
    expect(screen('wifi')).not.toContain('u8g2gl_signal_bars');
    expect(screen('bars')).toContain('set_type(u8g2gl_signal_bars)');
    expect(screen('bars')).not.toContain('u8g2gl_signal_wifi');
  });
});

describe('the battery and the signal: what is reported', () => {
  it('a signal with no kind', () => {
    expect(found('u8g2gl_signal', '')).toEqual(["MISSING_REQUIRED Missing required attribute 'type' on <u8g2gl_signal>."]);
  });

  it('nothing for one with a kind alone, or a battery alone', () => {
    expect(found('u8g2gl_signal', 'type="wifi"')).toEqual([]);
    expect(found('u8g2gl_battery', '')).toEqual([]);
  });

  it('nothing for a strength outside the range, which is no bars or all of them', () => {
    expect(found('u8g2gl_signal', 'type="bars" value="-120"')).toEqual([]);
    expect(found('u8g2gl_signal', 'type="bars" value="-30"')).toEqual([]);
  });

  it('a range with nothing between its ends', () => {
    expect(found('u8g2gl_signal', 'type="bars" min_value="5" max_value="5"')[0]).toMatch(/^OUT_OF_BOUNDS .*so there is nothing between them/);
  });

  it('a level or a low level that is no percentage', () => {
    for (const attributes of ['value="101"', 'value="-2"', 'low_value="-1"', 'low_value="101"']) {
      expect(found('u8g2gl_battery', attributes), attributes).toHaveLength(1);
    }
  });

  it('a subject of another type', () => {
    expect(found('u8g2gl_battery', 'bind_charging="battery_percent"')).toHaveLength(1);
    expect(found('u8g2gl_battery', 'bind_value="plugged_in"')).toHaveLength(1);
  });
});
