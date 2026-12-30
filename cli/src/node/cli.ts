#!/usr/bin/env node
/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/cli.ts
 * Purpose: Command-line interface entry point for U8G2GL. Dispatches subcommands
 *          for starting a project, XML validation, code generation, display queries, display
 *          catalogue enumeration, one display's record and board-side
 *          constructor snippet, the design server, and the Emscripten
 *          toolchain the design server builds with.
 * Description: Command parser and subcommand router supporting global flags
 *              (--json, --no-color, --version, --help) and subcommands (init,
 *              validate, generate, render, elements, fonts, find, catalogue, display, design,
 *              toolchain, agent-guide, skill). `elements` and `fonts`, which answer what can be written, are
 *              in `elements-command.ts` and `fonts-command.ts`. `init` lives in `init-command.ts`, and resolves `--display`
 *              through `display-setup.ts`, as `display` does.
 *              `display <setup> --snippet` prints `constructorSnippet()`'s
 *              text byte for byte, the same the designer shows ([D-22]). `design` lives in
 *              `design/design-command.ts` and `toolchain` in
 *              `toolchain/toolchain-command.ts`; this file only parses and
 *              dispatches them, and `render`, which draws a project's screens to
 *              PNG files, in `render/render-command.ts`. `validate` and `generate` share one load
 *              path (load-project.ts) and one validation (checkProject), differing
 *              only in the not-yet-supported severity: `validate` warns, `generate`
 *              refuses (PR-04 decision 1). `validate --fix-names` writes generated
 *              element names back; `generate` never invents identity (ui_spec §16.1).
 *              What `generate` builds comes from `build-generated.ts`, which
 *              the designer's Generate calls too, so the two write one C++.
 *              `generate --target-kind editor` ([UD-4]) writes the editor target —
 *              the registry unit and the scene description — from the same
 *              validated build the firmware units come from, into
 *              `<output dir>_editor` by default.
 *              Output is compiler-style diagnostics (§15.1) or JSON (§15.3, [D-16]).
 *
 * Exports:
 * - runCli(args): Main entry point for command-line execution
 */

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { CATALOGUE } from '../data/catalogue.js';
import { checkProject, hasProjectModel, type GenerateResult } from '../core/generator/index.js';
import type { CompileProjectAssetsResult } from '../core/assets/index.js';
import { emitEditorFiles, TARGET_KINDS, type TargetKind } from '../core/generator/emit/index.js';
import { buildGenerateReport, type GenerateReport } from '../core/generator/report/index.js';
import { findTargetDisplay } from '../core/resolver/index.js';
import { formatBudgetReport } from './format-budget.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../core/schema/diagnostic.js';
import { COMMAND_CODES } from '../core/schema/problem-codes.js';
import { compareDiagnostics, type CheckedTarget } from '../core/validator/index.js';
import {
  identifyDisplay,
  sourceDisplay,
  compareDisplays,
  enumerateDisplays,
  type SourceConstraints,
  type FitsTarget,
} from '../core/catalogue/query.js';
import { constructorSnippet, DEFAULT_FIRST_SCREEN } from '../core/catalogue/snippet.js';
import { ROTATION_VALUES } from '../core/schema/project-vocabulary.js';
import { EDITOR_OUTPUT_SUFFIX, editorOutputDirOf, outputDirOf } from '../core/schema/project-layout.js';
import type { BusFamily } from '../core/schema/display-record.js';
import { formatDiagnostics } from './format-diagnostic.js';
import { commandProblem, jsonDiagnostics, jsonFailure } from './json-diagnostics.js';
import {
  formatIdentifyResult,
  formatSourceResult,
  formatCompareResult,
  formatCatalogueSummary,
  formatDisplayRecord,
} from './format-display.js';
import { DESIGN_PORT, parseDesignArgs, runDesignCommand } from './design/design-command.js';
import { nodeToolchainHost } from './toolchain/toolchain-host.js';
import { EMSCRIPTEN_VERSION, INSTALLED_SIZE, toolchainCacheRoot } from './toolchain/toolchain-paths.js';
import { parseToolchainArgs, runToolchainCommand, terminalConfirm } from './toolchain/toolchain-command.js';
import { fixMissingNames, type NameFixRecord } from './fix-names.js';
import { staleBuildMessage } from './build-check.js';
import { getGeneratorVersion } from './generator-version.js';
import { loadProject, type LoadedProject } from './load-project.js';
import { buildGenerated, widgetSourceErrors, withWidgetErrors } from './build-generated.js';
import { lookupSetup } from './display-setup.js';
import { parseInitArgs, runInitCommand } from './init-command.js';
import { AGENT_GUIDE_LINE, parseAgentGuideArgs, readAgentGuide, skillNote } from './agent-guide.js';
import { parseSkillArgs, runSkillCommand, terminalChoice } from './skill-command.js';
import { parseElementsArgs, runElementsCommand } from './elements-command.js';
import { parseFontsArgs, runFontsCommand } from './fonts-command.js';
import { DEFAULT_FOLDER, DEFAULT_SCALE, MAX_AT_MS, MAX_SCALE, parseRenderArgs, runRenderCommand } from './render/render-command.js';
import { editedFilesReplaced, planGeneratedWrite, writeGenerated, type FileChange } from './write-generated.js';
import { findProject } from './find-project.js';

/** List of recognized subcommands for U8G2GL CLI. */
const KNOWN_COMMANDS = ['init', 'validate', 'find', 'catalogue', 'display', 'generate', 'render', 'elements', 'fonts', 'design', 'toolchain', 'agent-guide', 'skill'] as const;

// The editor target's default directory is the firmware output directory with
// EDITOR_OUTPUT_SUFFIX after it (PR-04 WO11), from core/schema/project-layout.ts,
// which generated includes are computed from too. A sibling, never a
// subdirectory: the writer deletes stale GENERATED files anywhere beneath the
// directory it writes, so an editor directory inside `generated/` would be
// deleted by the next firmware run, and editor output written into
// `generated/` itself would delete the firmware units.

/**
 * Standard microcontroller internal SRAM budgets in bytes (§5.2, §18).
 */
const KNOWN_TARGET_RAM: Record<string, number> = {
  esp32dev: 520 * 1024,
  esp32: 520 * 1024,
  esp8266: 80 * 1024,
  uno: 2048,
  atmega328p: 2048,
  mega: 8192,
  atmega2560: 8192,
  rp2040: 264 * 1024,
  pico: 264 * 1024,
  stm32f103: 20 * 1024,
  bluepill: 20 * 1024,
};

/**
 * @brief The generator version, or a clear failure.
 *
 * The lookup itself lives in `generator-version.ts`, where it can be tested:
 * this module calls `runCli()` at load, so a test importing it would run the
 * CLI. It throws rather than defaulting, because the version is stamped into
 * committed output (PR-04 WO5b finding 6) — so the throw is turned into one
 * plain message and a non-zero exit here, never a stack trace.
 *
 * @param json Whether the caller is in `--json` mode.
 * @return The version. Exits the process if it cannot be determined.
 */
function generatorVersionOrExit(json: boolean): string {
  try {
    return getGeneratorVersion();
  } catch (err) {
    exitWithBrokenInstall(json, err instanceof Error ? err.message : String(err));
  }
}

// exitWithBrokenInstall
// Reports that the CLI itself cannot be trusted to run, so no project is at
// fault, and exits 1.
//   json    — whether --json was given
//   message — what is wrong, and how to put it right
function exitWithBrokenInstall(json: boolean, message: string): never {
  exitWithProblem(json, commandProblem(COMMAND_CODES.BROKEN_INSTALL, message));
}

// exitWithProblem
// Reports one problem that stopped a command, and exits 1.
//   json    — whether --json was given
//   problem — what is wrong
//   answer  — the command's own fields that a failure still carries
function exitWithProblem(json: boolean, problem: Diagnostic, answer: object = {}): never {
  if (json) {
    console.log(JSON.stringify(jsonFailure([problem], answer), null, 2));
  } else {
    console.error(`Error: ${problem.message}`);
  }
  process.exit(1);
}

/**
 * @brief The CLI's usage help, as `--help` prints it.
 */
