/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/canvas/screen-scene.ts
 * Purpose: One screen, from a resolved project to a started editor Wasm that
 *          is ready to draw it. The designer's canvas and `u8g2gl render` both
 *          come through here, so a picture from the command line is the
 *          canvas's frame and cannot drift from it.
 * Description: `describeProjectScenes()` is the scene emitter given a project's
 *              parts as a host drawing it has them: no licence files and no
 *              stamp, which are for generated files. `declaredValues()` is the
 *              data a screen shows with no sample set. `applyScreen()` is the
 *              one order the bridge is called in: a scene, its screen, the
 *              subjects' values, then the rows, since each apply clears what
 *              follows it.
 *
 * Exports:
 * - ProjectSceneInput:       A resolved project, for its scene
 * - describeProjectScenes(): Its scene description
 * - declaredValues():        The subjects' initial values, for `applySampleData`
 * - ScreenToApply:           A scene, a screen of it, and the data it shows
 * - ScreenApplied:           Whether the screen was built, and why its rows were not taken
 * - applyScreen():           Build a screen in a module, with its data
 */

import type { CompileProjectAssetsResult } from '../assets/index.js';
import type { ProjectModel } from '../generator/check-project.js';
import { describeScenes } from '../generator/emit/scene.js';
import { enumInitialIndex, isEnumSubject, type Globals } from '../schema/globals.js';
import type { EditorModule } from './editor-module.js';

/** What the scene emitter takes, named once so the two inputs below cannot differ from it. */
type SceneInput = Parameters<typeof describeScenes>[0];

/** A resolved project, for its scene. */
export interface ProjectSceneInput {
  readonly model: ProjectModel;
  readonly realised: SceneInput['realised'];
  readonly resolved: SceneInput['resolved'];
  readonly capacities: SceneInput['project']['capacities'];
  /** The project's compiled fonts and images. */
  readonly assets: Pick<CompileProjectAssetsResult, 'fonts' | 'images'>;
  /** The name of the target it was resolved against. */
  readonly target: string;
  /** Who describes it, recorded in the scene. */
  readonly generator: string;
}

/**
 * @brief The scene description of a resolved project: what the editor Wasm builds.
 *
 * @throws Error for a model the emitter cannot describe, which a validated one never is.
 */
export function describeProjectScenes(input: ProjectSceneInput): ReturnType<typeof describeScenes> {
  const { model, realised, resolved, capacities, assets } = input;
  return describeScenes({
    project: {
      project: model.project,
      globals: model.globals,
      screens: model.screens,
      capacities,
      manifests: model.manifests,
      images: assets.images,
      compiledFonts: assets.fonts,
      bdfLicenceFiles: new Map(),
      stamp: '',
    },
    realised,
    resolved,
    manifests: model.manifests,
    generated: { source: 'u8g2gl.xml', schema: model.project.schema, generator: input.generator, target: input.target },
  });
}

/**
 * @brief The subjects' declared `value`s as JSON for `applySampleData`: numbers
 *        for int and time, an enum's index, booleans for bool, no readings for
 *        a series, text otherwise.
 *
 * An undeclared value is left out, so the subject keeps the runtime default
 * the scene gave it.
 *
 * @param globals The project's globals.
 */
export function declaredValues(globals: Globals): string {
  const values: Record<string, string | number | boolean | readonly []> = {};
  for (const subject of globals.subjects ?? []) {
    // Said, not left out: a set with readings may have been shown before.
    if (subject.type === 'series') values[subject.name] = [];
    const value = subject.default;
    if (value === undefined) continue;
    if (isEnumSubject(subject)) {
      // An enum subject is an int subject holding its value's index (§8.1).
      const index = enumInitialIndex(subject);
      if (index !== undefined) values[subject.name] = index;
    } else if (subject.type === 'int' || subject.type === 'time') {
      const number = Number(value);
      if (Number.isFinite(number)) values[subject.name] = number;
    } else if (subject.type === 'bool') {
      values[subject.name] = value === 'true';
    } else {
      values[subject.name] = value;
    }
  }
  return JSON.stringify(values);
}

/** A scene, a screen of it, and the data it shows. */
export interface ScreenToApply {
  /** The scene as JSON text. */
  readonly scene: string;
  readonly screen: string;
  /** The subjects' values, as `applySampleData` takes them. */
  readonly values: string;
  /** The rows, as `applyCollectionData` takes them; undefined for none. */
  readonly rows: string | undefined;
}

/** What `applyScreen()` did. */
export interface ScreenApplied {
  /** Whether the screen was built and given its values; `lastError()` says why not. */
  readonly applied: boolean;
  /**
   * Why the module took none of the rows, when it did not. The screen is still
   * built: a module without a widget's class refuses rows for it, and a frame
   * without rows is better than none.
   */
  readonly rowsRefusal: string | undefined;
}

/**
 * @brief Builds one screen in a module, with its data, ready for `renderFrame()`.
 *
 * @param module The module; what it held before is replaced.
 * @param input  The scene, the screen and its data.
 */
export function applyScreen(module: EditorModule, input: ScreenToApply): ScreenApplied {
  const applied = module.applyScene(input.scene) && module.selectScreen(input.screen) && module.applySampleData(input.values);
  const refused = applied && input.rows !== undefined && !module.applyCollectionData(input.rows);
  return { applied, rowsRefusal: refused ? module.lastError() : undefined };
}
