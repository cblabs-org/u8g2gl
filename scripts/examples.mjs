#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/examples.mjs
 * Purpose: Writes examples/, one finished project per tutorial, and with
 *          --check fails when one has drifted (A-1 WO5x). An example is a
 *          copy by nature: the Arduino IDE's Examples menu, PlatformIO and a
 *          reader on GitHub all need whole folders. A copy nobody compares
 *          goes stale, so nothing under an example's folder is written by
 *          hand: each file is derived from the thing it must agree with.
 * Description: Each example folder holds, in the layout `init --arduino`
 *              writes:
 *              - src/u8g2gl/: the tutorial's scenario's finished project
 *                (test/scenarios/<name>/project/), or a sample's
 *                (test/samples/<name>/project/), byte for byte.
 *              - src/u8g2gl/generated/: what the built CLI generates from it
 *                now, stamped 0.0.0-golden as the scenarios' own is, so a CLI
 *                release rewrites no example. build-arduino-library.mjs puts
 *                the real version in the ZIP's copies.
 *              - <folder>.ino: the starter init writes, with the tutorial's
 *                `<!-- board: … -->` blocks in the places they name, under a
 *                header comment from EXAMPLES. Tutorial 1 shows the whole
 *                sketch; it is used as it is, after checking that it is still
 *                the starter plus its own lines.
 *              - platformio.ini: the environment `init --platformio` writes,
 *                told to build that same .ino and src/, with the runtime
 *                pinned to the release library.json names. So raising the
 *                runtime's version makes the examples stale, and --check
 *                refuses them until they are refreshed. Between that merge
 *                and the tag, the release they name does not exist yet.
 *
 *              Hidden files, .pio/ among them, and PlatformIO's converted
 *              *.ino.cpp are a local build's; they are ignored here and left
 *              out of the ZIP (isLocalExampleFile()).
 *
 *              Needs the built CLI (`cd cli && npm run build`).
 *              Usage: node scripts/examples.mjs           refresh every example
 *                     node scripts/examples.mjs --check   exit 1 if any differs
 *
 * Exports:
 * - EXAMPLES_DIR:             The folder's name at the repository root
 * - EXAMPLE_GENERATOR_VERSION: The version stamped into committed generated code
 * - EXAMPLES:                 Each example: its folder, scenario and tutorial or sample, and header text
 * - isLocalExampleFile():     Whether a path under examples/ is a local build's, not an example's
 * - boardBlocks():            A tutorial's board blocks, by name
 * - assembleSketch():         The starter with a tutorial's blocks in place
 * - runtimeRelease():         The runtime release the examples name
 * - loadCli():                The built CLI's modules this script uses
 * - expectedExamples():       Every file each example should hold, and where it comes from
 * - compareExamples():        What differs, is missing or is extra under a root's examples/
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The examples' folder at the repository root; the Arduino library format requires this name. */
export const EXAMPLES_DIR = 'examples';

/** The version in committed generated code. Must match refresh-goldens.mjs's GOLDEN_GENERATOR_VERSION. */
export const EXAMPLE_GENERATOR_VERSION = '0.0.0-golden';

/** The command that fixes every kind of drift. */
const REFRESH = 'node scripts/examples.mjs';

/** Files kept by hand at the examples folder's own root. */
const HAND_WRITTEN = ['README.md'];

const TUTORIALS = 'docs/tutorials';
const SAMPLES = 'test/samples';
/** The encoder and button code a sample's sketch starts with when it has controls. */
const SAMPLE_INPUTS = `${SAMPLES}/inputs.cpp`;
/** The newest stable release's (scripts/hosting/generate-firebase-json.mjs): an example ships with the runtime, so it knows no CLI release. */
const TUTORIALS_URL = `https://u8g2gl.com/${TUTORIALS}`;

const OLED_128X64 = [
  'Display: an SSD1306 128x64 OLED on I2C, on the board\'s own I2C pins (on most',
  'ESP32 boards GPIO 22 is SCL and GPIO 21 is SDA), with no reset pin.',
];

