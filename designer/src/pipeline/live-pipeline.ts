/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/pipeline/live-pipeline.ts
 * Purpose: The text-to-scene half of the live edit loop: from
 *          the project's current texts to diagnostics and the scene the editor
 *          Wasm builds. It is the same sequence `generate` runs — parse,
 *          expand and resolve once, realise, validate that very model, count
 *          capacities, describe the scene — using the CLI's own `core/`, so
 *          what the canvas shows is what the firmware would be generated from.
 *          There is no fast path: every run takes every step.
 * Description: `runTextPipeline` is synchronous and pure apart from the timer.
 *              The scene follows EDITOR-DESIGN §3.8's states:
 *              - **Valid:** the scene.
 *              - **Well-formed but invalid:** the scene too, *if it can still
 *                be described* — an overflow, say, leaves a model the emitter
 *                can describe, so the canvas stays live and the caller hatches
 *                the elements the errors are in. The emitter's contract is a
 *                validated model, and it throws for one it cannot describe;
 *                that is caught here and means no scene (unbuildable), never a
 *                failed run.
 *              - **Not well-formed:** no scene is attempted: a document that
 *                does not parse leaves a partial model, and a scene of it
 *                would draw a screen the text does not hold.
 *              With no scene the caller keeps the last good frame, dimmed.
 *              Each stage is timed with `performance.now()` and recorded as a
 *              `performance.mark`, so a keystroke measurement can attribute a slow
 *              keystroke to the stage that spent it.
 *
 *              Alongside the scene it returns the active screen's hit targets
 *              — each drawn element's device-space rectangle, in draw order,
 *              from the same placement the scene emitter uses — and each
 *              selectable element's rectangle by name, for hit-testing and the
 *              selection overlay; and each element's rectangle in its
 *              container's coordinates, for the property panel's Detach. A
 *              composite's children are targets of the instance written in
 *              the screen, never of their own names.
 *
 *              It resolves against the active target (`pickTarget`): the one
 *              the status bar chose, else the first. A target with no display
 *              yet builds no scene (`noDisplay`): there is no panel to draw on.
 *
 *              And each element's collection storage on the active screen
 *              (§9.2), by name: the bytes §18 reports for its `<data>`, from
 *              the same capacities the scene's storage is described from, so
 *              the property panel states the figure the build allocates.
 *
 *              In widget context (ui_spec §7.2) — the active file is a
 *              widget manifest — the canvas shows that widget, not a screen:
 *              the project is still parsed, resolved and validated whole, so
 *              Problems is the project's, and then `previewWidget()` draws the
 *              widget in its frame (`WidgetFrames`: a usage, else a free
 *              frame), through the same pipeline, as a synthetic screen. The
 *              frame's scene is the scene; its elements, located in the
 *              manifest, are the targets and rectangles, by their names in
 *              the manifest's `<view>`, so every gesture edits the manifest;
 *              its diagnostics join the project's, each reported once. The
 *              frames on offer are the widget's usages, its saved frames
 *              (`samples/widget-previews.json`, checked here against the model
 *              like a sample set, its problems joining the sets'), and the
 *              free frame. A saved frame is a fixed size, so an element placed
 *              past its edge is reported, as on a screen; so is one past the
 *              free frame's edge even at the frame cap, which no growth can
 *              fix (an overflow below the cap is not: the frame grows). A frame's
 *              collections (`previewCollections()`) take rows: a usage the
 *              active sample set's rows for that instance, so it previews
 *              exactly as its screen does (with the static children written in
 *              it); a saved frame its rows in the file, with any unwritten
 *              edits over them; the free frame the rows this browser keeps.
 *              They reach the canvas as a sample set's do, through
 *              `collectionData` and the editor's fill path, checked first so
 *              the bridge never refuses one.
 *
 *              It also returns the subjects' declared values, which the
 *              caller applies after every scene, since a rebuild clears them.
 *              And it checks every sample set among the texts against the
 *              model it just built (`samples/sample-set.ts`), returning their
 *              problems and, for the active set, the subject values with the
 *              set's over them and the drawn screen's rows: what the canvas
 *              shows with that set. With no set active they are the declared
 *              values and no rows, so the canvas is as it was.
 *
 * Exports:
 * - Rect:                  A device-space rectangle
 * - CompiledAssets:        The fonts and images compileProjectAssets() produced
 * - SampleSetResolver:     The set a screen file shows
 * - TextPipelineInput:     Texts, cache, assets and the active screen
 * - TextPipelineResult:    Diagnostics, scene, hit targets, placements, storage and stage timings
 * - TEXT_STAGES:           The stages, in order
 * - runTextPipeline():     One run
 * - activeScreenName():    The screen a file shows, or the project's first
 * - FreeFrame:             A widget's free frame: its size and prop values
 * - WidgetContext:         The widget the canvas shows in widget context, and its frames
 * - savedFrameLabel():     A saved frame as an overflow in it names it
 * - capFrameLabel():       The free frame at the cap, as an overflow in it names it
 * - widgetOfFile():        The widget a manifest file declares, if any
 * - frameChoiceOf():       The choice that draws a widget context's frame again
 * - frameCollections():    A frame's collections, sized for its prop values
 * - frameCollectionData(): A widget context's rows, as `applyCollectionData` takes them
 */

import type { CompileProjectAssetsResult } from '@u8g2gl/core/assets/index.js';
import { checkProject, finaliseDiagnostics, GENERATE_REFUSAL_POLICY } from '@u8g2gl/core/generator/index.js';
import { describeScenes } from '@u8g2gl/core/generator/emit/scene.js';
import { placeScreen, type Placement } from '@u8g2gl/core/generator/emit/screen-model.js';
import {
  computeCapacities,
  realiseScreens,
  type CollectionStorage,
  type RealisedElement,
  type RealisedScreen,
} from '@u8g2gl/core/realise/index.js';
import { createScreenPipeline, drawnExtent, findOrientedDisplay } from '@u8g2gl/core/resolver/index.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import type { ProjectModel } from '@u8g2gl/core/generator/check-project.js';
import { enumInitialIndex, isEnumSubject, type Globals } from '@u8g2gl/core/schema/globals.js';
import type { ProjectModelCache } from '../project/project-model';
import { pickTarget } from '../project/active-target';
import type { Target } from '@u8g2gl/core/schema/project.js';
import type { HitTarget } from '../selection/hit-test';
import {
  checkSampleSet,
  cleanRows,
  collectionDataJson,
  isSampleSetPath,
  NO_SAMPLES,
  readSampleSetDocument,
  sampleValuesJson,
  type AppliedSampleSet,
  type SampleRow,
} from '../samples/sample-set';
import { blocksOf, sampleShapeOf, type SampleShape } from '../samples/sample-shape';
import {
  clampFrame,
  contentExtent,
  PREVIEW_SCREEN_NAME,
  previewCollections,
  SELF_ROWS_KEY,
  previewFrameCap,
  previewWidget,
  widgetUsages,
  type ContentExtent,
  type PreviewElement,
  type WidgetFrame,
  type WidgetUsage,
} from '@u8g2gl/core/preview/index.js';
import { classifyProjectFile } from '../project/project-model';
import { usageKey, type FrameChoice } from '../project/widget-frames';
import {
  checkWidgetPreviews,
  missingRequired,
  previewShapeOf,
  requiredText,
  WIDGET_PREVIEWS_PATH,
  type FrameCollection,
  type SavedFrame,
  type WidgetPreviewsCheck,
} from '../samples/widget-previews';
import type { StaticChild } from '@u8g2gl/core/schema/widget-node.js';
import { screenHasViews } from '../canvas/layout-only';

/** A device-space rectangle. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What `compileProjectAssets()` produced: the scene's fonts and images. */
export type CompiledAssets = CompileProjectAssetsResult;

/** The project path of the sample set a screen file shows, if any (ui_spec §11.4). */
export type SampleSetResolver = (screenFile: string | undefined) => string | undefined;

/** Everything one run needs. */
export interface TextPipelineInput {
  /** Every project document's current text, by project-relative path. */
  readonly texts: ReadonlyMap<string, string>;
  /** Parses reused across runs. */
  readonly cache: ProjectModelCache;
  /** The project's compiled fonts and images; undefined until compiled once. */
  readonly assets: CompiledAssets | undefined;
  /** The file whose screen the canvas shows, if it is a screen. */
  readonly activeFile: string | undefined;
  /**
   * The name of the target to resolve against, as the status bar's switcher
   * chose it (`project/active-target.ts`); the first target when absent or
   * not declared.
   */
  readonly targetName?: string | undefined;
  /**
   * The project path of the sample set the canvas shows
   * (`samples/active-sample-set.ts`); none, or a path not among the texts,
   * draws the declared values only. A function names the set per screen file
   * (ui_spec §11.4: each screen has its own choice), and is asked for the
   * screen drawn, or for a widget's usage, the screen that usage is in.
   */
  readonly sampleSet?: string | SampleSetResolver | undefined;
  /**
   * The frame chosen for a widget (`WidgetFrames`), by tag; read only when the
   * active file is a widget manifest. None opens it on its first usage, else
   * a free frame at the frame cap.
   */
  readonly frameOf?: ((widget: string) => FrameChoice | undefined) | undefined;
  /**
   * A widget's free frame as last chosen (`WidgetFrames.freeOf()`), kept while
   * a usage or a saved frame is shown; none is the frame cap with the defaults.
   */
  readonly freeOf?: ((widget: string) => FrameChoice | undefined) | undefined;
}

/** The free frame's size, values and rows, as the toolbar and the panel edit them. */
export interface FreeFrame {
  readonly width: number;
  readonly height: number;
  /** Values the author gave, by prop; a prop not here takes its default. */
  readonly values: Readonly<Record<string, string>>;
  /** Rows by collection key; a collection not here draws none. */
  readonly rows?: Readonly<Record<string, readonly unknown[]>>;
}

/** The widget the canvas shows in widget context, and the frames it can be shown in. */
export interface WidgetContext {
  /** The widget's tag. */
  readonly tag: string;
  /** Its manifest, where its elements are written. */
  readonly file: string;
  /** Whether it has a `<view>`, so its layout can be edited; a widget drawn by C++ alone has none. */
  readonly hasView: boolean;
  /** Every usage in the project, in document order (`widgetUsages()`). */
  readonly usages: readonly WidgetUsage[];
  /** The usage drawn, by `usageKey()`; undefined when a saved or the free frame is. */
  readonly usage: string | undefined;
  /** Its saved frames that check clean, in the file's order. */
  readonly saved: readonly SavedFrame[];
  /** The saved frame drawn, by name; undefined when a usage or the free frame is. */
  readonly savedFrame: string | undefined;
  /**
   * Prop values edited on the saved frame drawn and not yet written, by prop
   * name; empty when it shows exactly what is saved, or no saved frame is drawn.
   */
  readonly edits: Readonly<Record<string, string>>;
  /** The frame's collections, in document order, each with its `<data>` sized for the frame. */
  readonly collections: readonly FrameCollection[];
  /**
   * The frame's rows by collection key, as held: a usage's from the active
   * sample set (`.` only, for an instance written in a screen), a saved
   * frame's from the file with its unwritten edits over them, the free
   * frame's as this browser keeps them. Unchecked: the grids show them as
   * written, and only rows that check clean are drawn.
   */
  readonly rows: Readonly<Record<string, readonly unknown[]>>;
  /** Rows edited on the saved frame drawn and not yet written, by collection key. */
  readonly rowEdits: Readonly<Record<string, readonly unknown[]>>;
  /** The static children of the usage drawn, which its preview carries; none for any other frame. */
  readonly staticChildren: readonly StaticChild[];
  /**
   * The props the widget requires and gives no default for, that the frame
   * drawn leaves out; empty for a usage, which the project's own checks cover.
   */
  readonly missing: readonly string[];
  /**
   * Why the frame drawn is not drawn, nor run: it leaves out a required prop
   * with no default. Undefined when it can be.
   */
  readonly frameRefusal: string | undefined;
  /** The free frame: as chosen, or the frame cap with the defaults. */
  readonly free: FreeFrame;
  /** The frame drawn, after the cap. */
  readonly frame: WidgetFrame;
  /** The largest frame the project's targets allow. */
  readonly cap: WidgetFrame;
  /** Each declared prop's value in the frame drawn, defaults included, in declaration order. */
  readonly values: ReadonlyMap<string, string>;
  /**
   * How far the widget's elements reach in the frame drawn (`contentExtent()`):
   * what grows a free frame after a canvas edit. Nothing reaches before the
   * preview is built.
   */
  readonly content: ContentExtent;
}

/** No reach: a widget whose preview could not be built. */
const NO_CONTENT: ContentExtent = { right: 0, bottom: 0, anchored: { horizontal: false, vertical: false } };

/** One run's outcome. */
export interface TextPipelineResult {
  /** The project model the run was of. */
  readonly model: ProjectModel;
  /** The target the run was resolved and validated against; undefined when the project declares none. */
  readonly target: Target | undefined;
  /** Every diagnostic, deduplicated and sorted (`checkProject`'s order). */
  readonly diagnostics: readonly Diagnostic[];
  readonly errors: number;
  /**
   * The scene as JSON text; undefined when a document is not well-formed or
   * the errors standing leave a model the emitter cannot describe.
   */
  readonly scene: string | undefined;
  /** False while any project document is not well-formed XML (§3.8). */
  readonly wellFormed: boolean;
  /**
   * The screen shown; undefined if the project has none. In widget context
   * ({@link widget} set) it is the synthetic `PREVIEW_SCREEN_NAME`, which no
   * file holds.
   */
  readonly screen: string | undefined;
  /**
   * The file whose element names the frame's targets carry: the screen's
   * file, or in widget context the widget's manifest.
   */
  readonly screenFile: string | undefined;
  /** The target display's size after its rotation, if the catalogue knows it. */
  readonly display: { readonly width: number; readonly height: number } | undefined;
  /**
   * True when a screen is shown and the active target has no display yet
   * (`setup` not written, design_spec §5.1): no scene is built, because there
   * is no panel to draw on, and the canvas offers the display picker instead.
   * False in widget context, which draws in a frame of its own.
   */
  readonly noDisplay: boolean;
  /**
   * Each selectable element's rectangle on `screen`, by the name written in
   * the screen: an element's own, or for a composite instance with none, the
   * box around what it draws.
   */
  readonly bounds: ReadonlyMap<string, Rect>;
  /**
   * Each element written in `screen` with a rectangle of its own, in its
   * container's coordinates: the literals its `x`, `y`, `width` and `height`
   * evaluate to, which the property panel's Detach writes (EDITOR-DESIGN §3.5).
   */
  readonly placed: ReadonlyMap<string, Rect>;
  /** What a click on `screen` can hit, in draw order. */
  readonly targets: readonly HitTarget[];
  /**
   * Each element `screen` draws, by its identifier in the scene, to the name
   * written in the screen it belongs to: itself, or the outermost composite
   * instance it was expanded through. How a name the author can see (a row,
   * a selection) reaches the scene elements drawn for it.
   */
  readonly drawnBy: ReadonlyMap<string, string>;
  /**
   * Each element written in `screen`'s placement — its manifest, its model in
   * device coordinates and its container's corner — by name: what the canvas
   * reads to know which attributes place an element and where a default puts
   * it. A composite instance drawn only through its children has none.
   */
  readonly placements: ReadonlyMap<string, Placement>;
  /**
   * Each object on `screen` with `<data>`, by name, to its collections'
   * storage in declaration order ([Q-19], §9.2): exactly the blocks the build
   * allocates and §18 reports. An element whose block cannot be sized has
   * none here, and a problem says why.
   */
  readonly storage: ReadonlyMap<string, readonly CollectionStorage[]>;
  /**
   * Each subject's declared initial value, as the `{ name: value }` JSON
   * `applySampleData` takes: the frame the firmware draws at boot. A test run
   * applies these; the canvas applies `sampleValues`.
   */
  readonly subjectValues: string;
  /** What a sample set can hold for this model: its subjects and collection instances. */
  readonly sampleShape: SampleShape;
  /**
   * Every sample set's problems, by set file and JSON path. Kept apart from
   * `diagnostics`: a set is never compiled, so its problems neither block a
   * build nor hatch the canvas.
   */
  readonly sampleProblems: readonly Diagnostic[];
  /** What of the active set checks clean; nothing when none is active. */
  readonly sampleApplied: AppliedSampleSet;
  /**
   * The screen file whose sample set the frame draws with: the screen drawn,
   * or in widget context the drawn usage's screen, else the widget's file.
   */
  readonly sampleScreen: string | undefined;
  /**
   * The `applySampleData` JSON the canvas draws with: `subjectValues`, with
   * the active set's values over them.
   */
  readonly sampleValues: string;
  /**
   * The active set's rows for the drawn screen, as `applyCollectionData`
   * takes them; undefined when it has none for that screen.
   */
  readonly collectionData: string | undefined;
  /** Milliseconds per stage, in {@link TEXT_STAGES} order. */
  readonly timings: Readonly<Record<TextStage, number>>;
  /** The widget the canvas shows, in widget context; undefined while a screen is shown. */
  readonly widget: WidgetContext | undefined;
  /**
   * Whether the screen drawn holds a layout + C++ widget (design_spec §6.5),
   * whose class the canvas runs over its layout: when the toolbar offers
   * Layout only (ui_spec §7.2).
   */
  readonly views: boolean;
}

/** The text pipeline's stages, in the order a run takes them. */
export const TEXT_STAGES = ['parse', 'resolve', 'realise', 'validate', 'scene'] as const;

/** One stage name. */
export type TextStage = (typeof TEXT_STAGES)[number];

/**
 * @brief Runs the text pipeline once over the project's current texts.
 *
 * @param input The texts, the parse cache, the compiled assets and the active file.
 * @return Diagnostics, and a scene when the project has no error.
 */
export function runTextPipeline(input: TextPipelineInput): TextPipelineResult {
  const timings = { parse: 0, resolve: 0, realise: 0, validate: 0, scene: 0 };
  let started = performance.now();
  const lap = (stage: TextStage): void => {
    const now = performance.now();
    timings[stage] = now - started;
    performance.mark(`u8g2gl:${stage}`);
    started = now;
  };

  // --- Step 1: Parse, reusing every document whose text did not change ---
  const model: ProjectModel = input.cache.build(input.texts);
  lap('parse');

  // --- Step 2: Expand and resolve once, against the target's display ---
  // Oriented by the target's rotation (design_spec §5.1): an R1 panel lays
  // out, and is drawn, portrait.
  const target = pickTarget(model.project.targets, input.targetName);
  const display = findOrientedDisplay(target, model.catalogue);
  const pipeline = createScreenPipeline({
    globals: model.globals,
    screens: model.screens,
    manifests: model.manifests,
    ...(display !== undefined ? { display } : {}),
  });
  // Resolution is lazy in the pipeline; touching it here keeps its cost in
  // this stage rather than in whichever later stage first asks.
  void pipeline.resolution.screens;
  lap('resolve');

  // --- Step 3: Decide what each element becomes ---
  const realisation = realiseScreens({ globals: model.globals, manifests: model.manifests, expansion: pipeline.expansion });
  lap('realise');

  // --- Step 4: Validate exactly this model, as generate does ---
  const checked = checkProject(model, GENERATE_REFUSAL_POLICY, target, pipeline, realisation);
  // In widget context the widget's own diagnostics come through its preview
  // too, so a widget no screen uses still has them; one the template fixes
  // reads word for word as the project's run reports it, and is kept once.
  const tag = widgetOfFile(model, input.activeFile);
  const previews = savedFramesOf(input.texts, model);
  const setFor: SampleSetResolver = typeof input.sampleSet === 'function' ? input.sampleSet : () => input.sampleSet as string | undefined;
  const setRows = activeSetRows(input.texts, setFor);
  const framed =
    tag === undefined || input.activeFile === undefined
      ? undefined
      : widgetContext(model, pipeline, tag, input.activeFile, input.frameOf?.(tag), input.freeOf?.(tag), previews.frames.get(tag) ?? [], setRows);
  const frameLabel = framed === undefined ? undefined : reportedFrameLabel(framed);
  const preview =
    framed === undefined
      ? undefined
      : previewWidget({
          model,
          widget: framed.tag,
          frame: framed.frame,
          values: framed.values,
          target,
          assets: input.assets,
          generator: 'designer',
          staticChildren: framed.staticChildren,
          ...(frameLabel !== undefined ? { frameLabel } : {}),
        });
  const context: WidgetContext | undefined = framed === undefined ? undefined : { ...framed, content: preview === undefined ? NO_CONTENT : contentExtent(preview) };
  const atCap = framed !== undefined && preview?.frameOverflow === true && frameLabel === undefined ? capOverflow(model, framed, target) : [];
  const diagnostics = finaliseDiagnostics([...checked.diagnostics, ...(preview?.diagnostics ?? []), ...atCap, ...(input.assets?.diagnostics ?? [])]);
  lap('validate');

  // --- Step 5: The scene, for any well-formed model the emitter can describe ---
  const screen = context !== undefined ? PREVIEW_SCREEN_NAME : activeScreenName(model, input.activeFile);
  const screenIndex = context !== undefined ? -1 : model.screens.findIndex((s) => s.name === screen);
  const wellFormed = !diagnostics.diagnostics.some((d) => d.code === DIAGNOSTIC_CODES.MALFORMED_XML);
  // A target with no display yet has no panel to draw a screen on.
  const noDisplay = context === undefined && target !== undefined && target.setup === '';
  let scene: string | undefined;
  let views = false;
  let bounds: ReadonlyMap<string, Rect> = new Map();
  let placed: ReadonlyMap<string, Rect> = new Map();
  let targets: readonly HitTarget[] = [];
  let placements: ReadonlyMap<string, Placement> = new Map();
  let drawnBy: ReadonlyMap<string, string> = new Map();
  let storage: ReadonlyMap<string, readonly CollectionStorage[]> = new Map();
  if (wellFormed && preview !== undefined) {
    // Widget context: the preview's scene, and its elements by manifest name.
    // A frame that leaves out a required prop is not drawn: what it would
    // draw is not what any instance draws, and a test run could not build it.
    scene = preview.scene === undefined || context?.frameRefusal !== undefined ? undefined : JSON.stringify(preview.scene);
    views = scene !== undefined && screenHasViews(preview.scene, PREVIEW_SCREEN_NAME);
    if (scene !== undefined) ({ bounds, placed, targets, placements, drawnBy } = selectable(previewSteps(preview.elements)));
  } else if (wellFormed && context === undefined && target !== undefined && !noDisplay && input.assets !== undefined) {
    try {
      const capacities = computeCapacities({
        globals: model.globals,
        screens: realisation.screens,
        resolved: pipeline.resolution.screens,
        manifests: model.manifests,
      });
      storage = storageByName(capacities.collections, screen);
      const described = describeScenes({
        project: {
          project: model.project,
          globals: model.globals,
          screens: model.screens,
          capacities,
          manifests: model.manifests,
          images: input.assets.images,
          compiledFonts: input.assets.fonts,
          bdfLicenceFiles: new Map(),
          stamp: '',
        },
        realised: realisation.screens,
        resolved: pipeline.resolution.screens,
        manifests: model.manifests,
        generated: { source: 'u8g2gl.xml', schema: model.project.schema, generator: 'designer', target: target.name },
      });
      scene = JSON.stringify(described);
      views = screenHasViews(described, screen);
      const realised = realisation.screens[screenIndex];
      const resolved = pipeline.resolution.screens[screenIndex];
      if (realised !== undefined && resolved !== undefined) {
        ({ bounds, placed, targets, placements, drawnBy } = selectable(screenSteps(realised, placeScreen(realised, resolved, model.manifests).placements)));
      }
    } catch (error) {
      // Only a model with errors may be refused: the emitter refusing a valid
      // one is a defect, which must not pass for the "unbuildable" state.
      if (diagnostics.errors === 0) throw error;
      scene = undefined;
      views = false;
      bounds = new Map();
      placed = new Map();
      targets = [];
      placements = new Map();
      drawnBy = new Map();
      storage = new Map();
    }
  }
  lap('scene');

  // --- Step 6: Every sample set against this model, and the active one's data ---
  // After the timed stages: a set is checked against the model, and so
  // depends on all of them, but it never changes the scene.
  const sampleShape = sampleShapeOf(model);
  const sampleProblems: Diagnostic[] = [...previews.problems];
  let sampleApplied = NO_SAMPLES;
  const screenFile = context !== undefined ? context.file : model.screens[screenIndex]?.loc?.file;
  const sampleScreen = context !== undefined ? (context.usages.find((usage) => usageKey(usage) === context.usage)?.screenFile ?? context.file) : screenFile;
  const activeSet = setFor(sampleScreen);
  for (const [path, text] of input.texts) {
    if (!isSampleSetPath(path)) continue;
    const check = checkSampleSet(path, text, sampleShape);
    sampleProblems.push(...check.problems);
    if (path === activeSet) sampleApplied = check.applied;
  }
  const subjectValues = declaredValues(model.globals);

  return {
    model,
    target,
    diagnostics: diagnostics.diagnostics,
    errors: diagnostics.errors,
    scene,
    wellFormed,
    screen,
    screenFile,
    display: preview !== undefined ? { ...preview.frame } : display === undefined ? undefined : { width: display.width, height: display.height },
    noDisplay,
    bounds,
    placed,
    targets,
    placements,
    drawnBy,
    storage,
    subjectValues,
    sampleShape,
    sampleProblems,
    sampleApplied,
    sampleScreen,
    sampleValues: sampleValuesJson(subjectValues, sampleApplied, sampleShape.subjects),
    // A widget's frame fills its own collections, by identifier, as a screen's are filled.
    collectionData: context !== undefined ? frameCollectionData(context) : collectionDataJson(sampleApplied, screenFile),
    timings,
    widget: context,
    views,
  };
}

/**
 * @brief The screen the canvas shows: the one in `activeFile`, else the first.
 *
 * @param model      The project model.
 * @param activeFile The editor's active file, if any.
 */
export function activeScreenName(model: ProjectModel, activeFile: string | undefined): string | undefined {
  const own = activeFile === undefined ? undefined : model.screens.find((s) => s.loc?.file === activeFile);
  return (own ?? model.screens[0])?.name;
}

/**
 * @brief The widget a manifest file declares, when the file is a project
 *        widget manifest the registry has: what puts the canvas in widget
 *        context (ui_spec §7.2).
 *
 * @param model The project model.
 * @param file  The active file, if any.
 * @return The widget's tag, or undefined for any other file.
 */
export function widgetOfFile(model: ProjectModel, file: string | undefined): string | undefined {
  if (file === undefined || classifyProjectFile(file) !== 'widget') return undefined;
  return model.manifests.tags.find((tag) => {
    const manifest = model.manifests.get(tag);
    return manifest?.origin === 'project' && manifest.loc?.file === file;
  });
}

/**
 * @brief The frame choice that draws a widget context's frame again: its
 *        usage, or its free frame. For a second run of the same texts, such
 *        as an insert's check, which must judge the frame the canvas shows.
 */
export function frameChoiceOf(context: WidgetContext): FrameChoice {
  if (context.usage !== undefined) return { kind: 'usage', key: context.usage };
  if (context.savedFrame !== undefined) {
    return {
      kind: 'saved',
      name: context.savedFrame,
      ...(Object.keys(context.edits).length > 0 ? { edits: context.edits } : {}),
      ...(Object.keys(context.rowEdits).length > 0 ? { rowEdits: context.rowEdits } : {}),
    };
  }
  return { kind: 'free', ...context.free };
}

/**
 * @brief A saved frame as an overflow in it names it, closing the
 *        diagnostic's instantiation chain: `the saved frame 'narrow' of
 *        <status_bar>, 96×12`.
 */
export function savedFrameLabel(tag: string, name: string, frame: WidgetFrame): string {
  return `the saved frame '${name}' of <${tag}>, ${frame.width}×${frame.height}`;
}

/**
 * @brief A frame's collections, by the prop values it binds: each element of
 *        its preview that takes rows, with its `<data>` sized for the frame.
 *
 * @param model  The project model.
 * @param widget The widget's tag.
 * @param values The frame's prop values; a prop not given takes its default.
 */
export function frameCollections(model: ProjectModel, widget: string, values: ReadonlyMap<string, string>): FrameCollection[] {
  return previewCollections(model, widget, values).map((c) => ({ key: c.key, tag: c.tag, identifier: c.identifier, blocks: blocksOf(c.node, model) }));
}

/**
 * @brief A widget context's rows as `applyCollectionData` takes them,
 *        `{ "<identifier>": { "<data>": [rows] } }`: each collection with one
 *        `<data>` and rows, only the rows that check clean; undefined when
 *        none has any, so a frame without rows is drawn as before.
 */
export function frameCollectionData(context: Pick<WidgetContext, 'collections' | 'rows'>): string | undefined {
  const data: Record<string, Record<string, readonly SampleRow[]>> = {};
  for (const collection of context.collections) {
    const block = collection.blocks[0];
    const rows = context.rows[collection.key];
    if (block === undefined || collection.blocks.length > 1 || rows === undefined) continue;
    data[collection.identifier] = { [block.name]: cleanRows(rows, block) };
  }
  return Object.keys(data).length === 0 ? undefined : JSON.stringify(data);
}

/**
 * @brief The free frame at the frame cap as an overflow names it: an element
 *        past that frame's edge is past every frame the free frame can grow to.
 */
export function capFrameLabel(tag: string, cap: WidgetFrame): string {
  return `the free frame of <${tag}> at the frame cap, ${cap.width}×${cap.height}`;
}

// reportedFrameLabel
// The frame drawn as an overflow in it is reported, when one is: a saved
// frame, which is a fixed size, and the free frame at the cap, which cannot
// grow. A usage's overflow is the project's own, reported at the screen; the
// free frame below the cap grows to fit, so its overflow is not reported.
//   framed — the widget context, before its content is measured
function reportedFrameLabel(framed: Omit<WidgetContext, 'content'>): string | undefined {
  if (framed.savedFrame !== undefined) return savedFrameLabel(framed.tag, framed.savedFrame, framed.frame);
  if (framed.usage !== undefined) return undefined;
  return framed.frame.width === framed.cap.width && framed.frame.height === framed.cap.height ? capFrameLabel(framed.tag, framed.cap) : undefined;
}

// capOverflow
// The overflows a free frame below the cap would still have at the cap: what
// no growth can fix, so it is reported at the element's line (ui_spec §7.2).
// Only asked when the free frame itself has an overflow, so a preview with
// none costs nothing more; the cap's preview describes no scene.
//   model  — the project model
//   framed — the widget context, on the free frame
//   target — the active target
function capOverflow(model: ProjectModel, framed: Omit<WidgetContext, 'content'>, target: Target | undefined): readonly Diagnostic[] {
  const frameLabel = capFrameLabel(framed.tag, framed.cap);
  const atCap = previewWidget({ model, widget: framed.tag, frame: framed.cap, values: framed.values, target, frameLabel });
  return atCap.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.OUT_OF_BOUNDS && d.message.includes(frameLabel));
}

