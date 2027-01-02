/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/index.ts
 * Purpose: Public entry point for emission, and the one place the emitted file
 *          **set and order** are decided (§13.7, §13.9). Order is not a detail:
 *          generated output is committed and read in review ([D-11]), so a file
 *          list that depended on map or hash order would churn a diff for no
 *          reason. Project units first, in a fixed order, then screens in load
 *          order.
 * Description: `emitProjectFiles()` renders every generated file — the project
 *              units, `ui.cpp` with `ui_init()`, each layout + C++
 *              widget's base class (`<name>_view.hpp`, design_spec §6.5), and
 *              one translation unit per screen — and returns them with
 *              any diagnostics emission raised.
 *
 *              It also re-exports the two **shared helpers** the rest of the
 *              programme is built on — the §13.2 value spelling and the
 *              draw-argument order. WO10's firmware emission and WO11's editor
 *              target use these rather than spelling a setter call or an
 *              argument list of their own, and WO11's parity test is what holds
 *              them to it.
 *
 * Exports:
 * - cppValue, cppStringLiteral, cppEnumerator (value.ts) — §13.2's type mapping
 * - drawCallFor, DrawCall, DrawCallInput, SUBJECT_READ_SUFFIX (draw-args.ts)
 * - parseXbm, XbmImage (images/xbm.ts)
 * - EmittedUnit, ProjectEmitInput, DisplayContract, section, includeBlock (unit.ts)
 * - The display contract's macro names and UI_DISPLAY_MATCHES_FUNCTION (ui-hpp.ts),
 *   design_spec §16
 * - The per-unit emitters and their file names, including the screen unit
 *   (screen.ts), `ui.cpp` (ui-init.ts) and the coordinate translation they share
 *   with WO11 (placement.ts)
 * - ProjectEmissionInput, ProjectEmission, emitProjectFiles()
 * - viewBasePath, ATTACH_VIEW_METHOD, emitViewBaseHeaders (view-base.ts) — a
 *   layout + C++ widget's generated base class (design_spec §6.5)
 * - TargetKind, TARGET_KINDS, emitEditorFiles() — the editor target (WO11):
 *   the registry (editor-registry.ts) and the scene description (scene.ts),
 *   emitted from the same model through the screen model (screen-model.ts)
 */

import type { Diagnostic } from '../../schema/diagnostic.js';
import type { Globals } from '../../schema/globals.js';
import { editorOutputDirOf, outputDirOf } from '../../schema/project-layout.js';
import type { ManifestRegistry } from '../../manifest/index.js';
import type { U8g2glProject } from '../../schema/project.js';
import type { Screen } from '../../schema/screen.js';
import type { ResolvedScreen } from '../../resolver/index.js';
import type { Capacities, RealisedScreen } from '../../realise/index.js';
import type { XbmImage } from '../../images/index.js';
import type { CompiledFont } from '../../fonts/index.js';
import { stampFingerprint } from '../fingerprint.js';
import { formatHeaderStamp } from '../header.js';
import { emitGeneratedConfigHeader, GENERATED_CONFIG_HEADER } from './generated-config.js';
import { emitFontsUnit, FONTS_UNIT } from './fonts.js';
import { emitImagesUnit, IMAGES_UNIT } from './images.js';
import { projectLooks } from './looks.js';
import { emitStylesUnit, STYLES_UNIT } from './styles.js';
import { emitSubjectsUnit, SUBJECTS_UNIT } from './subjects.js';
import { emitScreenUnit, screenUnitPath } from './screen.js';
import { emitUiHeader, UI_HEADER } from './ui-hpp.js';
import { emitUiInitUnit, UI_INIT_UNIT } from './ui-init.js';
import type { DisplayContract, EmittedUnit, ProjectEmitInput } from './unit.js';
import { EDITOR_REGISTRY_UNIT, emitEditorRegistryUnit } from './editor-registry.js';
import { emitSceneFile, SCENE_FILE } from './scene.js';
import { emitViewBaseHeaders } from './view-base.js';

