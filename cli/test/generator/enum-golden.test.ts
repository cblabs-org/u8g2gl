/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/enum-golden.test.ts
 * Purpose: Enum subjects (§8.1), from the XML to the generated C++: an
 *          `<enum>` in `<subjects>` is an int subject holding its value's
 *          index, with a C++ enum of its values and a setter taking that enum;
 *          it binds wherever an int subject does, and a flag directive's
 *          `ref_value` may name a value. Each of Pass 1's rules on its
 *          declaration, and Pass 5's on a `ref_value`, is an error at the
 *          attribute at fault.
 * Description: The `enum-project` fixture is generated as the goldens were
 *              (refresh-goldens.mjs, the fixed golden version) and compared
 *              byte for byte with `fixtures/enum-project/expected/` and
 *              `expected_editor/`. The rule cases edit the fixture's globals
 *              and screen text in memory. The C++ suite compiles the goldens
 *              and sets each value (test/test_enum_subjects.cpp).
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { emitEditorFiles } from '../../src/core/generator/emit/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { parseGlobalsFile, parseScreenFile } from '../../src/core/parser/index.js';
import { loadProject } from '../../src/node/load-project.js';

/** The version stamped into the goldens, as emit-golden.test.ts has it. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

const fixtureDir = resolve(__dirname, 'fixtures/enum-project');
const expectedDir = join(fixtureDir, 'expected');
const editorDir = join(fixtureDir, 'expected_editor');
const SCREEN = 'screens/screen_home.xml';

const screenText = readFileSync(join(fixtureDir, SCREEN), 'utf8');
const globalsText = readFileSync(join(fixtureDir, 'globals.xml'), 'utf8');

// generateWith
// The fixture generated, with its globals' or its screen's text replaced when
// one is given.
async function generateWith(globals?: string, screen?: string): Promise<ReturnType<typeof generate>> {
  const loaded = loadProject(fixtureDir);
  let model = loaded.model;
  if (globals !== undefined) {
    model = { ...model, globals: parseGlobalsFile(globals, 'globals.xml').value! };
  }
  if (screen !== undefined) {
    model = { ...model, screens: [parseScreenFile(screen, SCREEN).value!] };
  }
  const compiledAssets = await compileProjectAssets({ globals: model.globals, assets: loaded.assets });
  return generate({ ...model, generatorVersion: GOLDEN_GENERATOR_VERSION, compiledAssets });
}

// withWeather
// The fixture's globals with the weather subject's declaration replaced.
function withWeather(declaration: string): string {
  return globalsText.replace(/<enum name="weather"[^>]*\/>/, declaration);
}

// errorsOf
// A run's errors in one file as [code, offending text, message]. A declaration
// case is read in globals.xml alone: the screen's ref_value="rain" is refused
// too wherever the edited enum loses its rain.
function errorsOf(result: ReturnType<typeof generate>, file = 'globals.xml'): readonly (readonly [string, string | undefined, string])[] {
  return result.diagnostics.filter((d) => d.severity === 'error' && d.file === file).map((d) => [d.code, d.offendingText, d.message] as const);
}

const generated = await generateWith();

describe('enum subjects: the generated C++', () => {
  it('generates without a diagnostic, every file byte for byte as its golden', async () => {
    expect(generated.diagnostics).toEqual([]);
    expect(generated.files.map((file) => file.path).sort()).toEqual(readdirSync(expectedDir).sort());
    for (const file of generated.files) {
      expect(file.content, file.path).toBe(readFileSync(join(expectedDir, file.path), 'utf8'));
    }
    const loaded = loadProject(fixtureDir);
    const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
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
    }).files;
    expect(editor.map((file) => file.path).sort()).toEqual(readdirSync(editorDir).sort());
    for (const file of editor) {
      expect(file.content, file.path).toBe(readFileSync(join(editorDir, file.path), 'utf8'));
    }
  });

  it('declares each enum, its enumerators at their indices, and a getter and setter of it, in ui.hpp', () => {
    const hpp = generated.files.find((file) => file.path === 'ui.hpp')?.content ?? '';
    expect(hpp).toContain(
      [
        'enum ui_weather_t : int32_t {',
        '    UI_WEATHER_NONE = 0,',
        '    UI_WEATHER_CLEAR = 1,',
        '    UI_WEATHER_PARTLY_CLOUDY = 2,',
        '    UI_WEATHER_RAIN = 3,',
        '};',
        'extern u8g2gl_subject_int_n<5> ui_subject_weather;',
        'inline ui_weather_t ui_get_weather() { return static_cast<ui_weather_t>(ui_subject_weather.get()); }',
        'void ui_set_weather(ui_weather_t value);',
      ].join('\n'),
    );
    expect(hpp).toContain('void ui_set_mode(ui_mode_t value);');
    // The typed setter only: no int32_t overload to pass a number through.
    expect(hpp).not.toMatch(/ui_set_weather\(int32_t/);
  });

  it('stores it as an int subject booting on its value, or its first value when none is written', () => {
    const subjects = generated.files.find((file) => file.path === 'ui_subjects.cpp')?.content ?? '';
    expect(subjects).toContain('u8g2gl_subject_int_n<5> ui_subject_weather(UI_WEATHER_CLEAR);');
    expect(subjects).toContain('u8g2gl_subject_int_n<1> ui_subject_mode(UI_MODE_OFF);');
  });

  it('binds wherever an int subject does, and a ref_value naming a value compares its index', () => {
    const unit = generated.files.find((file) => file.path === 'ui_screen_home.cpp')?.content ?? '';
    expect(unit.split('\n').filter((line) => line.includes('ui_subject_')).map((line) => line.trim())).toEqual([
      'ui_obj_rain_note.bind_flag_if_not_eq(&ui_subject_weather, 3, U8G2GL_FLAG_HIDDEN);',
      'ui_obj_mode_note.bind_flag_if_eq(&ui_subject_mode, 0, U8G2GL_FLAG_HIDDEN);',
      'ui_obj_dry_note.bind_flag_if_gt(&ui_subject_weather, 2, U8G2GL_FLAG_HIDDEN);',
      'ui_obj_level.bind_value(&ui_subject_weather);',
      'ui_obj_index_text.bind_text(&ui_subject_weather, "%d");',
      'ui_obj_sky.bind_index(&ui_subject_weather);',
    ]);
  });

  it("chooses a glyph from a table by the enum's index: the table a string literal the widget points at", () => {
    const unit = generated.files.find((file) => file.path === 'ui_screen_home.cpp')?.content ?? '';
    expect(unit).toContain('    ui_obj_sky.set_glyphs(" \\342\\230\\200\\342\\230\\201\\342\\230\\202");');
    expect(unit).not.toContain('ui_obj_sky.set_glyph(');
    expect(unit).not.toContain('ui_obj_sky.set_index(');
  });
});

describe('enum subjects: the rules on a declaration', () => {
  it('values is required', async () => {
    const result = await generateWith(withWeather('<enum name="weather" />'));
    expect(errorsOf(result).map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.MISSING_REQUIRED, 'values']]);
    expect(result.files).toEqual([]);
  });

  it('needs at least two values', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="clear" />'));
    const errors = errorsOf(result);
    expect(errors.map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.MISSING_REQUIRED, 'values']]);
    expect(errors[0]?.[2]).toContain('an enum needs at least two');
  });

  it('each value is a C identifier, at the values attribute', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="clear,2wet,very wet" />'));
    expect(errorsOf(result).map(([code, text]) => [code, text])).toEqual([
      [DIAGNOSTIC_CODES.INVALID_NAME, '2wet'],
      [DIAGNOSTIC_CODES.INVALID_NAME, 'very wet'],
    ]);
    const located = result.diagnostics.find((d) => d.offendingText === '2wet');
    expect([located?.file, located?.line]).toEqual(['globals.xml', 9]);
  });

  it('an empty value, as a doubled comma writes, is no identifier', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="clear,,rain" />'));
    // An empty offending text is not carried: the diagnostic points at the attribute.
    expect(errorsOf(result).map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.INVALID_NAME, undefined]]);
  });

  it('no value twice', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="clear,rain,clear" />'));
    expect(errorsOf(result).map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.DUPLICATE_NAME, 'clear']]);
  });

  it('a value whose enumerator would hold a double underscore is refused', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="clear,_rain" />'));
    const errors = errorsOf(result);
    expect(errors.map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.INVALID_NAME, '_rain']]);
    expect(errors[0]?.[2]).toContain("'UI_WEATHER__RAIN'");
  });

  it('two values meeting once upper-cased collide in ui.hpp, named both', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="rain,RAIN" />'));
    const errors = errorsOf(result);
    expect(errors.map(([code]) => code)).toEqual([DIAGNOSTIC_CODES.NAME_COLLISION]);
    expect(errors[0]?.[2]).toContain('UI_WEATHER_RAIN');
    expect(errors[0]?.[2]).toContain("value 'rain' of subject 'weather'");
    expect(errors[0]?.[2]).toContain("value 'RAIN' of subject 'weather'");
  });

  it('value must be one of its values, with the closest suggested', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="none,clear,rain" value="rian" />'));
    expect(errorsOf(result).map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.INVALID_ENUM_VALUE, 'rian']]);
    const found = result.diagnostics.find((d) => d.code === DIAGNOSTIC_CODES.INVALID_ENUM_VALUE);
    expect(found?.message).toContain('none, clear, rain');
    expect(found?.suggestions).toEqual(['rain']);
  });

  it('a number is not a value: the subject boots by name', async () => {
    const result = await generateWith(withWeather('<enum name="weather" values="none,clear,rain" value="1" />'));
    expect(errorsOf(result).map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.INVALID_ENUM_VALUE, '1']]);
  });
});

describe('enum subjects: ref_value', () => {
  it('a name the enum lacks is an error at the directive, naming its values', async () => {
    const result = await generateWith(undefined, screenText.replace('ref_value="rain"', 'ref_value="snow"'));
    const errors = errorsOf(result, SCREEN);
    expect(errors.map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.INVALID_ENUM_VALUE, 'snow']]);
    expect(errors[0]?.[2]).toContain('none, clear, partly_cloudy, rain');
    expect(result.files).toEqual([]);
  });

  it('an int subject still takes only a number: a name is no value of it', async () => {
    const globals = globalsText.replace('<enum name="mode" values="off,on" />', '<int name="mode" value="0" />');
    const result = await generateWith(globals);
    expect(errorsOf(result, SCREEN).map(([code, text]) => [code, text])).toEqual([[DIAGNOSTIC_CODES.TYPE_MISMATCH, 'off']]);
  });
});