// savedFramesOf
// The saved-frames file among the texts, checked against this model: its
// problems, and each widget's frames that check clean. A missing file is no
// frames and no problem. A frame's collections are looked up once per widget
// and set of values, since several frames often share them.
//   texts — every document's current text
//   model — the project model
function savedFramesOf(texts: ReadonlyMap<string, string>, model: ProjectModel): WidgetPreviewsCheck {
  const text = texts.get(WIDGET_PREVIEWS_PATH);
  if (text === undefined) return { problems: [], frames: new Map() };
  const looked = new Map<string, readonly FrameCollection[]>();
  const collectionsOf = (widget: string, values: Readonly<Record<string, string>>): readonly FrameCollection[] => {
    const key = JSON.stringify([widget, values]);
    const found = looked.get(key) ?? frameCollections(model, widget, new Map(Object.entries(values)));
    looked.set(key, found);
    return found;
  };
  return checkWidgetPreviews(text, { ...previewShapeOf(model), collectionsOf });
}

// activeSetRows
// A lookup of the rows of the set active on one screen file for one of its
// elements, as written; undefined when no set is active there, the set does
// not parse, or it has none for that element.
//   texts  — every document's current text
//   setFor — the active set's path for a screen file, if any
function activeSetRows(texts: ReadonlyMap<string, string>, setFor: SampleSetResolver): (file: string | undefined, element: string) => readonly unknown[] | undefined {
  return (file, element) => {
    const path = file === undefined ? undefined : setFor(file);
    const text = path === undefined ? undefined : texts.get(path);
    const rows = file === undefined || text === undefined ? undefined : readSampleSetDocument(text)?.rows[file]?.[element];
    return Array.isArray(rows) ? rows : undefined;
  };
}

