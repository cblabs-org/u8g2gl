/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/canvas-panel.tsx
 * Purpose: The canvas (ui_spec §8): the active screen as the editor Wasm draws
 *          it, at a chosen zoom, on dark chrome so the display bounds read as a
 *          physical panel, and where elements are selected: click, click again
 *          to cycle through overlaps, drag a marquee, Esc, and where they are
 *          moved: drag one, or nudge the selection with the arrow keys; and
 *          where a Palette tag is dropped to insert it. Every move is an edit
 *          to the text, never a position the text does not hold.
 * Description: React renders the toolbar and the two canvases' container; the
 *              pixels are drawn by `CanvasView`, which the edit loop calls
 *              directly, so a frame never passes through React; the selection
 *              gestures are `CanvasGestures`, attached to the frame element for
 *              the panel's life with the edit path they write through
 *              (`CanvasEditor`), with `StageClicks` on the dark area round
 *              it, where a click deselects, `StageView`, which zooms and
 *              pans, and the rulers (`canvas-rulers.ts`); and this component never reads the
 *              selection, so selecting or dragging re-renders none of it. The
 *              toolbar sets the zoom (`zoom-select.tsx`), the animation
 *              freeze and the Outlines toggle, which boxes every drawn
 *              element on the overlay and is remembered per browser. While
 *              the drawn screen holds a layout + C++ widget, whose class the
 *              canvas runs over its layout, it offers Layout only, which
 *              draws the layout without the class and is remembered too. It holds
 *              Save for the drawn screen (`canvas-save-button.tsx`), Undo and
 *              Redo (`history-buttons.tsx`), the align and distribute buttons
 *              (`align-toolbar.tsx`), which subscribe to
 *              the selection themselves, and Run with the last
 *              test run's verdict (`test-run-controls.tsx`), whose mismatch
 *              legend sits over the stage, and the sample-set switcher
 *              (`samples/sample-set-switcher.tsx`), and the input preview
 *              (`input-preview-controls.tsx`, §12), which runs the screen's
 *              focus ring and events on the canvas. The banner says why the
 *              frame is the last good one, or what the renderer cannot draw. While
 *              anything on the drawn screen is hidden in the designer, the
 *              toolbar says so (`design-hidden-badge.tsx`). While the
 *              active target has no display yet, the frame gives way to
 *              "Choose a display to start" (`NoDisplayPrompt`), whose button
 *              opens that target's display picker. A screen with no
 *              `<view>` gets a note under the banner with **Add `<view>`**
 *              (`MissingViewPrompt`). A scene the project's editor build is
 *              out of date for is said as such, with **Save**, which
 *              rebuilds it (`OutOfDateBanner`), never as an error in the
 *              XML. While a project file is the active file, its form covers the panel
 *              (`forms/project-form.tsx`), with the canvas still beneath.
 *
 *              In widget context (ui_spec §7.2) the canvas shows the widget
 *              whose manifest is active, in a frame: the toolbar names the
 *              widget and picks the frame (`widget-frame-picker.tsx`), and the
 *              free frame has a resize handle on its corner. Every gesture
 *              edits the manifest's `<view>`, as on a screen. The Gallery
 *              toggle shows every saved frame and usage at once in place of
 *              the single frame (`widget-gallery.tsx`), which stays mounted
 *              beneath so the loop keeps its view. A widget with no `<view>`
 *              shows a banner above its frame (`CppWidgetBanner`): it draws
 *              itself in C++ and has nothing to edit here, with **View
 *              source** for its `.cpp`. The banner is laid out above the
 *              frame, never over it, so it hides none of what the C++ draws.
 *
 * Exports:
 * - CanvasPanel:  The component
 */

