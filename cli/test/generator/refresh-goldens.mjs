/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/refresh-goldens.mjs
 * Purpose: Rewrites every committed generator expectation: the WO9 golden files
 *          from the `emit-project` fixture, the `overflow-project`, `valign-project`,
 *          `progress-frame-project` and
 *          `hybrid-project`, `events-project`, `new-widget-project`, `enum-project`, `series-project`, `chart-project`, `status-project`, `menu-project`, `hybrid-data-project` and
 *          `hybrid-static-project`, `container-move-project`, `bound-container-project`
 *          and `arc-project` fixtures', the compile-layer fixture's
 *          `generated/` directory, which the C++ test suite builds, the
 *          large-font guard fixture's, whose fonts unit it compiles, and the
 *          static-children, label-classes, collection-data, buffer-data and fill-guard fixtures', firmware
 *          and editor, and the link guard's designs, firmware only.
 *          A golden is
 *          only worth having if refreshing it is deliberate, so this is a script
 *          to run and review rather than a flag on the test run — an `--update`
 *          mode that rewrites expectations on failure is how a golden stops
 *          catching anything.
 * Description: Generates through the built `dist/`, with the same fixed version
 *              the tests use, and writes each fixture's expectations in place.
 *              Every `<bdf>` is compiled and every image produced first through
 *              `compileProjectAssets()`, exactly as the CLI's own `generate` command
 *              does — `generate()` itself never compiles a font, and a fixture
 *              declaring one would otherwise refuse with
 *              `U8G2GL_MISSING_COMPILED_FONT`.
 *              Run `npx tsc` first, then review every line of the diff — and,
 *              for the compile fixture, rebuild and run the C++ suite, because
 *              its output is compiled and executed there.
 *
 *              The scenario tests' fixtures (`test/scenarios/<name>/`, S-1)
 *              are found by listing that directory, so a new scenario needs
 *              no line here: each `project/` is generated into the
 *              scenario's `generated/` and `generated_editor/`. The designer's
 *              scenario update (`U8G2GL_SCENARIO_UPDATE=1`) runs this with
 *              `--scenario <name>`, which refreshes that scenario alone.
 *
 *              Usage, from `cli/`:
 *                node test/generator/refresh-goldens.mjs [--scenario <name>]
 */

import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProject } from '../../dist/node/load-project.js';
import { generate } from '../../dist/core/generator/index.js';
import { emitEditorFiles } from '../../dist/core/generator/emit/index.js';
import { writeGenerated } from '../../dist/node/write-generated.js';
import { compileProjectAssets } from '../../dist/core/assets/index.js';

/** Must match GOLDEN_GENERATOR_VERSION in emit-golden.test.ts and compile-fixture.test.ts. */
const GOLDEN_GENERATOR_VERSION = '0.0.0-golden';

// `fileURLToPath(new URL('.', …))` rather than `import.meta.dirname`, which
// needs Node 20.11 while package.json supports 18.
const here = fileURLToPath(new URL('.', import.meta.url));

