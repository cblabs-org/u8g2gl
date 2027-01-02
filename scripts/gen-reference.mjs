/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/gen-reference.mjs
 * Purpose: Writes the element reference, `docs/reference/elements/`, from the
 *          sources the CLI itself reads, so the pages cannot drift from what
 *          `validate` accepts (D-1 principle 1). One page per built-in element
 *          comes from its manifest (under `src/`, beside its class), read by
 *          the CLI's own manifest parser and registry, so inheritance through
 *          `extends` is resolved exactly as the validator resolves it.
 *          `common.md`, the attributes every element shares, comes from the
 *          schema modules' tables: the style properties, the flag
 *          comparisons, the triggers and actions, and the project vocabulary's
 *          help for each style property.
 * Description: Reads the built CLI (`cli/dist/`), never its TypeScript, so the
 *              script runs on plain Node; build the CLI first. Output is
 *              deterministic: pages in code-unit order of their element names,
 *              no dates, LF line endings, one final newline.
 *
 *              What is not data is held here, beside the code that prints it,
 *              and each is checked so it cannot drift silently:
 *              - ELEMENT_EXAMPLES, one minimal example per built-in. A manifest
 *                with no example, or an example for no manifest, stops the
 *                run; scripts/gen-reference.test.mjs runs `validate` on each.
 *              - COMMON_ATTRIBUTE_HELP, the text for each attribute every
 *                element accepts. Which attributes those are is the
 *                validator's exported COMMON_ATTRIBUTES; a mismatch stops
 *                the run.
 *              - PROP_TYPES, §13.2's type table. A manifest prop of a type
 *                missing from it stops the run.
 *              Usage:
 *                node scripts/gen-reference.mjs           write the pages
 *                node scripts/gen-reference.mjs --check   exit 1 if any is stale
 *
 * Exports:
 * - ELEMENTS_DIR:          Where the generated pages are written
 * - ELEMENT_EXAMPLES:      The example each element page shows
 * - COMMON_ATTRIBUTE_HELP: The help for each attribute every element accepts
 * - loadCli():             The CLI modules the pages are built from
 * - loadElements():        Every built-in element's effective manifest
 * - renderReference():     Every generated page, by path relative to ELEMENTS_DIR
 * - staleFiles():          Which pages differ from a directory's contents
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { manifestPaths, RUNTIME_SRC } from './runtime-manifests.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The manifests are found by runtime-manifests.mjs: they sit beside their classes in src/ ([D-23]).
const CLI_CORE = join(REPO_ROOT, 'cli', 'dist', 'core');

/** Where the generated pages are written. */
export const ELEMENTS_DIR = join(REPO_ROOT, 'docs', 'reference', 'elements');

/** Links from a generated page, which sits in docs/reference/elements/. */
const SPEC = '../../design_spec.md';
const ATTRIBUTES = '../attributes.md';
const PROJECT_FILES = '../project-files.md';

/** The command a stale page tells its reader to run. */
const REGENERATE = '`cd cli && npm run build && cd .. && node scripts/gen-reference.mjs`';

/**
 * §13.2's prop types: what an XML value of each type is. Keyed by the
 * manifest's `type`; a type missing here stops the run rather than printing
 * a page that leaves it unexplained.
 */
const PROP_TYPES = {
  int: 'A whole number: `12`, a constant `#name`, or integer arithmetic over them (`#screen_width - 8`), resolved at build time. Coordinates must fit `int16_t`.',
  time: 'A time in Unix seconds, `0` to `4294967295`. A clock shows the last as `--:--`.',
  bool: '`true` or `false`, nothing else.',
  string: 'Text, or a string constant `#name`; escaped for you in the generated C++.',
  enum: 'One of the values listed for the property.',
  font: 'The name of a font declared in `globals.xml` `<fonts>`, such as `u8g2_font_6x10_tr`.',
  image: 'The name of an image declared in `globals.xml` `<images>`.',
  images: 'The names of images declared in `globals.xml` `<images>`, all of one size, with a bar between them: `home|clock`.',
  color: 'A draw colour: `0` clears pixels, `1` sets them, `xor` inverts what is beneath.',
  points: 'The corners of a shape, each as `x,y` in whole pixels from its own `x` and `y`, with spaces between: `0,0 20,5 8,30`. From 3 to 64 of them.',
  subject: 'The name of a subject declared in `globals.xml` `<subjects>`. Used by widget props, not by built-ins.',
  style: 'The name of a style declared in a `<styles>` block in scope.',
};

/**
 * What the reference says about each attribute every element accepts, which
 * no manifest declares because none reaches a setter or a draw call. Which
 * attributes those are is the validator's list (`COMMON_ATTRIBUTES`, exported
 * by cli/src/core/validator/), never a copy: an attribute it accepts with no
 * entry here, or an entry for one it does not, stops the run.
 */
export const COMMON_ATTRIBUTE_HELP = {
  name: {
    values: 'Lowercase letters, digits and `_`, starting with a letter, unique in its screen',
    help: 'The element\'s identity: its C++ variable (`ui_<screen>_<name>`), and how focus rings, sample sets and the designer refer to it. Every element needs one; `validate --fix-names` writes generated names in. No `__`, and nothing starting `u8g2gl_` or `ui_`.',
    spec: '#134-identifier-mangling',
  },
  right: {
    values: 'int',
    help: 'Places the element horizontally by its distance from the container\'s **right** edge, instead of `x` (which measures from the left). `right="0"` puts it flush against the right edge on a display of any width. Two of `x`, `width` and `right` fix the third; all three is an error. Rectangular elements only.',
    spec: '#72-build-time-layout-helpers',
  },
  bottom: {
    values: 'int',
    help: 'Places the element vertically by its distance from the container\'s **bottom** edge, instead of `y` (which measures from the top), on the same terms as `right`.',
    spec: '#72-build-time-layout-helpers',
  },
  hcenter: {
    values: '`true`, `false`',
    help: '`true` places the element horizontally in the middle of its container, instead of `x` or `right`. It needs a `width`. An odd remainder rounds down. Rectangular elements only.',
    spec: '#72-build-time-layout-helpers',
  },
  vcenter: {
    values: '`true`, `false`',
    help: '`true` places the element vertically in the middle of its container, instead of `y` or `bottom`, on the same terms as `hcenter`.',
    spec: '#72-build-time-layout-helpers',
  },
  style: {
    values: 'A style name',
    help: 'A named style to apply. It is applied first, then each `<style name>` child in order, so a later one wins; the element\'s own attributes win over all of them.',
    spec: '#10-styling',
  },
  focus_style: {
    values: 'A style name',
    help: 'A named style applied while the element has focus, and removed when it loses it. It decides the focused look alone: with none, a focused element draws inverted; a style that sets `invert` inverts it; one that does not (only a `border`, or a `font`) shows that style without inverting. Only a member of the screen\'s focus ring ever has focus, so on any other element, or on a drawing element, it is a warning (`U8G2GL_INERT_FOCUS_STYLE`).',
    spec: '#122-focus-ring',
  },
};