import { SampleSetSwitcher } from '../samples/sample-set-switcher';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasRulers } from '../canvas/canvas-rulers';
import { CanvasView } from '../canvas/canvas-view';
import { planInsert } from '../editing/insert-element';
import { ADD_VIEW_LABEL, isMissingView } from '../editing/add-view';
import { runAddView } from '../editing/add-view-command';
import { classifyProjectFile } from '../project/project-model';
import { CANVAS_KEYS, listenForClipboard } from '../editing/clipboard-events';
import { projectNames } from '../documents/element-names';
import { CanvasGestures } from '../selection/canvas-gestures';
import { listenForMenu, type MenuRequest } from '../selection/canvas-menu';
import { StageClicks } from '../selection/stage-clicks';
import { StageView } from '../selection/stage-view';
import { AlignToolbar } from './align-toolbar';
import { CanvasNote } from './canvas-note';
import { CanvasSaveButton } from './canvas-save-button';
import { CanvasContextMenu } from './canvas-context-menu';
import { HistoryButtons } from './history-buttons';
import { DesignHiddenBadge } from './design-hidden-badge';
import { DesignLockedBadge } from './design-locked-badge';
import { TestRunControls, TestRunDiffInfo } from './test-run-controls';
import { RunHandOff } from './hand-off-screen';
import { InputPreviewControls } from './input-preview-controls';
import { FrameResizeHandle, WidgetFramePicker } from './widget-frame-picker';
import { GalleryToggle, WidgetGallery } from './widget-gallery';
import { Observable } from '../state/observable';
import { useObservable } from './use-observable';
import { ZoomSelect } from './zoom-select';
import { useWorkspace } from './workspace-context';
import { countRender } from '../perf/render-count';
import { ProjectFormHost } from '../forms/project-form';
import { declareBuiltinFont } from '../forms/form-controller';
import { groupFiles } from './explorer-groups';
import { isCppSource } from './file-actions';