function usageText(): string {
  return `Usage: u8g2gl [options] <command> [command-options]

Commands:
  init         Start a new project: write a minimal one that validates
  validate     Validate a U8G2GL XML project or file against the schema
  generate     Validate a project and write its generated C++ files
  render       Draw a project's screens to PNG files
  elements     What a screen can hold, and what each element takes
  fonts        U8G2's built-in fonts, by height and character set
  find         Query the display catalogue for matching displays
  catalogue    Display summary from the display catalogue
  display      One display's record, or the board-side code that constructs it
  design       Serve the project to the designer in your browser
  toolchain    Show, locate or install the Emscripten the designer builds with
  agent-guide  The guide a coding agent follows to design screens
  skill        Install the skill that sends Claude Code or Antigravity to that guide

Global Options:
  --json      Print one JSON object on stdout, and nothing else there. What went
              wrong is always "diagnostics": [{ "code", "severity", "file",
              "line", "column", "message", "suggestions", "help" }], with
              "errors" and "warnings" counts. A field with nothing to say is
              left out.
  --no-color  Disable ANSI colour output
  --version, -v   Show version number
  --help, -h      Show help

Exit status: 0 done; 1 the project or the work failed; 2 the command was used
wrongly (code U8G2GL_USAGE).

Init Options:
  u8g2gl init [dir]                            Write u8g2gl.xml, globals.xml and
                                               screens/screen_main.xml (default: .; the
                                               folder is created if it does not exist)
    --name <name>        The project's name (default: the folder's name, made a
                         valid name: lower case, other characters '_')
    --display <setup>    The target's display, a U8G2 setup as 'display' takes it
                         (default: none yet; choose it in the designer's display
                         picker)
    --arduino            An Arduino IDE sketch: <dir>/<dir>.ino, a complete
                         starter, and the project in <dir>/src/u8g2gl/
    --platformio         A PlatformIO project: platformio.ini (ESP32, pinned
                         pioarduino, U8G2GL in lib_deps), src/main.cpp and the
                         project in src/u8g2gl/. Not with --arduino.
  Never overwrites: a folder with u8g2gl.xml (or src/u8g2gl/u8g2gl.xml), or
  with any file init writes, is refused and nothing is written. Next step:
  u8g2gl design <dir>.
  --json: { "files": [{ "path", "action" }], "diagnostics": [...], "errors": N,
            "warnings": N, "project": { "dir", "name", "display", "layout" }, "next" }
          no "display" without --display; refused: "files" is [] and exit 1

Validate Options:
  validate, generate, render and design take a project folder (default: the
  current one). When it has no u8g2gl.xml but has src/u8g2gl/u8g2gl.xml (an init
  --arduino or --platformio sketch), they use that folder, saying so in one
  line on stderr.

  u8g2gl validate [path]                       Validate a project directory or single XML file
    --fix-names   Generate names for unnamed elements, write them into the
                  source files, then re-validate. Without it, an unnamed
                  element is an error: the build never invents identity.
  Constructs 'generate' does not build yet are reported as warnings.
  An unknown option or a second path is a usage error (exit 2).
  --json: { "diagnostics": [...], "errors": N, "warnings": N }
          (+ "target": { "name", "setup", "display" } when the project declares one,
           + "fixedNames": [{ "file", "names" }] with --fix-names)

Generate Options:
  u8g2gl generate [path]                       Generate from a project directory (default: .)
    --target <name>  Target to generate for (default: the first <target>)
    --out <dir>      Output directory (default: the project's <output dir>,
                     else generated/ in the project)
    --check          Write nothing; exit 1 if any file would change (CI check)
    --target-kind <firmware|editor>
                     What to generate (default: firmware). 'editor' writes the
                     designer's class registry (ui_editor_registry.cpp) and scene
                     description (ui_scene.json) instead of the firmware units,
                     by default into <output dir>${EDITOR_OUTPUT_SUFFIX}
  Runs the same validation as 'validate', but constructs not built yet are
  errors, and any error means nothing is written. Only files inside the output
  directory are written, and only files carrying the GENERATED header are
  deleted. An unnamed element is an error: use 'validate --fix-names'.
  A generated file you had edited is replaced all the same, with a warning that
  names it, U8G2GL_EDITED_FILE_REPLACED; --check gives it before that happens.
  Every run prints the memory budget, the generated capacities and what each
  element was realised as. A cost the generator cannot know is reported as
  'unmeasured' with the reason, never as an estimate.
  The budget also lists the optional features: code that is in your firmware
  only if something uses it, and what in the design does. C++ can use more.
  --json: { "files": [{ "path", "action" }], "diagnostics": [...], "errors": N,
            "warnings": N, "budget": {...}, "capacity": {...}, "realisation": {...} }
          action is created | updated | unchanged | deleted — what was done,
          or with --check what would be done. "files" is [] when refused, and
          budget/capacity/realisation are then absent. Each cost figure is
          { "kind": "measured", "bytes", "derivation" } or
          { "kind": "unmeasured", "reason" } — branch on "kind".
          "budget"."optionalFeatures"."features" lists every feature as
          { "id", "name", "linked", "causes": [{ "kind", "name", "reason",
          "file", "line", "column" }] }, some with a "note".
          Diagnostic "code" values are a public, stable API: renaming one is a
          breaking change. "help" is the address of the code's entry in the
          manual.

Render Options:
  u8g2gl render [path]                         Draw every screen to a PNG file (default: .)
    --screen <name>  Draw only this screen
    --focus <name>   Draw the screen whose focus ring has this element, with the
                     focus on it (default: nothing has the focus)
    --samples <set>  Draw with the values and rows of samples/<set>.json
                     (default: the values globals.xml declares, and no rows)
    --at <ms>        How long after the screen appears to draw it, in
                     milliseconds (default: 0, at most ${MAX_AT_MS})
    --scale <n>      Image pixels to a display pixel, 1 to ${MAX_SCALE} (default: ${DEFAULT_SCALE})
    --out <path>     A folder, or one .png file when one screen is drawn
                     (default: ${DEFAULT_FOLDER}/ in the current folder)
    --target <name>  Target to draw for (default: the first <target>)
  Draws what the designer's canvas shows, without a browser or a compiler. A
  project 'generate' refuses is refused, with the same problems. An element your
  own C++ draws is an empty box here, and is named. Only PNG files render made
  are replaced. The same project and options always give the same file.
  --json: { "target", "focus"?, "samples"?, "at", "scale",
            "screens": [{ "name", "source", "file", "action", "width", "height",
            "elements": [{ "name", "tag", "rect"?: { "x", "y", "width", "height" },
            "status" }], "notes" }],
            "diagnostics": [...], "errors": N, "warnings": N }
          action is created | updated | unchanged; status is drawn | hidden |
          placeholder; rect is in display pixels. Refused: "screens" is []

Elements Options:
  u8g2gl elements                              Every element, then what else you write: events,
                                               conditions, the focus ring, widgets, samples, subjects...
  u8g2gl elements <name>                       One of them: its attributes with their types and
                                               defaults, its bindings and events, what may go
                                               inside it, and an example
  Run in a project's folder, it includes the project's own widgets. An unknown
  name exits 1 with the nearest.
  --json: { "elements": [{ "name", "origin", "description" }],
            "parts": [{ "name", "file", "description", "tags" }] }; with a name,
          { "element": {...} } or { "parts": [{...}] }

Fonts Options:
  u8g2gl fonts                                 A few good fonts to start with, by size
    --height <px>     Only fonts this tall, or a range such as 8-12. Height is
                      from the top of the tallest character to the bottom of
                      the lowest, not the number in the font's name
    --charset <name>  Only fonts with this character set: full (has accents and
                      the degree sign), reduced (ASCII), uppercase, numbers,
                      extended, or one such as greek or cyrillic
  --json: { "fonts": [{ "name", "height", "charset"?, "fixedWidth"?, "large" }] },
          every match; charset and fixedWidth (true) are there only when the
          font's name says

Design Options:
  u8g2gl design [path]                         Start the design server for a project (default: .)
    --port <n>    Port to listen on; 0 for any free one (default: ${DESIGN_PORT},
                  or any free port if that is taken)
    --no-open     Print the URL without opening a browser
    --editor <command>
                  The editor the designer's "Open in editor" starts, such as
                  'code' or 'subl --wait' (default: U8G2GL_EDITOR, else the
                  app the system associates with the file). code,
                  code-insiders and cursor are opened at the line.
    --toolchain <managed|path>
                  The Emscripten the session builds with: 'managed' (U8G2GL's
                  own install, the default) or 'path' (an em++ ${EMSCRIPTEN_VERSION} on PATH).
                  Default: U8G2GL_TOOLCHAIN, else managed. With no managed
                  install the designer offers to install it, after showing
                  the size, source and destination.
  Listens on 127.0.0.1 only. The printed URL carries a per-session token;
  requests without it are refused. A second 'design' in the same project
  attaches to the running server and prints its URL. Ctrl-C stops it.
  --json: { "url", "port", "pid", "attached" }, on one line, as the server
          keeps running

Toolchain Options:
  u8g2gl toolchain status                      Which Emscripten the designer would use, and why
  u8g2gl toolchain path                        Print the env script (managed) or em++ (PATH) to use
  u8g2gl toolchain install [--yes]             Install the pinned Emscripten into the user cache
                                               (asks first, giving the size; --yes or -y skips
                                               the question). Size: ${INSTALLED_SIZE}
    --toolchain <managed|path>
                  For status and path: which Emscripten to look for. Default:
                  U8G2GL_TOOLCHAIN, else managed.
  The managed install, U8G2GL's own, is the default. An em++ on PATH is used
  only when --toolchain path or U8G2GL_TOOLCHAIN=path asks for it, and only at
  exactly the pinned version; neither falls back to the other. status and path
  exit 1 when the one asked for is missing. An emsdk you installed yourself is
  never modified.
  --json: status { "required", "request", "selected"?, "reason"?, "path"?, "managed", "notes" };
          path { "source", "version", "emxx", "envScript"? };
          install { "outcome": "already" | "installed" | "declined" | "failed",
          "toolchain"? }. Exit 1 adds "diagnostics", code U8G2GL_NO_TOOLCHAIN

Display Options:
  u8g2gl display <setup>                       The record: controller, native size, bus and
                                               wiring, the pins its constructor takes
                                               (optional ones marked), framebuffer
    --snippet          Print only the board-side code: includes, a FILL_IN_PIN
                       placeholder per pin, the constructor with
                       U8G2GL_TARGET_ROTATION, a tick callback, and a complete
                       setup() (ui_init(), the first screen active) and loop()
                       (ui_handler()). The same text the designer's target
                       section shows, and the code init --arduino writes.
    --rotation <r>     The rotation its comment names (default R0; any
                       spelling the schema accepts)
    --target <name>    The target its mismatch comment names (default main)
    --screen <name>    The screen setup() makes active (default main)
  Pins and bus are configured by your firmware's board; U8G2GL describes the
  panel. An unknown setup exits 1 with the nearest catalogued names.
  --json: { "display": {...}, "snippet": "..." }

Catalogue Options:
  u8g2gl catalogue                             Every catalogued display, summarised per controller:
                                               its buses, setup count and geometries. Any argument
                                               is a usage error (exit 2).
  --json: { "displays": [...] }, every display record, as 'find' and 'display'
          give them

Find Options:
  u8g2gl find <query>                          Free-text search (identify mode)
  u8g2gl find --compare <setup1> <setup2>...  Compare differing fields across displays
  u8g2gl find [constraints...]                 Constraint-driven search (source mode):
    --min-width <pixels>       Minimum width in pixels
    --max-width <pixels>       Maximum width in pixels
    --height <pixels>          Exact height in pixels
    --bus <i2c|spi|parallel>   Normalized bus family
    --max-framebuffer <bytes>  Maximum static framebuffer size in bytes
    --controller-family <name> Controller prefix (e.g. SSD13)
    --fits <board|bytes>       Evaluate SRAM headroom (e.g. esp32dev, 520kb)
  A controller, a WxH size or a bus family named in a query narrows the result;
  other words only rank it. A query and constraints together, --compare with a
  constraint, an unknown option or an unreadable value is a usage error (exit 2).
  An unknown --compare setup exits 1 with the nearest catalogued names.
  --json: identify and source: { "displays": [...] }; compare:
          { "setups", "displays", "differences" }, or for an unknown setup
          { "setups", "notFound" } and the diagnostics

Agent-guide Options:
  u8g2gl agent-guide                           Print the guide, as Markdown
    --skill <number>  The revision of the skill that sent the agent here, which the
                      skill gives. When it is not this version's, the guide
                      starts with a note saying what to update.
  --json: { "guide", "note"? }

Skill Options:
  u8g2gl skill install                         Put the skill where a coding agent looks for it:
                                               a small file that sends it to agent-guide. With
                                               no agent named it asks, or without a terminal
                                               lists the choices and exits 2
    --for <claude|antigravity>
                  Which agent. Give it twice for both.
    --global      For every project. Default: this folder
    --dir <folder>
                  The skills folder of any other agent, in place of --for and
                  --global: writes <folder>/u8g2gl/SKILL.md
    --force       Replace a skill that has been edited
  A copy nobody has edited is updated; any other file there is refused, and
  nothing is written.
  Claude Code:  .claude/skills/, or with --global ~/.claude/skills/
  Antigravity:  .agents/skills/, or with --global ~/.gemini/config/skills/
  --json: { "files": [{ "agent"?, "path", "action" }], "notes" }
          action is created | updated | unchanged. Refused: "files" is []

${AGENT_GUIDE_LINE}`;
}

