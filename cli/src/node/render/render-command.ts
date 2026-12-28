/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/render/render-command.ts
 * Purpose: `u8g2gl render` — a project's screens as PNG files, so a script, a
 *          reviewer or an agent sees what a screen looks like without a
 *          browser or a board.
 * Description: `parseRenderArgs` turns the command line into options.
 *              `runRenderCommand` builds the project exactly as `generate`
 *              does, so it refuses what `generate` refuses; finds the screens
 *              and the sample set asked for, and the screen with the
 *              element to focus (`focus-target.ts`); draws them (`draw-screens.ts`);
 *              checks every destination, then writes (`write-images.ts`). It
 *              returns the exit code rather than exiting, so it can be tested.
 *
 * Exports:
 * - RenderArgs:         The parsed command line
 * - DEFAULT_SCALE, MAX_SCALE, MAX_AT_MS, DEFAULT_FOLDER: Its defaults and limits
 * - parseRenderArgs():  Parse it, or say why it is wrong
 * - RenderContext:      Where output goes, and how the terminal is set
 * - runRenderCommand(): Run it; returns the exit code
 */

import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { findClosest } from '../../core/catalogue/edit-distance.js';
import { compareCodeUnits } from '../../core/order.js';
import { checkSampleSet, isSampleSetPath, NO_SAMPLES, sampleSetName, sampleSetPath, SAMPLES_DIRECTORY } from '../../core/samples/sample-set.js';
import { sampleShapeOf } from '../../core/samples/sample-shape.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../core/schema/diagnostic.js';
import { COMMAND_CODES } from '../../core/schema/problem-codes.js';
import { buildGenerated } from '../build-generated.js';
import { locateFrameworkRoot } from '../design/build/framework-sources.js';
import { BuiltinFontSource } from '../design/builtin-fonts.js';
import { formatDiagnostics } from '../format-diagnostic.js';
import { jsonDiagnostics } from '../json-diagnostics.js';
import type { LoadedProject } from '../load-project.js';
import { CannotFocusError, drawScreens, type DrawnScreen } from './draw-screens.js';
import { findFocusTarget } from './focus-target.js';
import { BrokenInstallError, loadFrameworkWasm, locateFrameworkWasm, type FrameworkWasmLookup } from './framework-wasm.js';
import { encodePng } from './png.js';
import { InTheWayError, planImage, writeImages, type PlannedImage } from './write-images.js';

/** The image's size when `--scale` is not given: a 128x64 display is then 512x256. */
export const DEFAULT_SCALE = 4;
/** The largest `--scale`: past this an image is only a larger file. */
export const MAX_SCALE = 16;
/** The largest `--at`, ten minutes: every millisecond is drawn, which takes some 15 seconds by then. */
export const MAX_AT_MS = 600_000;
/** Where files go without `--out`. */
export const DEFAULT_FOLDER = 'u8g2gl-render';

/** The parsed `render` command line. */
export interface RenderArgs {
  /** The project folder as typed; undefined when none was. */
  readonly path: string | undefined;
  readonly target: string | undefined;
  /** The one screen to draw; every screen when undefined. */
  readonly screen: string | undefined;
  /** The element to draw with the focus; nothing has it when undefined. */
  readonly focus: string | undefined;
  /** The sample set to draw with; the declared values when undefined. */
  readonly samples: string | undefined;
  /** Milliseconds after the screen appears. */
  readonly at: number;
  readonly scale: number;
  /** A folder, or one `.png` file. */
  readonly out: string;
}

/** Where the command's output goes, and how the terminal is set. */
export interface RenderContext {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  /** The folder the command runs in, which `--out` is relative to. */
  readonly cwd: string;
  readonly json: boolean;
  readonly color: boolean;
  readonly generatorVersion: string;
  /** Where the module that draws is looked for; this CLI's own places when omitted. */
  readonly wasm?: FrameworkWasmLookup;
}

/** One screen and its image's file. */
interface DrawnFile {
  readonly screen: DrawnScreen;
  readonly image: PlannedImage;
}

