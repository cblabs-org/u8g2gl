/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/panel/panel-controller.ts
 * Purpose: The property panel's state, kept outside React for the same reason
 *          the edit loop's is: it is recomputed after every pipeline run, at
 *          frame rate, and the per-frame rule (EDITOR-DESIGN §3.3) allows a
 *          React render only where data changed. So the controller splits
 *          what it publishes by how often it changes — the panel's structure
 *          (which fields, in what order) almost never; each field's state on
 *          the edits that touch it; the dropdowns' choices when the globals
 *          change — and each piece is an observable that stays silent while
 *          its value is the same.
 * Description: After each run (`EditLoop.lastRun`) and on each selection
 *              change, the controller reads the selected file's current text
 *              into a CST (once per text), finds the selected elements by
 *              name, lays the panel out from their effective manifests
 *              (`panel-layout.ts`), and updates each field's state
 *              (`field-state.ts`). With nothing selected it shows the drawn
 *              screen's own properties (ui_spec §6).
 *
 *              A committed field is written by `commit()`: the edits
 *              (`commit-edits.ts`) are computed from the document's text at
 *              that moment and land on its Monaco model as **one undo stop**
 *              (EDITOR-DESIGN §3.6), on every selected element at once.
 *              Nothing is written until a field commits.
 *
 *              Each selected element's named styles are read for what they set
 *              (`style-supply.ts`), in the validator's own style scope, so a
 *              required prop a style supplies shows as the style's, not as
 *              missing (§10).
 *
 *              The header's RAM line follows [Q-19]'s rule, now that §18
 *              computes a project widget's collection storage: for an element
 *              whose manifest declares `<data>`, the bytes the build allocates
 *              for each block and how they follow (the pipeline's `storage`,
 *              from the capacities the scene is described from); for a project
 *              widget without `<data>`, the muted line that no figure exists.
 *
 *              With one element selected whose manifest declares `<element>`s,
 *              `staticChildren` holds a table of its static children
 *              (`static-children.ts`, design_spec §6.5), and `editStaticChildren()`
 *              lands each table action the same way: one undo stop.
 *
 *              In widget context (ui_spec §7.2) the panel edits the
 *              manifest's `<view>`: each field also offers *from prop*
 *              (`from-prop.ts`), with the frame's values; there is no Input
 *              and no focus ring, since a widget's elements join no ring
 *              (ui_spec §7.2); with nothing selected it shows the widget itself.
 *              `widgetNote` says when the widget is drawn by C++, which the
 *              designer cannot edit (ui_spec §7.2), and names its sources.
 *
 *              With nothing selected in widget context, `api` holds the
 *              widget's props (`widget-api.ts`): `editApi()` lands a table
 *              action as one undo stop, refusing to remove a prop still in use
 *              and, for a widget with C++, anything but a default or help
 *              (ui_spec §7.2); `renameProp()` renames one in every file, one undo stop
 *              per file, after `planPropRename()` has said which;
 *              `editData()` and `editElements()` declare a widget's `<data>`
 *              blocks and static-child `<element>` types
 *              (`widget-collections.ts`), each action one undo stop, on a
 *              widget with a class of its own, the validator's test; and
 *              `setFrameValue()` sets a prop value in the frame shown: the
 *              free frame's, which is view state and writes nothing, or a
 *              saved frame's, kept unwritten until `updateSavedFrame()`
 *              writes it or `revertSavedFrame()` drops it (ui_spec §7.2).
 *
 *              Input (§12): with one element selected, `input` holds its
 *              events (`element-events.ts`), its `focus_style` and its place
 *              in the screen's ring; with nothing selected, `ring` holds the
 *              screen's focus ring and what may be added to it
 *              (`focus-ring.ts`). `editEvents()` and `editRing()` land each
 *              action as one undo stop. Each event row and ring member
 *              carries the diagnostics located inside it, so Pass 11's
 *              findings show where they are made.
 *
 * Exports:
 * - PanelSummary:     The header's lines: tag, names, notes, a resize refusal and element problems
 * - PanelOptions:     The choices the dropdowns and pickers offer
 * - FontOption, SubjectOption, ImageOption: One choice each
 * - PanelView:        What the panel shows: nothing, a screen, or elements
 * - ElementInput:     One element's events, focus style and ring position (§12)
 * - RingPanel:        The screen's ring, with each member's problems (§12.2)
 * - ScreenCallbackPanel: The functions it names for opening and closing, with theirs (§12.4)
 * - WidgetNote:       A widget's C++ sources, in widget context
 * - ApiView:          A widget's props table and the frame's values and rows, in widget context
 * - RowsTarget:       Where an edit to a frame's rows goes
 * - PanelController:  The state
 *
 *     - view:          The panel's structure, observable
 *     - options:       The dropdowns' choices, observable
 *     - start(), dispose()
 *     - staticChildren: The selected element's static child tables, observable
 *     - input:         The selected element's events, focus style and ring position, observable
 *     - ring:          The screen's focus ring, observable
 *     - screenCallbacks: The functions the screen names, observable
 *     - widgetNote:    The widget's C++, in widget context, observable
 *     - api:           The widget's props table, in widget context, observable
 *     - editApi():     Add, remove, reorder or set a prop, as one undo stop
 *     - editBinds():   Add, remove or change a `<bind>` declaration, as one undo stop
 *     - editData():    Declare, change or remove a `<data>` and its fields, as one undo stop
 *     - editElements(): Declare, change or remove a static-child `<element>` and its args, as one undo stop
 *     - planPropRename(), renameProp(): What renaming a prop changes, and doing it
 *     - setFrameValue(): A prop value in the free or saved frame shown
 *     - setFrameRows(): A collection's rows in the frame shown (a saved frame's, the free frame's, or a usage's sample set)
 *     - updateSavedFrame(), revertSavedFrame(): Write a saved frame's edited values and rows, or drop them
 *     - editEvents():  Add, remove, reorder or change an event, as one undo stop
 *     - flags:         The selected element's flag conditions (§8.4), observable
 *     - editFlags():   Add, remove or change a flag condition, as one undo stop
 *     - editScreenCallback(): Name a screen's function, or remove it, as one undo stop
 *     - editRing():    Add, remove or reorder a ring member, or set wrap, as one undo stop
 *     - setInRing():   Put the selected element in the ring, or take it out
 *     - commit():      Write a field's value, or remove it (reset), as one undo stop
 *     - editStaticChildren(): Add, remove, reorder or set a static child, as one undo stop
 *     - detach():      Replace an expression with the literal the scene computed
 *     - editInXml():   Show the attribute behind a field in the XML editor
 */