/**
 * @brief Parses a RAM capacity string into bytes.
 *
 * Accepts board names (e.g. "esp32dev"), byte counts ("532480"), or suffixed strings ("520kb").
 *
 * @param fitsArg Raw string argument for --fits.
 * @return Number of RAM bytes, or undefined if unparseable.
 */
function parseFitsRam(fitsArg: string): number | undefined {
  const normalized = fitsArg.toLowerCase().trim();
  const known = KNOWN_TARGET_RAM[normalized];
  if (known !== undefined) {
    return known;
  }

  // The whole value must read as a size: parseFloat would take '12abc' as 12.
  const match = /^(\d+(?:\.\d+)?)(kb|k|mb|m)?$/.exec(normalized);
  if (!match) {
    return undefined;
  }
  const unit = match[2] === undefined ? 1 : match[2].startsWith('k') ? 1024 : 1024 * 1024;
  const bytes = Math.round(Number(match[1]) * unit);
  return bytes > 0 ? bytes : undefined;
}

/**
 * @brief Handles the `catalogue` subcommand (enumerate mode).
 *
 * It takes nothing beyond the global options, and says so rather than
 * ignoring a word it was given: `catalogue SSD1306` is a search meant for
 * `find`, and quietly printing all 1,637 displays would hide that.
 *
 * @param args Subcommand arguments, global flags already removed.
 * @param json Whether to output JSON.
 * @param useColor Whether ANSI colouring is enabled.
 */
function handleCatalogueCommand(args: readonly string[], json: boolean, useColor: boolean): void {
  if (args.length > 0) {
    exitWithUsageError(json, `catalogue takes no arguments; got '${args.join(' ')}'. To search, use 'u8g2gl find'.`, 'catalogue');
  }

  const displays = enumerateDisplays(CATALOGUE);

  if (json) {
    console.log(JSON.stringify({ displays }, null, 2));
    return;
  }

  console.log(formatCatalogueSummary(displays, { color: useColor }));
}

/** What `find` was asked for: one of its three modes. */
type FindArgs =
  | { readonly mode: 'identify'; readonly query: string }
  | { readonly mode: 'source'; readonly constraints: SourceConstraints }
  | { readonly mode: 'compare'; readonly setups: readonly string[] };