/** How the wide display is wired. */
const WIDE = [
  'Display: an SSD1322 256x64 OLED on 4-wire SPI. Its clock and data go to the',
  'board\'s own SPI pins (on most ESP32 boards GPIO 18 and GPIO 23); CS, DC and',
  'reset go to the DISPLAY_ pins set below.',
];

const WIDE_WITH_CONTROLS = [
  ...WIDE,
  'Controls: a rotary encoder, or previous, next and press buttons, or both, each',
  'between its pin below and GND.',
];

/**
 * The examples: tutorials 1 to 4 (owner decision, A-1 Q3), then the samples,
 * which no tutorial builds (test/samples/README.md), then what came after, so
 * that no example changes its number. `shows` and
 * `wiring` are the header comment's lines. The wiring names no pin
 * the sketch itself sets, so the comment can't disagree with the code.
 */
export const EXAMPLES = [
  {
    folder: '01_FirstScreen',
    scenario: 'smoke',
    tutorial: '01-first-screen.md',
    title: 'your first screen',
    shows: ['One label, whose text the sketch sets.'],
    wiring: OLED_128X64,
  },
  {
    folder: '02_DeparturesBoard',
    scenario: 'departures',
    tutorial: '02-departures-board.md',
    title: 'a departures board',
    shows: [
      'A clock, three departures and a scrolling message. Each departure is one',
      'widget, laid out once and placed three times.',
    ],
    wiring: WIDE,
  },
  {
    folder: '03_SettingsMenu',
    scenario: 'settings',
    tutorial: '03-settings-menu.md',
    title: 'a settings menu',
    shows: ['Three screens and a menu, worked with three push buttons.'],
    wiring: [
      ...OLED_128X64,
      'Buttons: previous, next and press, each between its pin in buttons[] below',
      'and GND.',
    ],
  },
  {
    folder: '04_LayoutCppWidget',
    scenario: 'hybrid',
    tutorial: '04-layout-cpp-widget.md',
    title: 'a layout + C++ widget',
    shows: [
      'A list of greenhouse zones that turns its own pages. The list is a widget',
      'with a C++ class: src/u8g2gl/widgets/wd_zone_list/.',
    ],
    wiring: OLED_128X64,
  },
  {
    folder: '05_AlarmClock',
    sample: 'alarm',
    title: 'an alarm clock',
    shows: [
      'One focus ring through two numbers, two checkboxes and a button. Turn to move,',
      'press a number, and turn to change it.',
    ],
    wiring: WIDE_WITH_CONTROLS,
  },
  {
    folder: '06_Sliders',
    sample: 'sliders',
    title: 'sliders and number steppers',
    shows: ['Volume, heating, balance, and the brightness of the display itself.'],
    wiring: WIDE_WITH_CONTROLS,
  },
  {
    folder: '07_MenuAndLists',
    sample: 'menu',
    title: 'a menu and lists',
    shows: [
      'A menu that opens three screens, with radio buttons, a selector, and a list',
      'the sketch fills while it runs.',
    ],
    wiring: WIDE_WITH_CONTROLS,
  },
  {
    folder: '08_Gauges',
    sample: 'gauges',
    title: 'gauges and a bar',
    shows: [
      'A dashboard: a gauge in each of its three styles, and a progress bar that',
      'counts in metres. The sketch makes the numbers up, so it needs no sensors.',
    ],
    wiring: WIDE,
  },
  {
    folder: '09_Charts',
    sample: 'charts',
    title: 'charts',
    shows: [
      'A heartbeat, a temperature and a music equalizer: the chart\'s three types. The',
      'sketch makes the readings up, so it needs nothing but the display.',
    ],
    wiring: WIDE,
  },
  {
    folder: '10_IconMenu',
    sample: 'icons',
    title: 'an icon menu',
    shows: [
      'A menu of icons that slide as you turn it, and the four screens it opens. One',
      'turns its own pages, with dots to show which is open.',
    ],
    wiring: WIDE_WITH_CONTROLS,
  },
  {
    folder: '11_AskAQuestion',
    scenario: 'question',
    tutorial: '05-ask-a-question.md',
    title: 'ask a question',
    shows: ['A button that opens a question, and a function that acts on a yes.'],
    wiring: [
      ...OLED_128X64,
      'Buttons: previous, next and press, each between its pin in buttons[] below',
      'and GND.',
    ],
  },
];