import { parseCst, type CstDocument } from '@u8g2gl/core/cst/index.js';
import { hasOwnClass, type EffectiveManifest } from '@u8g2gl/core/manifest/index.js';
import type { Rect, WidgetContext } from '../pipeline/live-pipeline';
import type { CompletedRun } from '../pipeline/edit-loop';
import { Observable } from '../state/observable';
import type { Workspace } from '../workspace';
import { panelUpdateEnded, panelUpdateStarted } from '../perf/panel-probe';
import { handleRefusalReasons } from '../editing/line-ends';
import { attributeEdits, ROOT_TARGET } from './commit-edits';
import { costNotes } from './cost-notes';
import { ELEMENT_PROBLEMS, elementFacts, namedCstElements, type ElementFacts, type FieldProblem } from './element-facts';
import { fieldState, sameFieldState, type FieldState } from './field-state';
import { panelLayout, sharedLayout, type FieldSpec, type PanelLayout } from './panel-layout';
import { staticChildEdits, staticChildTables, type StaticChildAction, type StaticChildTable } from './static-children';
import { elementEventEdits, elementEvents, type ElementEvent, type ElementEventEdit } from './element-events';
import { flagConditionEdits, flagConditions, type FlagCondition, type FlagConditionEdit } from './flag-conditions';
import { screenCallbackEdits, screenCallbacksOf, type ScreenCallbackRow } from './screen-callbacks';
import { focusRingEdits, focusRingOf, isControl, type FocusRingEdit, type FocusRingView } from './focus-ring';
import { exactImageProp } from '@u8g2gl/core/schema/widget-manifest.js';
import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import type { TextEdit } from '@u8g2gl/core/cst/index.js';
import { fontHeight } from '../fonts/font-height';
import type { WidgetProp } from './from-prop';
import { groupFiles } from '../ui/explorer-groups';
import { isCppSource } from '../ui/file-actions';
import { widgetKind, type WidgetKind } from '../ui/widget-kind';
import { CanvasEditor, landEdits } from '../editing/canvas-editor';
import { propTypesOf } from '../samples/saved-frames';
import { withRows, type RowsChange } from '../samples/sample-sets';
import type { FrameCollection } from '../samples/widget-previews';
import { usageKey } from '../project/widget-frames';
import { styleScope } from '@u8g2gl/core/validator/validate-widget-props.js';
import { styleSupplies, type StyleSupply } from './style-supply';
import { apiEdits, apiRows, bindEdits, bindRows, planPropRename, propReferences, type ApiAction, type ApiRow, type BindAction, type BindRow, type PropRenamePlan } from './widget-api';
import {
  dataRefusal,
  dataEdits,
  dataRows,
  elementAddRefusal,
  elementEdits,
  elementRows,
  type DataAction,
  type DataFieldRow,
  type DataRow,
  type ElementAction,
  type ElementArgRow,
  type ElementRow,
} from './widget-collections';

/** The header: what is selected, and anything said about it as a whole. */
export interface PanelSummary {
  /** The tag, or "N elements". */
  readonly title: string;
  /** The selected names, or the screen's name. */
  readonly subtitle: string;
  /** Muted notes about the element as a whole. */
  readonly notes: readonly string[];
  /**
   * "Can't resize: …" when a handle could not resize the one selected element
   * on an axis, with every reason; undefined when every handle works, or for
   * several elements or a screen. Shown before any drag, so the reason is not
   * only the tip a drag shows (ui_spec §8). A line is asked only about its
   * ends, so an axis it has no handle on is never reported.
   */
  readonly resize: string | undefined;
  /** Diagnostics about the element rather than one attribute (a missing required prop). */
  readonly problems: readonly FieldProblem[];
  /** In widget context with nothing selected, how the widget is built, for the heading's badge. */
  readonly kind?: WidgetKind;
}

/** A font the project declares, and its pixel height where the browser can know it. */
export interface FontOption {
  readonly name: string;
  /** Height in pixels; undefined for a `<bdf>` font not compiled yet, or a built-in U8G2 does not bundle. */
  readonly height: number | undefined;
}

/** A subject and its type. */
export interface SubjectOption {
  readonly name: string;
  readonly type: string;
  /** An enum subject's values, in order (§8.1); undefined for any other. */
  readonly values?: readonly string[];
}

/** An image the project declares, and its bitmap once compiled. */
export interface ImageOption {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** XBM bytes: rows of ceil(width / 8), least-significant bit leftmost; empty if not compiled. */
  readonly bytes: readonly number[];
}

/** The choices the typed editors offer, from the globals and the screen. */
export interface PanelOptions {
  readonly fonts: readonly FontOption[];
  readonly subjects: readonly SubjectOption[];
  /** Styles in scope: the globals' and the drawn screen's. */
  readonly styles: readonly string[];
  readonly images: readonly ImageOption[];
  /** The project's screens, for a `<screen_load_event>`'s target. */
  readonly screens: readonly string[];
}

/** One event row, with the diagnostics located inside it. */
export interface EventRow extends ElementEvent {
  readonly problems: readonly FieldProblem[];
}

/** One element's input (§12): its events, its focus style and its place in the ring. */
export interface ElementInput {
  readonly events: readonly EventRow[];
  /** `focus_style` as written; undefined when absent. */
  readonly focusStyle: string | undefined;
  /** Its 1-based position in its screen's ring; undefined when it is not a member. */
  readonly ringPosition: number | undefined;
  /** Its name, which a ring member needs, and whether it is a control, whose input comes first. */
  readonly name: string;
  readonly control: boolean;
}

/** One element's flag conditions (§8.4), each with the problems located in it. */
export interface ElementFlags {
  readonly rows: readonly (FlagCondition & { readonly problems: readonly FieldProblem[] })[];
  /** A drawing element has no object, so no `disabled` flag ([D-18]). */
  readonly drawing: boolean;
}

/** A screen's functions as the panel shows them, each with its problems. */
export type ScreenCallbackPanel = readonly (ScreenCallbackRow & { readonly problems: readonly FieldProblem[] })[];

/** The screen's ring as the panel shows it, each member with its problems. */
export interface RingPanel extends FocusRingView {
  readonly problems: readonly (readonly FieldProblem[])[];
}

/** The widget shown in widget context, and the C++ it is drawn by, if any (ui_spec §7.2). */
export interface WidgetNote {
  readonly tag: string;
  /** Its manifest. */
  readonly file: string;
  /** Whether it has a `<view>`, whose layout the canvas edits. */
  readonly hasView: boolean;
  /** Its C++ sources, as the Explorer lists them with it; empty for a widget that is only a `<view>`. */
  readonly cpp: readonly string[];
}

/** A widget's props table and its frame's values, in widget context with nothing selected. */
export interface ApiView {
  readonly tag: string;
  /** Its manifest. */
  readonly file: string;
  /** Whether it has C++, so only defaults and help may be edited (ui_spec §7.2). */
  readonly cpp: boolean;
  /** Its props, in order, each with the problems located in it. */
  readonly rows: readonly (ApiRow & { readonly problems: readonly FieldProblem[] })[];
  /** Whether it is a layout + C++ widget (a `<view>` and C++), so a bind may name a prop with `prop=` (§13.1). */
  readonly hybrid: boolean;
  /** Its `<bind>` declarations, in order, each with the problems located in it. */
  readonly binds: readonly (BindRow & { readonly problems: readonly FieldProblem[] })[];
  /**
   * Whether it has a C++ class of its own (a C++-only or a layout + C++
   * widget), the validator's test for taking `<data>` and `<element>`
   * (design_spec §6.5), so the panel declares them.
   */
  readonly ownsClass: boolean;
  /** Its `<data>` blocks, each with its own problems and each field's. */
  readonly data: readonly (Omit<DataRow, 'fields'> & { readonly problems: readonly FieldProblem[]; readonly fields: readonly (DataFieldRow & { readonly problems: readonly FieldProblem[] })[] })[];
  /** Its static-child `<element>` types, each with its own problems and each arg's. */
  readonly elements: readonly (Omit<ElementRow, 'args'> & { readonly problems: readonly FieldProblem[]; readonly args: readonly (ElementArgRow & { readonly problems: readonly FieldProblem[] })[] })[];
  /**
   * The frame drawn and the prop values the panel edits: a saved frame's,
   * with its unwritten edits over them, else the free frame's (a usage's are
   * its arguments, so setting one shows the free frame).
   */
  readonly frame: {
    readonly kind: 'usage' | 'saved' | 'free';
    /** The saved frame's name; undefined for any other kind. */
    readonly name: string | undefined;
    readonly values: Readonly<Record<string, string>>;
    /** Whether a saved frame's values have edits not yet written. */
    readonly edited: boolean;
  };
  /** The frame's collections and their rows, and where an edit to them goes. */
  readonly frameRows: {
    readonly collections: readonly FrameCollection[];
    /** Each collection's rows as held, by key. */
    readonly values: Readonly<Record<string, readonly unknown[]>>;
    readonly target: RowsTarget;
    /** Whether a saved frame's rows have edits not yet written. */
    readonly edited: boolean;
  };
}

