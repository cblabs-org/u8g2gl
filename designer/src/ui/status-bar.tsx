/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/status-bar.tsx
 * Purpose: The status bar of ui_spec §6, with one addition for served mode:
 *          the editor Wasm indicator, which says whether the canvas is drawing
 *          with this project's own widgets — and, when it is not, why and what
 *          to do. Clicking it opens Output, where the builds are logged. When
 *          what is missing is an Emscripten, "Install toolchain…" sits beside
 *          it (toolchain-install.tsx). A project with nothing drawn by the
 *          author's C++ needs neither, and is told only what draws it.
 * Description: Each item reads its own observable, so a change to one does not
 *              re-render the others. The selection geometry is its own
 *              component for that reason: a selection change, or a drag that
 *              moves the selection, re-renders it and nothing else here
 *              (EDITOR-DESIGN §3.3). It shows one element's `x,y w×h`, or for
 *              several the box around them with how many there are. The
 *              "not saved" item is its own component too, for the same reason,
 *              and so is the Save button, which shows while anything is
 *              unsaved and saves it all: it reads only the dirty set, which
 *              changes when a file becomes dirty or clean, not on every
 *              keystroke. The active target ([U-3]) is its own component as
 *              well: it re-renders only when the project's targets or the
 *              choice change, never on a keystroke that changes neither.
 *              What the local designer's Generate last did is its own too.
 *              When the frame's fonts are not what the project declares — a
 *              font not loaded, drawn in the editor Wasm's fallback, or a
 *              module old enough to draw only the fonts it was built with —
 *              an item beside Problems says so.
 *
 * Exports:
 * - StatusBar:          The component
 * - SelectionGeometry:  Its selection readout
 * - NotSaved:           Its failed-save item
 * - Generated:          What Generate last did, in the local designer
 * - UnsavedSave:        Its "● N unsaved · Save" button
 * - CanvasPointer:      The canvas's zoom, and the pixel under the pointer
 * - TargetSwitcher:     The active target, and the switch between targets
 */

import { useSyncExternalStore } from 'react';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';
import { countRender } from '../perf/render-count';
import { describeNotSaved } from './session-status';
import { describeUnsaved, NOT_DOWNLOADED } from './save-status';
import { useSaving } from './use-saving';
import { generatedBriefly, type LocalGenerate } from '../project/generate';
import { orientedNote } from '../forms/display-picker-model';
import { wantsToolchain } from '../toolchain/toolchain-installer';
import { InstallToolchainButton } from './toolchain-install';
import { useCppWidgets } from './use-cpp-widgets';
import { describeWasm } from './wasm-status';
import { HandOffStatus } from './hand-off-screen';
import type { DisplayRecord } from '@u8g2gl/core/schema/display-record.js';

/** The indicator's tooltip where a project build would change nothing. */
const NO_CPP_REASON = 'No widget here is drawn by your own C++, so the canvas needs no toolchain. Click for Output';

/** @brief The status bar. */
export function StatusBar({ onShowOutput }: { readonly onShowOutput: () => void }): React.JSX.Element {
  countRender('StatusBar');
  const workspace = useWorkspace();
  const status = useObservable(workspace.wasm.status);
  const frame = useObservable(workspace.loop.frameState);
  const problems = useObservable(workspace.problems);
  const errors = problems.filter((row) => row.severity === 'error').length;
  const warnings = problems.filter((row) => row.severity === 'warning').length;
  const phase = useObservable(workspace.toolchain.phase);
  const offered = wantsToolchain(status) && (phase === 'offer' || phase === 'confirming' || phase === 'installing');
  const cppWidgets = useCppWidgets();
  const plain = status.kind === 'none' && !cppWidgets;
  const reason = plain ? NO_CPP_REASON : status.kind === 'none' || status.kind === 'failed' || status.kind === 'waiting' ? status.reason : undefined;
  return (
    <footer className="status-bar">
      <button type="button" className="status-item wasm" data-wasm={status.kind} data-plain={plain ? '' : undefined} title={reason ?? 'Open Output'} onClick={onShowOutput}>
        {describeWasm(status, frame.placeholders.length, offered, cppWidgets)}
      </button>
      <InstallToolchainButton place="status" />
      <HandOffStatus />
      <span className="status-item problems-count">
        ⛔ {errors} ⚠ {warnings}
      </span>
      {frame.assetNote !== undefined && (
        <span className="status-item asset-note" role="status" title={frame.assetNote}>
          ⚠ fonts: {frame.assetNote}
        </span>
      )}
      <UnsavedSave />
      <NotSaved onShowOutput={onShowOutput} />
      {workspace.generate !== undefined && <Generated generate={workspace.generate} onShowOutput={onShowOutput} />}
      <span className="status-spacer" />
      <SelectionGeometry />
      <CanvasPointer />
      <TargetSwitcher />
      {frame.display !== undefined && (
        <span className="status-item">
          {frame.screen} · {frame.display.width}×{frame.display.height}
        </span>
      )}
    </footer>
  );
}

/**
 * @brief The files whose last save failed, as "✕ not saved: <file>", until
 *        each saves or its buffer is clean; nothing while there are none.
 *        Clicking it opens Output, which holds the reason.
 */
export function NotSaved({ onShowOutput }: { readonly onShowOutput: () => void }): React.JSX.Element | null {
  countRender('NotSaved');
  const text = describeNotSaved(useObservable(useWorkspace().documents.notSaved));
  if (text === undefined) return null;
  return (
    <button type="button" className="status-item not-saved" title="Open Output" onClick={onShowOutput}>
      {text}
    </button>
  );
}