/** Where an example's project is, from the repository root: a tutorial's scenario, or a sample with no tutorial. */
const projectFolder = (example) => (example.sample === undefined ? `test/scenarios/${example.scenario}/project` : `${SAMPLES}/${example.sample}/project`);

/** Code-unit order, never locale order (§13.9): one order on every machine. */
const codeUnitOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Whether a path under examples/ was left by a local build or an editor and
 * is no part of an example: anything hidden (`.pio/`, `.vscode/`,
 * `.gitignore`), and the `.ino.cpp` PlatformIO writes beside the sketch while
 * it builds.
 * @param {string} path  `/`-separated
 * @returns {boolean}
 */
export function isLocalExampleFile(path) {
  return path.split('/').some((part) => part.startsWith('.')) || path.endsWith('.ino.cpp');
}

/** Every file under a directory, relative to it with `/`, in code-unit order; local files left out. */
function filesUnder(root, folder = '') {
  const absolute = join(root, folder);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true })
    .flatMap((entry) => {
      const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
      if (isLocalExampleFile(path)) return [];
      return entry.isDirectory() ? filesUnder(root, path) : [path];
    })
    .sort(codeUnitOrder);
}

// ─── The sketch ─────────────────────────────────────────────────────────────

/** Where a board block goes in the starter (docs/tutorials/README.md), or `sketch` for the whole file. */
const BLOCK_NAMES = ['sketch', 'display', 'above-setup', 'end-of-setup', 'loop'];

/**
 * A tutorial's board blocks: the C++ after each `<!-- board: name -->`.
 * @param {string} text  the tutorial's Markdown
 * @returns {Map<string, string>} each block's code by name, newline-terminated
 * @throws when a marker is misspelled, unknown, repeated, or not followed by a cpp block
 */
export function boardBlocks(text) {
  const blocks = new Map();
  for (const start of text.matchAll(/<!--\s*board\b/g)) {
    const at = text.slice(start.index);
    const line = text.slice(0, start.index).split('\n').length;
    const block = /^<!-- board: ([a-z-]+) -->\n```cpp\n([\s\S]*?\n)```\n/.exec(at);
    if (block === null) throw new Error(`line ${line}: a board marker is <!-- board: <name> -->, with a cpp block on the next line`);
    if (!BLOCK_NAMES.includes(block[1])) throw new Error(`line ${line}: no board block is called '${block[1]}' (${BLOCK_NAMES.join(', ')})`);
    if (blocks.has(block[1])) throw new Error(`line ${line}: a second '${block[1]}' board block`);
    blocks.set(block[1], block[2]);
  }
  return blocks;
}

/** Replace the one place `pattern` matches in the starter; its absence means the starter changed shape. */
function replaceOnce(text, pattern, replacement, what) {
  const found = [...text.matchAll(new RegExp(pattern, 'gm'))];
  if (found.length !== 1) throw new Error(`the starter init writes has ${found.length} places for ${what}, not one: update assembleSketch()`);
  // A function, so a `$` in the code is never a replacement pattern.
  return text.replace(new RegExp(pattern, 'm'), () => replacement);
}

/** The starter's code, from its first include: its header comment is about init, not the example. */
function starterCode(starter) {
  const at = starter.indexOf('#include <Arduino.h>');
  if (at === -1) throw new Error('the starter init writes no longer includes <Arduino.h>: update starterCode()');
  return starter.slice(at);
}

/**
 * The sketch a reader ends with: init's starter with a tutorial's blocks where
 * the tutorial says to put them.
 * @param {string} starter  the `.ino` `init --arduino` writes with no display
 * @param {Map<string, string>} blocks  from boardBlocks()
 * @returns {string} the code, without the starter's header comment
 * @throws when `display` is missing, or a whole `sketch` is not the starter
 *         plus a display and lines at the end of setup()
 */