// positiveWholeNumber
// A count of pixels or bytes as typed: digits only, above zero. Anything else
// is undefined, so `--height 0` or `--min-width wide` is refused rather than
// becoming a NaN that silently filters everything or nothing.
//   text — the option's value as typed
function positiveWholeNumber(text: string): number | undefined {
  if (!/^\d+$/.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return value > 0 && Number.isSafeInteger(value) ? value : undefined;
}

// parseFindArgs
// Parses `find <query>`, `find [constraints…]` or `find --compare <setup>…`,
// or reports a usage error and exits 2. Strict, as generate and display are
// (CLI 0.45.3): an unknown option, a constraint with no value or one it cannot
// read, a constraint beside a free-text query, and --compare beside a
// constraint are each refused. Before, each was dropped without a word, and a
// dropped `--bus foo` still switched to constraint search and listed every
// display.
//   args — subcommand arguments, global flags already removed
//   json — whether --json was given, so the refusal takes the JSON shape too
function parseFindArgs(args: readonly string[], json: boolean): FindArgs {
  const usage = (message: string): never => exitWithUsageError(json, message, 'find');

  // --- Step 1: Read every argument, refusing what cannot be read ---
  let compare = false;
  const words: string[] = [];
  const constraints: {
    minWidth?: number;
    maxWidth?: number;
    height?: number;
    bus?: BusFamily;
    maxFramebuffer?: number;
    controllerFamily?: string;
    fitsTarget?: FitsTarget;
  } = {};
  let constraintGiven: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '--compare') {
      compare = true;
      continue;
    }
    if (!arg.startsWith('-')) {
      words.push(arg);
      continue;
    }

    // Every other option is a constraint, and takes a value.
    const value = args[i + 1];
    const isConstraint =
      arg === '--min-width' ||
      arg === '--max-width' ||
      arg === '--height' ||
      arg === '--max-framebuffer' ||
      arg === '--bus' ||
      arg === '--controller-family' ||
      arg === '--fits';
    if (!isConstraint) {
      usage(`Unknown option for find: ${arg}`);
    }
    if (value === undefined || value.startsWith('-')) {
      usage(`${arg} requires a value.`);
    }
    const text = value ?? '';
    i++;
    constraintGiven ??= arg;

    if (arg === '--bus') {
      const family = text.toLowerCase();
      if (family !== 'i2c' && family !== 'spi' && family !== 'parallel') {
        usage(`--bus '${text}' is not a bus family; expected i2c, spi or parallel.`);
      }
      constraints.bus = family as BusFamily;
    } else if (arg === '--controller-family') {
      constraints.controllerFamily = text;
    } else if (arg === '--fits') {
      const ram = parseFitsRam(text);
      if (ram === undefined) {
        usage(`--fits '${text}' is neither a known board (${Object.keys(KNOWN_TARGET_RAM).join(', ')}) nor a size such as 532480, 520kb or 1mb.`);
      }
      constraints.fitsTarget = { boardRam: ram ?? 0 };
    } else {
      const amount = positiveWholeNumber(text);
      if (amount === undefined) {
        usage(`${arg} '${text}' is not a whole number above zero.`);
      }
      if (arg === '--min-width') constraints.minWidth = amount;
      else if (arg === '--max-width') constraints.maxWidth = amount;
      else if (arg === '--height') constraints.height = amount;
      else constraints.maxFramebuffer = amount;
    }
  }

  // --- Step 2: Settle the one mode the arguments ask for ---
  if (compare) {
    if (constraintGiven !== undefined) {
      usage(`--compare takes setup names only; ${constraintGiven} belongs to a constraint search.`);
    }
    if (words.length < 2) {
      usage('--compare requires at least two setup names.');
    }
    return { mode: 'compare', setups: words };
  }
  if (constraintGiven !== undefined) {
    if (words.length > 0) {
      usage(`find takes a query or constraints, not both; got the query '${words.join(' ')}' with ${constraintGiven}.`);
    }
    return { mode: 'source', constraints };
  }
  const query = words.join(' ').trim();
  if (query === '') {
    usage('find needs a query or constraints, e.g. u8g2gl find "SSD1306 128x64 i2c".');
  }
  return { mode: 'identify', query };
}

/**
 * @brief Handles the `find` subcommand across identify, source, and compare modes.
 *
 * Compare mode refuses an unknown setup as `display` does, exit 1 with the
 * nearest catalogued names, and compares nothing: a table of the setups that
 * were found would pass for an answer about the ones that were not.
 *
 * @param args Subcommand argument array.
 * @param json Whether to output JSON.
 * @param useColor Whether ANSI colouring is enabled.
 */
function handleFindCommand(args: readonly string[], json: boolean, useColor: boolean): void {
  const parsed = parseFindArgs(args, json);

  // --- Step 1: Compare mode ---
  if (parsed.mode === 'compare') {
    const compareResult = compareDisplays(CATALOGUE, parsed.setups);
    if (compareResult.notFound.length > 0) {
      const diagnostics = compareResult.notFound.flatMap((setup) => {
        const found = lookupSetup(setup);
        return 'diagnostic' in found ? [found.diagnostic] : [];
      });
      if (json) {
        console.log(
          JSON.stringify(
            jsonFailure(diagnostics, { setups: compareResult.setups, notFound: compareResult.notFound }),
            null,
            2,
          ),
        );
      } else {
        for (const diagnostic of diagnostics) {
          console.error(`Error: ${diagnostic.message}`);
        }
      }
      process.exit(1);
    }

    if (json) {
      const { setups, records: displays, differences } = compareResult;
      console.log(JSON.stringify({ setups, displays, differences }, null, 2));
      return;
    }

    console.log(formatCompareResult(compareResult, { color: useColor }));
    return;
  }

  // --- Step 2: Source mode ---
  if (parsed.mode === 'source') {
    const sourceResult = sourceDisplay(CATALOGUE, parsed.constraints);

    if (json) {
      // Machine-readable contract: the matched DisplayRecord entries (§15.3)
      console.log(JSON.stringify({ displays: sourceResult.matches.map((m) => m.record) }, null, 2));
      return;
    }

    console.log(formatSourceResult(sourceResult, { color: useColor }));
    return;
  }

  // --- Step 3: Identify mode ---
  const result = identifyDisplay(CATALOGUE, parsed.query);

  if (json) {
    // Machine-readable contract: the matched DisplayRecord entries (§15.3, [D-16])
    console.log(JSON.stringify({ displays: result.matches }, null, 2));
    return;
  }

  console.log(formatIdentifyResult(result, { color: useColor }));
}

/** What `display` was asked for. */
interface DisplayArgs {
  readonly setup: string;
  readonly snippet: boolean;
  readonly rotation: string | undefined;
  readonly target: string;
  readonly screen: string;
}

// parseDisplayArgs
// Parses `display <setup> [--snippet] [--rotation <r>] [--target <name>] [--screen <name>]`,
// or reports a usage error and exits 2. Strict, as generate is: a mistyped
// flag would otherwise print a snippet for the wrong rotation without a word.
//   args — subcommand arguments, global flags already removed
//   json — whether --json was given
function parseDisplayArgs(args: readonly string[], json: boolean): DisplayArgs {
  const usage = (message: string): never => exitWithUsageError(json, message, 'display');
  let setup: string | undefined;
  let snippet = false;
  let rotation: string | undefined;
  let target = 'main';
  let screen = DEFAULT_FIRST_SCREEN;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    const value = (): string => {
      const next = args[++i];
      if (next === undefined || next.startsWith('--')) usage(`${arg} needs a value.`);
      return next as string;
    };
    if (arg === '--snippet') {
      snippet = true;
    } else if (arg === '--rotation') {
      rotation = value();
      if (!ROTATION_VALUES.includes(rotation)) {
        usage(`Unknown rotation '${rotation}'. Expected one of: ${ROTATION_VALUES.join(', ')}.`);
      }
    } else if (arg === '--target') {
      target = value();
    } else if (arg === '--screen') {
      screen = value();
    } else if (arg.startsWith('-')) {
      usage(`Unknown option '${arg}' for display.`);
    } else if (setup === undefined) {
      setup = arg;
    } else {
      usage(`display takes one setup; got '${setup}' and '${arg}'.`);
    }
  }
  if (setup === undefined) {
    usage('display needs a setup, e.g. u8g2gl display U8G2_SSD1306_128X64_NONAME_F_HW_I2C.');
  }
  return { setup: setup as string, snippet, rotation, target, screen };
}