/** @brief The canvas panel. */
export function CanvasPanel(): React.JSX.Element {
  countRender('CanvasPanel');
  const workspace = useWorkspace();
  const loop = workspace.loop;
  const state = useObservable(loop.frameState);
  const frozen = useObservable(loop.frozen);
  const outlines = useObservable(loop.outlines);
  const layoutOnly = useObservable(loop.layoutOnly);
  const views = useObservable(loop.views);
  const widget = useObservable(loop.widget);
  const gallery = useObservable(loop.gallery) && widget !== undefined;
  const isFramework = useObservable(workspace.wasm.isFramework);
  const area = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const surround = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const stageView = useRef<StageView | undefined>(undefined);
  const editor = workspace.canvasEditor;
  const [menuRequest] = useState(() => new Observable<MenuRequest | undefined>(undefined));
  const focusCanvas = useCallback(() => container.current?.focus({ preventScroll: true }), []);

  // --- The view and its gestures: created once, attached for the panel's life ---
  useEffect(() => {
    if (frame.current === null || overlay.current === null || container.current === null || area.current === null || stage.current === null || surround.current === null) return undefined;
    const shown = new CanvasView(frame.current, overlay.current, container.current);
    loop.attachCanvas(shown);
    // The gallery and the no-display prompt take the display's place.
    const displayShown = (): boolean => !(loop.gallery.get() && loop.widget.get() !== undefined) && loop.frameState.get().noDisplay === undefined;
    const gestures = new CanvasGestures({
      element: container.current,
      frame: frame.current,
      targets: loop.hitTargets,
      // Without what the designer hid: a hidden element has nothing to grab.
      bounds: loop.shownBounds,
      placements: () => loop.shownPlacements,
      display: () => loop.frameState.get().display,
      canvasEditing: loop.canvasEditing,
      selection: workspace.selection,
      editor,
      runCommand: (key) => workspace.commands.run(key),
      showMarquee: (rect) => shown.setMarquee(rect),
      showGuides: (lines) => shown.setGuides(lines),
      showVertices: (points) => shown.setVertices(points),
      planInsert: (tag, file, x, y) => {
        const run = loop.lastRun.get();
        if (run === undefined) return undefined;
        return planInsert({ tag, file, x, y, texts: workspace.documents.texts(), base: run.result, assets: run.assets, locked: workspace.lockedIn(file) });
      },
      declareFont: (name) => declareBuiltinFont(workspace, name),
      log: (line) => workspace.log(line),
      takenNames: () => {
        const run = loop.lastRun.get();
        return run === undefined ? new Set<string>() : projectNames(run.result.model);
      },
      remove: () => workspace.commands.remove(),
      tree: (file) => workspace.elementTrees.get().get(file) ?? [],
      locked: (file) => workspace.lockedIn(file),
      onLocksChanged: (listener) => workspace.designLocked.marked.subscribe(listener),
      tellLeft: (reasons) => workspace.commands.tellLeft(reasons),
    });
    const stopClipboard = listenForClipboard(workspace.commands, () => gestures.pressing);
    const stageClicks = new StageClicks({
      stage: stage.current,
      surround: surround.current,
      // Only while the canvas shows the screen being edited: the input
      // preview, the gallery and the no-display prompt keep what they show.
      enabled: () => loop.preview.get() === undefined && displayShown(),
      onClick: () => gestures.deselect(),
    });
    const navigation = new StageView({
      stage: stage.current,
      keys: container.current,
      frame: frame.current,
      settings: workspace.view,
      display: () => loop.frameState.get().display,
      draw: (zoom) => shown.setZoom(zoom),
      pressing: () => gestures.pressing,
      shown: displayShown,
    });
    stageView.current = navigation;
    const stopMenu = listenForMenu({
      stage: stage.current,
      keys: container.current,
      gestures,
      enabled: () => loop.preview.get() === undefined && displayShown(),
      open: (request) => menuRequest.set(request),
    });
    workspace.canvasElement.set(container.current);
    // The canvas, or the element tree, has the keyboard: the menu bar's Edit is the canvas's again.
    const onFocusIn = (event: FocusEvent): void => {
      if (event.target instanceof Element && event.target.closest(`[${CANVAS_KEYS}]`) !== null) workspace.textEditing.set(undefined);
    };
    document.addEventListener('focusin', onFocusIn);
    const rulers = new CanvasRulers({ area: area.current, stage: stage.current, frame: frame.current, settings: workspace.view, selection: loop.selectionRect, shown: displayShown });
    const { pixelGrid, tileGrid } = workspace.view;
    const drawGrids = (): void => shown.setGrids({ pixels: pixelGrid.get(), tiles: tileGrid.get() });
    const stopGrids = [pixelGrid.subscribe(drawGrids), tileGrid.subscribe(drawGrids)];
    drawGrids();
    return () => {
      stageView.current = undefined;
      for (const stop of stopGrids) stop();
      document.removeEventListener('focusin', onFocusIn);
      workspace.canvasElement.set(undefined);
      stopMenu();
      menuRequest.set(undefined);
      rulers.dispose();
      navigation.dispose();
      stopClipboard();
      stageClicks.dispose();
      gestures.dispose();
      loop.attachCanvas(undefined);
      shown.dispose();
    };
  }, [loop, workspace, editor, menuRequest]);

  // --- A display of another size: "fit" may fit differently ---
  const display = state.display;
  useEffect(() => stageView.current?.refresh(), [display]);

  const placeholderNote =
    state.placeholders.length > 0
      ? `${state.placeholders.length} element${state.placeholders.length === 1 ? '' : 's'} shown as placeholders${isFramework ? ': no project renderer' : ''}`
      : undefined;

  return (
    <div className="canvas-panel">
      <div className="canvas-toolbar">
        <span className="screen-name" data-context={widget === undefined ? 'screen' : 'widget'}>
          {widget !== undefined ? `widget ${widget.tag}` : (state.screen ?? 'no screen')}
        </span>
        <WidgetFramePicker />
        <GalleryToggle />
        {display !== undefined && (
          <span className="dim">
            {display.width}×{display.height}
          </span>
        )}
        <CanvasSaveButton />
        <HistoryButtons />
        <AlignToolbar />
        {workspace.host.capabilities.testRun ? <TestRunControls /> : <RunHandOff />}
        <InputPreviewControls />
        <span className="spacer" />
        <DesignHiddenBadge />
        <DesignLockedBadge />
        {placeholderNote !== undefined && <span className="placeholder-note">{placeholderNote}</span>}
        <SampleSetSwitcher />
        <ZoomSelect />
        <button type="button" aria-pressed={frozen} onClick={() => loop.frozen.set(!frozen)} title="Pin animation at t = 0">
          {frozen ? '❚❚ frozen' : '▶ live'}
        </button>
        {views && (
          <button
            type="button"
            className="layout-only-toggle"
            aria-pressed={layoutOnly}
            onClick={() => loop.layoutOnly.set(!layoutOnly)}
            title="Draw each layout + C++ widget's layout alone, without its class running"
          >
            Layout only
          </button>
        )}
        <button type="button" className="outlines-toggle" aria-pressed={outlines} onClick={() => loop.outlines.set(!outlines)} title="Show every element's box">
          ⬚ Outlines
        </button>
      </div>
      {/* What scrolls, in what does not: the rulers are drawn over it. */}
      <div className="canvas-area" ref={area}>
        <div className="canvas-stage" ref={stage}>
          {state.stale && state.banner !== undefined && state.outOfDate !== true && <div className="canvas-banner">{state.banner}</div>}
          {state.stale && state.banner !== undefined && state.outOfDate === true && <OutOfDateBanner banner={state.banner} />}
          {state.noDisplay !== undefined && <NoDisplayPrompt target={state.noDisplay} />}
          <MissingViewPrompt />
          <TestRunDiffInfo />
          <CanvasNote />
          {/* The free frame's handle sits beside the frame, not in it, so the
              canvas's own gestures never see its drag. */}
          <WidgetGallery />
          <div className="canvas-frame-wrap" ref={surround} hidden={gallery || state.noDisplay !== undefined}>
            <CppWidgetBanner />
            <div className="canvas-frame" ref={container} {...{ [CANVAS_KEYS]: '' }} data-frame={state.frame} data-lit={state.lit} data-stale={state.stale}>
              <canvas className="frame" ref={frame} aria-label="Canvas" />
              <canvas className="overlay" ref={overlay} />
            </div>
            <FrameResizeHandle frame={frame} />
          </div>
        </div>
      </div>
      <CanvasContextMenu request={menuRequest} onChosen={focusCanvas} />
      {/* While u8g2gl.xml or globals.xml is active, its form covers the canvas
          half; the canvas stays mounted beneath, so the loop keeps its view. */}
      <ProjectFormHost />
    </div>
  );
}