/** Each fixture, and the directory its expectations live in. */
const FIXTURES = [
  { project: resolve(here, 'fixtures/emit-project'), expected: resolve(here, 'fixtures/emit-project/expected') },
  // The same project again, for CI's ESP32 compile, which builds its own copy
  // (xtensa-corpus.test.ts holds the two equal).
  { project: resolve(here, 'fixtures/emit-project'), expected: resolve(here, '../../../test/xtensa/corpus') },
  // `overflow="visible"` (§11.3): set_overflow() emitted for the visible
  // elements only (overflow-golden.test.ts).
  { project: resolve(here, 'fixtures/overflow-project'), expected: resolve(here, 'fixtures/overflow-project/expected') },
  // A label's `valign`: in an element's look where it is written only
  // (valign-golden.test.ts).
  { project: resolve(here, 'fixtures/valign-project'), expected: resolve(here, 'fixtures/valign-project/expected') },
  // A progress bar's `border`: in its look where it is written only
  // (progress-frame-golden.test.ts).
  {
    project: resolve(here, 'fixtures/progress-frame-project'),
    expected: resolve(here, 'fixtures/progress-frame-project/expected'),
  },
  // Layout + C++ widgets (design_spec §6.5): each one's generated base class
  // and the init that fills it, compiled with the widgets' own classes by the
  // C++ suite (test_hybrid_widgets.cpp), and the editor target, which the
  // editor host builds the same screen from (test_hybrid_editor.cpp).
  {
    project: resolve(here, 'fixtures/hybrid-project'),
    expected: resolve(here, 'fixtures/hybrid-project/expected'),
    editor: resolve(here, 'fixtures/hybrid-project/expected_editor'),
  },
  // Child events for C++ extensions: a layout + C++ widget whose class hears
  // a nested label's SCROLL_CYCLE, compiled and ticked by the C++ suite
  // (test_child_event_fixture.cpp) and run by the designer canvas
  // (events-golden.test.ts checks the goldens).
  {
    project: resolve(here, 'fixtures/events-project'),
    expected: resolve(here, 'fixtures/events-project/expected'),
  },
  // Widgets exactly as New widget… writes them, one of each kind
  // (new-widget-golden.test.ts), compiled with their unedited stubs by the
  // C++ suite (test_new_widget_stubs.cpp).
  {
    project: resolve(here, 'fixtures/new-widget-project'),
    expected: resolve(here, 'fixtures/new-widget-project/expected'),
    editor: resolve(here, 'fixtures/new-widget-project/expected_editor'),
  },
  // Enum subjects (§8.1): each one's C++ enum and typed setter, compiled and
  // set by the C++ suite (test_enum_subjects.cpp), and the editor target the
  // canvas builds the same screen from.
  {
    project: resolve(here, 'fixtures/enum-project'),
    expected: resolve(here, 'fixtures/enum-project/expected'),
    editor: resolve(here, 'fixtures/enum-project/expected_editor'),
  },
  // Series (§8.1): each one's storage and three functions, compiled, filled and
  // drawn by the C++ suite (test_series_fixture.cpp), and the editor target the
  // canvas fills from a sample set.
  {
    project: resolve(here, 'fixtures/series-project'),
    expected: resolve(here, 'fixtures/series-project/expected'),
    editor: resolve(here, 'fixtures/series-project/expected_editor'),
  },
  // The chart: every kind, with and without what each can have, compiled and
  // filled by the C++ suite (test_chart_fixture.cpp), and the editor target.
  {
    project: resolve(here, 'fixtures/chart-project'),
    expected: resolve(here, 'fixtures/chart-project/expected'),
    editor: resolve(here, 'fixtures/chart-project/expected_editor'),
  },
  // The battery and the signal: each look and each binding, compiled and read
  // by the C++ suite (test_status_fixture.cpp), and the editor target.
  {
    project: resolve(here, 'fixtures/status-project'),
    expected: resolve(here, 'fixtures/status-project/expected'),
    editor: resolve(here, 'fixtures/status-project/expected_editor'),
  },
  // The icon menu and the page dots: icons from images and from a font, compiled
  // and moved through by the C++ suite (test_menu_fixture.cpp), and the editor target.
  {
    project: resolve(here, 'fixtures/menu-project'),
    expected: resolve(here, 'fixtures/menu-project/expected'),
    editor: resolve(here, 'fixtures/menu-project/expected_editor'),
  },
  // Run-time data on a layout + C++ widget (§6.5): its storage, facade,
  // attach_rows() and fill entry, compiled and filled by the C++ suite
  // (test_hybrid_data.cpp), and the editor target the canvas fills from a
  // sample set (hybrid-data-golden.test.ts checks the goldens).
  {
    project: resolve(here, 'fixtures/hybrid-data-project'),
    expected: resolve(here, 'fixtures/hybrid-data-project/expected'),
    editor: resolve(here, 'fixtures/hybrid-data-project/expected_editor'),
  },
  // Static children on a layout + C++ widget (§6.5): one access call per
  // child after the setters and before on_view_ready(), compiled and run by
  // the C++ suite (test_hybrid_static.cpp), and the editor target whose
  // add-by-name entry the canvas calls (hybrid-static-golden.test.ts checks
  // the goldens).
  {
    project: resolve(here, 'fixtures/hybrid-static-project'),
    expected: resolve(here, 'fixtures/hybrid-static-project/expected'),
    editor: resolve(here, 'fixtures/hybrid-static-project/expected_editor'),
  },
  // A class moving a container of its <view> (§7.2): the tray's object, drawn
  // and bound contents follow it, compiled and run by the C++ suite
  // (test_container_move_fixture.cpp), and built by the editor host
  // (test_container_move_editor.cpp) and the designer canvas from the editor
  // target (container-move-golden.test.ts checks the goldens).
  {
    project: resolve(here, 'fixtures/container-move-project'),
    expected: resolve(here, 'fixtures/container-move-project/expected'),
    editor: resolve(here, 'fixtures/container-move-project/expected_editor'),
  },
  // A container whose position is bound, holding children (§7.2, §21 Q-16):
  // its object, drawn, nested, anchored and centred contents follow the
  // binding, and so do a bound composite instance's, compiled and run by the
  // C++ suite (test_bound_container_fixture.cpp) and run by the designer
  // canvas from the editor target (bound-container-golden.test.ts checks the
  // goldens).
  {
    project: resolve(here, 'fixtures/bound-container-project'),
    expected: resolve(here, 'fixtures/bound-container-project/expected'),
    editor: resolve(here, 'fixtures/bound-container-project/expected_editor'),
  },
  // A boot console: a u8g2gl_log on bind_line, its cells from the
  // generic <buffer> (log-golden.test.ts checks the goldens).
  {
    project: resolve(here, 'fixtures/log-project'),
    expected: resolve(here, 'fixtures/log-project/expected'),
    editor: resolve(here, 'fixtures/log-project/expected_editor'),
  },
  // <u8g2gl_arc>: literal, thick, bound and corner arcs, one draw call each
  // (arc-golden.test.ts), and the editor target whose draw-by-name entry the
  // canvas calls.
  {
    project: resolve(here, 'fixtures/arc-project'),
    expected: resolve(here, 'fixtures/arc-project/expected'),
    editor: resolve(here, 'fixtures/arc-project/expected_editor'),
  },
  {
    project: resolve(here, '../../../test/generated_fixture'),
    expected: resolve(here, '../../../test/generated_fixture/generated'),
    // The editor target (PR-04 WO11), built into the C++ parity test.
    editor: resolve(here, '../../../test/generated_fixture/generated_editor'),
  },
  // A large <builtin> font, whose ui_fonts.cpp the C++ suite compiles with and
  // without U8G2_USE_LARGE_FONTS (§14.1).
  {
    project: resolve(here, '../../../test/large_font_guard'),
    expected: resolve(here, '../../../test/large_font_guard/generated'),
  },
  // A service list with <column> static children (§6.5), compiled with the
  // departures fixture's widget C++ by both targets.
  {
    project: resolve(here, '../../../test/static_children'),
    expected: resolve(here, '../../../test/static_children/generated'),
    editor: resolve(here, '../../../test/static_children/generated_editor'),
  },
  // A label for each way its class is chosen (§6.3), compiled as firmware and
  // beside the editor target (label-classes.test.ts).
  {
    project: resolve(here, '../../../test/label_classes'),
    expected: resolve(here, '../../../test/label_classes/generated'),
    editor: resolve(here, '../../../test/label_classes/generated_editor'),
  },
  // A train formation and a service list filled by name (§9.2), built into
  // the collection-data Wasm parity test.
  {
    project: resolve(here, '../../../test/collection_data'),
    expected: resolve(here, '../../../test/collection_data/generated'),
    editor: resolve(here, '../../../test/collection_data/generated_editor'),
  },
  // A test widget declaring a <buffer> (§9.7), built into the instance-buffer
  // Wasm test (wasm/test/buffer.test.mjs).
  {
    project: resolve(here, '../../../test/buffer_data'),
    expected: resolve(here, '../../../test/buffer_data/generated'),
    editor: resolve(here, '../../../test/buffer_data/generated_editor'),
  },
  // A test widget with two <buffer>s (§9.7), compiled with its class by the
  // C++ suite (test_buffer_fixture.cpp) and built into the buffer Wasm test.
  {
    project: resolve(here, '../../../test/buffer_data'),
    expected: resolve(here, '../../../test/buffer_data/generated'),
    editor: resolve(here, '../../../test/buffer_data/generated_editor'),
  },
  // A settings menu on two screens (§12), built into the input parity Wasm test.
  {
    project: resolve(here, '../../../test/input_menu'),
    expected: resolve(here, '../../../test/input_menu/generated'),
    editor: resolve(here, '../../../test/input_menu/generated_editor'),
  },
  // A <data> that matches its C++ signature and one that does not: the C++
  // suite compiles both registries, and the second must fail its static_assert.
  {
    project: resolve(here, '../../../test/fill_guard/match'),
    expected: resolve(here, '../../../test/fill_guard/match/generated'),
    editor: resolve(here, '../../../test/fill_guard/match/generated_editor'),
  },
  {
    project: resolve(here, '../../../test/fill_guard/mismatch'),
    expected: resolve(here, '../../../test/fill_guard/mismatch/generated'),
    editor: resolve(here, '../../../test/fill_guard/mismatch/generated_editor'),
  },
];