/**
 * @brief Handles the `display` subcommand: one record, or its constructor snippet.
 *
 * The snippet is `constructorSnippet()`'s text written unchanged, so it is
 * byte for byte what the designer's target section shows ([D-22]).
 *
 * @param args     Subcommand argument array.
 * @param json     Whether to output JSON.
 * @param useColor Whether ANSI colouring is enabled.
 */
function handleDisplayCommand(args: readonly string[], json: boolean, useColor: boolean): void {
  // --- Step 1: Parse, and find the record ---
  const parsed = parseDisplayArgs(args, json);
  const found = lookupSetup(parsed.setup);

  // --- Step 2: An unknown setup is refused with the near misses ---
  if ('diagnostic' in found) {
    exitWithProblem(json, found.diagnostic);
  }

  // --- Step 3: The record, the snippet, or both as JSON ---
  const { record } = found;
  const snippet = constructorSnippet(record, parsed.rotation, parsed.target, parsed.screen);
  if (json) {
    console.log(JSON.stringify({ display: record, snippet }, null, 2));
  } else if (parsed.snippet) {
    // Written as is: console.log would add a newline the designer's text lacks.
    process.stdout.write(snippet);
  } else {
    console.log(formatDisplayRecord(record, { color: useColor }));
  }
}

// exitWithFatal
// Reports a failure that stops a command before any diagnostics exist — a
// missing path, a project the loader cannot read — in the command's own JSON
// shape or as one error line, then exits 1.
//   json      — whether --json was given
//   file      — the path the failure concerns, as the user typed it
//   message   — what went wrong
//   jsonExtra — command-specific fields the JSON contract always carries
function exitWithFatal(
  json: boolean,
  file: string,
  message: string,
  jsonExtra: Record<string, unknown> = {},
): never {
  exitWithProblem(json, { code: DIAGNOSTIC_CODES.MISSING_FILE, severity: 'error', file, line: 1, column: 1, message }, jsonExtra);
}

// loadOrExit
// Loads a project through the shared load path, or reports why it cannot be
// loaded and exits. `validate` and `generate` both come through here, so they
// read the same files the same way.
//   targetArg — path as the user typed it
//   json      — whether --json was given
//   jsonExtra — command-specific JSON fields for a failure report
function loadOrExit(targetArg: string, json: boolean, jsonExtra: Record<string, unknown>): LoadedProject {
  const targetPath = resolve(process.cwd(), targetArg);
  if (!existsSync(targetPath)) {
    exitWithFatal(json, targetArg, `Path does not exist: ${targetArg}`, jsonExtra);
  }
  try {
    return loadProject(targetPath, { label: targetArg });
  } catch (err) {
    exitWithFatal(json, 'u8g2gl.xml', err instanceof Error ? err.message : String(err), jsonExtra);
  }
}

// projectPath
// The project a command reads when given `path`, or none: findProject()'s
// answer, with its one line on stderr when it found a sketch's src/u8g2gl/.
// Stderr, so `--json` output on stdout stays one object.
//   path — the path typed, or undefined
function projectPath(path: string | undefined): string {
  const found = findProject(path, process.cwd());
  if (found.note !== undefined) {
    console.error(found.note);
  }
  return found.path;
}

/** What `validate` was asked for. */
interface ValidateArgs {
  readonly path: string;
  readonly fixNames: boolean;
}

// parseValidateArgs
// Parses `validate [path] [--fix-names]`, or reports a usage error and exits 2.
// Strict since CLI 0.45.3, as generate is: `validate --fixnames` used to pass
// without fixing a name, and a second path was never validated. A flag is
// never taken for a path, so `validate --fix-names` alone validates '.'.
//   args — subcommand arguments, global flags already removed
//   json — whether --json was given, so the refusal takes the JSON shape too
function parseValidateArgs(args: readonly string[], json: boolean): ValidateArgs {
  let path: string | undefined;
  let fixNames = false;
  for (const arg of args) {
    if (arg === '--fix-names') {
      fixNames = true;
    } else if (arg.startsWith('-')) {
      exitWithUsageError(json, `Unknown option for validate: ${arg}`, 'validate');
    } else if (path === undefined) {
      path = arg;
    } else {
      exitWithUsageError(json, `validate takes one path; got '${path}' and '${arg}'.`, 'validate');
    }
  }
  return { path: projectPath(path), fixNames };
}

/**
 * @brief Executes the `validate` subcommand across a project directory or single XML file.
 *
 * Implements §15.1 and §15.3:
 * - `--json` emits `{ "diagnostics": Diagnostic[], "errors": N, "warnings": N }` to stdout,
 *   plus `"fixedNames": [{ "file": string, "names": string[] }]` when `--fix-names` is given.
 * - Default human-readable output renders compiler-style diagnostics with source lines and carets.
 * - Exits 0 on clean (no errors), 1 on errors.
 *
 * Loading uses the default `'error'` missing-name policy: an unnamed element is
 * an error and no identity is invented. `--fix-names` runs a `'generate'` pass
 * first, writes the names into the source files, and then validates the
 * rewritten files through this same path — so the fixed project is genuinely
 * re-validated rather than assumed clean. Constructs `generate` does not build
 * yet are warnings here (`U8G2GL_NOT_YET_SUPPORTED`), and errors under `generate`.
 *
 * @param args Subcommand arguments.
 * @param json Whether to output JSON.
 * @param useColor Whether ANSI colouring is enabled.
 */
function handleValidateCommand(args: readonly string[], json: boolean, useColor: boolean): void {
  const { path: targetArg, fixNames } = parseValidateArgs(args, json);
  const failureExtra = fixNames ? { fixedNames: [] } : {};

  if (!existsSync(resolve(process.cwd(), targetArg))) {
    exitWithFatal(json, targetArg, `Path does not exist: ${targetArg}`);
  }

  // --- Step 1: Optional write-back pass, before anything is loaded ---
  // The fix runs first and writes to disk, so the load below reads the
  // rewritten files and the validation that follows is a genuine re-validation.
  let fixedNames: readonly NameFixRecord[] = [];
  if (fixNames) {
    try {
      fixedNames = fixMissingNames(resolve(process.cwd(), targetArg), targetArg);
    } catch (err) {
      exitWithFatal(json, targetArg, err instanceof Error ? err.message : String(err), failureExtra);
    }
  }

  // --- Step 2: Load and validate through the path `generate` shares ---
  const loaded = loadOrExit(targetArg, json, failureExtra);
  const checked = checkProject(loaded.model, 'warning');
  const { warnings, checkedTarget } = checked;
  const widgetErrors = widgetSourceErrors(loaded);
  const diagnostics = withWidgetErrors(checked.diagnostics, widgetErrors);
  const errors = checked.errors + widgetErrors.length;

  // --- Step 3: Emit JSON or human-readable output ---
  if (json) {
    // Machine-readable contract (§15.3, [D-16]). `fixedNames` is present only
    // when --fix-names was requested, so the existing contract is unchanged for
    // every caller that does not ask for the fix. `target` — the target geometry
    // was checked against (PR-04 WO7b) — is present when the project declares one.
    console.log(
      JSON.stringify(
        {
          diagnostics: jsonDiagnostics(diagnostics),
          errors,
          warnings,
          ...(checkedTarget ? { target: checkedTarget } : {}),
          ...(fixNames ? { fixedNames } : {}),
        },
        null,
        2,
      ),
    );
    process.exit(errors > 0 ? 1 : 0);
  }

  if (fixNames) {
    const total = fixedNames.reduce((sum, record) => sum + record.names.length, 0);
    if (total === 0) {
      console.log('No missing element names: nothing written.');
    } else {
      console.log(`Wrote ${total} generated name(s) into ${fixedNames.length} file(s):`);
      for (const record of fixedNames) {
        console.log(`  ${record.file}: ${record.names.join(', ')}`);
      }
      console.log('');
    }
  }

  const formatted = formatDiagnostics(diagnostics, (f) => loaded.fileContents.get(f), { color: useColor });
  const targetLine = describeCheckedTarget(checkedTarget, hasProjectModel(loaded.model));
  const withTarget = (summary: string): string => (targetLine ? `${targetLine}\n${summary}` : summary);
  if (errors > 0) {
    console.error(formatted);
    console.error(`\n${withTarget(`Validation failed: ${errors} error(s), ${warnings} warning(s).`)}`);
    process.exit(1);
  }
  if (warnings > 0) {
    console.log(formatted);
    console.log(`\n${withTarget(`Validation passed: 0 errors, ${warnings} warning(s).`)}`);
    process.exit(0);
  }
  console.log(withTarget('Validation passed: 0 errors, 0 warnings.'));
  process.exit(0);
}