// commonAttributes
// The validator's common attributes, in its order, each with its help.
//   cli — the modules from loadCli()
// Returns `{ name, values, help, spec }` per attribute. Throws when the
// validator's list and COMMON_ATTRIBUTE_HELP disagree.
function commonAttributes(cli) {
  const names = cli.validator.COMMON_ATTRIBUTES;
  const missing = names.filter((name) => !(name in COMMON_ATTRIBUTE_HELP));
  const extra = Object.keys(COMMON_ATTRIBUTE_HELP).filter((name) => !names.includes(name));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `COMMON_ATTRIBUTE_HELP does not match the validator's COMMON_ATTRIBUTES: ` +
        `no help for [${missing.join(', ')}], help for unknown [${extra.join(', ')}].`,
    );
  }
  return names.map((name) => ({ name, ...COMMON_ATTRIBUTE_HELP[name] }));
}

/**
 * One example per built-in element: the screen XML, and the `globals.xml` it
 * needs. Every one is validated by scripts/gen-reference.test.mjs, so each
 * page's example is known to pass `validate` with no diagnostics.
 */
export const ELEMENT_EXAMPLES = {
  u8g2gl_arc: {
    view: [
      '<u8g2gl_arc name="ring" x="12" y="12" radius="10" />',
      '<u8g2gl_arc name="dial" x="44" y="14" radius="12" start_angle="135" end_angle="45" arc_width="3" />',
    ],
  },
  u8g2gl_box: {
    globals: ['<subjects>', '    <int name="level" value="40" />', '</subjects>'],
    view: [
      '<u8g2gl_box name="frame" x="0" y="0" width="40" height="16" filled="false" radius="3" />',
      '<u8g2gl_box name="level_bar" x="4" y="20" height="6" bind_width="level" />',
    ],
  },
  u8g2gl_button: {
    globals: [
      '<styles>',
      '    <style name="selected" invert="true" />',
      '</styles>',
      '<fonts>',
      '    <builtin name="u8g2_font_6x10_tr" />',
      '</fonts>',
    ],
    view: [
      '<u8g2gl_button name="ok" x="0" y="0" width="40" height="14"',
      '               font="u8g2_font_6x10_tr" text="OK" shadow="1" focus_style="selected">',
      '    <event_cb trigger="press" callback="on_ok" />',
      '</u8g2gl_button>',
      '<focus_ring>',
      '    <focus name="ok" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_gauge: {
    globals: ['<subjects>', '    <int name="speed" value="30" />', '</subjects>'],
    view: [
      '<u8g2gl_gauge name="speedo" x="0" y="0" width="40" height="40"',
      '              max_value="120" bind_value="speed" />',
      '<u8g2gl_gauge name="speed_arc" x="44" y="0" width="40" height="40" gauge_style="arc"',
      '              max_value="120" bind_value="speed" />',
    ],
  },
  u8g2gl_slider: {
    globals: ['<subjects>', '    <int name="volume" value="4" />', '</subjects>'],
    view: [
      '<u8g2gl_slider name="level" x="0" y="0" width="60" height="8"',
      '               max_value="10" bind_value="volume" />',
      '<focus_ring>',
      '    <focus name="level" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_spinbox: {
    globals: ['<subjects>', '    <int name="target" value="215" />', '</subjects>', '<fonts>', '    <builtin name="u8g2_font_6x10_tf" />', '</fonts>'],
    view: [
      '<u8g2gl_spinbox name="heat" x="0" y="0" width="60" height="12" font="u8g2_font_6x10_tf"',
      '                min_value="50" max_value="300" step="5" decimals="1" format="%d°C" bind_value="target" />',
      '<focus_ring>',
      '    <focus name="heat" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_radio: {
    globals: ['<subjects>', '    <enum name="fan" values="Auto,Low,High" />', '</subjects>', '<fonts>', '    <builtin name="u8g2_font_6x10_tr" />', '</fonts>'],
    view: [
      '<u8g2gl_radio name="fan_auto" x="0" y="0" width="60" height="12"',
      '              font="u8g2_font_6x10_tr" text="Auto" value="Auto" bind_value="fan" />',
      '<u8g2gl_radio name="fan_high" x="0" y="12" width="60" height="12"',
      '              font="u8g2_font_6x10_tr" text="High" value="High" bind_value="fan" />',
      '<focus_ring>',
      '    <focus name="fan_auto" />',
      '    <focus name="fan_high" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_selector: {
    globals: ['<subjects>', '    <int name="units" value="0" />', '</subjects>', '<fonts>', '    <builtin name="u8g2_font_6x10_tr" />', '</fonts>'],
    view: [
      '<u8g2gl_selector name="unit" x="0" y="0" width="80" height="12"',
      '                 font="u8g2_font_6x10_tr" options="Metric|Imperial" cycle="true" bind_value="units" />',
      '<focus_ring>',
      '    <focus name="unit" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_list: {
    globals: ['<fonts>', '    <builtin name="u8g2_font_6x10_tr" />', '</fonts>'],
    view: [
      '<u8g2gl_list name="menu" x="0" y="0" width="128" height="40"',
      '             font="u8g2_font_6x10_tr" options="Clock|Sound|Network|About">',
      '    <event_cb trigger="press" callback="on_menu" />',
      '</u8g2gl_list>',
      '<focus_ring>',
      '    <focus name="menu" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_checkbox: {
    globals: ['<subjects>', '    <bool name="sound_on" value="true" />', '</subjects>', '<fonts>', '    <builtin name="u8g2_font_6x10_tr" />', '</fonts>'],
    view: [
      '<u8g2gl_checkbox name="sound" x="0" y="0" width="60" height="10"',
      '                 font="u8g2_font_6x10_tr" text="Sound" bind_value="sound_on" />',
      '<focus_ring>',
      '    <focus name="sound" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_circle: {
    view: [
      '<u8g2gl_circle name="dot" x="10" y="10" radius="5" filled="true" />',
      '<u8g2gl_circle name="corner" x="40" y="10" radius="8" segments="upper_right" />',
      '<u8g2gl_circle name="over" x="14" y="10" radius="5" filled="true" draw_color="xor" />',
    ],
  },
  u8g2gl_clock: {
    globals: ['<subjects>', '    <time name="now" />', '</subjects>', '<fonts>', '    <builtin name="u8g2_font_6x10_tr" />', '</fonts>'],
    view: [
      '<u8g2gl_clock name="clock" right="0" y="0" width="40" height="10"',
      '              font="u8g2_font_6x10_tr" format="hh_mm" bind_time="now" />',
    ],
  },
  u8g2gl_ellipse: {
    view: ['<u8g2gl_ellipse name="oval" x="20" y="10" rx="16" ry="6" filled="true" />'],
  },
  u8g2gl_glyph: {
    globals: [
      '<subjects>',
      '    <enum name="weather" values="sun,cloud,rain" value="sun" />',
      '</subjects>',
      '<fonts>',
      '    <builtin name="u8g2_font_open_iconic_weather_1x_t" />',
      '</fonts>',
    ],
    view: [
      '<u8g2gl_glyph name="sky" x="0" y="0" width="8" height="8"',
      '              font="u8g2_font_open_iconic_weather_1x_t"',
      '              glyphs="E@D" bind_index="weather" />',
    ],
  },
  u8g2gl_hline: {
    view: ['<u8g2gl_hline name="rule" x="0" y="11" width="#screen_width" />'],
  },
  u8g2gl_label: {
    globals: [
      '<subjects>',
      '    <string name="station" value="Ashby Road" max_len="24" />',
      '    <int name="temperature" value="21" />',
      '</subjects>',
      '<fonts>',
      '    <builtin name="u8g2_font_6x10_tr" />',
      '</fonts>',
    ],
    view: [
      '<u8g2gl_label name="title" x="0" y="0" width="#screen_width" height="10"',
      '              font="u8g2_font_6x10_tr" text="Departures" align="center" />',
      '<u8g2gl_label name="where" x="0" y="12" width="60" height="10"',
      '              font="u8g2_font_6x10_tr" bind_text="station" long_mode="scroll" />',
      '<u8g2gl_label name="temp" right="0" y="12" width="30" height="10"',
      '              font="u8g2_font_6x10_tr" bind_text="temperature" bind_text_fmt="%dC" />',
    ],
  },
  u8g2gl_line: {
    view: ['<u8g2gl_line name="slash" x1="0" y1="20" x2="30" y2="0" />'],
  },
  u8g2gl_log: {
    globals: [
      '<subjects>',
      '    <string name="boot_status" max_len="24" value="" />',
      '</subjects>',
      '<fonts>',
      '    <builtin name="u8g2_font_5x7_mf" />',
      '</fonts>',
    ],
    view: [
      '<u8g2gl_log name="console" x="0" y="0" width="#screen_width" height="#screen_height"',
      '            font="u8g2_font_5x7_mf" columns="25" rows="8" bind_line="boot_status" />',
    ],
  },
  u8g2gl_obj: {
    globals: ['<fonts>', '    <builtin name="u8g2_font_6x10_tr" />', '</fonts>'],
    view: [
      '<u8g2gl_obj name="panel" x="4" y="4" width="60" height="24" border="1" radius="2">',
      '    <u8g2gl_label name="caption" x="2" y="2" width="56" height="10"',
      '                  font="u8g2_font_6x10_tr" text="Inside" />',
      '</u8g2gl_obj>',
    ],
  },
  u8g2gl_pixel: {
    view: ['<u8g2gl_pixel name="spot" x="10" y="10" />'],
  },
  u8g2gl_progress_bar: {
    globals: ['<subjects>', '    <int name="download" value="40" />', '</subjects>', '<fonts>', '    <builtin name="u8g2_font_6x10_tr" />', '</fonts>'],
    view: [
      '<u8g2gl_progress_bar name="progress" x="0" y="0" width="80" height="12"',
      '                     bind_value="download" animate_duration_ms="250"',
      '                     show_percent_text="true" font="u8g2_font_6x10_tr" />',
    ],
  },
  u8g2gl_chart: {
    globals: [
      '<subjects>',
      '    <series name="outside" type="int16" length="96" />',
      '    <series name="bands" type="uint8" length="16" />',
      '</subjects>',
      '<fonts>',
      '    <builtin name="u8g2_font_4x6_tr" />',
      '</fonts>',
    ],
    view: [
      '<u8g2gl_chart name="day" x="0" y="0" width="128" height="40" type="line" scale="auto"',
      '              show_range="true" decimals="1" font="u8g2_font_4x6_tr" bind_series="outside" />',
      '<u8g2gl_chart name="music" x="0" y="42" width="128" height="22" type="bar" max_value="255"',
      '              peaks="true" bind_series="bands" />',
    ],
  },
  u8g2gl_battery: {
    globals: ['<subjects>', '    <int name="battery_percent" value="-1" />', '    <bool name="plugged_in" value="false" />', '</subjects>'],
    view: [
      '<u8g2gl_battery name="battery" x="111" y="0" width="16" height="9"',
      '                bind_value="battery_percent" bind_charging="plugged_in" />',
    ],
  },
  u8g2gl_signal: {
    globals: ['<subjects>', '    <int name="wifi_strength" value="0" />', '    <int name="mobile_bars" value="0" />', '</subjects>'],
    view: [
      '<u8g2gl_signal name="wifi" x="93" y="0" width="12" height="9" type="wifi" bind_value="wifi_strength" />',
      '<u8g2gl_signal name="mobile" x="76" y="1" width="12" height="8" type="bars"',
      '               min_value="1" max_value="4" bind_value="mobile_bars" />',
    ],
  },
  u8g2gl_icon_menu: {
    globals: [
      '<subjects>',
      '    <int name="page" value="0" />',
      '</subjects>',
      '<fonts>',
      '    <builtin name="u8g2_font_6x10_tr" />',
      '    <builtin name="u8g2_font_open_iconic_embedded_4x_t" />',
      '</fonts>',
    ],
    view: [
      '<u8g2gl_icon_menu name="menu" x="0" y="0" width="128" height="64" font="u8g2_font_6x10_tr"',
      '                  options="Home|Settings|Alerts" glyphs="DBA"',
      '                  icon_font="u8g2_font_open_iconic_embedded_4x_t" bind_value="page"',
      '                  cycle="true" dots="true" animate_duration_ms="150" />',
      '<focus_ring>',
      '    <focus name="menu" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_page_dots: {
    globals: ['<subjects>', '    <int name="page" value="0" />', '</subjects>'],
    view: ['<u8g2gl_page_dots name="pages" x="44" y="59" width="40" height="5" count="4" bind_value="page" />'],
  },
  u8g2gl_spinner: {
    globals: ['<subjects>', '    <bool name="busy" value="true" />', '</subjects>'],
    view: [
      '<u8g2gl_spinner name="waiting" x="56" y="24" width="16" height="16" type="dots">',
      '    <bind_flag_if_eq subject="busy" ref_value="false" flag="hidden" />',
      '</u8g2gl_spinner>',
    ],
  },
  u8g2gl_switch: {
    globals: ['<subjects>', '    <bool name="heater_on" value="false" />', '</subjects>'],
    view: [
      '<u8g2gl_switch name="heater" x="0" y="0" width="16" height="8" bind_value="heater_on" />',
      '<focus_ring>',
      '    <focus name="heater" />',
      '</focus_ring>',
    ],
  },
  u8g2gl_polygon: {
    view: ['<u8g2gl_polygon name="star" x="10" y="2" points="10,0 13,7 20,7 14,11 17,19 10,14 3,19 6,11 0,7 7,7" />'],
  },
  u8g2gl_triangle: {
    view: ['<u8g2gl_triangle name="arrow" x0="0" y0="0" x1="8" y1="6" x2="0" y2="12" />'],
  },
  u8g2gl_vline: {
    view: ['<u8g2gl_vline name="divider" x="64" y="0" height="#screen_height" />'],
  },
  u8g2gl_xbm: {
    globals: ['<images>', '    <xbm name="wifi" src="assets/wifi.xbm" />', '</images>'],
    view: ['<u8g2gl_xbm name="wifi_icon" x="0" y="0" width="8" height="8" src="wifi" />'],
  },
};

/**
 * @brief Imports the CLI modules the pages are built from, from `cli/dist/`.
 *
 * @return The modules, keyed by what they hold.
 * @throws Error naming the build command when the CLI has not been built.
 */
export async function loadCli() {
  const entry = join(CLI_CORE, 'index.js');
  if (!existsSync(entry)) {
    throw new Error(`The CLI is not built (${entry} is missing): run \`cd cli && npm run build\` first.`);
  }
  const load = (path) => import(pathToFileURL(join(CLI_CORE, path)).href);
  const [manifest, globals, widgetNode, inputModel, vocabulary, resolver, validator] = await Promise.all([
    load('manifest/index.js'),
    load('schema/globals.js'),
    load('schema/widget-node.js'),
    load('schema/input-model.js'),
    load('schema/project-vocabulary.js'),
    load('resolver/index.js'),
    load('validator/index.js'),
  ]);
  return { manifest, globals, widgetNode, inputModel, vocabulary, resolver, validator };
}

/**
 * @brief Every built-in element, parsed and resolved as the CLI resolves it.
 *
 * @param cli The modules from loadCli().
 * @return `{ filename, path, effective }` per manifest, in code-unit order of
 *         name: `path` under src/, `filename` its last part.
 * @throws Error when a manifest fails to parse: a broken framework manifest is
 *         a defect to fix, never a page to skip.
 */
export function loadElements(cli) {
  // --- Step 1: Read the manifests from the source tree, not the CLI's bundle ---
  // The bundle is a copy of these files; documenting the source means a page
  // follows a manifest edit before the bundle is rebuilt.
  const paths = manifestPaths();
  const texts = paths.map((path) => ({ path, xml: readFileSync(join(RUNTIME_SRC, path), 'utf8') }));

  // --- Step 2: Parse and resolve through the CLI's own parser and registry ---
  const { manifests, diagnostics } = cli.manifest.parseFrameworkManifests(texts);
  const registry = cli.manifest.buildManifestRegistry({ framework: manifests, project: [] });
  const problems = [...diagnostics, ...registry.diagnostics];
  if (problems.length > 0) {
    throw new Error(`The framework manifests do not parse cleanly:\n${problems.map((d) => `  ${d.file}:${d.line}: ${d.message}`).join('\n')}`);
  }

  // --- Step 3: Pair each element with its file, in name order ---
  const pathOf = new Map(manifests.map((m, i) => [m.name, paths[i]]));
  return [...registry.tags]
    .sort(compareCodeUnits)
    .map((tag) => ({ filename: pathOf.get(tag).split('/').pop(), path: pathOf.get(tag), effective: registry.get(tag) }));
}

// compareCodeUnits
// Code-unit order, as the CLI sorts (locale-independent, §13.9).
function compareCodeUnits(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// oneLine
// Manifest help, which may run over several indented lines, as one line safe
// inside a Markdown table cell.
function oneLine(text) {
  return (text ?? '').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
}

// code
// A value in backticks.
function code(text) {
  return `\`${text}\``;
}

// list
// Values as a comma-separated list of code spans.
function list(values) {
  return values.map(code).join(', ');
}

// header
// The generated-file banner every page opens with.
//   source — what the page is generated from, as a repository path
function header(source) {
  return [
    `<!-- Generated by scripts/gen-reference.mjs from ${source}. Do not edit by hand: change the source,`,
    `     then run ${REGENERATE}. CI fails when this page is stale. -->`,
    '',
  ];
}

// valuesOf
// The Values cell for one prop: what an attribute of its type may say.
//   prop — a manifest prop
//   cli  — the CLI modules, for the draw colours
function valuesOf(prop, cli) {
  switch (prop.type) {
    case 'enum':
      return list((prop.values ?? '').split(',').map((v) => v.trim()).filter((v) => v !== ''));
    case 'bool':
      return list(['true', 'false']);
    case 'color':
      return list(cli.globals.COLOR_VALUES);
    case 'font':
      return prop.fixedWidth === true ? 'a fixed-width font name' : 'a font name';
    case 'int':
      if (prop.min !== undefined && prop.max !== undefined) return `${prop.min} to ${prop.max}`;
      if (prop.min !== undefined) return `at least ${prop.min}`;
      return prop.max !== undefined ? `at most ${prop.max}` : '';
    case 'time':
      return '0 to 4294967295';
    case 'image':
      return 'an image name';
    default:
      return '';
  }
}

// defaultOf
// The Default cell for one prop.
function defaultOf(prop) {
  if (prop.required) {
    return '**required**';
  }
  if (prop.default === undefined) {
    return '—';
  }
  return prop.default === '' ? '`""`' : code(prop.default);
}

// propTable
// A Markdown table of props: attribute, type, default, values and help.
function propTable(props, cli) {
  const rows = ['| Attribute | Type | Default | Values | Description |', '|---|---|---|---|---|'];
  for (const prop of props) {
    if (!(prop.type in PROP_TYPES)) {
      throw new Error(`Prop '${prop.name}' has type '${prop.type}', which PROP_TYPES does not describe: add it.`);
    }
    rows.push(
      `| ${code(prop.name)} | [${prop.type}](common.md#types) | ${defaultOf(prop)} | ${valuesOf(prop, cli)} | ${oneLine(prop.help)}${prop.since === undefined ? '' : ` Needs schema ${prop.since}.`} |`,
    );
  }
  return rows;
}

// kindRows
// The facts table under a page's title: palette entry, how it is realised, source.
function kindRows(element, cli) {
  const { effective, path } = element;
  const drawing = cli.manifest.isDrawingElement(effective.declared);
  const drawFunctions = [...new Set(effective.declared.api.props.map((p) => p.draw).filter((d) => d !== undefined))];
  const rows = ['| | |', '|---|---|'];
  const api = effective.declared.api;
  if (api.label !== undefined) {
    rows.push(`| In the designer | **Add** › ${api.category ?? '—'} › ${api.label} |`);
  }
  if (drawing) {
    rows.push(
      `| Kind | Drawing element: compiles to a call to ${drawFunctions.map((f) => code(`${f}()`)).join(', ')}, with no object and no RAM of its own ([§6.2](${SPEC}#62-the-drawing-set)) |`,
    );
  } else if (effective.declared.extends !== undefined) {
    rows.push(
      `| Kind | Class ${code(effective.name)}, extends [${code(effective.declared.extends)}](${effective.declared.extends}.md); always an object ([§6.3](${SPEC}#63-framework-elements-with-state)) |`,
    );
  } else {
    rows.push(
      `| Kind | Class ${code(effective.name)}, the base every class-backed element extends; an object when something must hold on to it ([§6.1](${SPEC}#61-how-an-element-is-realised)) |`,
    );
  }
  if (api.since !== undefined) {
    rows.push(`| Schema | Needs ${api.since} |`);
  }
  rows.push(`| Manifest | [${code(`src/${path}`)}](../../../src/${path}) |`);
  if (!drawing) {
    // Where the class is declared: beside its manifest ([D-23]), as generated code includes it.
    const header = cli.manifest.frameworkHeader(effective.declared);
    rows.push(`| Header | [${code(`src/${header}`)}](../../../src/${header}) |`);
  }
  return rows;
}

// combinedClasses
// classSection()'s text where several attributes ask for a class, or several
// classes answer: one table, the classes in the order the generator tries them.
//   element  — the element
//   variants — its second classes
//   headerOf — a class's header, as a link
function combinedClasses({ effective }, variants, headerOf) {
  const defaultOf = (name) => effective.api.props.find((candidate) => candidate.name === name)?.default ?? '';
  const ask = ({ when, values }) =>
    values.length === 0 ? `${code(when)} other than ${code(defaultOf(when))}` : `${code(when)} of ${values.map(code).join(' or ')}`;
  const conditions = variants.flatMap((variant) => variant.conditions);
  const choosers = [...new Set(conditions.map((condition) => condition.when))];
  const props = [...new Set(conditions.flatMap((condition) => condition.props))];
  return [
    `One element, ${['one', 'two', 'three', 'four'][variants.length]} classes, so a design links only the code it uses ([§6.3](${SPEC}#63-framework-elements-with-state)). The generator picks, for each instance, the first of these that has everything its attributes ask for:`,
    '',
    '| Class | Has | Header |',
    '|---|---|---|',
    `| ${code(effective.name)} | Nothing below | ${headerOf(effective.name)} |`,
    ...variants.map((variant) => `| ${code(variant.className)}, derived from it | ${variant.conditions.map(ask).join('; ')} | ${headerOf(variant.className)} |`),
    '',
    `One of ${list(choosers)} passed through a widget's prop (${code(`${choosers[0]}="$name"`)}) asks too, as its value is not known when the class is chosen.`,
    '',
    `On an instance whose class does not have it, each of ${list(props)} is unused, and nothing is generated for it.`,
    '',
    `**From C++**, only the classes above have what the table lists: on a plain ${code(effective.name)} it does not compile. To change one while the firmware runs, write it in the XML with a value that asks for the class, or declare the class in hand-written code.`,
    '',
    `**A widget extending it**: with a ${code('<view>')}, the generated base is the class its instances need. Without one, derive from the class that has what it may take.`,
    '',
  ];
}

// classSection
// The classes an element with a <variant> compiles to, which one when, and how
// C++ reaches the other; nothing for an element with one class.
function classSection(element, cli) {
  const { effective } = element;
  const variants = effective.declared.api.variants ?? [];
  if (variants.length === 0) {
    return [];
  }
  const lines = ['## C++ classes', ''];
  const headerOf = (cls) => {
    const header = cli.manifest.frameworkHeader(effective.declared, cls);
    return `[${code(`src/${header}`)}](../../../src/${header})`;
  };
  if (variants.length > 1 || variants[0].conditions.length > 1) {
    return [...lines, ...combinedClasses(element, variants, headerOf)];
  }
  for (const { className, conditions } of variants) {
    const variant = { className, ...conditions[0] };
    if (variant.values.length === 0) {
      const own = effective.api.props.find((candidate) => candidate.name === variant.when)?.default ?? '';
      lines.push(
        `One element, two classes, so a design links only the code it uses. The generator picks each instance's from its ${code(variant.when)}:`,
        '',
        `| ${code(variant.when)} | Class | Header |`,
        '|---|---|---|',
        `| ${code(own)}, or not written | ${code(effective.name)} | ${headerOf(effective.name)} |`,
        `| Anything else, or passed through a widget's prop (${code(`${variant.when}="$name"`)}) | ${code(variant.className)}, derived from it | ${headerOf(variant.className)} |`,
        '',
        // A prop that sizes a <data> buffer is used once, when the code is generated.
        (effective.declared.api.data ?? []).some((data) => data.capacity === variant.when)
          ? `**From C++**, only ${code(variant.className)} takes rows. How many it can hold is fixed when the code is generated; how many it has is up to your sketch.`
          : `**From C++**, only ${code(variant.className)} has ${code(`set_${variant.when}()`)}. To change it while the firmware runs, write ${code(variant.when)} in the XML with a value other than ${code(own)}, or declare a ${code(variant.className)} in hand-written code.`,
        '',
        `**A widget extending it**: with a ${code('<view>')}, the generated base is the class its instances need. Without one, derive from ${code(variant.className)} if it may take ${code(variant.when)}, and from ${code(effective.name)} if not.`,
        '',
      );
      continue;
    }
    const prop = effective.api.props.find((candidate) => candidate.name === variant.when);
    const plain = (prop?.values ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => !variant.values.includes(value));
    lines.push(
      `One element, two classes, so a design links only the code it uses ([§6.3](${SPEC}#63-framework-elements-with-state)). The generator picks each instance's from its ${code(variant.when)}:`,
      '',
      `| ${code(variant.when)} | Class | Header |`,
      '|---|---|---|',
      `| ${list(plain)}, or not written | ${code(effective.name)} | ${headerOf(effective.name)} |`,
      `| ${list(variant.values)}, or passed through a widget's prop (${code(`${variant.when}="$name"`)}) | ${code(variant.className)}, derived from it | ${headerOf(variant.className)} |`,
      '',
      `${list(variant.props)} are ${code(variant.className)}'s alone: on an instance that compiles to ${code(effective.name)} they are unused, and nothing is generated for them.`,
      '',
      `**From C++**, ${code(`set_${variant.when}()`)} on a ${code(effective.name)} takes ${list(plain)} only; any other value does not compile. To switch between them all while the firmware runs, write one of ${list(variant.values)} in the XML, or declare a ${code(variant.className)} in hand-written code, and call ${code(`set_${variant.when}()`)} on that.`,
      '',
      `**A widget extending it**: with a ${code('<view>')}, the generated base is the class its instances need. Without one, derive from ${code(variant.className)} if it may take ${list(variant.values)}, and from ${code(effective.name)} if not; ${list(variant.props)} are then always generated when written.`,
      '',
    );
  }
  return lines;
}

// commonAttributesOf
// The common attributes one element takes, and the sentence saying so. Which
// apply is read from the manifest, as the validator reads it: anchors need a
// rectangle (resolver's isRectangular), styles need an object, and a
// `style_<property>` override needs a setter prop of that name.
function commonAttributesSentence(element, cli) {
  const { effective } = element;
  const drawing = cli.manifest.isDrawingElement(effective.declared);
  const rectangular = cli.resolver.isRectangular(effective);
  const anchors = new Set(['right', 'bottom', 'hcenter', 'vcenter']);
  const styling = new Set(['style', 'focus_style']);
  const names = cli.validator.COMMON_ATTRIBUTES.filter(
    (name) => (rectangular || !anchors.has(name)) && (!drawing || !styling.has(name)),
  );
  const overridable = drawing
    ? []
    : cli.globals.STYLE_ATTRIBUTES.filter((attribute) =>
        effective.api.props.some((prop) => prop.name === attribute && prop.setter !== undefined),
      );
  let sentence = `It also takes the [common attributes](common.md) ${list(names)}`;
  sentence += overridable.length > 0 ? `, and \`style_<property>\` overrides of ${list(overridable)}.` : '.';
  if (drawing) {
    sentence += ' A drawing element takes no style: it has no object to apply one to.';
  }
  if (!rectangular) {
    sentence += ` It is not a rectangle, so it takes no anchor (${list([...anchors])}).`;
  }
  return sentence;
}

// propertySection
// The element's own props in full, in manifest order, then those it inherits, by name.
function propertySection(element, cli) {
  const { effective } = element;
  const own = effective.declared.api.props;
  const inherited = new Map();
  effective.api.props.forEach((prop, i) => {
    const source = effective.propSources[i];
    if (source !== effective.name) {
      inherited.set(source, [...(inherited.get(source) ?? []), prop.name]);
    }
  });
  const lines = ['## Properties', ''];
  if (own.length === 0) {
    lines.push('None of its own.');
  } else {
    lines.push(...propTable(own, cli));
  }
  for (const [source, names] of inherited) {
    lines.push(
      '',
      `Inherited from [${code(source)}](${source}.md), and set exactly as there: ${list(names)}.`,
    );
  }
  const unused = effective.declared.api.unused ?? [];
  if (unused.length > 0) {
    lines.push('', `It takes ${list(unused)}, but does nothing with ${unused.length === 1 ? 'it' : 'them'}: writing one is \`U8G2GL_INERT_ATTRIBUTE\`, a warning.`);
  }
  lines.push('', commonAttributesSentence(element, cli));
  return lines;
}

// bindingSection
// Every binding the element takes, grouped by attribute, and the conditions.
function bindingSection(element, cli) {
  const { effective } = element;
  const drawing = cli.manifest.isDrawingElement(effective.declared);
  const lines = ['## Bindings', ''];

  // --- Step 1: Value bindings, one row per attribute, its subject types joined ---
  // What each does is the `<bind help>`, one per subject type, so the words are
  // kept in the manifest beside the binding they describe (D-1 WO2b).
  const byName = new Map();
  effective.api.bindings.forEach((binding, i) => {
    const entry = byName.get(binding.name) ?? { binding, types: [], helps: [], source: effective.bindingSources[i] };
    if (binding.help === undefined || binding.help.trim() === '') {
      throw new Error(`<${effective.name}>'s binding ${binding.name} (${binding.type}) has no help: add help="..." to its <bind>.`);
    }
    entry.types.push(binding.type);
    entry.helps.push({ type: binding.type, help: oneLine(binding.help) });
    byName.set(binding.name, entry);
  });
  if (byName.size === 0) {
    lines.push('No value bindings.');
  } else {
    lines.push(
      `Each takes a subject's name, bare (\`bind_x="offset"\`), and redraws when the firmware sets it ([§8.4](${SPEC}#84-binding-forms)). An enum subject binds wherever an int one does.`,
      '',
      '| Attribute | Subject types | What it does | Format attribute | Declared by |',
      '|---|---|---|---|---|',
    );
    for (const [name, { binding, types, helps, source }] of byName) {
      const distinct = [...new Set(helps.map((h) => h.help))];
      const does = distinct.length === 1 ? distinct[0] : helps.map((h) => `${code(h.type)}: ${h.help}`).join(' ');
      const fmt = binding.fmt !== undefined ? `${code(binding.fmt)}: a \`printf\` format for an int subject` : '—';
      lines.push(`| ${code(name)} | ${list(types)} | ${does} | ${fmt} | ${code(source)} |`);
    }
  }

  // --- Step 2: Conditions, which every element takes ---
  const flags = cli.manifest.BINDING_FLAGS.filter((flag) => !(drawing && cli.manifest.OBJECT_ONLY_FLAGS.includes(flag)));
  const directives = Object.keys(cli.widgetNode.FLAG_COMPARISONS);
  lines.push(
    '',
    `**Conditions.** A [condition](common.md#conditions) child (${list(directives.map((d) => `<${d}>`))}) sets ${flags.length === 1 ? 'its' : 'its'} ${flags.map(code).join(' or ')} flag from a subject.`,
  );
  if (drawing) {
    lines.push(
      `A drawing element has no object, so it cannot be ${code('disabled')}; ${code('hidden')} compiles to a guard around its draw call.`,
    );
  }
  return lines;
}

// eventSection
// The triggers the element can fire from XML, read from the input model.
function eventSection(element, cli) {
  const { effective } = element;
  const lines = ['## Events', ''];
  if (cli.manifest.isDrawingElement(effective.declared)) {
    lines.push(
      'None. A drawing element has no object, so it can be neither a focus-ring stop nor the source of an event: either is refused (`U8G2GL_DRAWING_ELEMENT_NEEDS_OBJECT`).',
    );
    return lines;
  }
  const changes = cli.inputModel.producesValueChanged(effective);
  lines.push(
    `An event child — ${list(Object.keys(cli.inputModel.ACTION_ENUMERATORS).map((t) => `<${t}>`))} — runs on one of these triggers ([§12.3](${SPEC}#123-actions)):`,
    '',
    '| Trigger | Fires |',
    '|---|---|',
  );
  for (const trigger of cli.inputModel.EVENT_TRIGGERS) {
    if (cli.inputModel.isPressTrigger(trigger)) {
      const kind = trigger === 'press' ? 'press' : 'long press';
      lines.push(`| ${code(trigger)} | When a ${kind} reaches it while it has focus, so only when the screen's focus ring lists it |`);
    } else if (changes) {
      lines.push(`| ${code(trigger)} | When input changes its value. A press changes it first, then runs the \`press\` events, then these |`);
    } else {
      lines.push(`| ${code(trigger)} | Never: input does not change this element's value (\`U8G2GL_VALUE_CHANGED_UNREACHABLE\`, a warning) |`);
    }
  }
  // --- The events it fires, from the manifests' <event> declarations ---
  const events = effective.api.events ?? [];
  lines.push(
    '',
    '### Child events',
    '',
    `What it offers its C++ ancestors' \`on_child_event()\` hook ([child events](${ATTRIBUTES}#child-events)). \`press\`, \`long_press\` and \`value_changed\` are also the XML triggers above; the rest reach C++ only.`,
    '',
    '| Event (`U8G2GL_TRIGGER_…`) | Fires when | Declared by |',
    '|---|---|---|',
  );
  events.forEach((event, i) => {
    lines.push(`| ${code(event.name)} | ${oneLine(event.help ?? '')} | ${code(effective.eventSources[i])} |`);
  });
  return lines;
}

// staticChildSection
// The children the manifest declares with <element>, any <data> it takes, and
// any <buffer> the framework sizes for each instance (§9.7).
function staticChildSection(element) {
  const api = element.effective.declared.api;
  const lines = ['## Static children', ''];
  if (api.elements.length === 0) {
    lines.push('None. Its children, if it has any, are elements.');
  } else {
    for (const child of api.elements) {
      lines.push(`### \`<${child.name}>\``, '', oneLine(child.help), '', '| Argument | Type | Values | Description |', '|---|---|---|---|');
      for (const arg of child.args) {
        lines.push(`| ${code(arg.name)} | ${arg.type} | ${arg.values !== undefined ? list(arg.values.split(',')) : ''} | ${oneLine(arg.help)} |`);
      }
      lines.push('');
    }
  }
  for (const data of api.data ?? []) {
    lines.push('', `## Run-time data: \`${data.name}\``, '', oneLine(data.help), '', '| Field | Type | Description |', '|---|---|---|');
    for (const field of data.fields) {
      lines.push(`| ${code(field.name)} | ${field.type} | ${oneLine(field.help)} |`);
    }
  }
  const buffers = api.buffers ?? [];
  if (buffers.length > 0) {
    lines.push(
      '',
      '## Instance buffers',
      '',
      `Generated for each instance, sized from its attributes, and reported by \`u8g2gl generate\` ([§9.7](${SPEC}#97-instance-buffers-buffer-schema-07)).`,
      '',
      '| Buffer | Bytes | Description |',
      '|---|---|---|',
    );
    for (const buffer of buffers) {
      lines.push(`| ${code(buffer.name)} | ${code(buffer.bytes.split('*').map((factor) => factor.trim()).join(' × '))} | ${oneLine(buffer.help ?? '')} |`);
    }
  }
  return lines;
}

// globalsBlock
// The globals.xml an example needs, as a whole file.
function globalsBlock(globalsLines) {
  return ['<globals>', ...globalsLines.map((line) => `    ${line}`), '</globals>'];
}

// exampleSection
// The element's example, marked for the reference test to validate.
function exampleSection(element) {
  const example = ELEMENT_EXAMPLES[element.effective.name];
  const lines = ['## Example', ''];
  if (example.globals !== undefined) {
    lines.push('With these declarations in `globals.xml`:', '', '<!-- check: globals -->', '```xml', ...globalsBlock(example.globals), '```', '');
    lines.push('this, inside a screen\'s `<view>`, passes `validate`:');
  } else {
    lines.push('Inside a screen\'s `<view>`, this passes `validate`; it needs nothing declared in `globals.xml`:');
  }
  lines.push('', '<!-- check: view -->', '```xml', ...example.view, '```');
  return lines;
}

// renderElement
// One element's page.
function renderElement(element, cli) {
  const { effective, path } = element;
  const api = effective.declared.api;
  const title = api.label !== undefined ? `\`<${effective.name}>\` — ${api.label}` : `\`<${effective.name}>\``;
  return [
    ...header(`src/${path}`),
    `# ${title}`,
    '',
    oneLine(api.description),
    '',
    ...kindRows(element, cli),
    '',
    ...propertySection(element, cli),
    '',
    ...classSection(element, cli),
    ...bindingSection(element, cli),
    '',
    ...eventSection(element, cli),
    '',
    ...staticChildSection(element),
    '',
    ...exampleSection(element),
    '',
    '## See also',
    '',
    `- [Common attributes](common.md), [attributes and bindings](${ATTRIBUTES}), [project files](${PROJECT_FILES})`,
    `- Design spec: [the element model](${SPEC}#6-the-element-model), [the XML-to-code contract](${SPEC}#131-how-the-generator-knows-what-an-attribute-means--d-17)`,
  ];
}

// renderIndex
// The element index: every element, grouped by its palette category.
function renderIndex(elements) {
  const byCategory = new Map();
  for (const element of elements) {
    const category = element.effective.declared.api.category ?? 'Other';
    byCategory.set(category, [...(byCategory.get(category) ?? []), element]);
  }
  const lines = [
    ...header('the manifests under src/'),
    '# Built-in elements',
    '',
    'Every element U8G2GL ships, one page each, generated from its manifest. The attributes every element shares are in [common attributes](common.md).',
    '',
  ];
  for (const category of [...byCategory.keys()].sort(compareCodeUnits)) {
    lines.push(`## ${category}`, '', '| Element | What it is |', '|---|---|');
    for (const element of byCategory.get(category)) {
      const name = element.effective.name;
      lines.push(`| [${code(`<${name}>`)}](${name}.md) | ${oneLine(element.effective.declared.api.description)} |`);
    }
    lines.push('');
  }
  lines.pop();
  return lines;
}

// styleSection
// common.md's style properties, from STYLE_PROPERTIES and the vocabulary's help.
function styleSection(cli) {
  const style = cli.vocabulary.vocabularyElement('style');
  const help = new Map(style.attributes.map((a) => [a.name, a]));
  const lines = [
    '## Styles',
    '',
    `A style is a named set of style properties, declared in \`globals.xml\` or a screen's \`<styles>\` ([§10](${SPEC}#10-styling)). An element takes one by \`style="name"\`, by \`<style name="..."/>\` children (applied after it, in order, so a later style wins), or property by property inline as \`style_<property>\`. The element's own attributes win over everything, then its \`style_\` overrides, then its named styles. An element takes a style property only where its manifest declares the property of the same name, which every class-backed element does through [\`u8g2gl_obj\`](u8g2gl_obj.md); a drawing element takes no style at all.`,
    '',
    '| Property | Values | Description |',
    '|---|---|---|',
  ];
  for (const property of cli.globals.STYLE_PROPERTIES) {
    const attribute = help.get(property.attribute);
    if (attribute === undefined) {
      throw new Error(`Style property '${property.attribute}' is not in the project vocabulary's <style>.`);
    }
    const type = attribute.type;
    const values =
      type.kind === 'enum'
        ? list(type.values)
        : type.kind === 'bool'
          ? list(['true', 'false'])
          : type.kind === 'int'
            ? 'int, pixels'
            : 'a font name';
    lines.push(`| ${code(property.attribute)} | ${values} | ${oneLine(attribute.help)} |`);
  }
  return lines;
}

// conditionSection
// common.md's flag directives, from FLAG_COMPARISONS and the flag lists.
function conditionSection(cli) {
  // The table holds the comparison that clears the flag; the flag is set by its opposite.
  const opposite = { '!=': '==', '==': '!=', '<=': '>', '>=': '<' };
  const lines = [
    '## Conditions',
    '',
    `A condition is a child element that sets a flag on its parent while a subject compares true against \`ref_value\`, and clears it otherwise ([§8.4](${SPEC}#84-binding-forms), [how they work](${ATTRIBUTES}#conditions)). With several on one flag, it is set while any of them holds:`,
    '',
    `<!-- check: none (one condition on its own; ${ATTRIBUTES} runs whole ones) -->`,
    '```xml',
    '<bind_flag_if_eq subject="wifi_connected" ref_value="false" flag="hidden" />',
    '```',
    '',
    '| Directive | Flag set while | Subject types |',
    '|---|---|---|',
  ];
  for (const [directive, { clearWhen, subjectTypes }] of Object.entries(cli.widgetNode.FLAG_COMPARISONS)) {
    lines.push(`| ${code(`<${directive}>`)} | subject ${code(opposite[clearWhen])} \`ref_value\` | ${list(subjectTypes)} |`);
  }
  const objectOnly = cli.manifest.OBJECT_ONLY_FLAGS;
  lines.push(
    '',
    '| Attribute | Value |',
    '|---|---|',
    '| `subject` | The subject\'s name, bare. |',
    '| `ref_value` | What it is compared with: an integer; for a bool subject `true` or `false`; for an enum subject one of its value names, or an index. |',
    `| \`flag\` | ${list(cli.manifest.BINDING_FLAGS)}. ${list(objectOnly)} needs an object, so a drawing element takes only the others. |`,
  );
  return lines;
}

// eventsCommonSection
// common.md's event elements and triggers, from the input model.
function eventsCommonSection(cli) {
  const actions = Object.keys(cli.inputModel.ACTION_ENUMERATORS);
  const attributes = {
    screen_load_event: '`screen`: the `name` of a screen in the project. Opens it, remembering this one.',
    screen_back_event: 'None but `trigger`. Returns to the screen that opened this one; does nothing when there is none.',
    event_cb: '`callback`: a C++ function you define, `void f(u8g2gl_obj& target, u8g2gl_trigger_t trigger)`, declared for you in `ui.hpp`.',
  };
  const lines = [
    '## Events',
    '',
    `An event is a child element of a class-backed element, run on a trigger ([§12.3](${SPEC}#123-actions), [how they work](${ATTRIBUTES}#events)). \`trigger\` is one of ${list(cli.inputModel.EVENT_TRIGGERS)}, and \`press\` when absent.`,
    '',
    '| Element | Attributes |',
    '|---|---|',
  ];
  for (const action of actions) {
    if (!(action in attributes)) {
      throw new Error(`Event element <${action}> is not described in eventsCommonSection: add it.`);
    }
    lines.push(`| ${code(`<${action}>`)} | ${attributes[action]} |`);
  }
  lines.push(
    '',
    `\`press\` and \`long_press\` reach only the focused element, so only a member of the screen's \`<focus_ring>\` ([§12.2](${SPEC}#122-focus-ring)). \`value_changed\` fires only on an element whose input changes its value: ${list([...cli.inputModel.VALUE_INPUT_CLASSES, ...cli.inputModel.ADJUSTED_CLASSES])}, elements extending them, and a widget whose own class declares the event.`,
  );
  return lines;
}

// childEventsCommonSection
// common.md's table of every child event, by the element that declares it,
// from the manifests' <event> declarations (D-1 WO2b). Inherited events are
// listed once, at the element declaring them.
function childEventsCommonSection(elements, cli) {
  const lines = [
    '## Child events',
    '',
    `The events each element offers its C++ ancestors' \`on_child_event()\` hook, as its manifest declares them with \`<event>\` ([§6.5](${SPEC}#child-events-for-c-extensions), [how they work](${ATTRIBUTES}#child-events)). An element also fires every event of the elements it extends: every class-backed element extends \`u8g2gl_obj\`.`,
    '',
    '| Element | Event (`U8G2GL_TRIGGER_…`) | Fires when |',
    '|---|---|---|',
  ];
  const order = cli.inputModel.ELEMENT_EVENTS.map((event) => event.name);
  const rows = [];
  for (const { effective } of elements) {
    for (const event of effective.declared.api.events ?? []) {
      rows.push({ element: effective.name, event });
    }
  }
  // The base class first, then by element name; within one, in the runtime enum's order.
  rows.sort(
    (a, b) =>
      (a.element === 'u8g2gl_obj' ? -1 : 0) - (b.element === 'u8g2gl_obj' ? -1 : 0) ||
      compareCodeUnits(a.element, b.element) ||
      order.indexOf(a.event.name) - order.indexOf(b.event.name),
  );
  for (const { element, event } of rows) {
    lines.push(`| [${code(element)}](${element}.md) | ${code(event.name)} | ${oneLine(event.help ?? '')} |`);
  }
  return lines;
}

// renderCommon
// common.md: what every element accepts beyond its own properties.
function renderCommon(cli, elements) {
  const lines = [
    ...header('cli/src/core/schema/ (style properties, flag comparisons, input model, project vocabulary)'),
    '# Common attributes',
    '',
    `What every element accepts beyond the properties its own page lists. Geometry is not here: \`x\`, \`y\`, \`width\` and \`height\` are properties, declared by [\`u8g2gl_obj\`](u8g2gl_obj.md) for every class-backed element and by each drawing element for itself, so a line has \`x1\`…\`y2\` and no \`x\`. For how these work together, with examples, see [attributes and bindings](${ATTRIBUTES}).`,
    '',
    '## Identity and layout',
    '',
    '| Attribute | Values | Description |',
    '|---|---|---|',
  ];
  for (const attribute of commonAttributes(cli)) {
    lines.push(`| ${code(attribute.name)} | ${attribute.values} | ${attribute.help} ([spec](${SPEC}${attribute.spec})) |`);
  }
  lines.push(
    '',
    `Each axis chooses for itself which edge it measures from: \`x\` or \`right\` (or \`hcenter\`) horizontally, \`y\` or \`bottom\` (or \`vcenter\`) vertically. So \`right="0" y="0"\` is the top-right corner, on any display width. See [anchors and centring](${ATTRIBUTES}#anchors-and-centring) for a worked example.`,
    '',
    `The anchors and centring switches apply only to a rectangular element, one whose manifest declares \`x\`, \`y\`, \`width\` and \`height\`; on a line, pixel, circle, ellipse or triangle each is an error. All of them resolve to literal coordinates at build time; nothing of them ships to the device ([§7.2](${SPEC}#72-build-time-layout-helpers)).`,
    '',
    ...styleSection(cli),
    '',
    ...conditionSection(cli),
    '',
    ...eventsCommonSection(cli),
    '',
    ...childEventsCommonSection(elements, cli),
    '',
    '## Types',
    '',
    `What a property's value may be, by the type its page gives ([§13.2](${SPEC}#132-type-mapping)):`,
    '',
    '| Type | Value |',
    '|---|---|',
  );
  for (const [type, meaning] of Object.entries(PROP_TYPES)) {
    lines.push(`| \`${type}\` | ${meaning} |`);
  }
  return lines;
}

/**
 * @brief Renders every generated page.
 *
 * @param cli The modules from loadCli().
 * @return A Map from path relative to ELEMENTS_DIR to the page's text, in
 *         code-unit order of path.
 * @throws Error when a manifest has no example, or an example names no
 *         manifest: the example table must follow the manifests exactly.
 */
export function renderReference(cli) {
  const elements = loadElements(cli);

  // --- Step 1: The example table must cover exactly the built-ins ---
  const names = new Set(elements.map((e) => e.effective.name));
  const missing = [...names].filter((name) => !(name in ELEMENT_EXAMPLES));
  const orphaned = Object.keys(ELEMENT_EXAMPLES).filter((name) => !names.has(name));
  if (missing.length > 0 || orphaned.length > 0) {
    throw new Error(
      `ELEMENT_EXAMPLES must cover exactly the built-in elements.` +
        (missing.length > 0 ? ` Missing: ${missing.join(', ')}.` : '') +
        (orphaned.length > 0 ? ` No such element: ${orphaned.join(', ')}.` : ''),
    );
  }

  // --- Step 2: Render, in path order, each with one final newline ---
  const pages = new Map();
  pages.set('README.md', renderIndex(elements));
  pages.set('common.md', renderCommon(cli, elements));
  for (const element of elements) {
    pages.set(`${element.effective.name}.md`, renderElement(element, cli));
  }
  return new Map(
    [...pages.keys()].sort(compareCodeUnits).map((path) => [path, `${pages.get(path).join('\n')}\n`]),
  );
}

/**
 * @brief Which pages in a directory differ from those rendered, including
 *        pages the directory has that are no longer generated.
 *
 * @param pages The rendered pages, from renderReference().
 * @param dir   The directory to compare with.
 * @return `{ changed, missing, extra }`, each a sorted list of relative paths.
 */
export function staleFiles(pages, dir) {
  const present = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.md')).sort() : [];
  const changed = [];
  const missing = [];
  for (const [path, text] of pages) {
    const file = join(dir, path);
    if (!existsSync(file)) {
      missing.push(path);
    } else if (readFileSync(file, 'utf8') !== text) {
      changed.push(path);
    }
  }
  const extra = present.filter((name) => !pages.has(name));
  return { changed, missing, extra };
}

// main
// Writes the pages, or with --check reports stale ones and exits 1.
async function main(argv) {
  const check = argv.includes('--check');
  const unknown = argv.filter((arg) => arg !== '--check');
  if (unknown.length > 0) {
    process.stderr.write(`Unknown argument: ${unknown[0]}\nUsage: node scripts/gen-reference.mjs [--check]\n`);
    return 2;
  }
  const pages = renderReference(await loadCli());
  const { changed, missing, extra } = staleFiles(pages, ELEMENTS_DIR);
  if (check) {
    if (changed.length + missing.length + extra.length === 0) {
      process.stdout.write(`docs/reference/elements/ is current (${pages.size} pages).\n`);
      return 0;
    }
    const report = [
      ...changed.map((p) => `  stale:      docs/reference/elements/${p}`),
      ...missing.map((p) => `  missing:    docs/reference/elements/${p}`),
      ...extra.map((p) => `  unexpected: docs/reference/elements/${p}`),
    ];
    process.stderr.write(`The element reference is out of date:\n${report.join('\n')}\nRun ${REGENERATE} and commit the result.\n`);
    return 1;
  }
  mkdirSync(ELEMENTS_DIR, { recursive: true });
  for (const name of extra) {
    rmSync(join(ELEMENTS_DIR, name));
  }
  for (const [path, text] of pages) {
    writeFileSync(join(ELEMENTS_DIR, path), text);
  }
  process.stdout.write(`Wrote ${pages.size} pages to docs/reference/elements/` + (extra.length > 0 ? `, removed ${extra.join(', ')}` : '') + '.\n');
  return 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then(
    (status) => process.exit(status),
    (error) => {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    },
  );
}