/**
 * Where an edit to a frame's rows goes: the saved frame's unwritten edits,
 * the free frame (view state), the active sample set for a usage, or nowhere,
 * and why.
 */
export type RowsTarget =
  | { readonly kind: 'saved'; readonly name: string }
  | { readonly kind: 'free' }
  | { readonly kind: 'set'; readonly set: string; readonly file: string; readonly element: string }
  | { readonly kind: 'none'; readonly reason: string };

/** What the panel shows. A new view means a new structure; its observables carry the rest. */
export type PanelView =
  | { readonly kind: 'empty'; readonly message: string }
  | {
      readonly kind: 'elements' | 'screen';
      /** The file the fields' attributes are written in. */
      readonly file: string;
      /** The edited elements by name; for a screen, `ROOT_TARGET`. */
      readonly names: readonly string[];
      readonly layout: PanelLayout;
      readonly summary: Observable<PanelSummary>;
      /** One observable per field, by attribute name. */
      readonly fields: ReadonlyMap<string, Observable<FieldState>>;
    };

/** The screen root's one property, which no manifest declares: its name ([U-1]). */
const SCREEN_NAME_FIELD: FieldSpec = {
  key: 'name',
  kind: 'prop',
  type: 'string',
  subjectTypes: [],
  options: [],
  default: undefined,
  required: true,
  help: "The screen's name: generated code's identifier for it, and what a screen_load_event names.",
  source: 'screen',
};

/** Nothing to show yet. */
const WAITING: PanelView = { kind: 'empty', message: 'Waiting for the first frame…' };

/** The property panel's state. */
export class PanelController {
  /** The panel's structure; replaced only when the fields shown change. */
  readonly view = new Observable<PanelView>(WAITING);
  /** The choices the dropdowns offer. */
  readonly options = new Observable<PanelOptions>({ fonts: [], subjects: [], styles: [], images: [], screens: [] }, sameOptions);
  /** The one selected element's input (§12); undefined for a screen or several elements. */
  readonly input = new Observable<ElementInput | undefined>(undefined, sameJson);
  /** The selected element's flag conditions, in screen and widget context alike. */
  readonly flags = new Observable<ElementFlags | undefined>(undefined, sameJson);
  /** The shown screen's focus ring (§12.2); undefined while elements are selected. */
  readonly screenCallbacks = new Observable<ScreenCallbackPanel | undefined>(undefined, sameJson);
  readonly ring = new Observable<RingPanel | undefined>(undefined, sameJson);
  /**
   * The one selected element's static children, a table per `<element>` its
   * manifest declares; empty for a screen, several elements, or an element
   * with none.
   */
  readonly staticChildren = new Observable<readonly StaticChildTable[]>([], sameTables);
  /** The widget shown in widget context and its C++; undefined while a screen is shown. */
  readonly widgetNote = new Observable<WidgetNote | undefined>(undefined, sameJson);
  /** The widget's props table, with nothing selected in widget context; undefined otherwise. */
  readonly api = new Observable<ApiView | undefined>(undefined, sameJson);

  private readonly workspace: Workspace;
  private readonly subscriptions: Array<() => void> = [];
  /** The view's structure key, so an unchanged structure keeps its observables. */
  private viewKey = '';
  /** The last CST parsed, and the text it was of. */
  private parsed: { readonly text: string; readonly file: string; readonly cst: CstDocument } | undefined;

  /** @param workspace The session: selection, documents and the edit loop. */
  constructor(workspace: Workspace) {
    this.workspace = workspace;
  }

  /** @brief Follows the selection and each pipeline run, and updates once. */
  start(): void {
    const update = (): void => this.update();
    this.subscriptions.push(this.workspace.selection.current.subscribe(update), this.workspace.loop.lastRun.subscribe(update));
    update();
  }

  /** @brief Stops following. */
  dispose(): void {
    for (const unsubscribe of this.subscriptions.splice(0)) unsubscribe();
  }