export { cppEnumerator, cppStringLiteral, cppValue } from './value.js';
export {
  drawCallFor,
  SUBJECT_READ_SUFFIX,
  type DrawCall,
  type DrawCallInput,
} from './draw-args.js';
export { parseXbm, type XbmImage, type XbmParseError } from '../../images/xbm.js';
export {
  declarationError,
  includeBlock,
  section,
  type DisplayContract,
  type EmittedUnit,
  type ProjectEmitInput,
} from './unit.js';
export { emitGeneratedConfigHeader, GENERATED_CONFIG_HEADER } from './generated-config.js';
export { emitFontsUnit, fontDeclarations, FONTS_UNIT, type FontDeclaration } from './fonts.js';
export {
  emitImagesUnit,
  imageDeclarations,
  IMAGES_UNIT,
  PROGMEM_MACRO,
  type ImageDeclaration,
} from './images.js';
export { emitStylesUnit, styleIdentifiers, STYLES_UNIT } from './styles.js';
export { LOOKS_TABLE, projectLooks, type Look, type LooksInput, type ProjectLooks } from './looks.js';
export {
  emitSubjectsUnit,
  subjectDeclarations,
  SUBJECTS_INIT_FUNCTION,
  SUBJECTS_UNIT,
  type SubjectDeclaration,
} from './subjects.js';
export {
  emitUiHeader,
  screenDescriptorIdentifier,
  TARGET_HEIGHT_MACRO,
  TARGET_ROTATION_MACRO,
  TARGET_SETUP_MACRO,
  TARGET_WIDTH_MACRO,
  UI_DISPLAY_MATCHES_FUNCTION,
  UI_HEADER,
  UI_INIT_FUNCTION,
} from './ui-hpp.js';
export { emitUiInitUnit, UI_INIT_UNIT } from './ui-init.js';
export { emitScreenUnit, screenUnitPath, type ScreenEmitInput } from './screen.js';
export { absoluteElement, childOrigin, DISPLAY_ORIGIN, type Origin } from './placement.js';
export { EDITOR_REGISTRY_UNIT, editorTypeEnumerator, emitEditorRegistryUnit } from './editor-registry.js';
export { describeScenes, emitSceneFile, SCENE_FILE, SCENE_FORMAT_VERSION, type SceneInput } from './scene.js';
export { ATTACH_VIEW_METHOD, emitViewBaseHeaders, viewBasePath } from './view-base.js';

/** Everything emission needs about one build. */
export interface ProjectEmissionInput {
  readonly project: U8g2glProject;
  readonly globals: Globals;
  /** Screens in load order — the order their units are emitted in (§13.9). */
  readonly screens: readonly Screen[];
  /** Realisation's answer per screen, in the same order as {@link screens} (WO8b). */
  readonly realised: readonly RealisedScreen[];
  /** Each screen resolved against the target's display, in the same order. */
  readonly resolved: readonly ResolvedScreen[];
  /** Effective manifests, for each element's props, setters and class. */
  readonly manifests: ManifestRegistry;
  /** WO8b's counted capacities ([D-21]). Emitted, never recounted. */
  readonly capacities: Capacities;
  /** Every image, produced by `compileProjectAssets()` and keyed by declared name. */
  readonly images: ReadonlyMap<string, XbmImage>;
  /**
   * Every `<bdf>` font already compiled, keyed by its declared `name`
   * — from `compileProjectAssets()`, run before
   * `generate()`. Optional: absent is the same as empty, and only matters to a
   * build that declares a `<bdf>`.
   */
  readonly compiledFonts?: ReadonlyMap<string, CompiledFont>;
  /** Licence-like files beside each `<bdf>`'s source, keyed by font `name` (§14.1). */
  readonly bdfLicenceFiles?: ReadonlyMap<string, readonly string[]>;
  /** The CLI's own version, for the stamp (§13.9). Never guessed. */
  readonly generatorVersion: string;
  /** The `<target>` being built, for the stamp. */
  readonly target: string;
  /** That target's display contract, which `ui.hpp` states (design_spec §16). */
  readonly contract: DisplayContract;
}