// describeCheckedTarget
// The line `validate` prints naming the target geometry was checked against
// (PR-04 WO7b): `generate --target` checks another, so the author must be able
// to see which one `validate` meant. Undefined for a lone file, which has no
// target, and for a u8g2gl.xml the parser withheld: its parse error is the
// report, and "no <target> declared" would describe the placeholder instead.
//   target       — from checkProject
//   projectModel — whether a parsed u8g2gl.xml model was loaded (hasProjectModel)
function describeCheckedTarget(target: CheckedTarget | undefined, projectModel: boolean): string | undefined {
  if (target === undefined) {
    return projectModel ? 'No <target> declared: geometry bounds were not checked.' : undefined;
  }
  if (target.setup === '') {
    return `Target '${target.name}' has no display yet: geometry bounds were not checked.`;
  }
  if (target.display === undefined) {
    return `Target '${target.name}' (${target.setup}) has no display in the catalogue: geometry bounds were not checked.`;
  }
  return (
    `Geometry checked against target '${target.name}' (${target.setup}, ` +
    `${target.display.width}x${target.display.height}); 'generate --target' checks the target it builds.`
  );
}

/** Parsed `generate` arguments. */
interface GenerateArgs {
  readonly path: string;
  readonly target?: string;
  readonly out?: string;
  readonly check: boolean;
  readonly targetKind: TargetKind;
}

// isTargetKind
// Whether a --target-kind value names a generation target.
function isTargetKind(value: string): value is TargetKind {
  return (TARGET_KINDS as readonly string[]).includes(value);
}

// exitWithUsageError
// A usage error — an unknown command, a mistyped flag, a missing value, two
// paths — as one object under `--json`, the same for every command, or two
// lines on stderr without it. Exits 2 either way ([D-16]).
//   json    — whether --json was given
//   message — what was wrong with the command line
//   command — the command whose options the second line points at; the list of
//             commands when absent
function exitWithUsageError(json: boolean, message: string, command?: string): never {
  if (json) {
    console.log(JSON.stringify(jsonFailure([commandProblem(COMMAND_CODES.USAGE, message)]), null, 2));
  } else {
    console.error(`Error: ${message}`);
    console.error(`Run 'u8g2gl --help' for ${command === undefined ? 'the commands' : `${command}'s options`}.`);
  }
  process.exit(2);
}

// parseGenerateArgs
// Parses `generate [path] --target <name> --out <dir> --check
// --target-kind <kind>`, or reports a
// usage error and exits 2. Strict, as every command's parser is: a mistyped
// flag on a command that writes files must not be silently ignored.
//   args — subcommand arguments, global flags already removed
//   json — whether --json was given, so the refusal takes the JSON shape too
function parseGenerateArgs(args: readonly string[], json: boolean): GenerateArgs {
  let path: string | undefined;
  let target: string | undefined;
  let out: string | undefined;
  let check = false;
  let targetKind: TargetKind = 'firmware';

  const usageError = (message: string): never => exitWithUsageError(json, message, 'generate');

  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '--check') {
      check = true;
    } else if (arg === '--target-kind') {
      const value = args[i + 1];
      if (value === undefined || value.startsWith('-')) {
        usageError(`${arg} requires a value: ${TARGET_KINDS.join(' or ')}.`);
      }
      i++;
      if (value === undefined || !isTargetKind(value)) {
        usageError(`Unknown target kind '${value ?? ''}'; expected ${TARGET_KINDS.join(' or ')}.`);
      } else {
        targetKind = value;
      }
    } else if (arg === '--target' || arg === '--out') {
      const value = args[i + 1];
      if (value === undefined || value.startsWith('-')) {
        usageError(`${arg} requires a value.`);
      }
      i++;
      if (arg === '--target') {
        target = value;
      } else {
        out = value;
      }
    } else if (arg.startsWith('-')) {
      usageError(`Unknown option for generate: ${arg}`);
    } else if (path === undefined) {
      path = arg;
    } else {
      usageError(`generate takes one path; got '${path}' and '${arg}'.`);
    }
  }

  return {
    path: projectPath(path),
    ...(target !== undefined ? { target } : {}),
    ...(out !== undefined ? { out } : {}),
    check,
    targetKind,
  };
}

/** Output-relative change list as the user reads it, one line per file. */
function formatChanges(changes: readonly FileChange[], check: boolean): string {
  const verb: Record<FileChange['action'], string> = check
    ? { created: 'would create', updated: 'would update', unchanged: 'unchanged', deleted: 'would delete' }
    : { created: 'created', updated: 'updated', unchanged: 'unchanged', deleted: 'deleted' };
  return changes.map((c) => `  ${verb[c.action]}: ${c.path}`).join('\n');
}

// editedWarnings
// A warning for each generated file somebody had edited that this run replaced
// or deleted, or under --check would.
//   dir     — the output directory, as the files are named to the user
//   changes — what was done, or would be
//   edited  — the edited files among them
//   check   — whether nothing was written
function editedWarnings(dir: string, changes: readonly FileChange[], edited: readonly string[], check: boolean): readonly Diagnostic[] {
  return changes
    .filter(({ path }) => edited.includes(path))
    .map(({ path, action }) => {
      const verb = action === 'deleted' ? 'delete' : 'replace';
      const file = dir === '' ? path : `${dir}/${path}`;
      return {
        code: COMMAND_CODES.EDITED_FILE_REPLACED,
        severity: 'warning',
        file,
        line: 1,
        column: 1,
        message: check
          ? `'${file}' has been edited since it was generated, and 'generate' would ${verb} it. Keep code of your own in your own files.`
          : `'${file}' had been edited since it was generated, and 'generate' has ${verb}d it. Keep code of your own in your own files.`,
      };
    });
}

// editorFilesOf
// The editor target's files for a build that generated: the same project model,
// realisation, resolution and capacities firmware emission used.
//   loaded           — the loaded project
//   result           — its successful firmware generation
//   generatorVersion — the version the firmware files were stamped with
function editorFilesOf(
  loaded: LoadedProject,
  result: GenerateResult,
  generatorVersion: string,
  compiledAssets: CompileProjectAssetsResult,
): GenerateResult['files'] {
  const { realised, resolved, capacities, target } = result;
  if (realised === undefined || resolved === undefined || capacities === undefined || target === undefined) {
    throw new Error('The finished build has lost its element choices, geometry, capacities or target: a fault in u8g2gl, not in your project.');
  }
  return emitEditorFiles({
    project: loaded.model.project,
    globals: loaded.model.globals,
    screens: loaded.model.screens,
    realised,
    resolved,
    manifests: loaded.model.manifests,
    capacities,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
    bdfLicenceFiles: loaded.bdfLicenceFiles,
    generatorVersion,
    target,
  }).files;
}