// widgetContext
// The frame a widget is drawn in (ui_spec §7.2): the chosen usage, when it
// has a resolved size; the chosen saved frame; the free frame, as chosen or
// at the frame cap (the largest display the targets declare) with every prop
// at its default; and with no choice, or one nothing has any more, the first
// sized usage, else the free frame. The values drawn are the usage's
// arguments, or the saved frame's (with its unwritten edits over them) or the
// free frame's, over the defaults.
//   model    — the project model
//   pipeline — the project's pipeline, for the usages and their sizes
//   tag      — the widget
//   file     — its manifest
//   choice   — the author's choice for this widget, if any
//   lastFree — its free frame as last chosen, if any
//   saved    — its saved frames that check clean
//   setRows  — the active sample set's rows for an element of a screen file
function widgetContext(
  model: ProjectModel,
  pipeline: ReturnType<typeof createScreenPipeline>,
  tag: string,
  file: string,
  choice: FrameChoice | undefined,
  lastFree: FrameChoice | undefined,
  saved: readonly SavedFrame[],
  setRows: (file: string | undefined, element: string) => readonly unknown[] | undefined,
): Omit<WidgetContext, 'content'> {
  // --- Step 1: The usages that can be drawn, and the cap ---
  const usages = widgetUsages(pipeline, model.manifests, tag);
  const sized = usages.filter((usage) => usage.width !== undefined && usage.height !== undefined);
  const cap = previewFrameCap(model);
  const manifest = model.manifests.get(tag);
  const props = manifest?.declared.api.props ?? [];

  // --- Step 2: The free frame, as chosen (now or last) or at the frame cap ---
  const freeChoice = choice?.kind === 'free' ? choice : lastFree?.kind === 'free' ? lastFree : undefined;
  const free: FreeFrame =
    freeChoice !== undefined
      ? { width: freeChoice.width, height: freeChoice.height, values: freeChoice.values, ...(freeChoice.rows !== undefined ? { rows: freeChoice.rows } : {}) }
      : { ...cap, values: {} };

  // --- Step 3: The frame drawn: the chosen usage or saved frame, the first usage, or the free frame ---
  const savedChoice = choice?.kind === 'saved' ? saved.find((frame) => frame.name === choice.name) : undefined;
  const edits = choice?.kind === 'saved' && savedChoice !== undefined ? (choice.edits ?? {}) : {};
  const chosen =
    choice?.kind === 'free' || savedChoice !== undefined
      ? undefined
      : (sized.find((usage) => choice?.kind === 'usage' && usageKey(usage) === choice.key) ?? sized[0]);
  const values = new Map<string, string>();
  let missing: readonly string[] = [];
  if (chosen !== undefined) {
    for (const prop of props) {
      const value = chosen.values.get(prop.name);
      if (value !== undefined) values.set(prop.name, value);
    }
  } else {
    const given = savedChoice !== undefined ? { ...savedChoice.values, ...edits } : free.values;
    missing = missingRequired({ props }, given);
    for (const prop of props) {
      const value = given[prop.name] ?? prop.default;
      if (value !== undefined && value !== '') values.set(prop.name, value);
    }
  }
  const frame = clampFrame(chosen !== undefined ? { width: chosen.width ?? 1, height: chosen.height ?? 1 } : (savedChoice ?? free), cap);

  // --- Step 4: The frame's collections, and their rows from where the frame keeps them ---
  // A sample set addresses only an instance written in a screen, by its name.
  const rowEdits = choice?.kind === 'saved' && savedChoice !== undefined ? (choice.rowEdits ?? {}) : {};
  const fromSet = chosen !== undefined && chosen.chain.length === 1 ? setRows(chosen.screenFile, chosen.chain[0] ?? '') : undefined;
  const rows: Readonly<Record<string, readonly unknown[]>> =
    chosen !== undefined ? (fromSet !== undefined ? { [SELF_ROWS_KEY]: fromSet } : {}) : savedChoice !== undefined ? { ...savedChoice.rows, ...rowEdits } : (free.rows ?? {});
  return {
    tag,
    file,
    hasView: manifest?.view !== undefined,
    usages,
    usage: chosen === undefined ? undefined : usageKey(chosen),
    saved,
    savedFrame: savedChoice?.name,
    edits,
    collections: frameCollections(model, tag, values),
    rows,
    rowEdits,
    staticChildren: chosen?.staticChildren ?? [],
    missing,
    frameRefusal: missing.length === 0 ? undefined : `${savedChoice !== undefined ? `the saved frame '${savedChoice.name}'` : 'the free frame'} ${requiredText(missing)}`,
    free,
    frame,
    cap,
    values,
  };
}