export function assembleSketch(starter, blocks) {
  let code = starterCode(starter);

  // --- Step 1: A whole sketch: take it apart, so the steps below rebuild it ---
  const whole = blocks.get('sketch');
  let parts = blocks;
  if (whole !== undefined) {
    const display = /ui\.hpp"[^\n]*\n\n([\s\S]*?\n)\n\/\/ The runtime asks/.exec(whole);
    const endOfSetup = /u8g2gl_set_active_screen\([^\n]*\n([\s\S]*?)^}\n/m.exec(whole);
    if (display === null || endOfSetup === null) throw new Error('its sketch block no longer has the shape of the starter');
    parts = new Map([['display', display[1]], ['end-of-setup', endOfSetup[1]]]);
  }

  // --- Step 2: Each block in the place its name says ---
  const display = parts.get('display');
  if (display === undefined) throw new Error("it has no 'display' board block");
  code = replaceOnce(code, '^// No display chosen yet\\.[^\\n]*\\n(?://[^\\n]*\\n)*FILL_IN_DISPLAY [^\\n]*\\n', display, 'the display');
  if (parts.has('above-setup')) {
    code = replaceOnce(code, '^void setup\\(\\) \\{\\n', `${parts.get('above-setup')}\nvoid setup() {\n`, 'code above setup()');
  }
  if (parts.has('end-of-setup')) {
    const setup = /^void setup\(\) \{\n[\s\S]*?^}\n/m.exec(code)?.[0] ?? '';
    code = code.replace(setup, () => setup.replace(/}\n$/, () => `${parts.get('end-of-setup')}}\n`));
  }
  if (parts.has('loop')) {
    code = replaceOnce(code, '^void loop\\(\\) \\{\\n[\\s\\S]*?^}\\n', parts.get('loop'), 'loop()');
  }

  // --- Step 3: A whole sketch must come back as it was ---
  if (whole !== undefined && code !== whole) {
    const ours = code.split('\n');
    const at = whole.split('\n').findIndex((line, i) => line !== ours[i]);
    throw new Error(
      `its sketch block is no longer the starter init writes plus its own lines: line ${at + 1} of the block is ` +
        `'${whole.split('\n')[at] ?? ''}', and the starter has '${ours[at] ?? ''}'`,
    );
  }
  return code;
}

/** The comment at the top of an example's sketch; `libraries` is arduinoLibraryLines(). */
function sketchHeader(example, number, libraries) {
  const lines = [
    'U8G2GL — declarative UI for U8G2 monochrome displays',
    'Copyright (c) 2026 Matt McNeill (CB Labs)',
    'SPDX-License-Identifier: MIT',
    '',
    ...libraries,
    '',
    `Example ${number}: ${example.title}`,
    '',
    ...example.shows,
    ...(example.tutorial === undefined
      ? ['The hosted designer has it too: File > Open a sample, at', 'https://design.u8g2gl.com']
      : ['This is the finished project of the tutorial that builds it step by step:', `${TUTORIALS_URL}/${example.tutorial}`]),
    '',
    ...example.wiring,
    '',
    'For another board, change the pins below to the ones you wired. For another',
    'display, or to change what is on the screen, save a copy of this sketch, then',
    'in its folder run `u8g2gl design` to edit it and `u8g2gl generate` to update',
    'the C++. `u8g2gl display <setup> --snippet` prints a new display\'s',
    'constructor.',
  ];
  return `/*\n${lines.map((line) => (line === '' ? ' *' : ` * ${line}`)).join('\n')}\n */\n`;
}

/** The example's platformio.ini, from the one `init --platformio` writes. */
function platformioIni(example, initIni) {
  const at = initIni.indexOf('[env:');
  if (at === -1) throw new Error("init's platformio.ini no longer has an [env:] section: update platformioIni()");
  const environment = replaceOnce(
    initIni.slice(at),
    '^framework = arduino\\n',
    'framework = arduino\n' +
      '; Compile the .ino, which PlatformIO turns into a .cpp beside it, and src/, and\n' +
      '; nothing else that ends up in this folder.\n' +
      'build_src_filter = +<*.cpp> +<src/>\n',
    'the source filter',
  );
  return [
    `; PlatformIO project for this example. It builds the same ${example.folder}.ino`,
    '; and src/ the Arduino IDE does.',
    '',
    '[platformio]',
    '; The sketch is in this folder, not in src/.',
    'src_dir = .',
    '',
    environment,
  ].join('\n');
}