// reportFor
// §18's report for a build that generated, built from that build's own
// realisation, capacities and target — the same model the files were emitted
// from, so the report cannot describe a different document from the one on disk
// (§13.11 step 7).
//   loaded           — the loaded project
//   result           — its successful generation
//   generatorVersion — the version stamped into those files
function reportFor(
  loaded: LoadedProject,
  result: GenerateResult,
  generatorVersion: string,
  compiledAssets: CompileProjectAssetsResult,
): GenerateReport {
  const { realised, resolved, capacities, target: targetName } = result;
  const target = loaded.model.project.targets.find((t) => t.name === targetName);
  if (realised === undefined || resolved === undefined || capacities === undefined || target === undefined) {
    throw new Error('The finished build has lost its element choices, geometry, capacities or target: a fault in u8g2gl, not in your project.');
  }
  // The record, not its oriented size: §18 reports what the hardware costs, and
  // a rotation changes neither the framebuffer nor the panel's own size
  // (design_spec §5.1). Layout geometry is oriented in the pipeline instead.
  const display = findTargetDisplay(target, loaded.model.catalogue);
  return buildGenerateReport({
    globals: loaded.model.globals,
    manifests: loaded.model.manifests,
    realised,
    resolved,
    capacities,
    target,
    ...(display !== undefined ? { display } : {}),
    generatorVersion,
    images: compiledAssets.images,
    compiledFonts: compiledAssets.fonts,
  });
}

/**
 * @brief Executes the `generate` subcommand.
 *
 * Loads the project through the path `validate` uses and validates it the same
 * way, but with not-yet-supported constructs as errors. Any error refuses the
 * build: nothing is written.
 *
 * **`--json` contract (§15.3, [D-16]), on stdout.** Seven keys, in this order:
 *
 * ```
 * {
 *   "files":       [{ "path", "action" }],   // output-relative; [] when refused
 *   "diagnostics": [Diagnostic],             // file, line, column order (§13.9)
 *   "errors":      N,
 *   "warnings":    N,
 *   "budget":      BudgetReport,             // §18  — present only on a build
 *   "capacity":    CapacityReport,           // §18.1, [D-21]
 *   "realisation": RealisationReport          // §13.5, incl. the [D-18] amendment
 * }
 * ```
 *
 * `action` is `created | updated | unchanged | deleted` — what was done or, under
 * `--check`, what would be done. `budget`, `capacity` and `realisation` describe
 * the build that happened, so they are **absent** when the build was refused,
 * exactly as `files` is then empty: a report for code that was not written would
 * describe nothing.
 *
 * Every cost figure in `budget` is `{ "kind": "measured", "bytes", "derivation" }`
 * or `{ "kind": "unmeasured", "reason" }`. A consumer must branch on `kind`; there
 * is deliberately no numeric field to read when a cost is unknown, because §1.3
 * forbids reporting a figure the tooling cannot substantiate.
 *
 * `budget.optionalFeatures` lists every optional runtime feature, linked or not,
 * with all its causes in document order (`OptionalFeatureReport`). It covers the
 * design only, as its `scope` says, and carries no byte figure: what a feature
 * costs is measured per board, in the page its `reference` names. A feature's
 * `id` is as stable as a diagnostic code.
 *
 * **Diagnostic codes are public and stable.** A consumer branches on
 * `diagnostics[].code` — the `DIAGNOSTIC_CODES` table in
 * `core/schema/diagnostic.ts`, plus the CLI's own `COMMAND_CODES`
 * (`core/schema/problem-codes.ts`), and each is printed with `help`, the
 * address of its entry in the manual.
 * Renaming a code is a breaking change under §15.4 and must be announced with a
 * migration, exactly as a schema change is; the prose `message` beside it may be
 * reworded freely. Codes are added, never repurposed: PR-04 WO11b added
 * `U8G2GL_BOUND_POSITION_HAS_CHILDREN` and `U8G2GL_STRING_TOO_LONG` and
 * deliberately left `U8G2GL_UNRESOLVED_GEOMETRY`'s string alone when its
 * TypeScript key was renamed. A code whose rule is lifted is retired, not
 * removed: `U8G2GL_BOUND_POSITION_HAS_CHILDREN` (§21 Q-16) stays reserved and
 * is no longer emitted.
 *
 * A **usage error** under `--json` is JSON too, never prose on stderr:
 * `{ "diagnostics": [{ "code": "U8G2GL_USAGE", … }], "errors": 1, "warnings": 0 }`
 * with exit 2, as every command's is.
 *
 * A generated file somebody had edited is replaced like any other, and named in
 * a `U8G2GL_EDITED_FILE_REPLACED` warning; it never changes the exit status.
 *
 * Exit status: 0 on success (under `--check`, only if nothing would change);
 * 1 if refused, or under `--check` if any file would change; 2 on a usage error.
 *
 * @param args Subcommand arguments.
 * @param json Whether to output JSON.
 * @param useColor Whether ANSI colouring is enabled.
 */
async function handleGenerateCommand(args: readonly string[], json: boolean, useColor: boolean): Promise<void> {
  const options = parseGenerateArgs(args, json);

  // --- Step 1: Load, compile every <bdf> font and produce every image, validate and lay out — all or nothing ---
  const loaded = loadOrExit(options.path, json, { files: [] });
  const generatorVersion = generatorVersionOrExit(json);
  const build = await buildGenerated(loaded, { generatorVersion, ...(options.target !== undefined ? { target: options.target } : {}) });
  const { result, compiledAssets, errors } = build;
  // The editor target is emitted from this very build — its realisation,
  // resolution and capacities — and only when the firmware emission it shares a
  // model with succeeded, so it can never describe a document `generate` refuses.
  const written: GenerateResult =
    options.targetKind === 'editor' && errors === 0
      ? { ...result, files: editorFilesOf(loaded, result, generatorVersion, compiledAssets) }
      : result;
  const format = (found: readonly Diagnostic[]): string => formatDiagnostics(found, (f) => loaded.fileContents.get(f), { color: useColor });

  if (errors > 0 || loaded.projectRoot === undefined) {
    if (json) {
      console.log(JSON.stringify({ files: [], diagnostics: jsonDiagnostics(build.diagnostics), errors, warnings: build.warnings }, null, 2));
    } else {
      console.error(format(build.diagnostics));
      console.error(`\nGeneration refused: ${errors} error(s), ${build.warnings} warning(s). Nothing was written.`);
    }
    process.exit(1);
  }

  // --- Step 2: Decide the output directory ---
  // --out is relative to where the command runs; <output dir> is relative to
  // the project, because the project file is what declares it.
  // A project class is included by its path relative to <output dir> (A-1
  // WO3), so code written elsewhere with --out reaches it only if it sits at
  // the same depth beside widgets/.
  const firmwareDir = outputDirOf(loaded.model.project);
  const outDir = options.out !== undefined
    ? resolve(process.cwd(), options.out)
    : resolve(loaded.projectRoot, options.targetKind === 'editor' ? editorOutputDirOf(firmwareDir) : firmwareDir);
  const outLabel = relative(process.cwd(), outDir).split(sep).join('/') || '.';

  // --- Step 3: Check or write ---
  // The edited files are looked for first: once written, they are gone.
  let changes: readonly FileChange[];
  let edited: readonly string[];
  try {
    edited = editedFilesReplaced(outDir, written.files).map(({ path }) => path);
    changes = options.check ? planGeneratedWrite(outDir, written.files) : writeGenerated(outDir, written);
  } catch (err) {
    exitWithProblem(json, commandProblem(COMMAND_CODES.COMMAND_FAILED, err instanceof Error ? err.message : String(err)), { files: [] });
  }
  const drift = changes.filter((c) => c.action !== 'unchanged');
  const inProject = relative(loaded.projectRoot, outDir).split(sep).join('/');
  const lost = editedWarnings(inProject.startsWith('..') || isAbsolute(inProject) ? outLabel : inProject, changes, edited, options.check);
  const diagnostics = [...build.diagnostics, ...lost].sort(compareDiagnostics);
  const warnings = build.warnings + lost.length;

  // --- Step 4: The §18 report, from the model this build emitted from ---
  // §13.11's last pipeline step, and §1.3's obligation: every `generate` run
  // states what the project costs, including under `--check`, where nothing was
  // written but the figures are still the ones the checked output carries.
  const report = reportFor(loaded, result, generatorVersion, compiledAssets);

  // --- Step 5: Report ---
  if (json) {
    console.log(
      JSON.stringify(
        {
          files: changes,
          diagnostics: jsonDiagnostics(diagnostics),
          errors,
          warnings,
          budget: report.budget,
          capacity: report.capacity,
          realisation: report.realisation,
        },
        null,
        2,
      ),
    );
  } else {
    if (warnings > 0) {
      console.log(`${format(diagnostics)}\n`);
    }
    if (options.check) {
      console.log(
        drift.length === 0
          ? `Generated files in ${outLabel} are up to date (target '${result.target}').`
          : `Generated files in ${outLabel} are out of date (target '${result.target}'):\n${formatChanges(drift, true)}`,
      );
    } else {
      console.log(
        `Generated ${written.files.length} ${options.targetKind} file(s) in ${outLabel} for target '${result.target}':\n` +
          formatChanges(changes, false),
      );
    }
    console.log(`\n${formatBudgetReport(report, { color: useColor })}`);
  }
  process.exit(options.check && drift.length > 0 ? 1 : 0);
}