/**
 * The link guard's designs (test/feature_link/): one with no optional feature
 * and one per feature a design can link. ctest links each as firmware is
 * linked and reads its symbols; feature-report.test.ts holds these bytes.
 */
const FEATURE_LINK = resolve(here, '../../../test/feature_link/projects');
const featureLinkFixtures = readdirSync(FEATURE_LINK)
  .sort()
  .map((name) => ({ project: join(FEATURE_LINK, name), expected: join(FEATURE_LINK, name, 'generated') }));

/** The scenario tests' fixtures: every `test/scenarios/<name>/` holding a `project/`. */
const SCENARIOS = resolve(here, '../../../test/scenarios');
const scenarioFixtures = (existsSync(SCENARIOS) ? readdirSync(SCENARIOS).sort() : [])
  .filter((name) => existsSync(join(SCENARIOS, name, 'project', 'u8g2gl.xml')))
  .map((name) => ({
    name,
    project: join(SCENARIOS, name, 'project'),
    expected: join(SCENARIOS, name, 'generated'),
    editor: join(SCENARIOS, name, 'generated_editor'),
  }));

// --- Which fixtures: all of them, or one scenario's under --scenario <name> ---
const scenarioArg = process.argv.indexOf('--scenario');
let chosen = [...FIXTURES, ...featureLinkFixtures, ...scenarioFixtures];
if (scenarioArg >= 0) {
  const name = process.argv[scenarioArg + 1];
  chosen = scenarioFixtures.filter((fixture) => fixture.name === name);
  if (chosen.length === 0) {
    console.error(`No scenario fixture test/scenarios/${name ?? ''}/project/u8g2gl.xml to refresh.`);
    process.exit(1);
  }
}