// ─── The examples ───────────────────────────────────────────────────────────

/**
 * The runtime release the examples' platformio.ini names: the one their
 * generated code was written beside, never GitHub's main.
 * @param {string} [repoRoot]  the tree whose library.json says which
 * @returns {string} its stable tag, `runtime-v1.0.0`
 */
export function runtimeRelease(repoRoot = REPO) {
  const { version } = JSON.parse(readFileSync(join(repoRoot, 'library.json'), 'utf8'));
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`library.json's version is '${version}', not X.Y.Z`);
  return `runtime-v${version}`;
}

/**
 * The built CLI's modules this script uses.
 * @returns {Promise<object>} loadProject, generate, compileProjectAssets, layoutFiles and arduinoLibraryLines
 * @throws naming the build command when the CLI has not been built
 */
export async function loadCli() {
  const dist = join(REPO, 'cli', 'dist');
  if (!existsSync(join(dist, 'core', 'init', 'init-files.js'))) {
    throw new Error(`the CLI is not built (${dist} is missing or old): run \`cd cli && npm run build\` first`);
  }
  const load = (path) => import(pathToFileURL(join(dist, path)).href);
  const [{ loadProject }, { generate }, { compileProjectAssets }, { layoutFiles }, { arduinoLibraryLines }] = await Promise.all([
    load('node/load-project.js'),
    load('core/generator/index.js'),
    load('core/assets/index.js'),
    load('core/init/init-files.js'),
    load('core/catalogue/arduino-libraries.js'),
  ]);
  return { loadProject, generate, compileProjectAssets, layoutFiles, arduinoLibraryLines };
}

/**
 * Every file each example should hold.
 * @param {object} cli  from loadCli()
 * @param {string} [repoRoot]  the tree the scenarios and tutorials are read from
 * @returns {Promise<Map<string, { bytes: Buffer, from: string }>>} by path from
 *          the repository root; `from` says what the file must agree with
 * @throws when a scenario does not generate, or a tutorial's blocks don't fit the starter
 */
export async function expectedExamples(cli, repoRoot = REPO) {
  const expected = new Map();
  // No version or release in the sketch: whoever opened one from the IDE's
  // menu has the library already.
  const libraries = cli.arduinoLibraryLines(undefined, null);
  const runtime = runtimeRelease(repoRoot);
  for (const [index, example] of EXAMPLES.entries()) {
    const folder = `${EXAMPLES_DIR}/${example.folder}`;
    const add = (path, content, from) => expected.set(`${folder}/${path}`, { bytes: Buffer.from(content), from });

    // --- Step 1: The scenario's or the sample's finished project ---
    const project = projectFolder(example);
    for (const path of filesUnder(join(repoRoot, project))) {
      add(`src/u8g2gl/${path}`, readFileSync(join(repoRoot, project, path)), `${project}/${path}`);
    }

    // --- Step 2: What the CLI generates from it, as refresh-goldens.mjs does ---
    const loaded = cli.loadProject(join(repoRoot, project));
    const compiledAssets = await cli.compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
    const generated = cli.generate({
      ...loaded.model,
      generatorVersion: EXAMPLE_GENERATOR_VERSION,
      compiledAssets,
      bdfLicenceFiles: loaded.bdfLicenceFiles,
    });
    if (generated.diagnostics.length > 0 || generated.files.length === 0) {
      throw new Error(`${project} does not generate: ${generated.diagnostics.map((d) => d.message).join('; ')}`);
    }
    for (const file of generated.files) {
      add(`src/u8g2gl/generated/${file.path}`, file.content, `what the CLI generates from ${project}`);
    }

    // --- Step 3: The sketch, from init's starter and the tutorial's or the sample's blocks ---
    const source = example.sample === undefined ? `${TUTORIALS}/${example.tutorial}` : `${SAMPLES}/${example.sample}/board.md`;
    const layout = (kind, path) => cli.layoutFiles(kind, example.sample ?? example.scenario, undefined, example.folder, kind === 'platformio' ? runtime : undefined).find((f) => f.path === path).text;
    let code;
    try {
      const blocks = boardBlocks(readFileSync(join(repoRoot, source), 'utf8'));
      if (example.wiring === WIDE_WITH_CONTROLS) {
        blocks.set('above-setup', `${readFileSync(join(repoRoot, SAMPLE_INPUTS), 'utf8')}\n${blocks.get('above-setup')}`);
      }
      code = assembleSketch(layout('arduino', `${example.folder}.ino`), blocks);
    } catch (error) {
      throw new Error(`${source}: ${error.message}`);
    }
    add(`${example.folder}.ino`, `${sketchHeader(example, index + 1, libraries)}${code}`, `the sketch ${source} builds`);

    // --- Step 4: PlatformIO's project file ---
    add('platformio.ini', platformioIni(example, layout('platformio', 'platformio.ini')), 'the environment init --platformio writes, naming the runtime in library.json');
  }
  return expected;
}