/**
 * @brief Main execution entry point for the CLI.
 *
 * Parses raw argument vector, handles global flags, and dispatches
 * to known subcommands. Exits the process with an appropriate status code:
 * - 0: Success
 * - 1: The project or the work failed
 * - 2: Usage error (an unknown command, option or value, or a missing argument)
 *
 * @param rawArgs Command-line arguments (excluding node binary and script path).
 */
export async function runCli(rawArgs: readonly string[]): Promise<void> {
  // --- Step 1: Scan for global flags and isolate subcommand ---
  let json = false;
  let noColor = false;
  let showHelp = false;
  let showVersion = false;
  let subcommand: string | undefined;
  const subcommandArgs: string[] = [];

  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    if (!arg) {
      continue;
    }

    if (arg === '--json') {
      json = true;
    } else if (arg === '--no-color') {
      noColor = true;
    } else if (arg === '--help' || arg === '-h') {
      showHelp = true;
    } else if (arg === '--version' || arg === '-v') {
      showVersion = true;
    } else if (!subcommand && !arg.startsWith('-')) {
      subcommand = arg;
    } else {
      subcommandArgs.push(arg);
    }
  }

  // Determine whether terminal colour output should be enabled
  const useColor =
    !noColor &&
    !json &&
    process.stdout?.isTTY === true &&
    process.env.NO_COLOR === undefined;

  // --- Step 2: Handle global informational flags ---
  if (showHelp) {
    console.log(json ? JSON.stringify({ usage: usageText() }, null, 2) : usageText());
    return;
  }

  // An out-of-date build would write old code stamped with the new version.
  // --help and --version still answer; --version says so as well, on stderr.
  const staleBuild = staleBuildMessage();

  if (showVersion) {
    const version = generatorVersionOrExit(json);
    console.log(json ? JSON.stringify({ version }, null, 2) : version);
    if (staleBuild !== undefined) {
      console.error(`Warning: ${staleBuild}`);
    }
    return;
  }

  // --- Step 3: Validate presence of a subcommand ---
  if (!subcommand) {
    if (json) {
      // Usage prose on stdout would corrupt the one stream a --json caller
      // parses, so the refusal takes the JSON shape here too ([D-16]).
      exitWithUsageError(true, 'No command given. Commands: ' + KNOWN_COMMANDS.join(', ') + '.');
    }
    console.log(usageText());
    process.exit(2);
  }

  if (staleBuild !== undefined) {
    exitWithBrokenInstall(json, staleBuild);
  }

  // --- Step 4: Dispatch subcommand ---
  if (subcommand === 'find') {
    handleFindCommand(subcommandArgs, json, useColor);
    return;
  }

  if (subcommand === 'catalogue') {
    handleCatalogueCommand(subcommandArgs, json, useColor);
    return;
  }

  if (subcommand === 'display') {
    handleDisplayCommand(subcommandArgs, json, useColor);
    return;
  }

  if (subcommand === 'init') {
    const parsed = parseInitArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'init');
    }
    process.exit(
      runInitCommand(parsed, json, { out: (line) => console.log(line), err: (line) => console.error(line) }, process.cwd()),
    );
  }

  if (subcommand === 'validate') {
    handleValidateCommand(subcommandArgs, json, useColor);
    return;
  }

  if (subcommand === 'generate') {
    await handleGenerateCommand(subcommandArgs, json, useColor);
    return;
  }

  if (subcommand === 'render') {
    const parsed = parseRenderArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'render');
    }
    const loaded = loadOrExit(projectPath(parsed.path), json, { screens: [] });
    process.exitCode = await runRenderCommand(loaded, parsed, {
      out: (line) => console.log(line),
      err: (line) => console.error(line),
      cwd: process.cwd(),
      json,
      color: useColor,
      generatorVersion: generatorVersionOrExit(json),
    });
    return;
  }

  if (subcommand === 'elements') {
    const parsed = parseElementsArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'elements');
    }
    process.exitCode = runElementsCommand(parsed, {
      out: (line) => console.log(line),
      err: (line) => console.error(line),
      cwd: process.cwd(),
      json,
    });
    return;
  }

  if (subcommand === 'fonts') {
    const parsed = parseFontsArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'fonts');
    }
    runFontsCommand(parsed, json, (line) => console.log(line));
    return;
  }

  if (subcommand === 'design') {
    const parsed = parseDesignArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'design');
    }
    await runDesignCommand(parsed, json);
    return;
  }

  // The toolchain subcommand: status, path or install of the Emscripten the
  // design server builds with (toolchain/toolchain-command.ts).
  if (subcommand === 'toolchain') {
    const parsed = parseToolchainArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'toolchain');
    }
    const host = nodeToolchainHost();
    const code = await runToolchainCommand(parsed, json, host, toolchainCacheRoot(host.platform, host.env, host.home), {
      out: (line) => console.log(line),
      err: (line) => console.error(line),
      confirm: terminalConfirm,
    });
    process.exit(code);
  }

  if (subcommand === 'agent-guide') {
    const parsed = parseAgentGuideArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'agent-guide');
    }
    const guide = readAgentGuide();
    if (guide === undefined) {
      exitWithBrokenInstall(json, 'This copy of u8g2gl has no guide in it. Install it again: npm install -g u8g2gl.');
    }
    const note = skillNote(parsed.skill);
    if (json) {
      console.log(JSON.stringify({ guide, ...(note === undefined ? {} : { note }) }, null, 2));
    } else {
      // The guide ends with a line break of its own.
      process.stdout.write(note === undefined ? guide : `> ${note}\n\n${guide}`);
    }
    return;
  }

  if (subcommand === 'skill') {
    const parsed = parseSkillArgs(subcommandArgs);
    if ('error' in parsed) {
      exitWithUsageError(json, parsed.error, 'skill');
    }
    const outcome = await runSkillCommand(parsed, {
      out: (line) => console.log(line),
      err: (line) => console.error(line),
      cwd: process.cwd(),
      home: homedir(),
      env: process.env,
      json,
      choose: process.stdin.isTTY === true ? terminalChoice : undefined,
    });
    if (typeof outcome !== 'number') {
      exitWithUsageError(json, outcome.usage, 'skill');
    }
    process.exitCode = outcome;
    return;
  }

  // --- Step 5: Handle unknown subcommand ---
  exitWithUsageError(json, `Unknown command '${subcommand}'. Commands: ${KNOWN_COMMANDS.join(', ')}.`);
}

// exitWithUnexpected
// Reports an exception no command handled, and exits 1. One the system raised,
// such as a port in use or a folder that cannot be written, says all there is
// to say; any other is a fault in u8g2gl, so its stack goes to stderr, where
// it can be copied into a report.
//   error — what was thrown
//   json  — whether --json was given
function exitWithUnexpected(error: unknown, json: boolean): never {
  const message = error instanceof Error ? error.message : String(error);
  const fromSystem = error instanceof Error && 'syscall' in error;
  if (!fromSystem && error instanceof Error && error.stack !== undefined) {
    console.error(error.stack);
    if (!json) process.exit(1);
  }
  exitWithProblem(json, commandProblem(COMMAND_CODES.COMMAND_FAILED, message));
}

// Execute immediately when invoked from CLI. A command reports its own
// refusals, so this catch is for what it did not expect: a system error, or a
// fault in u8g2gl.
const commandLine = process.argv.slice(2);
runCli(commandLine).catch((error: unknown) => exitWithUnexpected(error, commandLine.includes('--json')));