for (const { project, expected, editor } of chosen) {
  const loaded = loadProject(project);
  // Asynchronous, and run before generate() — the same
  // step the CLI's own `generate` command runs (src/node/cli.ts).
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  const result = generate({
    ...loaded.model,
    generatorVersion: GOLDEN_GENERATOR_VERSION,
    compiledAssets,
    bdfLicenceFiles: loaded.bdfLicenceFiles,
  });

  if (result.errors > 0) {
    console.error(`${project} does not generate cleanly; its expectations were not touched:`);
    console.error(JSON.stringify(result.diagnostics, null, 2));
    process.exit(1);
  }

  const changes = writeGenerated(expected, result);
  for (const change of changes) {
    console.log(`  ${change.action}: ${change.path}`);
  }
  console.log(`${changes.length} file(s) in ${expected}. Review the diff before committing.\n`);

  if (editor !== undefined) {
    const files = emitEditorFiles({
      project: loaded.model.project,
      globals: loaded.model.globals,
      screens: loaded.model.screens,
      realised: result.realised,
      resolved: result.resolved,
      manifests: loaded.model.manifests,
      capacities: result.capacities,
      images: compiledAssets.images,
      compiledFonts: compiledAssets.fonts,
      bdfLicenceFiles: loaded.bdfLicenceFiles,
      generatorVersion: GOLDEN_GENERATOR_VERSION,
      target: result.target,
    }).files;
    const editorChanges = writeGenerated(editor, { ...result, files });
    for (const change of editorChanges) {
      console.log(`  ${change.action}: ${change.path}`);
    }
    console.log(`${editorChanges.length} file(s) in ${editor}. Review the diff before committing.\n`);
  }
}