/** What emission produced. */
export interface ProjectEmission {
  /** Files in emission order. */
  readonly files: readonly { readonly path: string; readonly content: string }[];
  /** What emission found — a missing asset, or a declared value of the wrong type. */
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * Where each generated file's stamp says it came from.
 *
 * The **source document**, not the file being written: a reader of
 * `ui_subjects.cpp` wants to know that editing `globals.xml` is what changes it.
 */
interface UnitPlan {
  readonly path: string;
  /** The document this unit is generated from. */
  readonly source: 'project' | 'globals';
  readonly emit: (input: ProjectEmitInput) => EmittedUnit;
}

/**
 * The project-level units, in emission order.
 *
 * Fixed, and fixed *here*, so the order never depends on iteration order
 * anywhere else (§13.9). The capacity header comes first because it is what
 * every other unit's correctness depends on ([D-21]).
 */
const PROJECT_UNITS: readonly UnitPlan[] = [
  { path: GENERATED_CONFIG_HEADER, source: 'project', emit: emitGeneratedConfigHeader },
  { path: UI_HEADER, source: 'project', emit: emitUiHeader },
  { path: SUBJECTS_UNIT, source: 'globals', emit: emitSubjectsUnit },
  { path: STYLES_UNIT, source: 'globals', emit: emitStylesUnit },
  { path: FONTS_UNIT, source: 'globals', emit: emitFontsUnit },
  { path: IMAGES_UNIT, source: 'globals', emit: emitImagesUnit },
  // Last of the project units: it calls every screen's init and registers the
  // frame-dirty observers, so it depends on everything above (§13.5, §13.7).
  { path: UI_INIT_UNIT, source: 'project', emit: emitUiInitUnit },
];

/**
 * @brief Emits every generated file: the project units, then each layout +
 *        C++ widget's base class, then one unit per screen in load order
 *        (§13.7, §13.9).
 *
 * @param input Project, globals, screens, capacities, assets and the stamp's
 *              inputs.
 * @return Files in emission order, and every diagnostic emission raised. Never
 *         throws for a defect in the project; it throws only for a value
 *         validation should have refused (see `value.ts`).
 */
export function emitProjectFiles(input: ProjectEmissionInput): ProjectEmission {
  const projectSource = input.project.loc?.file ?? 'u8g2gl.xml';
  const globalsSource = input.globals.loc?.file ?? 'globals.xml';
  const stampFor = (source: string): string =>
    formatHeaderStamp({
      source,
      schema: input.project.schema,
      generator: input.generatorVersion,
      target: input.target,
    });

  const files: { path: string; content: string }[] = [];
  const diagnostics: Diagnostic[] = [];

  // --- Step 1: Every element's look, worked out once for the units that need it (§10) ---
  const looks = projectLooks(input);

  // --- Step 2: The project-level units, in their fixed order ---
  for (const plan of PROJECT_UNITS) {
    const unit = plan.emit({
      project: input.project,
      globals: input.globals,
      screens: input.screens,
      capacities: input.capacities,
      manifests: input.manifests,
      images: input.images,
      compiledFonts: input.compiledFonts,
      bdfLicenceFiles: input.bdfLicenceFiles,
      realised: input.realised,
      looks,
      stamp: stampFor(plan.source === 'project' ? projectSource : globalsSource),
      contract: input.contract,
    });
    diagnostics.push(...unit.diagnostics);
    // A unit that raised an error has no usable content; the build is refused
    // on the diagnostics, so an empty file is never written.
    if (unit.content !== '') {
      files.push({ path: plan.path, content: unit.content });
    }
  }

  // --- Step 3: Each layout + C++ widget's base class, in declaration order (§6.5) ---
  // Its author's header includes it, so it is written whether or not a screen
  // uses the widget.
  const bases = emitViewBaseHeaders(input.manifests, stampFor, outputDirOf(input.project), input.realised);
  diagnostics.push(...bases.diagnostics);
  files.push(...bases.files.map((file) => ({ path: file.path, content: file.content })));

  // --- Step 4: One unit per screen, in load order (§13.7) ---
  // Realisation and resolution were built from the same expanded screens in the
  // same order, so the three lists line up by position. A mismatch is a broken
  // pipeline, not a user error.
  for (const [index, screen] of input.screens.entries()) {
    const realised = input.realised[index];
    const resolved = input.resolved[index];
    if (realised?.screen !== screen || resolved?.screen !== screen) {
      throw new Error(
        `Screen '${screen.name}' does not match the 'realised' and 'resolved' inputs at position ${index}; ` +
          `all three must be built from the same screens.`,
      );
    }
    const unit = emitScreenUnit({
      realised,
      resolved,
      manifests: input.manifests,
      images: input.images,
      looks,
      collections: input.capacities.collections.filter((storage) => realised.objects.includes(storage.element)),
      buffers: input.capacities.buffers.filter((storage) => realised.objects.includes(storage.element)),
      stamp: stampFor(screen.loc?.file ?? `screens/screen_${screen.name}.xml`),
      outputDir: outputDirOf(input.project),
    });
    diagnostics.push(...unit.diagnostics);
    if (unit.content !== '') {
      files.push({ path: screenUnitPath(screen.name), content: unit.content });
    }
  }

  // --- Step 5: Each finished file's fingerprint, so a later edit to it is noticed ---
  return { files: files.map(({ path, content }) => ({ path, content: stampFingerprint(content) })), diagnostics };
}

/**
 * The generation targets ([UD-4], design_spec §13.1). `firmware` is the §13.7
 * file set; `editor` is the registry and the scene description the designer's
 * Wasm runtime builds from.
 */
export type TargetKind = 'firmware' | 'editor';

/** Every target kind, in the order `--target-kind` documents them. */
export const TARGET_KINDS: readonly TargetKind[] = ['firmware', 'editor'];

/**
 * @brief Emits the editor target: `ui_editor_registry.cpp` and `ui_scene.json`
 *        ([UD-4], ui_spec §4.1 step 6, PR-04 WO11).
 *
 * Takes exactly the model {@link emitProjectFiles} takes — the realisation,
 * resolution and capacities of one validated build — so the editor is emitted
 * from the same pipeline as firmware, never a second one. Call it only for a
 * build whose firmware emission produced no errors: the scene describes what
 * firmware would draw, and a model firmware refuses has nothing to describe.
 *
 * @param input As for {@link emitProjectFiles}, less the display contract:
 *              neither file states one. `assets` is not read.
 * @return The two files, registry first. No diagnostics: every refusal is
 *         firmware emission's, which has already run.
 */
export function emitEditorFiles(input: Omit<ProjectEmissionInput, 'contract'>): ProjectEmission {
  const projectSource = input.project.loc?.file ?? 'u8g2gl.xml';
  const generated = {
    source: projectSource,
    schema: input.project.schema,
    generator: input.generatorVersion,
    target: input.target,
  };

  // The scene's view of the project. The registry reads none of it: its asset
  // lookup is empty in this target, because the designer injects every font
  // and image the scene names (design_spec §9).
  const project = {
    project: input.project,
    globals: input.globals,
    screens: input.screens,
    capacities: input.capacities,
    manifests: input.manifests,
    images: input.images,
    compiledFonts: input.compiledFonts,
    bdfLicenceFiles: input.bdfLicenceFiles,
    stamp: '',
  };

  // --- Step 1: The registry, from every loaded manifest, with the empty asset lookup ---
  const registry = emitEditorRegistryUnit({
    manifests: input.manifests,
    assetLookup: true,
    stamp: formatHeaderStamp(generated),
    outputDir: editorOutputDirOf(outputDirOf(input.project)),
  });

  // --- Step 2: The scene description, from the build's own model ---
  const scene = emitSceneFile({
    project,
    realised: input.realised,
    resolved: input.resolved,
    manifests: input.manifests,
    generated,
  });

  return {
    files: [
      { path: EDITOR_REGISTRY_UNIT, content: stampFingerprint(registry.content) },
      { path: SCENE_FILE, content: stampFingerprint(scene) },
    ],
    diagnostics: registry.diagnostics,
  };
}