/**
 * @brief In place of the frame, for an active target with no display yet
 *        (design_spec §5.1): what to do, and a button opening that target's
 *        display picker in `u8g2gl.xml`'s form, whose "Use this display"
 *        writes `setup` as it always does. The canvas draws once it has one.
 *
 * @param target The active target's name.
 */
function NoDisplayPrompt({ target }: { readonly target: string }): React.JSX.Element {
  const workspace = useWorkspace();
  return (
    <div className="canvas-no-display" role="note" data-target={target}>
      <p>Choose a display to start</p>
      <p className="dim">{`Target '${target}' has no display yet. The canvas draws the screen at the display's size.`}</p>
      <button type="button" className="action" onClick={() => workspace.openDisplayPicker(target)}>
        Choose a display…
      </button>
    </div>
  );
}

/**
 * @brief The banner for a scene the project's editor build is out of date
 *        for (`isOutOfDateRefusal()`): not an error in the XML, so it says
 *        saving rebuilds, and its **Save** saves every unsaved file, as Save
 *        all does, since the change that outgrew the build may span two
 *        (a subject in globals.xml, its binding in the screen). With nothing
 *        unsaved the save is done and the rebuild under way, so it is
 *        disabled. Its own subscription, so the panel does not re-render.
 *
 * @param banner The edit loop's text for it.
 */
