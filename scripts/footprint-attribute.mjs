/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/footprint-attribute.mjs
 * Purpose: Turns the footprint reference builds (test/footprint/, M-1 WO1)
 *          into evidence (M-1 WO2). A build's total says how much U8G2GL adds;
 *          only the linker map says where it goes. This script reads each
 *          scenario's map beside its baseline's and puts every byte U8G2GL
 *          adds on one of design_spec §18's lines (runtime core, each element
 *          class, fonts, generated code, element objects, binding pool, ...).
 *          A byte that fits no line goes on a named `unattributed:` line,
 *          never into another, so §1.3's honesty holds for the evidence too.
 * Description: For each board (esp32dev, esp32c3, pico) and scenario:
 *              1. parse the GNU ld map (parseMap()) into input sections, each
 *                 with its output section, size, object file and symbol;
 *              2. classify every input section (classifyInput()) by its object
 *                 file and demangled symbol into a category;
 *              3. map categories to §18's flash and RAM lines (flashLine(),
 *                 ramLine()), splitting each subject into observer slots,
 *                 string storage and state (splitSubject());
 *              4. subtract the baseline's lines, and put what the map does not
 *                 cover (the output sections' own padding) on a padding line,
 *                 so the lines sum to the measured delta exactly. The measured
 *                 totals are cross-checked with the toolchain's `size -A -d`.
 *              Writes test/footprint/footprint.json (sorted keys, no paths, no
 *              timestamps: a rebuild with no change gives no diff).
 *              Usage: node scripts/footprint-attribute.mjs [--check] [--markdown]
 *                --check     write nothing; exit 1 if footprint.json would change
 *                --markdown  also print RESULTS.md's attribution and top-symbol tables
 *              Needs the builds: node scripts/footprint-generate.mjs, then
 *              `pio run` in test/footprint (see its README).
 *
 * Exports:
 * - parseMap():        GNU ld map text -> output-section sizes and input sections
 * - sectionSymbol():   The symbol an input section's name carries, if any
 * - isMergeable():     Whether the linker merges an input section (strings, constants)
 * - manifestClasses(): A manifest -> the classes its element compiles to
 * - classifyInput():   One input section -> a category
 * - flashLine():       A category, in a flash section -> its §18 flash line
 * - ramLine():         A category -> its §18 RAM line
 * - splitSubject():    One subject's bytes -> observer slots, string storage, state
 * - subjectLayouts():  ui.hpp's subject declarations -> their template arguments
 * - attributeBuild():  One parsed, demangled build -> flash and RAM lines
 * - stableStringify(): JSON with every object's keys sorted
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { manifestPaths } from './runtime-manifests.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOOTPRINT_DIR = join(REPO_ROOT, 'test', 'footprint');
const OUTPUT = join(FOOTPRINT_DIR, 'footprint.json');
const PIO_HOME = process.env.PLATFORMIO_CORE_DIR ?? join(homedir(), '.platformio');

// --- The measured builds: test/footprint/platformio.ini's envs ---
const SCENARIOS = { smoke: 'baseline_ssd1306', departures: 'baseline_ssd1322', settings: 'baseline_ssd1306', hybrid: 'baseline_ssd1306', greenhouse: 'baseline_ssd1322' };
const BASELINES = ['baseline_ssd1306', 'baseline_ssd1322'];

// The output sections PlatformIO counts as Flash and RAM, per platform: the
// sections its SIZEPROGREGEXP / SIZEDATAREGEXP name (RESULTS.md, "How to read
// the tables"). An initialised-data section is in both, as PlatformIO counts it.
const ESP_SECTIONS = {
  flash: ['.iram0.vectors', '.iram0.text', '.dram0.data', '.flash.text', '.flash.rodata'],
  ram: ['.dram0.data', '.dram0.bss', '.noinit'],
  data: ['.dram0.data'],
};
const PICO_SECTIONS = {
  flash: ['.boot2', '.text', '.data', '.rodata', '.text.align', '.ARM.exidx'],
  ram: ['.data', '.bss', '.noinit'],
  data: ['.data'],
};

/** One board: its sections and the toolchain package and prefix it builds with. */
const BOARDS = {
  esp32dev: { sections: ESP_SECTIONS, toolchain: 'toolchain-xtensa-esp-elf', prefix: 'xtensa-esp32-elf-', framework: 'framework-arduinoespressif32', platform: 'espressif32' },
  esp32c3: { sections: ESP_SECTIONS, toolchain: 'toolchain-riscv32-esp', prefix: 'riscv32-esp-elf-', framework: 'framework-arduinoespressif32', platform: 'espressif32' },
  pico: { sections: PICO_SECTIONS, toolchain: 'toolchain-rp2040-earlephilhower', prefix: 'arm-none-eabi-', framework: 'framework-arduinopico', platform: 'raspberrypi' },
};

// --- §18's lines, in report order. Element-class lines are added per class ---
export const FLASH_LINES = [
  'runtime core',
  'element draw functions (u8g2gl_draw.cpp)',
  'fonts (builtin)',
  'fonts (compiled bdf)',
  'image data',
  'generated code',
  'styles',
  'RAM initial values (.data)',
  'unattributed: U8G2 library code',
  'unattributed: toolchain and framework',
  'unattributed: application (main.cpp)',
  'unattributed: merged strings and constants',
  'unattributed: alignment and padding',
];
export const RAM_LINES = [
  'element objects',
  'subject observer slots',
  'binding pool',
  'string storage',
  'styles',
  'collection storage',
  'other: subject state',
  'other: screen descriptors',
  'other: runtime state',
  'other: custom element state',
  'other: generated data',
  'unattributed: U8G2 library code',
  'unattributed: toolchain and framework',
  'unattributed: application (main.cpp)',
  'unattributed: merged strings and constants',
  'unattributed: alignment and padding',
];

/**
 * @brief Whether an input section is merged by the linker (string literals,
 *        `.strN.M`; constant pools, `.cstN`).
 *
 * The map lists such a section at its size before merging, and the merged
 * pool is smaller, so its listed size is not what it costs. Its bytes are
 * measured instead as what its output section holds beyond every other
 * input: see attributeBuild().
 */
export function isMergeable(name) {
  return /\.str\d+\.\d+$|\.cst\d+$/.test(name);
}

// Each RAM category, and the flash line its bytes land on when they are the
// initial image of an initialised-data section.
const RAM_CATEGORIES = new Set([
  'element_objects', 'subject', 'binding_pool', 'styles', 'collection_storage',
  'screens', 'runtime_state', 'custom_state', 'generated_data',
]);

/**
 * @brief Parse a GNU ld map's "Linker script and memory map" part.
 *
 * Handles the three shapes ld writes: an input section on one line
 * (` .text.foo 0xADDR 0xSIZE file`), a long name wrapped onto the next line,
 * and `*fill*` padding. Symbol, assignment, pattern and "size before
 * relaxing" lines carry no bytes and are skipped. Only output sections in
 * @p wanted are kept.
 *
 * @param {string} text   The map file's text.
 * @param {Set<string>} wanted Output-section names to keep.
 * @return {{ outputs: Record<string, number>, inputs: Array<{out: string, name: string, size: number, file: string}> }}
 */
export function parseMap(text, wanted) {
  const outputs = {};
  const inputs = [];
  const start = text.indexOf('Linker script and memory map');
  const lines = (start >= 0 ? text.slice(start) : text).split('\n');
  let current = null;       // output section being read, or null when not wanted
  let pendingOut = null;    // an output-section name whose size is on the next line
  let pendingIn = null;     // an input-section name whose size is on the next line

  for (const line of lines) {
    // --- Step 1: An output section starts at column 0 ---
    const out = /^(\.\S+)(?:\s+0x([0-9a-f]+)\s+0x([0-9a-f]+))?/.exec(line);
    if (out) {
      pendingIn = null;
      current = wanted.has(out[1]) ? out[1] : null;
      if (out[2] === undefined) {
        pendingOut = out[1];
      } else {
        pendingOut = null;
        if (current) outputs[current] = parseInt(out[3], 16);
      }
      continue;
    }
    if (pendingOut) {
      const size = /^\s+0x([0-9a-f]+)\s+0x([0-9a-f]+)/.exec(line);
      if (size && current) outputs[current] = parseInt(size[2], 16);
      pendingOut = null;
      if (size) continue;
    }
    if (!current) continue;

    // --- Step 2: A wrapped input section's size, file on the next line ---
    if (pendingIn) {
      const cont = /^\s+0x([0-9a-f]+)\s+0x([0-9a-f]+)\s+(\S.*)$/.exec(line);
      if (cont) {
        inputs.push({ out: current, name: pendingIn, size: parseInt(cont[2], 16), file: cont[3].trim() });
        pendingIn = null;
        continue;
      }
      pendingIn = null;
    }

    // --- Step 3: An input section (or padding) on one line, or its name alone ---
    const fill = /^ \*fill\*\s+0x([0-9a-f]+)\s+0x([0-9a-f]+)/.exec(line);
    if (fill) {
      inputs.push({ out: current, name: '*fill*', size: parseInt(fill[2], 16), file: '' });
      continue;
    }
    const full = /^ (\S+)\s+0x([0-9a-f]+)\s+0x([0-9a-f]+)\s+(\S.*)$/.exec(line);
    if (full && !full[1].startsWith('*')) {
      inputs.push({ out: current, name: full[1], size: parseInt(full[3], 16), file: full[4].trim() });
      continue;
    }
    const alone = /^ (\S+)$/.exec(line);
    if (alone && !alone[1].startsWith('*') && !alone[1].includes('(')) pendingIn = alone[1];
  }
  return { outputs, inputs };
}

// Input-section name prefixes -ffunction-sections / -fdata-sections write,
// longest first so `.text.unlikely.` wins over `.text.`.
const SECTION_PREFIXES = [
  '.text.unlikely.', '.text.startup.', '.text.hot.', '.rodata.str1.', '.srodata.', '.sdata.', '.sbss.',
  '.literal.', '.rodata.', '.text.', '.data.', '.bss.', '.iram1.', '.dram1.', '.tdata.', '.tbss.',
];

/**
 * @brief The symbol an input section's name carries, or null for a section
 *        that names none (`.text` of a file built without function sections,
 *        merged string pools such as `.rodata.str1.1`, numbered `.iram1.5`).
 *
 * A per-function string pool (`.rodata._Z19ui_screen_main_initv.str1.1`)
 * names its function: the suffix is dropped and the symbol returned.
 */
export function sectionSymbol(name) {
  for (const prefix of SECTION_PREFIXES) {
    if (!name.startsWith(prefix)) continue;
    if (prefix === '.rodata.str1.') return null;
    let rest = name.slice(prefix.length).replace(/\.str1\.\d+$/, '');
    if (/^\d+$/.test(rest) || rest === '') return null;
    return rest;
  }
  return null;
}

/**
 * @brief The classes one framework manifest's element compiles to: its own, and
 *        each its `<variant>`s declare (a label that scrolls, design_spec §6.3).
 *
 * Without the variants, their code would match no element and be counted as
 * runtime core. Comments are removed first, so an example in one declares nothing.
 *
 * @param {string} name  The manifest's file name without `.xml`: the element's class.
 * @param {string} xml   The manifest's text.
 * @return {string[]} The element's class, then its variants' in document order.
 */
export function manifestClasses(name, xml) {
  const text = xml.replace(/<!--[\s\S]*?-->/g, '');
  return [name, ...[...text.matchAll(/<variant\b[^>]*?\sclass\s*=\s*["']([^"']+)["']/g)].map((m) => m[1])];
}

/**
 * @brief Classify one input section.
 *
 * The object file decides first, because it is unambiguous; the demangled
 * symbol then refines it, because a class's inline and template members
 * (and its vtable) are emitted in whichever unit used them first, often a
 * generated one.
 *
 * @param {{name: string, file: string}} input One parsed input section.
 * @param {string|null} symbol    Its demangled symbol, or null.
 * @param {Set<string>} elements  Framework element class names (the manifests).
 * @return {{category: string, cls?: string}}
 */
export function classifyInput(input, symbol, elements) {
  // --- Step 1: Padding, and files outside this repository ---
  if (input.name === '*fill*') return { category: 'padding' };
  const rel = repoPath(input.file);
  if (rel === null) return { category: 'toolchain' };

  // --- Step 2: U8G2 itself; its font tables are the builtin fonts ---
  if (rel.startsWith('extern/u8g2/')) {
    return { category: rel.endsWith('/u8g2_fonts.c.o') ? 'fonts_builtin' : 'u8g2' };
  }
  if (rel.startsWith('test/footprint/src/')) return { category: 'application' };

  // A scenario's widget classes are copied beside its generated code (A-1 WO3:
  // they include each other by relative paths), so a widget is one under
  // either tree's widgets/; everything else under footprint/generated/ is
  // generated code.
  const isWidget = (rel.startsWith('test/scenarios/') || rel.startsWith('test/footprint/generated/')) && rel.includes('/widgets/');
  const isGenerated = rel.startsWith('test/footprint/generated/') && !isWidget;
  const isRuntime = rel.startsWith('src/');
  if (!isGenerated && !isWidget && !isRuntime) return { category: 'toolchain' };

  // --- Step 3: A class member or vtable belongs to its class ---
  const cls = symbol === null ? null : classOf(symbol);
  if (cls !== null) {
    if (cls.startsWith('wd_')) return { category: 'custom_class', cls: cls.replace(/_view$/, '') };
    if (elements.has(cls)) return { category: 'element_class', cls };
    if (cls.startsWith('u8g2gl_')) return { category: 'runtime_core' };
  }

  // --- Step 4: By file ---
  const base = rel.slice(rel.lastIndexOf('/') + 1).replace(/\.(cpp|c)\.o$/, '');
  const name = symbol ?? '';
  if (isWidget) return { category: isData(input) ? 'custom_state' : 'custom_class', cls: base };
  if (isRuntime) {
    if (isData(input)) return { category: 'runtime_state' };
    if (base === 'u8g2gl_draw') return { category: 'draw_functions' };
    // A section naming no symbol can only go by its file. A named free
    // function is runtime core wherever it lives: u8g2gl_partial_refresh()
    // is in u8g2gl_clock.cpp but a progress bar and a scrolling label call
    // it too, so a project with no clock can link it.
    if (symbol === null && elements.has(base)) return { category: 'element_class', cls: base };
    return { category: 'runtime_core' };
  }

  // Generated code. A header's inline runtime helper is runtime core.
  if (/^u8g2gl_/.test(name)) return { category: 'runtime_core' };
  if (base === 'ui_images') return { category: 'image_data' };
  if (base === 'ui_fonts' && !name.startsWith('ui_font_')) return { category: 'fonts_compiled' };
  // Constants in flash, but a line of their own: a design's styles are its cost.
  if (name.startsWith('ui_style_') || name === 'ui_looks') return { category: 'styles' };
  if (isData(input)) {
    if (name === 'ui_binding_pool') return { category: 'binding_pool' };
    if (name.startsWith('ui_obj_')) return { category: 'element_objects' };
    if (name.startsWith('ui_subject_')) return { category: 'subject', subject: name };
    if (name.startsWith('ui_rows_')) return { category: 'collection_storage' };
    if (name.startsWith('ui_screen_')) return { category: 'screens' };
    return { category: 'generated_data' };
  }
  return { category: 'generated_code' };
}

/** The repository-relative path of an object built from this tree, else null. */
function repoPath(file) {
  const m = /\.pio\/build\/[^/]+\/src\/(.+)$/.exec(file);
  return m ? m[1] : null;
}

/**
 * A readable name for a section that carries no symbol: its section name and
 * the file it came from, as a repository path or an archive member
 * (`libc.a(libc_a-nano-svfprintf.o)`), never an absolute path.
 */
function unnamedSection(input) {
  if (input.name === '*fill*') return '*fill* (padding)';
  return `${input.name} in ${repoPath(input.file) ?? input.file.slice(input.file.lastIndexOf('/') + 1)}`;
}

/** Whether an input section holds writable data (RAM), not code or constants. */
function isData(input) {
  return /^\.(data|bss|sdata|sbss|tdata|tbss|dram1)\b/.test(input.name) || input.name === 'COMMON';
}

/** The class a demangled symbol belongs to (`u8g2gl_label::tick(...)`, `vtable for X`), or null. */
function classOf(symbol) {
  const s = symbol.replace(/^(vtable for |non-virtual thunk to |construction vtable for )/, '');
  const m = /^([A-Za-z_][A-Za-z0-9_]*)(<[^:]*>)?::/.exec(s);
  if (m) return m[1];
  if (symbol.startsWith('vtable for ')) return s.replace(/<.*$/, '');
  return null;
}

/**
 * @brief The flash line a classified section's bytes go on.
 * @param {string} category  From classifyInput().
 * @param {string} [cls]     The class, for a class category.
 * @param {boolean} inData   Whether the section is an initialised-data output section.
 */
export function flashLine(category, cls, inData) {
  if (inData && RAM_CATEGORIES.has(category)) return 'RAM initial values (.data)';
  switch (category) {
    case 'runtime_core': return 'runtime core';
    case 'element_class': return `element class: ${cls}`;
    case 'draw_functions': return 'element draw functions (u8g2gl_draw.cpp)';
    case 'custom_class': return `custom element class: ${cls}`;
    case 'fonts_builtin': return 'fonts (builtin)';
    case 'fonts_compiled': return 'fonts (compiled bdf)';
    case 'image_data': return 'image data';
    case 'u8g2': return 'unattributed: U8G2 library code';
    case 'application': return 'unattributed: application (main.cpp)';
    case 'padding': return 'unattributed: alignment and padding';
    case 'toolchain': return 'unattributed: toolchain and framework';
    case 'styles': return 'styles';
    default: return 'generated code';   // generated code, and generated constants
  }
}

/** @brief The RAM line a classified section's bytes go on (subjects are split first). */
export function ramLine(category) {
  switch (category) {
    case 'element_objects': return 'element objects';
    case 'binding_pool': return 'binding pool';
    case 'styles': return 'styles';
    case 'collection_storage': return 'collection storage';
    case 'screens': return 'other: screen descriptors';
    case 'custom_state': case 'custom_class': return 'other: custom element state';
    case 'generated_data': case 'generated_code': case 'image_data': case 'fonts_compiled': return 'other: generated data';
    case 'u8g2': case 'fonts_builtin': return 'unattributed: U8G2 library code';
    case 'application': return 'unattributed: application (main.cpp)';
    case 'padding': return 'unattributed: alignment and padding';
    case 'toolchain': return 'unattributed: toolchain and framework';
    default: return 'other: runtime state';   // runtime and element-class statics
  }
}

/**
 * @brief Read each subject's template arguments from a generated ui.hpp.
 *
 * `extern u8g2gl_subject_string_n<64, 1> ui_subject_message;` gives
 * `{ kind: 'string', maxLen: 64, observers: 1 }`. A capacity spelled as a
 * macro is resolved from @p macros (the generated config's #defines).
 */
export function subjectLayouts(header, macros) {
  const layouts = {};
  const re = /extern\s+u8g2gl_subject_(\w+?)_n<([^>]*)>\s+(ui_subject_\w+);/g;
  for (const m of header.matchAll(re)) {
    const args = m[2].split(',').map((a) => a.trim()).map((a) => (/^\d+$/.test(a) ? Number(a) : macros[a]));
    if (args.some((a) => typeof a !== 'number')) throw new Error(`unresolved subject argument in ${m[0]}`);
    layouts[m[3]] = m[1] === 'string'
      ? { kind: 'string', maxLen: args[0], observers: args[1] }
      : { kind: m[1], maxLen: null, observers: args[0] };
  }
  return layouts;
}

/**
 * @brief Split one subject object's measured bytes into §18's RAM lines.
 *
 * The template owns two arrays (u8g2gl_subject.h): `slots_[N]` of
 * u8g2gl_observer, two pointers each, and for a string `buffer_[MaxLen + 1]`.
 * The rest is the base class's state. The project builds without debug
 * information, so the slot size is the struct's two pointers on these ELF32
 * targets; attributeBuild() checks the state comes out the same for every
 * subject of a kind, which a wrong slot size would break.
 */
export function splitSubject(bytes, layout, pointerSize) {
  const slots = layout.observers * 2 * pointerSize;
  const storage = layout.kind === 'string' ? layout.maxLen + 1 : 0;
  return { slots, storage, state: bytes - slots - storage };
}

/**
 * @brief Attribute one build: every byte of its Flash and RAM sections to a line.
 *
 * @param {{outputs: Record<string, number>, inputs: Array}} parsed  From parseMap().
 * @param {(name: string) => string} demangle  Section name -> demangled symbol, or the raw name.
 * @param {{flash: string[], ram: string[], data: string[]}} sections  The board's accounting.
 * @param {Set<string>} elements  Framework element class names.
 * @param {Record<string, object>} layouts  From subjectLayouts(); {} for a baseline.
 * @return {{flash: Record<string, number>, ram: Record<string, number>, totals: {flash: number, ram: number},
 *           symbols: Map<string, {line: string, flash: number}>, subjectState: Record<string, number[]>,
 *           mergeInputs: Record<string, number>}}  mergeInputs: merged sections' listed
 *           (pre-merge) bytes by the flash line their owner would have, for context only.
 */
export function attributeBuild(parsed, demangle, sections, elements, layouts) {
  const flash = {};
  const ram = {};
  const symbols = new Map();
  const subjectState = {};
  const add = (table, line, bytes) => { table[line] = (table[line] ?? 0) + bytes; };
  const flashSet = new Set(sections.flash);
  const ramSet = new Set(sections.ram);
  const dataSet = new Set(sections.data);

  // --- Step 1: Every input section, on a flash line and/or a RAM line ---
  // A merged section is only noted, by owner and listed size: what it costs
  // is measured in step 2.
  const covered = {};
  const merged = new Set();
  const mergeInputs = {};
  for (const input of parsed.inputs) {
    if (input.size === 0) continue;
    const raw = sectionSymbol(input.name);
    const symbol = raw === null ? null : demangle(raw);
    const { category, cls } = classifyInput(input, symbol, elements);
    if (isMergeable(input.name)) {
      merged.add(input.out);
      if (flashSet.has(input.out)) add(mergeInputs, flashLine(category, cls, false), input.size);
      continue;
    }
    covered[input.out] = (covered[input.out] ?? 0) + input.size;
    if (flashSet.has(input.out)) {
      const line = flashLine(category, cls, dataSet.has(input.out));
      add(flash, line, input.size);
      const key = `${line}\u0000${symbol ?? unnamedSection(input)}`;
      const entry = symbols.get(key) ?? { line, flash: 0 };
      entry.flash += input.size;
      symbols.set(key, entry);
    }
    if (ramSet.has(input.out)) {
      if (category === 'subject') {
        const layout = layouts[symbol];
        if (!layout) throw new Error(`no declaration found for subject ${symbol}`);
        const part = splitSubject(input.size, layout, 4);
        add(ram, 'subject observer slots', part.slots);
        add(ram, 'string storage', part.storage);
        add(ram, 'other: subject state', part.state);
        (subjectState[layout.kind] ??= []).push(part.state);
      } else {
        add(ram, ramLine(category), input.size);
      }
    }
  }

  // --- Step 2: What the map lists no input for ---
  // Every other byte of an output section is listed (code, data and *fill*),
  // so the rest is the merged pool in a section that has one, and the
  // section's own padding otherwise.
  let totalFlash = 0;
  let totalRam = 0;
  for (const out of new Set([...sections.flash, ...sections.ram])) {
    const size = parsed.outputs[out] ?? 0;
    const gap = size - (covered[out] ?? 0);
    const line = merged.has(out) ? 'unattributed: merged strings and constants' : 'unattributed: alignment and padding';
    if (gap < 0) throw new Error(`${out}: the map lists ${-gap} B more than the section holds`);
    if (flashSet.has(out)) { totalFlash += size; if (gap) add(flash, line, gap); }
    if (ramSet.has(out)) { totalRam += size; if (gap) add(ram, line, gap); }
  }
  return { flash, ram, totals: { flash: totalFlash, ram: totalRam }, symbols, subjectState, mergeInputs };
}

/** @brief JSON with every object's keys sorted, two-space indent, trailing newline. */
export function stableStringify(value) {
  const sort = (v) => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])]));
    return v;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// The command: read every build, write footprint.json