/**
 * What is wrong with a root's examples/.
 * @param {Map<string, { bytes: Buffer, from: string }>} expected  from expectedExamples()
 * @param {string} [root]  the folder holding examples/
 * @returns {{ kind: 'differs' | 'missing' | 'extra', path: string, from?: string }[]}
 *          in code-unit order of path; local build files are never listed
 */
export function compareExamples(expected, root = REPO) {
  const findings = [];
  for (const [path, { bytes, from }] of expected) {
    const file = join(root, path);
    if (!existsSync(file)) findings.push({ kind: 'missing', path, from });
    else if (!readFileSync(file).equals(bytes)) findings.push({ kind: 'differs', path, from });
  }
  for (const file of filesUnder(join(root, EXAMPLES_DIR))) {
    const path = `${EXAMPLES_DIR}/${file}`;
    if (!expected.has(path) && !HAND_WRITTEN.includes(file)) findings.push({ kind: 'extra', path });
  }
  return findings.sort((a, b) => codeUnitOrder(a.path, b.path));
}

/** One finding as --check prints it. */
function describeFinding({ kind, path, from }) {
  if (kind === 'extra') return `  extra:   ${path} belongs to no example`;
  return kind === 'missing' ? `  missing: ${path}, from ${from}` : `  differs: ${path} is not ${from}`;
}

// main
// Refreshes the examples, or with --check reports every difference and exits 1.
async function main(argv) {
  const unknown = argv.filter((arg) => arg !== '--check');
  if (unknown.length > 0) {
    console.error(`Unknown argument: ${unknown[0]}\nUsage: node scripts/examples.mjs [--check]`);
    return 2;
  }
  const expected = await expectedExamples(await loadCli());
  const findings = compareExamples(expected);

  // --- Step 1: Checking changes nothing ---
  if (argv.includes('--check')) {
    if (findings.length === 0) {
      console.log(`${EXAMPLES_DIR}/ is current (${EXAMPLES.length} examples, ${expected.size} files).`);
      return 0;
    }
    console.error(`${EXAMPLES_DIR}/ has drifted:\n${findings.map(describeFinding).join('\n')}`);
    console.error(`Run \`${REFRESH}\`, review the diff and commit it. Change an example through its scenario or tutorial, never here.`);
    return 1;
  }

  // --- Step 2: Refreshing writes what differs, and removes what an example no longer has ---
  // An extra file outside the example folders is not this script's to delete.
  let unowned = 0;
  for (const { kind, path } of findings) {
    const file = join(REPO, path);
    if (kind !== 'extra') {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, expected.get(path).bytes);
      console.log(`wrote ${path}`);
    } else if (EXAMPLES.some((e) => path.startsWith(`${EXAMPLES_DIR}/${e.folder}/`))) {
      rmSync(file);
      console.log(`removed ${path}`);
    } else {
      unowned++;
      console.error(`${path} belongs to no example: remove it, or add it to scripts/examples.mjs`);
    }
  }
  console.log(`${EXAMPLES_DIR}/: ${EXAMPLES.length} examples, ${expected.size} files, ${findings.length - unowned} changed.`);
  return unowned === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then(
    (status) => process.exit(status),
    (error) => {
      console.error(`examples: ${error.message}`);
      process.exit(1);
    },
  );
}
