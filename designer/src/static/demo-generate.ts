/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/demo-generate.ts
 * Purpose: `u8g2gl generate`, in the page, on a project held in memory (H-1
 *          H4): the demo's zip must hold the very `generated/` the CLI would
 *          write for the same files, byte for byte. So this is the CLI's own
 *          pipeline, with only its file reading replaced: the CLI's `core/`
 *          parsers, `compileProjectAssets()` (bdfconv's Wasm included) and
 *          `generate()`, stamped with the CLI version this designer was built
 *          beside.
 * Description: `loadMemoryProject` is `loadProject()` (cli/src/node/
 *              load-project.ts) for a directory, over a path-to-bytes map:
 *              the same file layout (`read-project.ts`), the same code-unit
 *              order, the same missing-name policy (`'error'`, never the
 *              editor's `'generate'`), the same asset reading and licence
 *              files beside each `<bdf>`. `generateProject` is the
 *              `generate` command's step 1 (cli/src/node/cli.ts): the asset
 *              step, then `generate()`, then the two widget-source rules, and
 *              a refusal on any error, as the CLI writes nothing then. It runs
 *              on the page's thread: for a demo-sized project it takes tens of
 *              milliseconds, and the asset step is already asynchronous.
 *
 * Exports:
 * - ProjectBytes:          A project's files by project-relative path
 * - MemoryProject:         What loadMemoryProject() gives
 * - GenerationOutcome:     The generated files, or why there are none
 * - CLI_VERSION:           The version stamped into generated files
 * - loadMemoryProject():   The project model, assets and licence files
 * - generateProject():     Generate as `u8g2gl generate` does
 * - assetPaths():          The files a project's globals.xml declares
 * - generatedPaths():      Where the generated files go in the project
 */

import { imageSizes } from '@u8g2gl/core/images/index.js';
import { CATALOGUE } from '@u8g2gl/data/catalogue.js';
import { FRAMEWORK_MANIFESTS } from '@u8g2gl/data/manifests.js';
import { compileProjectAssets } from '@u8g2gl/core/assets/index.js';
import { projectInputOf } from '@u8g2gl/core/generator/emit/screen-model.js';
import { generate, type GeneratedFile, type ProjectModel } from '@u8g2gl/core/generator/index.js';
import { buildManifestRegistry, parseFrameworkManifests } from '@u8g2gl/core/manifest/index.js';
import { compareCodeUnits } from '@u8g2gl/core/order.js';
import {
  parseGlobalsFile,
  parseProjectFile,
  parseScreenFile,
  parseWidgetManifestFile,
  staticChildNamesOf,
} from '@u8g2gl/core/parser/index.js';
import { COMPONENT_REMOVED_MIGRATION } from '@u8g2gl/core/parser/parse-widget-manifest.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import type { Globals } from '@u8g2gl/core/schema/globals.js';
import { editorOutputDirOf, outputDirOf } from '@u8g2gl/core/schema/project-layout.js';
import type { U8g2glProject } from '@u8g2gl/core/schema/project.js';
import type { Screen } from '@u8g2gl/core/schema/screen.js';
import type { WidgetManifest } from '@u8g2gl/core/schema/widget-manifest.js';
import { checkViewBaseIncludes, checkWidgetAssetSymbols, compareDiagnostics } from '@u8g2gl/core/validator/index.js';

/** A project's files: project-relative `/` path to bytes. */
export type ProjectBytes = ReadonlyMap<string, Uint8Array>;

/**
 * The CLI version this designer was built beside, which `u8g2gl generate`
 * from the same checkout stamps. Empty outside a Vite build (a unit test in
 * Node), where the caller passes the version itself.
 */
export const CLI_VERSION: string = typeof __U8G2GL_CLI_VERSION__ === 'string' ? __U8G2GL_CLI_VERSION__ : '';

/** `screens/screen_*.xml`, as `read-project.ts` matches a screen file's name. */
const SCREEN_FILE_NAME = /^screen_.*\.xml$/;

/** Widget C++, as the widget rules read it (`prepare-build.ts`). */
const WIDGET_SOURCE = /\.(?:cpp|cc|h|hpp)$/;

/** Licence-like name prefixes and the OFL's names, as `load-project.ts` takes them (§14.1). */
const GENERIC_LICENCE_PREFIXES = ['license', 'licence', 'copying'];
const OFL_LICENCE_NAME = /^ofl(?:$|[._-])/;

/** A project loaded from memory, as `loadProject()` loads a directory. */
export interface MemoryProject {
  readonly model: ProjectModel;
  readonly assets: ReadonlyMap<string, Uint8Array>;
  readonly bdfLicenceFiles: ReadonlyMap<string, readonly string[]>;
  readonly widgetSources: ReadonlyMap<string, string>;
}

/** What generating gives: the files `generate` would write, or the diagnostics that refused it. */
export type GenerationOutcome =
  | {
      readonly ok: true;
      readonly model: ProjectModel;
      /** The `<event_cb>` functions the application must define. */
      readonly callbacks: readonly string[];
      readonly screenCallbacks: readonly string[];
      readonly outputDir: string;
      readonly files: readonly GeneratedFile[];
      readonly warnings: number;
    }
  | { readonly ok: false; readonly errors: number; readonly diagnostics: readonly Diagnostic[] };

/**
 * @brief Loads a project from memory, as `loadProject()` loads a directory.
 *
 * @param files The project's files.
 * @return The model, or a sentence when it has no `u8g2gl.xml` or still has
 *         a `components/` directory, which the CLI refuses before parsing.
 */
export function loadMemoryProject(files: ProjectBytes): MemoryProject | { readonly error: string } {
  // --- Step 1: The files the project layout reads, in code-unit order ---
  const decoder = new TextDecoder();
  const text = (path: string): string | undefined => {
    const bytes = files.get(path);
    return bytes === undefined ? undefined : decoder.decode(bytes);
  };
  const projectXml = text('u8g2gl.xml');
  if (projectXml === undefined) return { error: "The project has no 'u8g2gl.xml'." };
  if ([...files.keys()].some((path) => path.startsWith('components/'))) {
    return { error: `The 'components/' directory is removed: ${COMPONENT_REMOVED_MIGRATION}.` };
  }
  const paths = [...files.keys()].sort(compareCodeUnits);
  const screenPaths = paths.filter((path) => {
    const [dir, name, ...rest] = path.split('/');
    return dir === 'screens' && rest.length === 0 && name !== undefined && SCREEN_FILE_NAME.test(name);
  });
  const widgetPaths = paths.filter((path) => {
    const parts = path.split('/');
    return parts[0] === 'widgets' && (parts.length === 2 || parts.length === 3) && path.endsWith('.xml');
  });

  // --- Step 2: Parse, manifests before screens (§6.5), as loadProject does ---
  const framework = parseFrameworkManifests(FRAMEWORK_MANIFESTS);
  const loadDiagnostics: Diagnostic[] = [];
  const projectResult = parseProjectFile(projectXml, 'u8g2gl.xml');
  loadDiagnostics.push(...projectResult.diagnostics);
  const project: U8g2glProject = projectResult.value ?? { schema: '', name: 'unnamed', version: '1.0.0', targets: [] };
  let globals: Globals = { consts: [], subjects: [], styles: [], fonts: [], images: [] };
  const globalsXml = text('globals.xml') ?? '';
  if (globalsXml !== '') {
    const result = parseGlobalsFile(globalsXml, 'globals.xml');
    loadDiagnostics.push(...result.diagnostics);
    globals = result.value ?? globals;
  }
  const widgetDiagnostics: Diagnostic[] = [];
  const projectManifests: WidgetManifest[] = [];
  for (const path of widgetPaths) {
    const result = parseWidgetManifestFile(text(path) ?? '', path);
    widgetDiagnostics.push(...result.diagnostics);
    if (result.value !== undefined) projectManifests.push(result.value);
  }
  const staticChildren = staticChildNamesOf([...framework.manifests, ...projectManifests]);
  const screens: Screen[] = [];
  for (const path of screenPaths) {
    const result = parseScreenFile(text(path) ?? '', path, { staticChildren });
    loadDiagnostics.push(...result.diagnostics);
    if (result.value !== undefined) screens.push(result.value);
  }
  loadDiagnostics.push(...widgetDiagnostics, ...framework.diagnostics);

  // --- Step 3: The model, the assets, the licence files and the widget C++ ---
  const assets = readAssets(files, globals);
  const model: ProjectModel = {
    project,
    globals,
    screens,
    manifests: buildManifestRegistry({ framework: framework.manifests, project: projectManifests }),
    catalogue: CATALOGUE,
    imageSizes: imageSizes(globals, assets),
    loadDiagnostics,
    hasProjectManifest: true,
    projectWithheld: projectResult.value === undefined,
  };
  const widgetSources = new Map<string, string>();
  for (const path of paths) {
    const parts = path.split('/');
    if (parts[0] === 'widgets' && parts.length >= 3 && WIDGET_SOURCE.test(path)) widgetSources.set(path, text(path) ?? '');
  }
  return { model, assets, bdfLicenceFiles: bdfLicenceFiles(files, globals), widgetSources };
}

/**
 * @brief Generates a project as `u8g2gl generate` does, writing nothing.
 *
 * @param files            The project's files.
 * @param generatorVersion The version to stamp; this build's CLI version by default.
 * @return The files `generate` would write into the output directory, with
 *         its project-relative path; or, as the CLI refuses, the diagnostics.
 * @throws Error with no version to stamp: a guess would be a false provenance
 *         claim in committed code, as the CLI's getGeneratorVersion() says.
 */
export async function generateProject(files: ProjectBytes, generatorVersion: string = CLI_VERSION): Promise<GenerationOutcome> {
  if (generatorVersion === '') throw new Error('no generator version to stamp into generated files');
  // --- Step 1: Load, then compile every <bdf> and produce every image ---
  const loaded = loadMemoryProject(files);
  if ('error' in loaded) {
    return {
      ok: false,
      errors: 1,
      diagnostics: [{ code: DIAGNOSTIC_CODES.MISSING_FILE, severity: 'error', file: 'u8g2gl.xml', line: 1, column: 1, message: loaded.error }],
    };
  }
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });

  // --- Step 2: Generate, and the widget rules generate adds ---
  const result = generate({ ...loaded.model, generatorVersion, compiledAssets, bdfLicenceFiles: loaded.bdfLicenceFiles });
  const widgetErrors = [
    ...checkWidgetAssetSymbols(loaded.widgetSources),
    ...checkViewBaseIncludes(loaded.widgetSources, loaded.model.manifests, outputDirOf(loaded.model.project)),
  ];
  const errors = result.errors + widgetErrors.length;
  if (errors > 0) {
    const diagnostics = widgetErrors.length === 0 ? result.diagnostics : [...result.diagnostics, ...widgetErrors].sort(compareDiagnostics);
    return { ok: false, errors, diagnostics };
  }
  const { callbacks, screenCallbacks } = projectInputOf(result.realised);
  return { ok: true, model: loaded.model, callbacks, screenCallbacks, outputDir: outputDirOf(loaded.model.project), files: result.files, warnings: result.warnings };
}