/**
 * @brief Parses `render [dir] [--screen <name>] [--focus <element>] [--samples <set>]
 *        [--at <ms>] [--scale <n>] [--out <path>] [--target <name>]`.
 *
 * @param args Subcommand arguments, global flags already removed.
 * @return The options, or `{ error }` with the message for a usage error.
 */
export function parseRenderArgs(args: readonly string[]): RenderArgs | { readonly error: string } {
  let path: string | undefined;
  let target: string | undefined;
  let screen: string | undefined;
  let focus: string | undefined;
  let samples: string | undefined;
  let out: string = DEFAULT_FOLDER;
  let at = 0;
  let scale = DEFAULT_SCALE;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (!arg.startsWith('-')) {
      if (path !== undefined) return { error: `render takes one path; got '${path}' and '${arg}'.` };
      path = arg;
      continue;
    }
    const known = ['--screen', '--focus', '--samples', '--at', '--scale', '--out', '--target'];
    if (!known.includes(arg)) return { error: `Unknown option for render: ${arg}` };
    const value = args[++i];
    if (value === undefined || value.startsWith('-')) return { error: `${arg} requires a value.` };
    if (arg === '--screen') screen = value;
    else if (arg === '--focus') focus = value;
    else if (arg === '--samples') samples = value;
    else if (arg === '--out') out = value;
    else if (arg === '--target') target = value;
    else {
      const [least, most] = arg === '--at' ? [0, MAX_AT_MS] : [1, MAX_SCALE];
      const number = /^\d+$/.test(value) ? Number(value) : NaN;
      if (!(number >= least && number <= most)) return { error: `${arg} takes a whole number from ${least} to ${most}; got '${value}'.` };
      if (arg === '--at') at = number;
      else scale = number;
    }
  }
  return { path, target, screen, focus, samples, at, scale, out };
}

/**
 * @brief Draws a project's screens into PNG files.
 *
 * @param loaded  The project, as `loadProject()` read it.
 * @param args    From {@link parseRenderArgs}.
 * @param context Where output goes.
 * @return The exit status: 0 when every file was written, 1 when refused.
 */