/**
 * @brief What Generate last did, until the next one starts: how many files it
 *        wrote, or that it stopped. Announced, so the region is always there;
 *        the counts are the tooltip, and a click opens Output, which has each file.
 */
export function Generated({ generate, onShowOutput }: { readonly generate: LocalGenerate; readonly onShowOutput: () => void }): React.JSX.Element {
  countRender('Generated');
  const outcome = useObservable(generate.outcome);
  return (
    <span className="generated" role="status">
      {outcome !== undefined && (
        <button type="button" className="status-item" data-ok={outcome.ok || outcome.cancelled === true} title={`${outcome.message} Click for Output`} onClick={onShowOutput}>
          {outcome.cancelled ? 'Generate cancelled' : outcome.ok ? `✓ ${generatedBriefly(outcome)}` : '✕ Generate stopped: see Output'}
        </button>
      )}
    </span>
  );
}

/**
 * @brief "● N unsaved · Save" while any file is unsaved; nothing otherwise.
 *        A click saves every unsaved file; its tooltip lists them and the
 *        shortcuts. In the demo it is there while changes are not downloaded,
 *        and offers the download after saving.
 */
export function UnsavedSave(): React.JSX.Element | null {
  countRender('UnsavedSave');
  const workspace = useWorkspace();
  const save = useSaving();
  const unsaved = describeUnsaved(useObservable(workspace.documents.dirty));
  const text = save.demo === undefined ? unsaved : save.demo.edited ? NOT_DOWNLOADED : undefined;
  if (text === undefined) return null;
  return (
    <button type="button" className="status-item unsaved-save" title={text.title} onClick={() => save.run(() => workspace.saveAll())}>
      {text.label}
    </button>
  );
}

/**
 * @brief The selection's geometry (ui_spec §6): one element's rectangle, or the
 *        box around several, in device pixels. Nothing while nothing drawn is
 *        selected.
 */
export function SelectionGeometry(): React.JSX.Element | null {
  countRender('SelectionGeometry');
  const workspace = useWorkspace();
  const rect = useObservable(workspace.loop.selectionRect);
  const count = useObservable(workspace.loop.selectionCount);
  if (rect === undefined) return null;
  return (
    <span className="status-item selection-geometry" data-count={count}>
      sel {count > 1 ? `${count} · ` : ''}
      {rect.x},{rect.y} {rect.width}×{rect.height}
    </span>
  );
}

/**
 * @brief The canvas's zoom (ui_spec §6), after the display's pixel under the
 *        pointer while it is over the display. Its own component: the pointer
 *        re-renders it and nothing else.
 */
export function CanvasPointer(): React.JSX.Element {
  countRender('CanvasPointer');
  const { view } = useWorkspace();
  const pointer = useObservable(view.pointer);
  const zoom = useObservable(view.drawnZoom);
  return (
    <>
      {pointer !== undefined && (
        <span className="status-item canvas-pointer" title="The pixel under the pointer">
          {pointer.x},{pointer.y}
        </span>
      )}
      <span className="status-item canvas-zoom" title="The canvas's zoom">
        {zoom}×
      </span>
    </>
  );
}

/** What the switcher shows: the targets' names, the active one, and its display. */
interface TargetsShown {
  readonly names: readonly string[];
  readonly active: string | undefined;
  readonly display: string | undefined;
}

// describePanel
// A target's panel as the switcher names it: controller and own size, and the
// size its rotation shows it at when the two differ.
//   record   — the panel's catalogue record
//   rotation — the target's rotation as written
function describePanel(record: DisplayRecord, rotation: string | undefined): string {
  const shown = orientedNote(record, rotation);
  return `${record.controller} ${record.width}×${record.height}${shown === undefined ? '' : ` · ${shown}`}`;
}

// targetsKey
// The switcher's snapshot as one string, so a run that changed no target,
// which is nearly every run, re-renders nothing.
function targetsKey(workspace: ReturnType<typeof useWorkspace>): string {
  const result = workspace.loop.lastRun.get()?.result;
  if (result === undefined) return '';
  const record = result.target === undefined ? undefined : result.model.catalogue.find((d) => d.setup === result.target?.setup);
  const shown: TargetsShown = {
    names: result.model.project.targets.map((target) => target.name),
    active: result.target?.name,
    // The panel at its own size, as the picker names it, then the size a quarter
    // turn shows it at, which is the canvas's (design_spec §5.1).
    display: record === undefined ? undefined : describePanel(record, result.target?.rotation),
  };
  return JSON.stringify(shown);
}

/**
 * @brief The active target ([U-3]): always named, as ui_spec §6's status
 *        bar lists it, with its controller and size; with more than one target,
 *        a switch between them. Switching is never an edit: the choice is this
 *        browser's (`project/active-target.ts`), and the canvas redraws at the
 *        chosen target's display.
 */
export function TargetSwitcher(): React.JSX.Element | null {
  countRender('TargetSwitcher');
  const workspace = useWorkspace();
  const key = useSyncExternalStore(
    (onChange) => workspace.loop.lastRun.subscribe(onChange),
    () => targetsKey(workspace),
  );
  if (key === '') return null;
  const shown = JSON.parse(key) as TargetsShown;
  if (shown.active === undefined) return null;
  const display = shown.display === undefined ? '' : ` · ${shown.display}`;
  if (shown.names.length < 2) {
    return (
      <span className="status-item target" data-target={shown.active} title="The target the canvas shows">
        {shown.active}
        {display}
      </span>
    );
  }
  return (
    <label className="status-item target" data-target={shown.active} title="The target the canvas shows; switching it changes no file">
      <select aria-label="Target" value={shown.active} onChange={(event) => workspace.activeTarget.choose(event.target.value)}>
        {shown.names.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      {display}
    </label>
  );
}