// ---------------------------------------------------------------------------

/** Subtract @p base's lines from @p scen's, keeping every line either has. */
function difference(scen, base) {
  const out = {};
  for (const line of new Set([...Object.keys(scen), ...Object.keys(base)])) {
    const d = (scen[line] ?? 0) - (base[line] ?? 0);
    if (d !== 0) out[line] = d;
  }
  return out;
}

/** The board's toolchain binary @p tool (e.g. `nm`), or an error naming the package. */
function tool(board, name) {
  const path = join(PIO_HOME, 'packages', board.toolchain, 'bin', `${board.prefix}${name}`);
  if (!existsSync(path)) throw new Error(`${board.toolchain}: ${board.prefix}${name} not found; build test/footprint first`);
  return path;
}

/** Demangle every mangled symbol in one call to the board's c++filt. */
function demangler(board, names) {
  const mangled = [...new Set(names.filter((n) => n.startsWith('_Z')))].sort();
  const map = new Map();
  if (mangled.length) {
    const out = execFileSync(tool(board, 'c++filt'), [], { input: `${mangled.join('\n')}\n`, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n');
    mangled.forEach((m, i) => map.set(m, out[i]));
  }
  return (name) => map.get(name) ?? name;
}

/** The figures PlatformIO prints, from `size -A -d`, as a cross-check on the map. */
function sizeTotals(board, elf) {
  const text = execFileSync(tool(board, 'size'), ['-A', '-d', elf], { encoding: 'utf8' });
  const totals = { flash: 0, ram: 0 };
  for (const line of text.split('\n')) {
    const m = /^(\S+)\s+(\d+)\s/.exec(line);
    if (!m) continue;
    if (board.sections.flash.includes(m[1])) totals.flash += Number(m[2]);
    if (board.sections.ram.includes(m[1])) totals.ram += Number(m[2]);
  }
  return totals;
}

/** Read a package's version, preferring the installed manifest's own record. */
function packageVersion(dir) {
  const piopm = join(dir, '.piopm');
  if (existsSync(piopm)) return JSON.parse(readFileSync(piopm, 'utf8')).version;
  const pkg = join(dir, 'package.json');
  if (existsSync(pkg)) return JSON.parse(readFileSync(pkg, 'utf8')).version;
  const platform = join(dir, 'platform.json');
  return existsSync(platform) ? JSON.parse(readFileSync(platform, 'utf8')).version : null;
}

/** The versions footprint.json records: what was built, and with what. */
function versions() {
  const header = readFileSync(join(REPO_ROOT, 'src', 'core', 'u8g2gl_version.h'), 'utf8');
  const v = {};
  for (const m of header.matchAll(/#define U8G2GL_VERSION_(\w+)\s+(\d+)/g)) v[m[1]] = m[2];
  const cli = JSON.parse(readFileSync(join(REPO_ROOT, 'cli', 'package.json'), 'utf8')).version;
  const u8g2 = execFileSync('git', ['-C', join(REPO_ROOT, 'extern', 'u8g2'), 'describe', '--tags'], { encoding: 'utf8' }).trim();
  return { runtime: `${v.MAJOR}.${v.MINOR}.${v.PATCH}`, cli, u8g2 };
}

/** The framework element classes, from every manifest, the base object aside. */
function elementClasses() {
  const classes = manifestPaths().flatMap((path) =>
    manifestClasses(path.split('/').pop().replace(/\.xml$/, ''), readFileSync(join(REPO_ROOT, 'src', path), 'utf8')));
  return new Set(classes.filter((n) => n !== 'u8g2gl_obj'));
}

/** Subject layouts and capacity macros for one scenario's generated code. */
function scenarioLayouts(scenario) {
  // <scenario>/generated/, beside its widgets/, as footprint-generate.mjs lays it out.
  const dir = join(FOOTPRINT_DIR, 'generated', scenario, 'generated');
  const macros = {};
  for (const file of [join(REPO_ROOT, 'src', 'core', 'u8g2gl_config.h'), join(dir, 'u8g2gl_generated_config.h')]) {
    for (const m of readFileSync(file, 'utf8').matchAll(/#define\s+(U8G2GL_\w+)\s+(\d+)/g)) macros[m[1]] = Number(m[2]);
  }
  // The generated config is included first and wins (§13.7): read it last so it overrides.
  return subjectLayouts(readFileSync(join(dir, 'ui.hpp'), 'utf8'), macros);
}

/** Attribute one env, checking the map's totals against the size tool's. */
function measureEnv(board, env, elements, layouts) {
  const dir = join(FOOTPRINT_DIR, '.pio', 'build', env);
  const mapFile = join(dir, 'firmware.map');
  if (!existsSync(mapFile)) throw new Error(`${env}: no linker map; build test/footprint first`);
  const parsed = parseMap(readFileSync(mapFile, 'utf8'), new Set([...board.sections.flash, ...board.sections.ram]));
  const demangle = demangler(board, parsed.inputs.map((i) => sectionSymbol(i.name)).filter(Boolean));
  const result = attributeBuild(parsed, demangle, board.sections, elements, layouts);
  const measured = sizeTotals(board, join(dir, 'firmware.elf'));
  if (measured.flash !== result.totals.flash || measured.ram !== result.totals.ram) {
    throw new Error(`${env}: map totals ${JSON.stringify(result.totals)} differ from size -A ${JSON.stringify(measured)}`);
  }
  for (const [kind, states] of Object.entries(result.subjectState)) {
    if (new Set(states).size !== 1) throw new Error(`${env}: ${kind} subjects' state differs (${states}); the slot size is wrong`);
  }
  return result;
}

/** Every board, every scenario: the document footprint.json holds, plus the top symbols. */
function attributeAll() {
  const elements = elementClasses();
  const doc = { generator: 'scripts/footprint-attribute.mjs', versions: versions(), boards: {} };
  const top = {};
  for (const [name, board] of Object.entries(BOARDS)) {
    const gcc = execFileSync(tool(board, 'gcc'), ['--version'], { encoding: 'utf8' }).split('\n')[0];
    const entry = {
      toolchain: {
        compiler: gcc,
        framework: packageVersion(join(PIO_HOME, 'packages', board.framework)),
        platform: packageVersion(join(PIO_HOME, 'platforms', board.platform)),
      },
      baselines: {},
      scenarios: {},
    };
    const base = {};
    for (const b of BASELINES) {
      base[b] = measureEnv(board, `${name}_${b}`, elements, {});
      entry.baselines[b] = base[b].totals;
    }
    for (const [scenario, baseline] of Object.entries(SCENARIOS)) {
      const r = measureEnv(board, `${name}_${scenario}`, elements, scenarioLayouts(scenario));
      const b = base[baseline];
      const delta = { flash: r.totals.flash - b.totals.flash, ram: r.totals.ram - b.totals.ram };
      const flash = difference(r.flash, b.flash);
      const ram = difference(r.ram, b.ram);
      // --- The lines must sum to the measured delta; anything else is a bug here ---
      const sum = (t) => Object.values(t).reduce((a, x) => a + x, 0);
      if (sum(flash) !== delta.flash || sum(ram) !== delta.ram) throw new Error(`${name}_${scenario}: lines do not sum to the delta`);
      // The merged pool's owners, by listed size before merging: context for
      // its line, not a share of it, so it is kept apart from the lines.
      const mergedBeforeMerging = difference(r.mergeInputs, b.mergeInputs);
      entry.scenarios[scenario] = { baseline, measured: r.totals, delta, flash, ram, merged_inputs_listed_before_merging: mergedBeforeMerging };
      if (scenario === 'smoke') top[name] = topSymbols(r.symbols, b.symbols);
    }
    doc.boards[name] = entry;
  }
  return { doc, top };
}

/** The symbols that add the most flash over the baseline, largest first. */
function topSymbols(scen, base, count = 15) {
  const rows = [];
  for (const [key, entry] of scen) {
    const d = entry.flash - (base.get(key)?.flash ?? 0);
    if (d > 0) rows.push({ symbol: key.split('\u0000')[1], line: entry.line, bytes: d });
  }
  rows.sort((a, b) => b.bytes - a.bytes || a.symbol.localeCompare(b.symbol));
  return rows.slice(0, count);
}

/** Whether a line's cost is paid once per firmware (or per class used), or grows with use. */
function costKind(line) {
  if (/^(generated code|RAM initial values|fonts \(compiled|image data)/.test(line)) return 'per use';
  return 'fixed';
}

/** RESULTS.md's tables: attribution per board, and the top symbols. */
function markdown({ doc, top }) {
  const out = [];
  for (const [name, board] of Object.entries(doc.boards)) {
    const scen = Object.keys(SCENARIOS);
    for (const kind of ['flash', 'ram']) {
      const order = kind === 'flash' ? FLASH_LINES : RAM_LINES;
      const seen = new Set(scen.flatMap((s) => Object.keys(board.scenarios[s][kind])));
      const lines = [...seen].sort((a, b) => rank(order, a) - rank(order, b) || a.localeCompare(b));
      out.push(`#### \`${name}\` — ${kind === 'flash' ? 'Flash' : 'RAM'}\n`);
      out.push(`| line | ${scen.join(' | ')} |`, `|---|${scen.map(() => '---:').join('|')}|`);
      for (const line of lines) out.push(`| ${line} | ${scen.map((s) => board.scenarios[s][kind][line] ?? 0).join(' | ')} |`);
      out.push(`| **Δ (measured)** | ${scen.map((s) => `**${board.scenarios[s].delta[kind]}**`).join(' | ')} |`, '');
    }
  }
  for (const [name, rows] of Object.entries(top)) {
    out.push(`#### \`${name}\` — top 15 symbols U8G2GL adds (smoke)\n`, '| # | symbol | bytes | line | cost |', '|---:|---|---:|---|---|');
    rows.forEach((r, i) => out.push(`| ${i + 1} | \`${r.symbol.replace(/\|/g, '\\|')}\` | ${r.bytes} | ${r.line} | ${costKind(r.line)} |`));
    out.push('');
  }
  return out.join('\n');
}

/** A line's position in report order; class lines sort after runtime core. */
function rank(order, line) {
  const i = order.indexOf(line);
  if (i >= 0) return i >= 1 ? i + 1 : i;
  return 1;   // element and custom class lines, between runtime core and the rest
}

// --- Entry point: only when run, not when imported by the tests ---
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const result = attributeAll();
    const text = stableStringify(result.doc);
    if (process.argv.includes('--check')) {
      const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : '';
      if (current !== text) {
        console.error('footprint-attribute: test/footprint/footprint.json is out of date; run node scripts/footprint-attribute.mjs');
        process.exit(1);
      }
      console.log('footprint.json is current.');
    } else {
      writeFileSync(OUTPUT, text);
      console.log('wrote test/footprint/footprint.json');
    }
    if (process.argv.includes('--markdown')) console.log(markdown(result));
  } catch (error) {
    console.error(`footprint-attribute: ${error.message}`);
    process.exit(1);
  }
}