export async function runRenderCommand(loaded: LoadedProject, args: RenderArgs, context: RenderContext): Promise<number> {
  // --- Step 1: Everything `generate` refuses, refused the same way ---
  const build = await buildGenerated(loaded, {
    generatorVersion: context.generatorVersion,
    ...(args.target !== undefined ? { target: args.target } : {}),
  });
  const { diagnostics, warnings } = build;
  if (build.errors > 0 || loaded.projectRoot === undefined) {
    return refuse(loaded, context, diagnostics, build.errors, warnings);
  }

  // --- Step 2: The screens and the sample set asked for ---
  const { model } = loaded;
  const names = model.screens.map((screen) => screen.name);
  if (args.screen !== undefined && !names.includes(args.screen)) {
    return refuseCommand(context, DIAGNOSTIC_CODES.UNKNOWN_SCREEN, unknownName('screen', args.screen, names));
  }
  let screens = args.screen === undefined ? names : [args.screen];
  if (screens.length === 0) {
    return refuseCommand(context, DIAGNOSTIC_CODES.UNKNOWN_SCREEN, 'The project has no screens to draw.');
  }
  if (args.focus !== undefined) {
    const target = findFocusTarget(model, build.result.realised ?? [], args.focus, args.screen);
    if ('refusal' in target) {
      return target.ambiguous ? refuseCommand(context, COMMAND_CODES.USAGE, target.refusal, 2) : refuseCommand(context, COMMAND_CODES.CANNOT_FOCUS, target.refusal);
    }
    screens = [target.screen];
  }
  const set = readSampleSet(loaded, loaded.projectRoot, args.samples);
  if ('unknown' in set) return refuseCommand(context, COMMAND_CODES.UNKNOWN_SAMPLE_SET, set.unknown);
  const reported = [...diagnostics, ...set.problems];
  const setErrors = set.problems.filter((problem) => problem.severity === 'error').length;
  const reportedWarnings = warnings + set.problems.length - setErrors;
  if (setErrors > 0) return refuse(loaded, context, reported, setErrors, reportedWarnings, set.texts);

  // --- Step 3: Where each goes, before the work of drawing them ---
  const single = args.out.toLowerCase().endsWith('.png');
  if (single && screens.length > 1) {
    return refuseCommand(
      context,
      COMMAND_CODES.USAGE,
      `--out names one file, and the project has ${screens.length} screens: ${screens.join(', ')}. Add --screen <name>, or give --out a folder.`,
      2,
    );
  }
  const folder = resolve(context.cwd, single ? dirname(args.out) : args.out);

  // --- Step 4: Draw, and check every destination before writing any ---
  let files: DrawnFile[];
  try {
    const module = await loadFrameworkWasm(locateFrameworkWasm(context.wasm));
    const drawn = drawScreens(module, { model, build, screens, focus: args.focus, samples: set.applied, at: args.at, builtinFont: builtinFonts() });
    files = drawn.map((screen) => {
      const name = single ? basename(args.out) : `${screen.name}.png`;
      return { screen, image: planImage(folder, name, encodePng(screen.frame, args.scale), context.cwd) };
    });
    writeImages(folder, files.map((file) => file.image));
  } catch (error) {
    if (error instanceof CannotFocusError) return refuseCommand(context, COMMAND_CODES.CANNOT_FOCUS, error.message);
    if (error instanceof InTheWayError) return refuseCommand(context, COMMAND_CODES.RENDER_FILE_IN_THE_WAY, error.message);
    if (error instanceof BrokenInstallError) return refuseInstall(context, error.message);
    throw error;
  }

  // --- Step 5: Report ---
  if (context.json) {
    context.out(
      JSON.stringify(
        {
          target: build.result.target,
          focus: args.focus ?? null,
          samples: args.samples ?? null,
          at: args.at,
          scale: args.scale,
          screens: files.map(({ screen, image }) => ({
            name: screen.name,
            source: screen.source,
            file: image.label,
            action: image.action,
            width: screen.frame.width,
            height: screen.frame.height,
            elements: screen.elements,
            notes: screen.notes,
          })),
          diagnostics: jsonDiagnostics(reported),
          errors: 0,
          warnings: reportedWarnings,
        },
        null,
        2,
      ),
    );
    return 0;
  }
  const withFocus = args.focus === undefined ? '' : `, with the focus on '${args.focus}'`;
  const withSet = args.samples === undefined ? '' : `, with the sample set '${args.samples}'`;
  context.out(`Drew ${files.length} screen(s) for target '${build.result.target}' at ${args.at} ms${withFocus}${withSet}:`);
  for (const { screen, image } of files) {
    const { width, height } = screen.frame;
    context.out(`  ${image.action}: ${image.label} (screen '${screen.name}', ${width}x${height}, image ${width * args.scale}x${height * args.scale})`);
    for (const note of screen.notes) context.out(`    ${note}`);
  }
  if (reportedWarnings > 0) context.out(`\n${formatted(loaded, context, reported, set.texts)}`);
  return 0;
}

/** A sample set to draw with, or why there is no such set. */
type SampleSetRead =
  | { readonly unknown: string }
  | {
      readonly applied: typeof NO_SAMPLES;
      readonly problems: readonly Diagnostic[];
      /** The set's text by its path, for a problem's source line. */
      readonly texts: ReadonlyMap<string, string>;
    };

// readSampleSet
// The set asked for, read and checked as the designer checks it; no set gives
// the declared values and no rows.
//   loaded — the project
//   root   — its folder
//   name   — `--samples`, when given
function readSampleSet(loaded: LoadedProject, root: string, name: string | undefined): SampleSetRead {
  if (name === undefined) return { applied: NO_SAMPLES, problems: [], texts: new Map() };
  const names = sampleSetNames(root);
  if (!names.includes(name)) {
    return { unknown: names.length === 0 ? `Unknown sample set '${name}': the project has none in ${SAMPLES_DIRECTORY}/.` : unknownName('sample set', name, names) };
  }
  const path = sampleSetPath(name);
  const text = readFileSync(join(root, path), 'utf8');
  const { applied, problems } = checkSampleSet(path, text, sampleShapeOf(loaded.model));
  return { applied, problems, texts: new Map([[path, text]]) };
}