function OutOfDateBanner({ banner }: { readonly banner: string }): React.JSX.Element {
  const workspace = useWorkspace();
  const dirty = useObservable(workspace.documents.dirty);
  const unsaved = dirty.size > 0;
  return (
    <div className="canvas-banner canvas-out-of-date" role="note">
      <span>{banner}</span>
      <button
        type="button"
        className="action"
        disabled={!unsaved}
        title={unsaved ? 'Save every unsaved file; the editor build follows' : 'Saved: the editor build is catching up'}
        onClick={() => void workspace.saveAll()}
      >
        Save
      </button>
    </div>
  );
}

/**
 * @brief For a screen with no `<view>`, the one the canvas is showing (or, with
 *        none shown, the first Problems reports): what is wrong, and **Add
 *        `<view>`**, which opens that screen and writes the empty `<view>` as
 *        one undo stop (`editing/add-view-command.ts`), as its Problems row's
 *        fix does. Recognised from the validator's own diagnostic. Nothing
 *        otherwise. Its own subscriptions, so the panel does not re-render.
 */
function MissingViewPrompt(): React.JSX.Element | null {
  const workspace = useWorkspace();
  const opened = useObservable(workspace.shownFile);
  const drawn = useObservable(workspace.canvasFile);
  const problems = useObservable(workspace.problems);
  const lacks = (path: string): boolean => problems.some((row) => row.file === path && isMissingView(row, workspace.documents.textOf(path)));
  // The screen the canvas is showing: the one last opened, unless a widget was
  // opened since or its file has gone, else the one last drawn. With neither,
  // as on a first load where no screen could be drawn, the first screen
  // Problems reports with no <view>, so the canvas says why it is blank. This
  // picks the message, never the screen drawn.
  const shown = opened !== undefined && classifyProjectFile(opened) === 'screen' && workspace.documents.textOf(opened) !== undefined ? opened : drawn;
  const file = shown ?? problems.find((row) => lacks(row.file))?.file;
  if (file === undefined || !lacks(file)) return null;
  return (
    <div className="canvas-missing-view" role="note" data-file={file}>
      <p>{`${file.slice(file.lastIndexOf('/') + 1)} has no <view>, so there is nothing to draw or drop on.`}</p>
      <button type="button" className="action" onClick={() => void runAddView(workspace, file)}>
        {ADD_VIEW_LABEL}
      </button>
    </div>
  );
}

/**
 * @brief In element context, for a widget with no `<view>`: a banner above the
 *        frame saying it draws itself in C++ and has no layout to edit, with
 *        **View source** opening its `.cpp` (ui_spec §7.2). Nothing for a
 *        screen, or a widget with a `<view>`.
 */
function CppWidgetBanner(): React.JSX.Element | null {
  const workspace = useWorkspace();
  const widget = useObservable(workspace.loop.widget);
  const files = useObservable(workspace.documents.files);
  if (widget === undefined || widget.hasView) return null;
  // Its implementation, else any of its C++, as the Explorer lists them.
  const sources =
    groupFiles(files)
      .find((group) => group.title === 'Widgets')
      ?.entries.find((entry) => entry.path === widget.file)
      ?.sources?.filter(isCppSource) ?? [];
  const source = sources.find((path) => path.toLowerCase().endsWith('.cpp')) ?? sources[0];
  return (
    <div className="cpp-banner" role="note" data-widget={widget.tag}>
      <span>{`${widget.tag} draws itself in C++: it has no layout to edit here.`}</span>
      {source !== undefined && (
        <button type="button" className="action" onClick={() => workspace.openFile({ path: source })}>
          View source
        </button>
      )}
    </div>
  );
}