// storageByName
// One screen's collections, grouped by the element they belong to, in
// declaration order: what the panel's RAM line reads for a selection.
//   collections — every sized block, from the capacities
//   screen      — the drawn screen's name
function storageByName(
  collections: readonly CollectionStorage[],
  screen: string | undefined,
): ReadonlyMap<string, readonly CollectionStorage[]> {
  const byName = new Map<string, CollectionStorage[]>();
  for (const block of collections) {
    if (block.screen !== screen) continue;
    const blocks = byName.get(block.element.identifier) ?? [];
    blocks.push(block);
    byName.set(block.element.identifier, blocks);
  }
  return byName;
}

// declaredValues
// The subjects' declared `value`s as JSON for applySampleData: numbers for int
// and time, an enum's index, booleans for bool, text otherwise. An undeclared value is left out,
// so the subject keeps the runtime default the scene gave it.
//   globals — the project's globals
function declaredValues(globals: Globals): string {
  const values: Record<string, string | number | boolean> = {};
  for (const subject of globals.subjects ?? []) {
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

/** One drawn element, as {@link selectable} reads it. */
interface DrawnStep {
  /** Its identifier in the scene. */
  readonly identifier: string;
  /** The element written in the shown file it belongs to; empty for none. */
  readonly name: string;
  /** Whether it is that element itself, rather than drawn inside it. */
  readonly own: boolean;
  readonly placement: Placement | undefined;
}

// screenSteps
// A screen's draw order as drawn steps: each element belongs to the element
// written in the screen, itself or the outermost composite instance it was
// expanded through (ui_spec §8: a hit on a composite's child selects the
// instance).
//   realised   — the active screen's realisation, in draw order
//   placements — placeScreen()'s placements for it
function screenSteps(realised: RealisedScreen, placements: ReadonlyMap<RealisedElement, Placement>): DrawnStep[] {
  return realised.drawOrder.map((step) => {
    const outer = step.element.element.instantiation[0];
    return {
      identifier: step.element.identifier,
      name: outer?.identifier ?? step.element.identifier,
      own: outer === undefined,
      placement: placements.get(step.element),
    };
  });
}

// previewSteps
// A widget preview's draw order as drawn steps: each element belongs to the
// element written in the manifest's <view>, located by `previewWidget()`. The
// synthetic instance, the frame itself, belongs to none and is never a target.
//   elements — the preview's elements, in draw order
function previewSteps(elements: readonly PreviewElement[]): DrawnStep[] {
  return elements.map((element) => ({ identifier: element.identifier, name: element.name, own: element.own, placement: element.placement }));
}

// selectable
// The drawn frame's hit targets, selectable rectangles, each element's own
// rectangle in its container's coordinates (`placed`), and the placements of
// the elements written in the shown file. Each drawn element is a target of
// the element written in the shown file it belongs to. An instance's
// rectangle is its own when it has one, else the box around its children's;
// an instance has no `placed` rectangle, having no geometry attributes of its
// own to detach.
//   steps — the drawn elements, in draw order, which is the targets' order
function selectable(
  steps: readonly DrawnStep[],
): { bounds: Map<string, Rect>; placed: Map<string, Rect>; targets: HitTarget[]; placements: Map<string, Placement>; drawnBy: Map<string, string> } {
  const targets: HitTarget[] = [];
  const drawnBy = new Map<string, string>();
  const own = new Map<string, Rect>();
  const placed = new Map<string, Rect>();
  const placementsOut = new Map<string, Placement>();
  const drawn = new Map<string, Rect>();
  for (const step of steps) {
    const placement = step.placement;
    const rect = placement === undefined ? undefined : rectangleOf(placement);
    const name = step.name;
    if (name !== '') drawnBy.set(step.identifier, name);
    if (rect === undefined || name === '') continue;
    targets.push({ name, rect });
    if (step.own) {
      own.set(name, rect);
      if (placement !== undefined) {
        // Relative to the container, as the attributes are written (§7.2).
        placed.set(name, { ...rect, x: rect.x - placement.origin.x, y: rect.y - placement.origin.y });
        placementsOut.set(name, placement);
      }
    } else {
      const box = drawn.get(name);
      drawn.set(name, box === undefined ? rect : union(box, rect));
    }
  }
  const bounds = new Map(drawn);
  for (const [name, rect] of own) bounds.set(name, rect);
  return { bounds, placed, targets, placements: placementsOut, drawnBy };
}

// union
// The smallest rectangle containing both.
function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

// rectangleOf
// One placed element's device-space rectangle. A rectangle element has x, y,
// width and height once placed; a line or triangle has only endpoints, so its
// rectangle is their box, one pixel wide where the points share an axis.
// Anything else (a circle or an ellipse, placed by a centre and radii; an
// hline or vline, which has one size) is boxed by what it draws, the
// resolver's drawn extent, which reaches a radius from the centre only on the
// sides its `segments` draw, and is one pixel thick on an axis the element only
// starts on. That last path is a fallback only, so no element the first two
// box changes its rectangle. Undefined for an element with no extent on an
// axis, which nothing can hit.
//   placement — the element's placement
function rectangleOf(placement: Placement): Rect | undefined {
  const { geometry, extras } = placement.absolute;
  const x = geometry.x?.value;
  const y = geometry.y?.value;
  const width = geometry.width?.value;
  const height = geometry.height?.value;
  if (x !== undefined && y !== undefined && width !== undefined && height !== undefined) {
    return { x, y, width, height };
  }
  const xs = extras.filter((e) => e.axis === 'horizontal' && e.coordinate !== undefined).map((e) => e.coordinate?.value ?? 0);
  const ys = extras.filter((e) => e.axis === 'vertical' && e.coordinate !== undefined).map((e) => e.coordinate?.value ?? 0);
  if (xs.length === 0 || ys.length === 0) return extentRectangle(placement);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { x: left, y: top, width: Math.max(...xs) - left + 1, height: Math.max(...ys) - top + 1 };
}

// extentRectangle
// The box of pixels an element draws (`drawnExtent()`), as a rectangle;
// undefined when either axis is not known at build time or draws nothing.
//   placement — the element's placement
function extentRectangle(placement: Placement): Rect | undefined {
  const { horizontal, vertical } = drawnExtent(placement.absolute, placement.manifest);
  if (horizontal === undefined || vertical === undefined) return undefined;
  return {
    x: horizontal.min.value,
    y: vertical.min.value,
    width: horizontal.max.value - horizontal.min.value + 1,
    height: vertical.max.value - vertical.min.value + 1,
  };
}