// sampleSetNames
// The project's sample sets, sorted; none when it has no samples/ folder.
//   root — the project's folder
function sampleSetNames(root: string): string[] {
  let entries: readonly string[];
  try {
    entries = readdirSync(join(root, SAMPLES_DIRECTORY));
  } catch {
    return [];
  }
  return entries
    .map((entry) => `${SAMPLES_DIRECTORY}/${entry}`)
    .filter(isSampleSetPath)
    .map(sampleSetName)
    .sort(compareCodeUnits);
}

// unknownName
// The sentence for a name the project does not have: the nearest, and all there are.
//   what  — the kind of thing
//   name  — as typed
//   names — the ones there are
function unknownName(what: string, name: string, names: readonly string[]): string {
  const [nearest] = findClosest(name, names);
  const suggestion = nearest === undefined ? '' : ` Did you mean: ${nearest}?`;
  return `Unknown ${what} '${name}'.${suggestion} The project has: ${names.join(', ')}.`;
}

// builtinFonts
// U8G2's own fonts by name, from the source this CLI carries.
function builtinFonts(): (name: string) => Uint8Array | undefined {
  const source = new BuiltinFontSource(locateFrameworkRoot());
  if (!source.available) {
    throw new BrokenInstallError("This copy of u8g2gl is missing U8G2's fonts. Install it again: npm install u8g2gl.");
  }
  return (name) => source.lookup(name);
}

// formatted
// Problems as the terminal shows them, each with its source line.
//   loaded      — the project, for the lines
//   context     — whether to use colour
//   diagnostics — the problems
//   texts       — files read besides the project's own
function formatted(loaded: LoadedProject, context: RenderContext, diagnostics: readonly Diagnostic[], texts: ReadonlyMap<string, string>): string {
  return formatDiagnostics(diagnostics, (file) => loaded.fileContents.get(file) ?? texts.get(file), { color: context.color });
}

// refuse
// Reports a project's own problems, drawing nothing; returns the exit status.
//   loaded, context, diagnostics, texts — as formatted()
//   errors, warnings                    — how many of each
function refuse(
  loaded: LoadedProject,
  context: RenderContext,
  diagnostics: readonly Diagnostic[],
  errors: number,
  warnings: number,
  texts: ReadonlyMap<string, string> = new Map(),
): number {
  if (context.json) {
    context.out(JSON.stringify({ screens: [], diagnostics: jsonDiagnostics(diagnostics), errors, warnings }, null, 2));
  } else {
    context.err(formatted(loaded, context, diagnostics, texts));
    context.err(`\nNothing was drawn: ${errors} error(s), ${warnings} warning(s).`);
  }
  return 1;
}

// refuseCommand
// Reports that the command cannot do what it was asked, which is no fault of a
// file in the project, so the problem names none; returns the exit status.
//   context — where to report it
//   code    — the problem's code
//   message — what is wrong, and what to do
//   status  — the exit status: 2 for a command line that can never work
function refuseCommand(context: RenderContext, code: string, message: string, status = 1): number {
  if (context.json) {
    const diagnostic: Diagnostic = { code, severity: 'error', file: '', line: 1, column: 1, message };
    context.out(JSON.stringify({ screens: [], diagnostics: jsonDiagnostics([diagnostic]), errors: 1, warnings: 0 }, null, 2));
  } else {
    context.err(`Error: ${message}`);
  }
  return status;
}

// refuseInstall
// Reports that this CLI is incomplete, as every command does: `error`, and no
// problems, because nothing in the project is at fault.
//   context — where to report it
//   message — what is missing, and what to do
function refuseInstall(context: RenderContext, message: string): number {
  if (context.json) {
    context.out(JSON.stringify({ screens: [], diagnostics: [], errors: 1, warnings: 0, error: message }, null, 2));
  } else {
    context.err(`Error: ${message}`);
  }
  return 1;
}