/**
 * @brief The project-relative path of every asset a `globals.xml` declares,
 *        one outside the project left out, as {@link generateProject} reads them.
 * @param globalsXml The file's text.
 */
export function assetPaths(globalsXml: string): readonly string[] {
  const globals = globalsXml === '' ? undefined : parseGlobalsFile(globalsXml, 'globals.xml').value;
  return globals === undefined ? [] : assetSources(globals).flatMap((src) => normalise(src) ?? []);
}

/**
 * @brief The directories generated code is written to, which a download of
 *        the project's own files leaves out: the output directory and the
 *        editor target's beside it.
 *
 * @param files The project's files, for its `<output dir>`.
 */
export function generatedPaths(files: ProjectBytes): readonly string[] {
  const bytes = files.get('u8g2gl.xml');
  const project = bytes === undefined ? undefined : parseProjectFile(new TextDecoder().decode(bytes), 'u8g2gl.xml').value;
  const output = outputDirOf(project);
  return [output, editorOutputDirOf(output)];
}

// normalise
// A `src` as a project-relative path, or undefined when it leaves the project
// (loadProject's isInsideProject() refusal).
//   src — as the declaration names it
function normalise(src: string): string | undefined {
  const parts: string[] = [];
  for (const part of src.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return src.startsWith('/') || parts.length === 0 ? undefined : parts.join('/');
}

// assetSources
// Every declared asset's `src`, as written.
function assetSources(globals: Globals): readonly string[] {
  return [
    ...(globals.images ?? []).map((image) => image.src),
    ...(globals.fonts ?? []).flatMap((font) => (font.kind === 'bdf' ? [font.src] : [])),
  ];
}

// readAssets
// Every declared asset's bytes, keyed by `src` as written: an `<xbm>`'s, a
// `<convert>`'s and a `<bdf>`'s. One outside the project or missing is left
// absent, for compileProjectAssets() to report.
//   files   — the project's files
//   globals — the declarations
function readAssets(files: ProjectBytes, globals: Globals): ReadonlyMap<string, Uint8Array> {
  const assets = new Map<string, Uint8Array>();
  for (const src of assetSources(globals)) {
    if (src === '' || assets.has(src)) continue;
    const path = normalise(src);
    const bytes = path === undefined ? undefined : files.get(path);
    if (bytes !== undefined) assets.set(src, bytes);
  }
  return assets;
}

// bdfLicenceFiles
// The licence-like names in each <bdf>'s own directory (§14.1), as
// load-project.ts finds them: files and directories alike, sorted, project-relative.
//   files   — the project's files
//   globals — the declarations
function bdfLicenceFiles(files: ProjectBytes, globals: Globals): ReadonlyMap<string, readonly string[]> {
  const result = new Map<string, readonly string[]>();
  for (const font of globals.fonts ?? []) {
    if (font.kind !== 'bdf' || font.src === '') continue;
    const path = normalise(font.src);
    if (path === undefined) continue;
    const slash = path.lastIndexOf('/');
    const prefix = slash < 0 ? '' : path.slice(0, slash + 1);
    const names = new Set<string>();
    for (const other of files.keys()) {
      if (other.startsWith(prefix)) names.add(other.slice(prefix.length).split('/')[0] ?? '');
    }
    const file = path.slice(slash + 1);
    const dot = file.lastIndexOf('.');
    const stem = (dot > 0 ? file.slice(0, dot) : file).toLowerCase();
    const matches = [...names].filter((name) => {
      const lower = name.toLowerCase();
      if (GENERIC_LICENCE_PREFIXES.some((p) => lower.startsWith(p)) || OFL_LICENCE_NAME.test(lower)) return true;
      return (
        lower === `${stem}.license` ||
        lower === `${stem}.licence` ||
        lower.startsWith(`${stem}.license.`) ||
        lower.startsWith(`${stem}.licence.`)
      );
    });
    if (matches.length > 0) result.set(font.name, matches.map((name) => `${prefix}${name}`).sort(compareCodeUnits));
  }
  return result;
}
