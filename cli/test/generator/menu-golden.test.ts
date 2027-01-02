/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/menu-golden.test.ts
 * Purpose: The icon menu and the page dots from XML to C++ (§6.3): the goldens of
 *          the `menu-project` fixture, and what is reported about a menu's icons.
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

const fixtureDir = resolve(__dirname, 'fixtures/menu-project');
const SCREEN = 'screens/screen_images.xml';
const loaded = loadProject(fixtureDir);
const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });

// generateWith
// The fixture generated, or the same project with one element as its screen.
//   tag        — the element's
//   attributes — its own, after its name and place
function generateWith(tag?: string, attributes = ''): ReturnType<typeof generate> {
  const text = `<screen name="images"><view><${tag} name="c" x="0" y="0" width="128" height="40" ${attributes} /></view></screen>`;
  const screens = tag === undefined ? loaded.model.screens : [parseScreenFile(text, SCREEN).value!];
  return generate({ ...loaded.model, screens, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

// found
// What is reported about one element, as "CODE message".
function found(tag: string, attributes: string): string[] {
  return generateWith(tag, attributes).diagnostics.map((d) => `${d.code.replace('U8G2GL_', '')} ${d.message}`);
}

const generated = generateWith();

describe('the icon menu and the page dots: the generated C++', () => {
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

  it("says over each handle what it is and which values it follows, and declares the screens' function once", () => {
    const header = generated.files.find((file) => file.path === 'ui.hpp')!.content;
    expect(header).toContain('// <u8g2gl_page_dots>. Set these through their values, not here:\n//   value: ui_set_page()\nextern u8g2gl_page_dots& ui_images_pages;');
    expect(header.match(/^void note_screen\(u8g2gl_screen& screen\);$/gm)).toHaveLength(1);
    expect(header).toContain('inline int32_t ui_get_page() { return ui_subject_page.get(); }\nvoid ui_set_page(int32_t value);');
    expect(header).toContain('inline ui_mode_t ui_get_mode() { return static_cast<ui_mode_t>(ui_subject_mode.get()); }');
  });

  it("puts a screen's tree in scope for its function only where an object holds another", () => {
    const opened = (view: string): string => {
      const screen = parseScreenFile(`<screen name="images" on_open="note_screen"><view>${view}</view></screen>`, SCREEN).value!;
      const { files, diagnostics } = generate({ ...loaded.model, screens: [screen], generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
      expect(diagnostics).toEqual([]);
      return /void ui_screen_images_activate\(\) \{\n([\s\S]*?)\}/.exec(files.find((file) => file.path === 'ui_screen_images.cpp')!.content)![1]!;
    };
    const dots = '<u8g2gl_page_dots name="d" x="0" y="0" width="30" height="8" count="3" bind_value="page" />';
    expect(opened(dots)).toBe('    note_screen(ui_screen_images);\n');
    expect(opened(`<u8g2gl_obj name="c" x="0" y="0" width="40" height="20" bind_x="page">${dots}</u8g2gl_obj>`)).toContain('u8g2gl_event_scope tree_scope(');
  });

  it('writes images as one constant of their size, and characters with their font', () => {
    const line = (attributes: string): string =>
      generateWith('u8g2gl_icon_menu', `font="u8g2_font_5x7_tr" options="A|B" ${attributes}`).files.find((file) => file.path === 'ui_screen_images.cpp')!.content;
    expect(line('images="icon_home|icon_alerts"')).toContain('set_images(u8g2gl_images_of<16, 16, ui_image_icon_home, ui_image_icon_alerts>::value);');
    const characters = line('glyphs="&#65;&#129;" icon_font="u8g2_font_open_iconic_embedded_2x_t"');
    expect(characters).toContain('set_glyphs("A\\302\\201");');
    expect(characters).not.toContain('u8g2gl_images_of');
  });
});

describe('the icon menu: what is reported', () => {
  const menu = (attributes: string): string[] => found('u8g2gl_icon_menu', `font="u8g2_font_5x7_tr" ${attributes}`);

  it('no icons, and not as many as the options', () => {
    expect(menu('options="A|B"')).toEqual(["CHOICE_OPTIONS <u8g2gl_icon_menu> 'c' has no icons. Write images or glyphs, one for each option."]);
    expect(menu('options="A|B" images="icon_home"')).toEqual([
      "CHOICE_OPTIONS <u8g2gl_icon_menu> 'c' has 2 options but 1 icon in images. Write one for each option, in the same order.",
    ]);
    expect(menu('options="A" glyphs="AB" icon_font="u8g2_font_open_iconic_embedded_2x_t"')).toEqual([
      "CHOICE_OPTIONS <u8g2gl_icon_menu> 'c' has 1 option but 2 icons in glyphs. Write one for each option, in the same order.",
    ]);
  });

  it('an image that is not declared, by its own name in the list', () => {
    expect(menu('options="A|B" images="icon_home|icon_alert"')).toEqual([
      "UNKNOWN_IMAGE Unknown image 'icon_alert' referenced on <u8g2gl_icon_menu>.",
    ]);
  });

  it('characters with no font to be in, a font with no characters, and both ways at once', () => {
    expect(menu('options="A" glyphs="A"')).toEqual(['MISSING_REQUIRED glyphs on <u8g2gl_icon_menu> needs an icon_font: write icon_font.']);
    expect(menu('options="A" images="icon_home" icon_font="u8g2_font_5x7_tr"')).toEqual([
      "INERT_ATTRIBUTE icon_font has no effect on <u8g2gl_icon_menu> 'c': it is the font of glyphs, which is not written. Remove it: a later version may use it.",
    ]);
    expect(menu('options="A" glyphs="A" icon_font="nope"')).toEqual(["UNKNOWN_FONT Unknown font 'nope' referenced on <u8g2gl_icon_menu>."]);
    expect(menu('options="A" images="icon_home" glyphs="A" icon_font="u8g2_font_5x7_tr"')).toHaveLength(1);
  });

  it('nothing for captions that are an enum subject\'s names', () => {
    expect(menu('glyphs="ABH" icon_font="u8g2_font_open_iconic_embedded_2x_t" bind_value="mode"')).toEqual([]);
  });
});