  /**
   * @brief Writes a field on every element the panel shows, as one undo stop.
   *
   * The edits are computed from the document's current text, with each
   * element found by name, so a commit made while the canvas edits the same
   * element lands in the text as it is now. A commit that changes nothing
   * makes no edit and no undo stop.
   *
   * Renaming an element a layout + C++ widget's class uses by name asks the
   * author first (`MemberGuard`, ui_spec §7.2): the commit then returns false
   * and is written, from the text as it is by then, only once confirmed.
   *
   * @param key   The field's attribute.
   * @param value The decoded value to write, or undefined to remove the
   *              attribute and fall back to the manifest's default (reset).
   * @param beside Other attributes to write in the same stop, such as the icons
   *              of options that moved.
   * @return True if the text changed now.
   */
  commit(key: string, value: string | undefined, beside: Readonly<Record<string, string | undefined>> = {}): boolean {
    const view = this.view.get();
    if (view.kind === 'empty' || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return false;
    const along = this.settledBy(key, value);
    const write = (): boolean => {
      const model = this.workspace.documents.open(view.file);
      return model !== undefined && this.apply(view.file, attributeEdits(model.getValue(), view.file, view.names, key, value, along, beside));
    };
    const asked = key === 'name' && view.kind === 'elements' ? this.workspace.memberGuard.check(view.file, view.names, 'rename') : undefined;
    if (asked === undefined) return write();
    void asked.then((confirmed) => {
      if (confirmed && this.workspace.loop.lastRun.get()?.result.wellFormed !== false) write();
    });
    return false;
  }

  // settledBy
  // The other attributes a value settles on the shown elements, so that one
  // commit never leaves what the validator refuses: an image brings its size,
  // and a binding that is removed, or now names a string subject, which is
  // shown as it is, takes its format with it.
  //   key   — the attribute being written
  //   value — its value, or undefined when it is removed
  private settledBy(key: string, value: string | undefined): Record<string, string | undefined> {
    const view = this.view.get();
    const project = this.workspace.loop.lastRun.get()?.result.model;
    const api = view.kind === 'elements' ? project?.manifests.get(view.layout.tag)?.api : undefined;
    if (project === undefined || api === undefined) return {};
    if (value !== undefined && exactImageProp(api.props)?.name === key) {
      const size = project.imageSizes?.get(value);
      return size === undefined ? {} : { width: String(size.width), height: String(size.height) };
    }
    // Characters that go take the font they were in.
    const characters = value === undefined ? api.props.find((prop) => prop.name === key)?.drawnIn : undefined;
    if (characters !== undefined) return { [characters]: undefined };
    const formats = api.bindings.flatMap((binding) => (binding.name === key && binding.fmt !== undefined ? [binding.fmt] : []));
    const formatted = value !== undefined && project.globals.subjects.find((subject) => subject.name === value)?.type !== 'string';
    return formatted ? {} : Object.fromEntries(formats.map((format) => [format, undefined]));
  }

  /**
   * @brief Adds, removes, reorders or sets one of the selected element's
   *        static children (design_spec §6.5), as one undo stop.
   *
   * @param action The table action.
   * @return True if the text changed.
   */
  editStaticChildren(action: StaticChildAction): boolean {
    const view = this.view.get();
    const name = view.kind === 'elements' && view.names.length === 1 ? view.names[0] : undefined;
    if (view.kind !== 'elements' || name === undefined || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return false;
    const manifest = this.workspace.loop.lastRun.get()?.result.model.manifests.get(view.layout.tag);
    const model = this.workspace.documents.open(view.file);
    if (model === undefined || manifest === undefined) return false;
    return this.apply(view.file, staticChildEdits(model.getValue(), view.file, name, manifest.api.elements, action));
  }

  /**
   * @brief Adds, removes, reorders or changes one of the selected element's
   *        events (§12.3), as one undo stop.
   *
   * @param action The table action.
   * @return True if the text changed.
   */
  editEvents(action: ElementEventEdit): boolean {
    const view = this.view.get();
    const name = view.kind === 'elements' && view.names.length === 1 ? view.names[0] : undefined;
    if (view.kind !== 'elements' || name === undefined || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return false;
    const model = this.workspace.documents.open(view.file);
    if (model === undefined) return false;
    return this.apply(view.file, elementEventEdits(model.getValue(), view.file, name, action));
  }

  /**
   * @brief Adds, removes or changes one of the selected element's flag
   *        conditions (§8.4), as one undo stop.
   *
   * @param action The table action.
   * @return True if the text changed.
   */
  editFlags(action: FlagConditionEdit): boolean {
    const view = this.view.get();
    const name = view.kind === 'elements' && view.names.length === 1 ? view.names[0] : undefined;
    if (view.kind !== 'elements' || name === undefined || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return false;
    const model = this.workspace.documents.open(view.file);
    if (model === undefined) return false;
    return this.apply(view.file, flagConditionEdits(model.getValue(), view.file, name, action));
  }

  /**
   * @brief Adds, removes or reorders a member of the shown screen's focus
   *        ring, or sets its wrap (§12.2), as one undo stop: from the screen's
   *        own section, or for the one element selected on it.
   *
   * @param action The action.
   * @return True if the text changed.
   */
  editRing(action: FocusRingEdit): boolean {
    const view = this.view.get();
    if ((view.kind !== 'screen' && view.kind !== 'elements') || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return false;
    const model = this.workspace.documents.open(view.file);
    if (model === undefined) return false;
    return this.apply(view.file, focusRingEdits(model.getValue(), view.file, action));
  }

  /**
   * @brief Names the function the shown screen calls when it opens or closes
   *        (§12.4), or removes it, as one undo stop.
   *
   * @param attribute `on_open` or `on_close`.
   * @param name      The function's name; empty for none.
   * @return True if the text changed.
   */
  editScreenCallback(attribute: string, name: string): boolean {
    const view = this.view.get();
    if (view.kind !== 'screen' || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return false;
    const model = this.workspace.documents.open(view.file);
    if (model === undefined) return false;
    return this.apply(view.file, screenCallbackEdits(model.getValue(), view.file, attribute, name));
  }

  /**
   * @brief Puts the one selected element at the end of its screen's focus
   *        ring, or takes it out, as one undo stop.
   *
   * @param on Whether it is to be in the ring.
   */
  setInRing(on: boolean): void {
    const input = this.input.get();
    if (input === undefined || on === (input.ringPosition !== undefined)) return;
    this.editRing(input.ringPosition === undefined ? { kind: 'add', name: input.name } : { kind: 'remove', row: input.ringPosition - 1 });
  }

  /**
   * @brief Adds, removes, reorders or sets one of the shown widget's props,
   *        as one undo stop in its manifest.
   *
   * @param action The table action.
   * @return Why it was refused, or undefined when it was made (or changed nothing).
   */
  editApi(action: ApiAction): string | undefined {
    const api = this.api.get();
    if (api === undefined || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return 'The XML is not well-formed, so no edit can be placed in it.';
    // --- Step 1: A widget with C++ keeps its props as its class declares them (ui_spec §7.2) ---
    const editable = action.kind === 'set' && (action.attribute === 'default' || action.attribute === 'help');
    if (api.cpp && !editable) return CPP_API_REASON;
    // --- Step 2: A prop still in use is not removed ---
    if (action.kind === 'remove') {
      const name = api.rows[action.index]?.name ?? '';
      const references = name === '' ? [] : propReferences(this.workspace.documents.texts(), api.tag, api.file, name);
      if (references.length > 0) {
        return `${name} is still used, so it is not removed: ${references.map((reference) => `${reference.file}:${reference.line}`).join(', ')}.`;
      }
    }
    const model = this.workspace.documents.open(api.file);
    if (model === undefined) return undefined;
    this.apply(api.file, apiEdits(model.getValue(), api.file, action));
    return undefined;
  }

  /**
   * @brief Adds, removes or changes one of the shown widget's `<bind>`
   *        declarations (§13.1), as one undo stop in its manifest. Unlike its
   *        props, a widget with C++ edits its binds here: a `prop=` bind is
   *        generated, and a `setter=` bind names a method the author writes.
   *
   * @param action The binds-table action.
   * @return Why it was refused, or undefined when it was made (or changed nothing).
   */
  editBinds(action: BindAction): string | undefined {
    const api = this.api.get();
    if (api === undefined || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return 'The XML is not well-formed, so no edit can be placed in it.';
    const model = this.workspace.documents.open(api.file);
    if (model === undefined) return undefined;
    this.apply(api.file, bindEdits(model.getValue(), api.file, action));
    return undefined;
  }

  /**
   * @brief Declares, changes or removes one of the shown widget's `<data>`
   *        blocks or one of its fields (design_spec §6.5, §9.2), as one undo
   *        stop in its manifest; the C++ is never touched. Only a widget with a
   *        class of its own takes one. A capacity prop created here has no
   *        setter, so it is offered only on a layout + C++ widget, whose
   *        setter-less prop is a template parameter its class need not
   *        declare; on a C++-only widget every prop is a setter call
   *        (`set_<name>`), which the class would have to declare.
   *
   * @param action The data-table action.
   * @return Why it was refused, or undefined when it was made (or changed nothing).
   */
  editData(action: DataAction): string | undefined {
    const api = this.api.get();
    if (api === undefined || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return 'The XML is not well-formed, so no edit can be placed in it.';
    if (!api.ownsClass) return NO_CLASS_REASON;
    const creates = (action.kind === 'add' || action.kind === 'capacity') && action.capacity.kind === 'new';
    if (creates && !api.hybrid) return NEW_CAPACITY_PROP_REASON;
    const model = this.workspace.documents.open(api.file);
    if (model === undefined) return undefined;
    const refusal = dataRefusal(model.getValue(), api.file, action);
    if (refusal !== undefined) return refusal;
    this.apply(api.file, dataEdits(model.getValue(), api.file, action));
    return undefined;
  }

  /**
   * @brief Declares, changes or removes one of the shown widget's static-child
   *        `<element>` types or one of its args (design_spec §6.5), as one
   *        undo stop in its manifest; the C++ is never touched. Only a widget
   *        with a class of its own takes one.
   *
   * @param action The static-child-table action.
   * @return Why it was refused, or undefined when it was made (or changed nothing).
   */
  editElements(action: ElementAction): string | undefined {
    const api = this.api.get();
    if (api === undefined || this.workspace.loop.lastRun.get()?.result.wellFormed === false) return 'The XML is not well-formed, so no edit can be placed in it.';
    if (!api.ownsClass) return NO_CLASS_REASON;
    const model = this.workspace.documents.open(api.file);
    if (model === undefined) return undefined;
    if (action.kind === 'add') {
      const refusal = elementAddRefusal(model.getValue(), api.file, action);
      if (refusal !== undefined) return refusal;
    }
    this.apply(api.file, elementEdits(model.getValue(), api.file, action));
    return undefined;
  }

  /**
   * @brief What renaming one of the shown widget's props would change, before
   *        anything is written (ui_spec §6.4).
   *
   * @param index The row.
   * @param to    The new name.
   */
  planPropRename(index: number, to: string): PropRenamePlan {
    const api = this.api.get();
    const run = this.workspace.loop.lastRun.get();
    const from = api?.rows[index]?.name;
    if (api === undefined || run === undefined || from === undefined) return { ok: false, reason: 'The widget is not shown.' };
    if (api.cpp) return { ok: false, reason: CPP_API_REASON };
    // Every attribute an instance already takes, but the one being renamed.
    const taken = new Set(['name', ...(run.result.model.manifests.get(api.tag)?.api.props ?? []).map((prop) => prop.name)]);
    taken.delete(from);
    return planPropRename(this.workspace.documents.texts(), api.tag, api.file, from, to, taken);
  }

  /**
   * @brief Renames one of the shown widget's props in every file: its
   *        declaration, its `$name`s and every instance's attribute, one undo
   *        stop per file, as the globals rename does.
   *
   * @return The plan applied, or the refusal, in which case nothing changed.
   */
  renameProp(index: number, to: string): PropRenamePlan {
    // --- Step 1: Refused before any write ---
    const first = this.planPropRename(index, to);
    if (!first.ok) return first;
    // --- Step 2: Open every file it touches, then plan against their texts now ---
    // Opening a document can write the names [U-1] supplies, which moves offsets.
    for (const { file } of first.files) this.workspace.documents.open(file);
    const plan = this.planPropRename(index, to);
    if (!plan.ok) return plan;
    // --- Step 3: One undo stop in each document ---
    const editor = new CanvasEditor((path) => this.workspace.documents.open(path));
    for (const part of plan.files) {
      const expected = this.workspace.documents.textOf(part.file);
      editor.apply(part.file, (text) => (text === expected ? part.edits : []));
    }
    return plan;
  }

  /**
   * @brief Sets one prop's value in the frame shown. On a saved frame the
   *        value is an edit kept with the choice, unwritten until
   *        {@link updateSavedFrame}; otherwise it is the free frame's, which
   *        is then shown. View state of this browser either way: nothing is
   *        written.
   *
   * @param prop  The prop.
   * @param value Its value, or undefined for its default.
   */
  setFrameValue(prop: string, value: string | undefined): void {
    const widget = this.workspace.loop.lastRun.get()?.result.widget;
    if (widget === undefined) return;
    const saved = widget.saved.find((frame) => frame.name === widget.savedFrame);
    if (saved !== undefined) {
      // An edit that brings a value back to the saved one is no edit at all.
      const held = this.savedEdits(widget, saved.name);
      const edits: Record<string, string> = { ...held.edits };
      const unset = value === undefined || value === '';
      if ((unset && saved.values[prop] === undefined) || saved.values[prop] === value) delete edits[prop];
      else edits[prop] = unset ? '' : value;
      this.workspace.widgetFrames.choose(widget.tag, {
        kind: 'saved',
        name: saved.name,
        ...(Object.keys(edits).length > 0 ? { edits } : {}),
        ...(Object.keys(held.rowEdits).length > 0 ? { rowEdits: held.rowEdits } : {}),
      });
      return;
    }
    const free = this.workspace.widgetFrames.freeOf(widget.tag) ?? widget.free;
    const values: Record<string, string> = { ...free.values };
    if (value === undefined || value === '') delete values[prop];
    else values[prop] = value;
    this.workspace.widgetFrames.choose(widget.tag, { ...free, kind: 'free', values });
  }

  /**
   * @brief Writes the saved frame shown with its edited values, to
   *        `samples/widget-previews.json`, and drops the edits.
   *
   * @return Why it was not written, or undefined when it was (or there was nothing to write).
   */
  async updateSavedFrame(): Promise<string | undefined> {
    const widget = this.workspace.loop.lastRun.get()?.result.widget;
    const saved = widget?.saved.find((frame) => frame.name === widget.savedFrame);
    if (widget === undefined || saved === undefined) return undefined;
    const held = this.savedEdits(widget, saved.name);
    const values: Record<string, string> = { ...saved.values };
    for (const [prop, value] of Object.entries(held.edits)) {
      if (value === '') delete values[prop];
      else values[prop] = value;
    }
    const refused = await this.workspace.savedFrames.update(widget.tag, saved.name, {
      width: saved.width,
      height: saved.height,
      values,
      rowEdits: held.rowEdits,
      types: propTypesOf(this.workspace.loop.lastRun.get()?.result.model, widget.tag),
    });
    if (refused === undefined) this.workspace.widgetFrames.choose(widget.tag, { kind: 'saved', name: saved.name });
    return refused;
  }

  /**
   * @brief Sets one collection's rows in the frame shown (ui_spec §7.2): a
   *        saved frame's are kept unwritten until {@link updateSavedFrame}; the
   *        free frame's are view state of this browser; a usage's are the
   *        active sample set's for that instance, edited there as one undo
   *        step, exactly as the Sample data view edits them.
   *
   * @param key    The collection's rows key.
   * @param change The change, applied to the rows as they are now.
   */
  setFrameRows(key: string, change: RowsChange): void {
    const widget = this.workspace.loop.lastRun.get()?.result.widget;
    const target = widget === undefined ? undefined : rowsTarget(widget, this.workspace);
    if (widget === undefined || target === undefined) return;
    switch (target.kind) {
      case 'saved': {
        const { edits, rowEdits } = this.savedEdits(widget, target.name);
        const rows = rowEdits[key] ?? widget.saved.find((frame) => frame.name === target.name)?.rows?.[key] ?? [];
        this.workspace.widgetFrames.choose(widget.tag, {
          kind: 'saved',
          name: target.name,
          ...(Object.keys(edits).length > 0 ? { edits } : {}),
          rowEdits: { ...rowEdits, [key]: [...change(rows)] },
        });
        return;
      }
      case 'free': {
        const free = this.workspace.widgetFrames.freeOf(widget.tag) ?? widget.free;
        this.workspace.widgetFrames.choose(widget.tag, { ...free, kind: 'free', rows: { ...(free.rows ?? {}), [key]: [...change(free.rows?.[key] ?? [])] } });
        return;
      }
      case 'set':
        void this.workspace.samples.edit(target.set, (document) => withRows(document, target.file, target.element, change));
        return;
      case 'none':
        return;
    }
  }

  /** @brief Drops the saved frame's unwritten edits, so it shows what is saved. */
  revertSavedFrame(): void {
    const widget = this.workspace.loop.lastRun.get()?.result.widget;
    if (widget?.savedFrame === undefined) return;
    this.workspace.widgetFrames.choose(widget.tag, { kind: 'saved', name: widget.savedFrame });
  }

  // savedEdits
  // A saved frame's unwritten edits as they are now: the browser's choice has
  // each one at once, where the last run has it only after the next frame.
  //   widget — the widget context the frame is shown in
  //   name   — the saved frame
  private savedEdits(widget: WidgetContext, name: string): Pick<WidgetContext, 'edits' | 'rowEdits'> {
    const choice = this.workspace.widgetFrames.choiceOf(widget.tag);
    return choice?.kind === 'saved' && choice.name === name ? { edits: choice.edits ?? {}, rowEdits: choice.rowEdits ?? {} } : widget;
  }

  // apply
  // Lands edits computed from a document's current text on its model as one
  // undo stop, with the schema number they need; false, and no stop, when
  // there are none.
  //   file  — the document
  //   edits — in the coordinates of its current text
  private apply(file: string, edits: readonly TextEdit[]): boolean {
    const model = this.workspace.documents.open(file);
    if (model === undefined || edits.length === 0) return false;
    landEdits(model, edits, this.workspace.schemaRaiseFor(file, model.getValue(), edits));
    return true;
  }

  /**
   * @brief Detach (EDITOR-DESIGN §3.5): replaces a geometry value written as an
   *        expression or constant with the literal the scene computed for it,
   *        as one undo stop. Explicit, because the author's expression is a
   *        decision the panel cannot see the reason for.
   *
   * @param key The geometry field.
   * @return True if the text changed.
   */
  detach(key: string): boolean {
    const literal = this.fieldOf(key)?.detach;
    return literal !== undefined && this.commit(key, literal);
  }

  /**
   * @brief Edit in XML: shows the attribute a field's state names in the
   *        editor, caret on its value, for an edit the panel does not make
   *        itself — a binding, an anchor, an expression.
   *
   * @param key The field whose `reveal` attribute to show.
   */
  editInXml(key: string): void {
    const view = this.view.get();
    const attribute = this.fieldOf(key)?.reveal;
    if (view.kind === 'empty' || attribute === undefined) return;
    const cst = this.cstOf(view.file);
    const name = view.names[0];
    if (cst === undefined || name === undefined) return;
    const element = name === ROOT_TARGET ? cst.root : namedCstElements(cst).get(name);
    const target = element?.attributes.find((a) => a.name === attribute);
    if (target === undefined) return;
    const { line, column } = cst.lines.locate(target.valueRange.start);
    this.workspace.openFile({ path: view.file, line, column });
  }

  // fieldOf
  // A field's current state in the current view.
  private fieldOf(key: string): FieldState | undefined {
    const view = this.view.get();
    return view.kind === 'empty' ? undefined : view.fields.get(key)?.get();
  }

  // update
  // Recomputes the view, measured by the test build's panel probe.
  private update(): void {
    panelUpdateStarted();
    this.recompute();
    panelUpdateEnded();
  }

  // recompute
  // The view for the selection, the current text and the last run.
  private recompute(): void {
    // --- Step 1: Nothing to read before the first run ---
    const run = this.workspace.loop.lastRun.get();
    if (run === undefined) {
      this.publish('waiting', WAITING);
      return;
    }
    this.options.set(optionsOf(run));
    this.widgetNote.set(this.noteOf(run));

    // --- Step 2: The selected elements, or the drawn screen (or widget) with none ---
    const selection = this.workspace.selection.current.get();
    if (selection.file === undefined || selection.names.length === 0) {
      if (run.result.widget !== undefined) this.showWidget(run);
      else this.showScreen(run);
    } else {
      this.showElements(run, selection.file, selection.names);
    }
  }

  // showElements
  // The selected elements' fields: their shared layout, and each field's state.
  //   run   — the last pipeline run
  //   file  — the selection's file
  //   names — the selected names
  private showElements(run: CompletedRun, file: string, names: readonly string[]): void {
    // --- Step 1: The elements in the current text, and their manifests ---
    const cst = this.cstOf(file);
    const facts = cst === undefined ? [] : elementFacts(cst, names, run.result.diagnostics, run.result.placed);
    if (facts.length === 0) {
      this.publish(`none:${file}`, { kind: 'empty', message: 'The selection is not in the text.' });
      return;
    }
    const manifests: EffectiveManifest[] = [];
    for (const fact of facts) {
      const manifest = run.result.model.manifests.get(fact.tag);
      if (manifest === undefined) {
        this.publish(`unknown:${fact.tag}`, {
          kind: 'empty',
          message: `No manifest declares <${fact.tag}>, so the panel has nothing to show for it.`,
        });
        return;
      }
      manifests.push(manifest);
    }

    // --- Step 2: The layout, kept when its fields are the same ---
    const layout = sharedLayout(manifests.map(panelLayout));
    const view = this.ensureView('elements', file, facts.map((fact) => fact.name), layout);

    // --- Step 3: The header and each field's state ---
    const project = manifests.some((manifest) => manifest.origin === 'project');
    const [only] = facts;
    const refused = facts.length === 1 && only !== undefined && cst !== undefined ? handleRefusalReasons(cst, only.name, run.result.placements.get(only.name)) : [];
    view.summary.set({
      title: facts.length === 1 ? layout.tag : `${facts.length} elements`,
      subtitle: facts.map((fact) => fact.name).join(', '),
      notes: project && !layout.drawing ? costNotes(facts.map((fact) => fact.name), manifests, run.result.storage) : [],
      resize: refused.length === 0 ? undefined : `Can't resize: ${refused.join('; ')}`,
      problems: facts.flatMap((fact) => fact.problems.get(ELEMENT_PROBLEMS) ?? []),
    });
    // In widget context, the widget's props for *from prop*, when the
    // selection is in the widget's own manifest.
    this.api.set(undefined);
    const props = run.result.widget?.file === file ? widgetProps(run) : undefined;
    const supplies = cst === undefined ? undefined : suppliesOf(run, cst, facts);
    const context = { wellFormed: run.result.wellFormed, box: boxOf(facts.map((fact) => run.result.bounds.get(fact.name))), props, supplies, subjects: run.result.model.globals.subjects };
    this.updateFields(view.layout, view.fields, facts, context);

    // --- Step 4: The static child tables, for one element (§6.5) ---
    const element = facts.length === 1 && only !== undefined && cst !== undefined ? namedCstElements(cst).get(only.name) : undefined;
    const [manifest] = manifests;
    this.staticChildren.set(
      element === undefined || manifest === undefined ? [] : staticChildTables(element, manifest.api.elements, manifest.name),
    );

    // --- Step 5: Its flag conditions, for one element, in either context (§8.4) ---
    this.flags.set(
      element === undefined || cst === undefined
        ? undefined
        : {
            rows: flagConditions(element).map((row) => ({ ...row, problems: problemsWithin(cst, run.result.diagnostics, row.range) })),
            drawing: view.layout.drawing,
          },
    );

    // --- Step 6: Its input, for one element (§12); none in widget context (ui_spec §7.2) ---
    this.ring.set(undefined);
    this.screenCallbacks.set(undefined);
    if (element === undefined || cst === undefined || only === undefined || run.result.widget !== undefined) {
      this.input.set(undefined);
    } else {
      const position = focusRingOf(cst, (tag) => run.result.model.manifests.has(tag)).members.indexOf(only.name);
      this.input.set({
        events: elementEvents(element).map((event) => ({ ...event, problems: problemsWithin(cst, run.result.diagnostics, event.range) })),
        focusStyle: element.attributes.find((attribute) => attribute.name === 'focus_style')?.value,
        ringPosition: position < 0 ? undefined : position + 1,
        name: only.name,
        control: isControl(run.result.model.manifests, element.name),
      });
    }
  }

  // showScreen
  // With nothing selected, the drawn screen's own properties.
  //   run — the last pipeline run
  private showScreen(run: CompletedRun): void {
    this.api.set(undefined);
    this.staticChildren.set([]);
    this.input.set(undefined);
    this.flags.set(undefined);
    const file = run.result.screenFile;
    const cst = file === undefined ? undefined : this.cstOf(file);
    if (file === undefined || cst?.root === undefined) {
      this.publish('no-screen', { kind: 'empty', message: 'The project has no screen to show.' });
      return;
    }
    // The screen's focus ring (§12.2), each member with its problems.
    const ring = focusRingOf(cst, (tag) => run.result.model.manifests.has(tag));
    this.ring.set({ ...ring, problems: ring.ranges.map((range) => problemsWithin(cst, run.result.diagnostics, range)) });
    this.screenCallbacks.set(
      screenCallbacksOf(cst).map((row) => ({ ...row, problems: row.range === undefined ? [] : problemsWithin(cst, run.result.diagnostics, row.range) })),
    );
    const layout: PanelLayout = {
      tag: cst.root.name,
      origin: undefined,
      drawing: false,
      sections: [{ id: 'element', title: 'Screen', rows: [[SCREEN_NAME_FIELD]] }],
      events: [],
    };
    const view = this.ensureView('screen', file, [ROOT_TARGET], layout);
    const root: ElementFacts = {
      name: ROOT_TARGET,
      tag: cst.root.name,
      attributes: new Map(cst.root.attributes.map((attribute) => [attribute.name, attribute.value])),
      problems: new Map(),
      placed: undefined,
    };
    const display = run.result.display;
    const count = namedCstElements(cst).size;
    view.summary.set({
      title: `<${cst.root.name}>`,
      subtitle: run.result.screen ?? '',
      notes: [
        ...(display === undefined ? [] : [`Display ${display.width}×${display.height}`]),
        `${count} element${count === 1 ? '' : 's'}. Select one on the canvas or in the XML to edit it.`,
      ],
      resize: undefined,
      problems: [],
    });
    this.updateFields(layout, view.fields, [root], { wellFormed: run.result.wellFormed, box: undefined });
  }

  // showWidget
  // With nothing selected in widget context, the widget itself: its tag, the
  // frame it is shown in and how many elements its <view> has. Its <api> is
  // edited from here too (widget-api.ts).
  //   run — the last pipeline run
  private showWidget(run: CompletedRun): void {
    const widget = run.result.widget;
    this.staticChildren.set([]);
    this.input.set(undefined);
    this.flags.set(undefined);
    this.ring.set(undefined);
    this.screenCallbacks.set(undefined);
    const cst = widget === undefined ? undefined : this.cstOf(widget.file);
    if (widget === undefined || cst?.root === undefined) {
      this.publish('no-widget', { kind: 'empty', message: 'The widget is not in the text.' });
      return;
    }
    const layout: PanelLayout = { tag: cst.root.name, origin: undefined, drawing: false, sections: [], events: [] };
    const view = this.ensureView('screen', widget.file, [ROOT_TARGET], layout);
    const elements = namedCstElements(cst).size;
    const declared = run.result.model.manifests.get(widget.tag)?.declared;
    const kind = widgetKind(declared);
    view.summary.set({
      title: '<widget>',
      subtitle: widget.tag,
      notes: [
        `Frame ${widget.frame.width}×${widget.frame.height}: ${
          widget.usage !== undefined
            ? `as used at ${widget.usage}`
            : widget.savedFrame !== undefined
              ? `the saved frame '${widget.savedFrame}', from samples/widget-previews.json`
              : 'the free frame, kept by this browser; Save frame… keeps it in the project'
        }.`,
        widget.hasView ? `${elements} element${elements === 1 ? '' : 's'}. Select one on the canvas or in the XML to edit it.` : 'No <view>: the canvas shows what its C++ draws.',
      ],
      resize: undefined,
      problems: [],
      ...(kind === undefined ? {} : { kind }),
    });
    // Its <api>, each prop with the problems written inside it.
    this.api.set({
      tag: widget.tag,
      file: widget.file,
      cpp: (this.widgetNote.get()?.cpp.length ?? 0) > 0,
      rows: apiRows(cst).map((row) => ({ ...row, problems: problemsWithin(cst, run.result.diagnostics, row.range) })),
      hybrid: widget.hasView && (this.widgetNote.get()?.cpp.length ?? 0) > 0,
      binds: bindRows(cst).map((row) => ({ ...row, problems: problemsWithin(cst, run.result.diagnostics, row.range) })),
      ownsClass: declared !== undefined && hasOwnClass(declared),
      data: dataRows(cst).map((row) => ({
        ...row,
        problems: problemsWithin(cst, run.result.diagnostics, row.head),
        fields: row.fields.map((field) => ({ ...field, problems: problemsWithin(cst, run.result.diagnostics, field.range) })),
      })),
      elements: elementRows(cst).map((row) => ({
        ...row,
        problems: problemsWithin(cst, run.result.diagnostics, row.head),
        args: row.args.map((arg) => ({ ...arg, problems: problemsWithin(cst, run.result.diagnostics, arg.range) })),
      })),
      frame: frameValuesOf(widget),
      frameRows: { collections: widget.collections, values: widget.rows, target: rowsTarget(widget, this.workspace), edited: Object.keys(widget.rowEdits).length > 0 },
    });
  }

  // noteOf
  // The widget shown and its C++ sources, as the Explorer groups them with
  // its manifest; undefined while a screen is shown.
  //   run — the last pipeline run
  private noteOf(run: CompletedRun): WidgetNote | undefined {
    const widget = run.result.widget;
    if (widget === undefined) return undefined;
    const entry = groupFiles(this.workspace.documents.files.get())
      .find((group) => group.title === 'Widgets')
      ?.entries.find((candidate) => candidate.path === widget.file);
    return { tag: widget.tag, file: widget.file, hasView: widget.hasView, cpp: (entry?.sources ?? []).filter(isCppSource) };
  }

  // updateFields
  // Sets each field's state; a field whose state is unchanged stays silent.
  private updateFields(
    layout: PanelLayout,
    fields: ReadonlyMap<string, Observable<FieldState>>,
    facts: readonly ElementFacts[],
    context: Parameters<typeof fieldState>[2],
  ): void {
    for (const section of layout.sections) {
      for (const spec of section.rows.flat()) fields.get(spec.key)?.set(fieldState(spec, facts, context));
    }
  }

  // ensureView
  // The current view if its structure is the same, else a new one with fresh
  // observables, published.
  private ensureView(kind: 'elements' | 'screen', file: string, names: readonly string[], layout: PanelLayout): Extract<PanelView, { kind: 'elements' | 'screen' }> {
    const key = `${kind}\n${file}\n${names.join(',')}\n${layoutKey(layout)}`;
    const current = this.view.get();
    if (key === this.viewKey && current.kind !== 'empty') return current;
    const fields = new Map<string, Observable<FieldState>>();
    for (const spec of layout.sections.flatMap((section) => section.rows.flat())) {
      fields.set(spec.key, new Observable<FieldState>(EMPTY_FIELD, sameFieldState));
    }
    const view = { kind, file, names, layout, summary: new Observable<PanelSummary>(EMPTY_SUMMARY, sameSummary), fields };
    this.viewKey = key;
    this.view.set(view);
    return view;
  }

  // publish
  // Shows a view with no fields, once per distinct key.
  private publish(key: string, view: PanelView): void {
    this.api.set(undefined);
    this.staticChildren.set([]);
    this.input.set(undefined);
    this.flags.set(undefined);
    this.ring.set(undefined);
    this.screenCallbacks.set(undefined);
    if (key === this.viewKey) return;
    this.viewKey = key;
    this.view.set(view);
  }

  // cstOf
  // The file's current text as a CST, parsed once per text.
  private cstOf(file: string): CstDocument | undefined {
    const text = this.workspace.documents.textOf(file);
    if (text === undefined) return undefined;
    if (this.parsed?.text !== text || this.parsed.file !== file) {
      this.parsed = { text, file, cst: parseCst(text, file).cst };
    }
    return this.parsed.cst;
  }
}

/** A field before its first state. */
const EMPTY_FIELD: FieldState = {
  value: undefined,
  mixed: false,
  written: false,
  problems: [],
  disabled: undefined,
  detach: undefined,
  shown: undefined,
  reveal: undefined,
};

/** A header before its first summary. */
const EMPTY_SUMMARY: PanelSummary = { title: '', subtitle: '', notes: [], resize: undefined, problems: [] };

/** Why a widget with C++ edits only its props' defaults and help (ui_spec §7.2). */
const CPP_API_REASON =
  "This widget has C++, so its props are its class's interface, which the designer cannot check: only each prop's default and help are edited here. Rename, retype or remove one in its manifest and its C++ together.";

/** Why a widget with no class of its own declares no `<data>` or `<element>` (design_spec §6.5). */
const NO_CLASS_REASON =
  'Only a widget with a C++ class of its own (C++, or layout + C++) takes <data> or static children: each names a method on that class.';

/** Why a C++-only widget's new capacity prop is not created here. */
const NEW_CAPACITY_PROP_REASON =
  "A C++ widget's prop is set through its class (set_<name>), so a capacity prop is declared with the class: choose one of its int props.";

// widgetProps
// The shown widget's props, in declaration order, each with its value in the
// frame on the canvas: what *from prop* offers (ui_spec §7.2).
//   run — the last pipeline run, in widget context
function widgetProps(run: CompletedRun): WidgetProp[] {
  const widget = run.result.widget;
  if (widget === undefined) return [];
  const props = run.result.model.manifests.get(widget.tag)?.declared.api.props ?? [];
  return props
    .filter((prop) => prop.name !== '')
    .map((prop) => ({
      name: prop.name,
      type: prop.type,
      values: prop.type === 'enum' ? (prop.values ?? '').split(',').map((value) => value.trim()).filter((value) => value !== '') : [],
      value: widget.values.get(prop.name),
    }));
}

// layoutKey
// A layout's identity: its tag and every section's fields with their types,
// and whether the element uses each.
function layoutKey(layout: PanelLayout): string {
  return [layout.tag, ...layout.sections.map((section) => `${section.id}:${section.rows.map((row) => row.map((spec) => `${spec.key}/${spec.type}${spec.unused === true ? '/unused' : ''}`).join('+')).join(',')}`)].join('|');
}

// boxOf
// The box around the rectangles drawn; undefined if none was.
function boxOf(rects: readonly (Rect | undefined)[]): Rect | undefined {
  const drawn = rects.filter((rect): rect is Rect => rect !== undefined);
  if (drawn.length === 0) return undefined;
  const left = Math.min(...drawn.map((r) => r.x));
  const top = Math.min(...drawn.map((r) => r.y));
  const right = Math.max(...drawn.map((r) => r.x + r.width));
  const bottom = Math.max(...drawn.map((r) => r.y + r.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// suppliesOf
// What each selected element's named styles set, by element name. The scope is
// the validator's own (`styleScope`): the globals' styles, and on a screen that
// screen's over them; a widget's <view> sees only the globals, since its
// template is shared by every screen.
//   run   — the last pipeline run
//   cst   — the selected file's current CST
//   facts — the selected elements
function suppliesOf(run: CompletedRun, cst: CstDocument, facts: readonly ElementFacts[]): Map<string, Map<string, StyleSupply>> {
  const { globals, screens } = run.result.model;
  const screen = run.result.widget === undefined ? screens.find((s) => s.name === run.result.screen) : undefined;
  const scope = styleScope(globals, screen);
  const elements = namedCstElements(cst);
  const supplies = new Map<string, Map<string, StyleSupply>>();
  for (const fact of facts) {
    const element = elements.get(fact.name);
    if (element !== undefined) supplies.set(fact.name, styleSupplies(element, scope));
  }
  return supplies;
}

// optionsOf
// The editors' choices from a run's globals, drawn screen and compiled assets.
function optionsOf(run: CompletedRun): PanelOptions {
  const { globals, screens } = run.result.model;
  const screen = screens.find((s) => s.name === run.result.screen);
  return {
    fonts: globals.fonts.map((font) => ({
      name: font.name,
      height: fontHeight(font.name, globals.fonts, run.assets),
    })),
    subjects: globals.subjects.map((subject) => ({ name: subject.name, type: subject.type, ...(subject.values === undefined ? {} : { values: subject.values }) })),
    styles: [...globals.styles.map((style) => style.name), ...(screen?.styles ?? []).map((style) => style.name)],
    images: globals.images.map((image) => {
      const compiled = run.assets?.images.get(image.name);
      return { name: image.name, width: compiled?.width ?? 0, height: compiled?.height ?? 0, bytes: compiled?.bytes ?? [] };
    }),
    screens: screens.map((s) => s.name).filter((name) => name !== ''),
  };
}

// problemsWithin
// The diagnostics in `cst`'s file located inside a half-open range: an event
// row's or a ring member's, so a Pass 11 finding shows beside what it is about.
function problemsWithin(cst: CstDocument, diagnostics: readonly Diagnostic[], range: { readonly start: number; readonly end: number }): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const diagnostic of diagnostics) {
    if (diagnostic.file !== cst.file) continue;
    const offset = cst.lines.offsetOf(diagnostic.line, diagnostic.column);
    if (offset === undefined || offset < range.start || offset >= range.end) continue;
    if (!problems.some((problem) => problem.message === diagnostic.message)) {
      problems.push({ severity: diagnostic.severity, message: diagnostic.message });
    }
  }
  return problems;
}

// sameJson
// Two plain values that serialise the same: the input and ring views hold
// only strings, numbers and arrays of them.
function sameJson<T>(a: T, b: T): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// sameSummary
// Two headers that read the same.
function sameSummary(a: PanelSummary, b: PanelSummary): boolean {
  return (
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.notes.join('\n') === b.notes.join('\n') &&
    a.resize === b.resize &&
    a.kind === b.kind &&
    a.problems.map((p) => p.message).join('\n') === b.problems.map((p) => p.message).join('\n')
  );
}

// rowsTarget
// Where an edit to the frame's rows goes. A usage's rows are a sample set's,
// which addresses only an instance written in a screen, by name, and only
// its own <data>: nested collections and nested instances take none there.
//   widget    — the widget context
//   workspace — the session, for the sample set active on the usage's screen
function rowsTarget(widget: WidgetContext, workspace: Workspace): RowsTarget {
  if (widget.savedFrame !== undefined) return { kind: 'saved', name: widget.savedFrame };
  if (widget.usage === undefined) return { kind: 'free' };
  const usage = widget.usages.find((candidate) => usageKey(candidate) === widget.usage);
  const set = workspace.activeSampleSet.nameFor(usage?.screenFile);
  if (usage === undefined || usage.screenFile === undefined || usage.chain.length !== 1) {
    return { kind: 'none', reason: 'A sample set gives rows only to an instance written in a screen; this usage is inside another widget.' };
  }
  if (set === undefined || !workspace.samples.names.get().includes(set)) {
    return { kind: 'none', reason: 'A usage takes its rows from the active sample set: choose one on the canvas toolbar to edit them.' };
  }
  return { kind: 'set', set, file: usage.screenFile, element: usage.chain[0] ?? '' };
}

// frameValuesOf
// The frame drawn, as the panel's values section reads it: a saved frame's
// values with its unwritten edits over them, else the free frame's.
//   widget — the widget context
function frameValuesOf(widget: WidgetContext): ApiView['frame'] {
  const saved = widget.saved.find((frame) => frame.name === widget.savedFrame);
  if (saved === undefined) {
    return { kind: widget.usage !== undefined ? 'usage' : 'free', name: undefined, values: widget.free.values, edited: false };
  }
  const values: Record<string, string> = { ...saved.values };
  for (const [prop, value] of Object.entries(widget.edits)) {
    if (value === '') delete values[prop];
    else values[prop] = value;
  }
  return { kind: 'saved', name: saved.name, values, edited: Object.keys(widget.edits).length > 0 };
}

// sameTables
// Two sets of static child tables that show the same rows and values.
function sameTables(a: readonly StaticChildTable[], b: readonly StaticChildTable[]): boolean {
  const key = (tables: readonly StaticChildTable[]): string =>
    JSON.stringify(
      tables.map((table) => [table.tag, table.args.map((arg) => `${arg.key}/${arg.type}`), table.rows.map((row) => [...row.values.entries()])]),
    );
  return key(a) === key(b);
}

// sameOptions
// Two sets of choices that offer the same. Images compare by their compiled
// bytes' identity: an asset is recompiled into a new array when it changes,
// and is the same array on every run until then.
function sameOptions(a: PanelOptions, b: PanelOptions): boolean {
  const fonts = (o: PanelOptions): string => o.fonts.map((f) => `${f.name}:${f.height ?? ''}`).join(',');
  const subjects = (o: PanelOptions): string => o.subjects.map((s) => `${s.name}:${s.type}:${(s.values ?? []).join('|')}`).join(',');
  const sameImages =
    a.images.length === b.images.length &&
    a.images.every((image, i) => image.name === b.images[i]?.name && image.bytes === b.images[i]?.bytes);
  return (
    fonts(a) === fonts(b) &&
    subjects(a) === subjects(b) &&
    a.styles.join(',') === b.styles.join(',') &&
    a.screens.join(',') === b.screens.join(',') &&
    sameImages
  );
}
