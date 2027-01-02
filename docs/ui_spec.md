# U8G2GL Designer — UI Specification

**The visual designer for U8G2GL: functionality, architecture and layout.**

**Version**: 1.1
**Date**: September 2026
**Status**: Settled. All seven editor decisions are closed; two questions remain open (§16) after `[U-1]` closed in PR-03 (§16.1) and `[U-3]` in E-2k1. §15's schema requirements gate PR-04 — 'editor-target generation' is named there as PR-04 scope.
**Companion documents**: [design_spec.md](design_spec.md) (the framework) · [concept.md](concept.md) (why) · [implementation_plan.md](implementation_plan.md) (sequencing)

> **[UD-n]** marks a binding editor decision with its rationale. **[U-n]** marks an open question. Where this document and `design_spec.md` disagree on framework behaviour, the design spec wins; on editor behaviour, this document wins.

## Decision summary

Seven decisions, all settled. Full rationale in §3; this table is for orientation.

| | Decision | The reason it went this way |
|---|---|---|
| **[UD-1]** | Monaco + custom shell — TypeScript, React, Dockview, Vite. **Not Theia, not a VS Code fork** | Optionality. A Monaco surface can later be wrapped in Theia, Electron *or* a VS Code extension; starting in Theia forecloses the static path and the VS Code path permanently. Theia was evaluated properly and passes on licence — it is rejected on centre of gravity, not capability |
| **[UD-2]** | Static-first, served fallback, behind one `ProjectFileSystem` interface. *Amended 2026-10-26: served first, static deferred. Amended 2026-12-28: static is built too, as the hosted designer* | Static mode needs **no install at all** because the TypeScript CLI is isomorphic. The served mode costs nothing extra since Node is already required, and it covers Firefox and Safari |
| **[UD-3]** | Text is the single source of truth; the document is a **CST, not an AST** | A canvas nudge must produce a one-line diff. A parse-and-reserialise cycle that normalises the file is forbidden. Undo unifies for free as a consequence |
| **[UD-4]** | Two runtime build targets — `firmware` and `editor` | The editor must render arbitrary XML without a C++ compiler in the browser, so its Wasm build needs a class registry and property thunks. Both generate from the same `<api>` manifests; the registry compiles out under `#ifdef`, so firmware pays nothing |
| **[UD-5]** | Property panel generated entirely from `<api>` manifests | A custom widget gets a full panel — descriptions, validation, grouping — with no editor release. Same property that lets the generator handle it |
| **[UD-6]** | Sample data is design-time only, never compiled | Monochrome layout is **length-dependent**; an 8- and a 30-character string differ in whether text fits, scrolls or truncates. Designing against empty labels produces layouts that break on real data |
| **[UD-7]** | Screen-flow view is a projection, not a new capability | It reads and writes `<screen_load_event>` declarations §12 already supports. Carousel is excluded as a consumer's concern; modals are excluded because they are a *framework* capability that does not exist yet |

**The thesis underneath all of it** ([design_spec.md §1.2](design_spec.md)): the editor is the point of the programme, not a deferred extra. XML earns its place because an editor needs a document it can read back — generated C++ is write-only in practice. AI-assisted authoring is a beneficiary of a good schema, not the reason for one.

---

## 1. Purpose

The designer is the point of the U8G2GL programme ([design_spec.md §1.2](design_spec.md)). The schema, generator, runtime and Wasm renderer are infrastructure that exists to make it possible.

Monochrome UI work is **pixel work**. On a 128×64 panel an element one pixel out is visible and wrong, and fixing it is direct manipulation — nudge, align, compare — not description. The designer's job is to make that manipulation fast, exact and reversible.

**The specific gap this fills.** LVGL Pro has a visual editor whose weakness is the property and settings surface: no guidance for a non-coding user. The web drawing tools for U8g2 have a canvas, but leave navigation and application state to be written by hand. SquareLine Studio is capable but over-complex for a domain this size. The opportunity is a lean canvas *with* a property surface that teaches.

---

## 2. Design Principles

1. **Lean in machinery, complete in reach.** A monochrome screen has 5–20 elements and the tool should feel proportionate to that: no machinery the job does not need. But nothing the schema can express is out of reach.
2. **Familiar layout, minimal machinery.** Adopt the VS Code *paradigm* — side bar and panel, tabbed editor, bottom panel, status bar — because it is instantly legible. Do not adopt an IDE platform to get it ([UD-1]).
3. **Two views of one document.** Canvas and XML are the same thing seen differently. Selection, edits and errors are shared, live and bidirectional. This is the defining behaviour.
4. **Pixel-exact by default.** Every position is an integer, always visible, always nudgeable.
5. **The XML stays authored.** Round-trip preserves comments, ordering and formatting. The editor is a *co-author*, not the file's owner.
6. **The property panel teaches.** Every property carries its description, its consequence and its constraints where it is edited: its help one step away behind an ⓘ (§9.2), its reasons and problems inline. This is the gap in the incumbent tools and the main reason to build another.
7. **One editing surface, three contexts, four supporting panels.** Beyond that needs a case (§14).
8. **Everything is discoverable.** Every capability the schema offers has a visible, editable home in the UI. People learn a tool by looking at it, not by reading its manual, so a feature the UI does not show is a feature that does not exist for them. An incomplete editor is the incumbent tools' central failure; this one is complete by construction, and a test holds it there.

---

## 3. Editor Decisions

### [UD-1] Monaco plus a custom shell — not Theia, not a VS Code fork

**Stack:** TypeScript · React · Dockview (panel layout) · Monaco (text) · Wasm (canvas) · Vite.

*Evaluation.* Eclipse Theia was assessed against licence, serving and rendering (Appendix A). It passes on licence — EPL-2.0 permits closed-source commercial products — and its embedded-tooling pedigree is strong: Arduino IDE 2.0, Arm Mbed Studio, TI Code Composer Studio, STMicroelectronics STM32CubeMX2, Samsung Sokatoa. Custom-heavy UI inside Theia demonstrably works, so "Theia fights bespoke surfaces" is not supportable.

*Why not, nonetheless.* Two reasons, in order of weight:

1. **Optionality.** A Monaco-based design surface can later be wrapped in Theia, Electron, *or* a VS Code extension. Starting in Theia forecloses the static-hosting path and the VS Code path permanently. The VS Code path is not hypothetical — **PlatformIO IDE is a VS Code extension**, so target users are plausibly already there.
2. **Centre of gravity.** Theia optimises for text-editing IDEs. Our primary surface is a canvas; XML is secondary. Roughly 25–30% of this application is shell Theia would supply, and it is the least differentiated 25–30% — canvas, property panel, fonts, sample data and flow view are custom regardless.

*Cost accepted.* We build the shell. That is a real component — dockable panels, splitters, tabs — hence Dockview rather than hand-rolling. Migration to Theia or VS Code remains available, and is cheaper from this direction than the reverse.

### [UD-2] Static-first, with a served fallback — one filesystem interface

The editor programs against a single `ProjectFileSystem` interface; the implementation is chosen at runtime.

| Mode | Mechanism | Install | Browsers |
|---|---|---|---|
| **Static** | File System Access API | **None** — design work needs no toolchain | Chromium |
| **Served** | `npx u8g2gl design` over localhost | Node, already required by [D-10] | All |

*Why static is genuinely zero-install:* [D-10] made the CLI TypeScript, so schema, validator and generator are isomorphic and run unmodified in-browser. With the Wasm renderer and `bdfconv` via Wasm ([Q-2]), the entire design pipeline is client-side. Node is needed only for the *firmware* build, a separate step in the user's own toolchain.

Same frontend either way. Resolves the Chromium-only concern without imposing it on Firefox and Safari users.

*Amendment, 2026-10-05 (owner, CA-1).* The decision stands as written; what changes is sequencing. The designer is to be **browser-hosted with no server component**, so **static mode is built and served mode is deferred** — not withdrawn. `ProjectFileSystem` keeps both implementations possible behind one interface, which is what makes deferral safe, and §1.5's rule applies: build the served mode when a Firefox or Safari user actually asks, not before. Until then the designer is Chromium-only, and that is a stated limitation rather than an oversight.

*Amendment, 2026-10-26 (owner, E-D).* The decision stands as written. Its sequencing changes again: **served mode is built first, and static mode is deferred.** The premise is the owner's 2026-10-24 ruling that a designer has the full toolchain installed for building a U8G2 application, which is true of every user this release serves. Served mode is required because a real project's screens are custom widgets (G-PROBE-2), whose C++ must be compiled into the editor's Wasm, and a browser page cannot run a compiler. `npx u8g2gl design` builds that Wasm with a pinned Emscripten the CLI manages, and is never in the per-edit loop: rendering stays in-browser, per `[UD-4]`. One `ProjectFileSystem` keeps static mode possible. It is to be reassessed at the checkpoints E-D set ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §10), and built when a user without a toolchain asks.

*Amendment, 2026-12-28 (owner, H-1).* The decision stands as written, and **both modes are now built.** The owner reopened static mode about 2026-12-18, and approved the hosted designer ([hosting_design.md](hosting_design.md)) and then its beta. Served mode, `npx u8g2gl design`, is unchanged, and is still the only one with C++ widgets on the canvas and Run, because those need a compiler. Static mode is the **hosted designer**, at `design.u8g2gl.com`: the same frontend with no design server, and one more `ProjectFileSystem` for each place a project can be:

| Where the project is | Implementation | Account | Browsers |
|---|---|---|---|
| **The demo**: a sample, an empty project or the visitor's own zip, in the tab's memory only | `InMemoryProjectFileSystem` | None | All |
| **A folder on the author's computer**, opened, saved and generated into | `DirectoryProjectFileSystem`, over the File System Access API | Free, by GitHub or Google | Chrome and Edge, on a computer |

So "Static: Chromium" in the table above is true of folders only. In Firefox and Safari the page says so before anyone signs up, and offers zips and the local designer. The account is a product choice, not a lock: a folder needs no server, and nothing in it is sent anywhere. Cloud projects, for every browser, are designed (hosting_design §7) and not built.

### [UD-3] Text is the single source of truth; the canvas produces text edits

The `.xml` file is the model. The canvas is a *view* that emits text edits against it.

*Consequence — this is what makes principle 5 achievable:* the document is held as a **CST (concrete syntax tree)**, not an AST. A CST preserves whitespace, comments, attribute order and quote style, and gives every attribute an exact source range. A canvas nudge rewrites one attribute's value in place, producing a **one-line diff**. A parse-and-reserialise cycle that normalises the document is forbidden.

*Second consequence:* undo is unified for free. Canvas edits, property-panel edits and typing all become text edits on one Monaco undo stack. There is no separate canvas undo to keep in sync.

### [UD-4] Two runtime build targets — the editor's Wasm constructs objects dynamically

The CLI builds the runtime twice, mirroring LVGL Pro's `compile --target editor|cli`:

| Target | Contains | Used by |
|---|---|---|
| `firmware` | Generated code with direct setter calls ([D-17]). No registry, no property table | The device |
| `editor` | The same runtime **plus** a class registry (construct-by-name), property thunks (set-by-name), and a **draw-by-name table** for elements that have no class, generated from the same `<api>` manifests | The editor's Wasm canvas |

*Why this is necessary.* The editor must render arbitrary XML without running a C++ compiler in the browser, so the runtime must build an object graph from a description at run time. That is exactly the dynamic-creation capability [PD-3] recorded the object model as *ready for* but not *capable of*, and exactly the runtime property mechanism [D-17] deliberately removed from firmware.

*The draw-by-name table.* Per [D-18] the drawing set (design_spec §6.2) has no classes — it is served by free functions such as `u8g2gl_draw_box()`. The editor cannot construct those by name, so its target adds a table mapping tag to draw function. **Both targets call the same free function**, which is what keeps [D-9]'s single-implementation guarantee: a per-primitive class would have needed this path anyway and given two code paths through it.

*Why it costs firmware nothing.* Both are generated from one manifest, and the registry compiles out under `#ifdef U8G2GL_EDITOR`. [D-17]'s build-time manifests serve both paths: setter emission for firmware, thunk generation for the editor. This retrospectively justifies [PD-3]'s virtual base — the editor build is the first real consumer of polymorphic dispatch.

### [UD-5] The property panel is generated entirely from `<api>` manifests

No hardcoded widget knowledge. A custom widget with a manifest gets a full property panel — descriptions, validation, grouping — without an editor release. The same property that lets the generator handle it ([D-17]).

### [UD-6] Sample data is design-time only and never compiled

Named value sets per subject, used to render the canvas realistically. Never reaches firmware.

### [UD-7] The screen-flow view is a projection, not a new capability

It reads and writes `<screen_load_event>` / `<screen_back_event>` declarations that §12 already supports, adding no framework surface. Carousel configuration and modals are excluded (§7.3, §14).

---

## 4. Application Architecture

How an edit becomes pixels. Every surface in this document sits over this pipeline.

```
                    ┌──────────────────────────────────────────┐
                    │  .xml on disk (ProjectFileSystem, UD-2)  │
                    └────────────┬───────────────┬─────────────┘
                          load   │               ▲  save (explicit)
                                 ▼               │
                    ┌──────────────────────────────────────────┐
                    │  CST — text + source ranges  [UD-3]      │
                    │  single source of truth, one undo stack  │
                    └───┬──────────────────┬───────────────────┘
             text edits │                  │ semantic view
                        ▼                  ▼
        ┌───────────────────────┐   ┌──────────────────────────┐
        │ Monaco (XML editor)   │   │ Validator (PR-02 TS)     │
        │ squiggles, completion │◄──┤ [D-16] diagnostics       │
        └───────────────────────┘   └────────┬─────────────────┘
                        ▲                    │ if structurally valid
             text edits │                    ▼
        ┌───────────────┴───────┐   ┌──────────────────────────┐
        │ Canvas + Properties   │   │ Resolver (PR-04 TS)      │
        │ (views, emit edits)   │   │ expand composites,       │
        └───────────────────────┘   │ evaluate anchors/consts  │
                        ▲            └────────┬─────────────────┘
                        │                     ▼
                        │            ┌──────────────────────────┐
                        │            │ Scene description (JSON) │
                        │            │  + active sample set     │
                        │            └────────┬─────────────────┘
                        │                     ▼
                        │            ┌──────────────────────────┐
                        └────────────┤ Wasm runtime [UD-4]      │
                          framebuffer│ construct → tick → render│
                                     └──────────────────────────┘
```

### 4.1 The edit cycle

1. An edit arrives — a keystroke in Monaco, a canvas drag, a property field.
2. Non-text edits are converted to **text edits at CST ranges** and applied. One undo stack.
3. Parse is incremental and debounced — roughly 50 ms while typing, immediate for canvas edits.
4. **Validate.** Diagnostics render as Monaco markers and Problems rows whether or not the document is valid.
5. If structurally valid, **resolve** — expand composites (§13.6), evaluate constant arithmetic, anchors and `#parent_*` ([D-7], [D-20]) to literal integers.
6. Emit a **scene description**: a flat object list with resolved coordinates and properties, plus the parent index table ([A-3]).
7. Hand it to the Wasm runtime with the active sample set. It constructs, ticks and renders to a framebuffer.
8. Blit the framebuffer to the canvas at the current zoom, nearest-neighbour.

**Target: under 16 ms** from canvas drag to repaint, so dragging feels direct. Achievable at this scale — 5–20 objects and a framebuffer of 2 KB or less.

**Degraded rendering.** If the document is structurally invalid mid-edit, the canvas keeps the last good frame, dimmed, rather than blanking. Losing the picture while typing an attribute is disorienting and unnecessary. A screen that only names something the project does not have is drawn live instead (§8, *Something missing*, C-1).

### 4.2 Animation in the canvas

Widgets animate ([D-15]). The canvas runs the same `ui_handler()` loop, so scrolling labels scroll and clocks blink while designing. A **freeze toggle** stops the clock and pins animations at t=0 for stable pixel comparison — essential when aligning against an animating element. Time subjects run with the same clock and stop with it, at their sample value (§11.1).

### 4.3 Selection synchronisation

The CST gives every element a source range and a stable identity.

- **Canvas → XML:** hit-test yields the object; its id maps to a CST node; Monaco reveals and highlights that range.
- **XML → canvas:** caret offset resolves to the innermost enclosing element; the canvas selects it.
- **Project view ↔ canvas:** a row of the Project view's element tree (§6) selects its element, opening its screen on the canvas when another is drawn, and the XML reveals it as for a canvas selection; a selection made on the canvas or in the XML lights its rows and scrolls the first into view, without taking the keyboard.
- **Neither direction rewrites the document.** Selection is never an edit.

Hit-testing respects draw order ([D-4]): the topmost element under the cursor wins; repeated clicks at the same point cycle downward through overlaps. An element in a container answers with the container first, then itself (§8, *Selection*).

### 4.4 What runs where

| Concern | Static mode | Served mode |
|---|---|---|
| Parse, validate, resolve, generate | In-browser TypeScript | Same code, either side |
| Render | Wasm in-browser | Wasm in-browser |
| Font compilation | `bdfconv` via Wasm | CLI or Wasm |
| File access | File System Access API | Local server |
| Firmware build | User's own toolchain | User's own toolchain |

### 4.5 Element outlines

An **Outlines** toggle beside the freeze toggle (a dashed box, *Show every element's box*) draws every drawn element's box on the canvas, and is on until turned off (*2026-12-31*, the owner's choice): a 1-pixel dashed amber border and a faint amber fill, under any placeholder outline and the selection, over the error hatching. It shows where each element is even when it lights no pixel, which the framework Wasm's placeholder hatch otherwise shows only for project widgets, and only until the project's own Wasm loads.

- **Overlay only.** The outlines are never part of the framebuffer, so parity, a test run's diff and the lit-pixel count are unchanged by them.
- **Live.** They follow each run's element boxes, through drags and edits. A stale frame keeps the last outlines, as it keeps the selection.
- **Remembered per browser.** Off by default. Where the browser's storage is unavailable (a private window), the toggle still works and is simply not remembered.

---

## 5. User Flows

Eight flows define the tool. **F2 runs dozens of times a session and must be the fastest thing in it.**

**F1 · Lay out a screen.** Open project → select screen → drag widgets from palette to canvas → position → set properties → save.

**F2 · Adjust precisely.** Select (canvas or XML) → nudge by pixel → read coordinates → align to a neighbour.

**F3 · Bind data.** Select element → choose subject → set format string → see it render against sample data.

**F4 · Build and fix.** Continuous validation; build on demand. Errors appear as squiggles and Problems rows with file, line, column and suggestion. Click a row → land on the fault.

**F5 · Design an element.** Open element → edit in isolation against `<previews>` → set prop defaults → see what a consumer gets.

**F6 · Check against real data.** Switch sample sets — typical, empty, longest plausible — and confirm the layout survives each.

**F7 · Wire navigation.** In the flow view, drag from a focusable element to a screen; the `<screen_load_event>` is written.

**F8 · Work with fonts.** Browse glyphs, check metrics, measure whether a string fits a width before a layout depends on it.

---

## 6. Layout

```
┌───────────────────────────────────────────────────────────────────────────┐
│ File  Edit  View  Arrange  Help      departures                           │
├──┬───────────────────┬──────────────────────────────────┬─────────────────┤
│  │ PANEL: Project    │  EDITOR AREA (tabbed, splittable)│ PROPERTY PANEL  │
│  │  ▾ Project        │ ┌──────────────┬───────────────┐ │                 │
│S │      u8g2gl.xml   │ │              │               │ │ u8g2gl_clock    │
│I │      globals.xml  │ │   CANVAS     │  XML (Monaco) │ │ name: clock     │
│D │  ▾ Screens        │ │              │               │ │ ─── Geometry ───│
│E │      screen_home  │ │  ┌────────┐  │ <screen ...   │ │ x [216] y [  0] │
│  │  ▾ Widgets        │ │  │        │  │   <u8g2gl_cl..│ │ w [ 40] h [ 11] │
│B │      wd_list      │ │  │ 256×64 │  │     x="216"   │ │ ⓘ right="0" set │
│A │  ▾ Assets         │ │  │        │  │     ...       │ │ ── Appearance ──│
│R │      fonts/x.bdf  │ │  └────────┘  │               │ │ font [clock_7 ▾]│
│  │  ▸ Other files    │ │              │               │ │ ⓘ 7px, 11 glyphs│
│  │                   │ │ ⊞grid ⊡tile  │               │ │ ─── Binding ────│
│  │                   │ │ 4× ▾  ▶ anim │               │ │ bind_time [sys▾]│
│  │                   │ │              │               │ │ blink [✓]       │
│  │                   │ └──────────────┴───────────────┘ │                 │
├──┴───────────────────┴──────────────────────────────────┴─────────────────┤
│ Problems (2) │ Output │ Budget                                     ▲ ─ □  │
│ ⛔ screens/home.xml:14:32 unknown font 'small_9' — did you mean 'small_09'?│
│ ⚠ screens/home.xml:22:5  wd_list capacity 2.3 KB — 48% of RAM budget      │
├───────────────────────────────────────────────────────────────────────────┤
│ ● Built 0.4s │ default · SSD1322 256×64 │ sel 216,0 40×11 │ 4× │ RAM 4.8KB│
└───────────────────────────────────────────────────────────────────────────┘
```

| Region | Contents |
|---|---|
| **Menu bar** | **File** · **Edit** · **View** · **Arrange** · **Help**, then the project's name and, online, the state of its changes and the account |
| **Side bar** | **Generate**, then the views **Project** · **Add** · **Data** · **Fonts**; each an icon with its name under it |
| **Panel** | The open view. Project shows the project grouped by what an author edits; Add shows draggable elements as icon tiles, grouped and filed by category; Data is §11.2 and Fonts §12. Closed by a second press on its button |
| **Editor area** | Tabs per document. Default split: canvas ∥ XML. Either pane collapsible; ratio draggable. The arrangement and its sizes are remembered (below) |
| **Property panel** | Selection properties, grouped. With nothing selected, shows screen-level properties — or, in element context (§7.2), the element's `<api>` props and its free frame's values |
| **Bottom panel** | Problems · Output · Budget. Collapsible; auto-opens to Problems on a failed build |
| **Status bar** | Build state and duration · the editor Wasm and its toolchain (§6, *The toolchain*) · active target (a switch between targets when there are several, §6.4) · selection geometry · the pixel under the pointer · zoom · RAM total · while anything is unsaved, **● N unsaved · Save** |

**The editor area's arrangement.** *2026-12-29 (V-1, issue 216).* Tabs and groups are dragged to any side of one another, and dividers dragged, so an author can have the canvas above the XML. The arrangement and its sizes are remembered per browser, for every project alike (`u8g2gl.editor-layout`).

- **What is kept** is where Canvas, Problems, Output and the *files* are, and each one's share of the room; never a file's name, which files are open, or which tab is in front. Shares, not pixels, so a layout from a large window fits a small one. Only dragging is kept: resizing the window, or opening and closing tabs, is not.
- **The place where files open** is part of it even with no file open, so the first file of the next session opens where the files were: beneath the canvas, if that is where they were. If files were split into several groups, it is the group the next one would have opened in.
- **A closed Canvas, Problems or Output** is back at the next start, in the place it had. Starting again and **Reset layout** are the only ways to reopen one, so a remembered closing would leave it out of reach. A panel left floating is docked again at the next start.
- **Reset layout**, in **View**, puts the first visit's arrangement back at once and forgets the remembered one. Open files stay open, in one group, with their unsaved edits.
- A stored value that is damaged, from another version, names an unknown panel or lacks one gives the first visit's arrangement, silently. Where storage is unavailable, arranging and Reset layout still work, for the page.
- The side bar's panel and the property panel have fixed widths, so there is nothing of theirs to keep but the side bar's own state (below).

**The Project view** ends with **New screen…** (§7.1) and **New widget…** (§7.2), side by side. It is grouped by what an author edits, not by directory: **Project** (`u8g2gl.xml`, `globals.xml`), **Screens** (one entry per screen file), **Widgets** (one entry per widget, under its own name, opening its manifest; the files in its folder travel with the entry as its *Source* rather than being listed beside it) and **Assets** (fonts and images). Anything else is listed under **Other files**, so nothing on disk goes missing. A folder under `widgets/` with no manifest is C++ the widgets share: it is a Widgets entry of its own, badged *shared code*, whose row shows a *Source* group of its files and opens nothing. *Revised 2026-12-05 (E-5).* Generated output — `generated/` and the editor target's `generated_editor/` — is not listed, watched or writable from the designer. An element's row gives its **name** the room: the tag after it is shortened first, and the row's tooltip has both whole (*2026-12-25, U-2*).

**`globals.xml` before it exists.** *2026-12-16 (U-1).* A project need not have a `globals.xml`, but the Project view always lists it under **Project**, dimmed and titled *does not exist yet* while it is missing, so its form and every "+" in it are reachable. Opening it shows the form of an empty `globals.xml`, every section with nothing in it, and its tab says the file does not exist yet; **opening writes nothing**, and it has no context menu until it exists. The first add creates it (§6.4).

**Element rows.** Each Screens entry has a disclosure **▸** that lists the screen's elements under it as a tree: a container's or widget view's children nest under it, an unnamed wrapper (`<view>`, a binding's child tag) adds no row. The label still opens the screen; only the disclosure expands. A row shows the tag's icon, as the Add view draws it, the element's name and, quieter, its tag.

- **Rows are in document order, which is draw order:** a later row draws over an earlier one. The list is not reversed.
- **From the buffer.** Rows are built from the screen's current, unsaved text after every run, so a rename or an insert shows at once; text that does not parse keeps the last good rows, as the selection keeps its names. *2026-12-01 (E-4).*
- **Selecting.** A click selects the row's element through the same selection the canvas uses (§4.3); Shift-, Cmd- or Ctrl-click adds or removes it within one file. Selecting is never an edit.
- **Keys.** The rows are a WAI-ARIA tree (`tree`, `treeitem`, `aria-level`, `aria-expanded`, `aria-selected`) with one row in the tab order: Up and Down move, Home and End go to the ends, Right expands or enters, Left collapses or goes to the parent, Enter selects (Shift+Enter adds). The file rows' menu and keys are unchanged.
- **Remembered.** Which screens are expanded is remembered per browser and project; the screen the canvas shows expands the first time it is shown. Where storage is unavailable everything starts collapsed and still works.

**Widget rows: how a widget is built.** A Widgets entry has the same disclosure, which shows how the widget is built rather than only what it lays out, in up to two groups that are part of the same tree, with the same roles and keys (*E-5, 2026-12-05*):

- **Layout** — its `<view>`'s elements, as element rows, edited in element context (§7.2). A widget with no `<view>` has no Layout group; a `<view>` with no named element is a Layout row with nothing under it.
- **Source** — every file in the widget's folder other than the manifest, at any depth: headers (`.hpp`) first, then C++ (`.cpp`), then the rest, each by path. A click or Enter opens the file read-only in a View source tab (§10). Each row's context menu has **View source** and **Open in editor** (the latter for the types the server opens, as below).
- A manifest alone, with no `<view>` and no file beside it, says *no layout and no source files*. There is no "No named elements" under a widget.
- Both groups start open when the widget is expanded, and which are open is remembered per browser with the screens'.

**Kind badges.** Each Widgets entry carries a quiet badge saying how it is built, read from its manifest as the last run parsed it: *layout* (a `<view>`), *C++* (an `extends`, no `<view>`) or *layout + C++* (both). Its title explains the kind in one sentence. In element context (§7.2), with nothing selected, the property panel's heading carries the same badge. A C++ widget's canvas also shows a banner above its frame, never over its pixels, saying it draws itself in C++ and has no layout to edit, with **View source** for its `.cpp`.

**Section rows.** `u8g2gl.xml` and `globals.xml` have the same disclosure, which lists the parts of each file's form (§6.4): `u8g2gl.xml ▸ Project · Targets ▸ <each target, by name> · Output`, and `globals.xml ▸ Subjects (n) · Fonts (n) · Images (n) · Styles (n) · Consts (n)`. They are built from the current buffer after every run, as element rows are, so a count changes as an item is added, before any save; text that does not parse keeps the last rows. They use the element rows' tree roles and keys, Enter and a click opening the file with its form scrolled to that section, and their expansion is remembered with the screens'. Opening a section is never an edit.

Every entry of the Project view has a **context menu**, opened by right-click, Shift+F10 or the context-menu key, driven by the arrow keys and closed by Escape or a click outside:

- **View source…** — a widget's files (manifest, `.cpp`, `.hpp`). C++ opens read-only (§10); the manifest opens in its ordinary editor tab.
- **Open in editor** — hands the file to the author's own editor: `u8g2gl design --editor <command>` or `U8G2GL_EDITOR`, otherwise the application the system associates with the file. `code`, `code-insiders` and `cursor` open at the line. Offered, and accepted by the server, only for source and asset types (`.xml`, `.cpp`, `.cc`, `.c`, `.hpp`, `.h`, `.json`, `.md`, `.txt`, `.bdf`, `.xbm`, `.png`): the system's opener *runs* an executable file type, and the session token can write a file of any name.
- **Reveal in Finder** (macOS) or **Reveal in file manager** (elsewhere, opening the containing folder).
- **Copy path** — the project-relative path.
- **Show all elements** (screens only) — shows every element of the screen hidden in the designer (§6.3); disabled while none is.

The server starts these programs itself, with an argument array and never a shell; the editor command is split once at start-up and never comes from a request.

**The pre-release banner.** *2026-12-31, the owner's decision.* Any build but a stable release says so on one line across the top of the window, wherever it runs: its version, *Things may change*, and **Report a problem**, which is Help's **Report a bug** with the same facts filled in. The version is the tag's (`1.1.1-beta.1`), or for a build between releases its number and the words (`1.1.1 pre-release`); *About* shows the same. It cannot be dismissed. A stable release has none, and nor does the end-to-end build, which nobody is served.

**The menu bar.** *2026-12-31, the owner's decision.* Across the top of the window, in the local designer and online alike: **File**, **Edit**, **View**, **Arrange** and **Help**. Every command has its place there. It replaces five menus in three places (Menu, Feedback and Help on the side bar, Edit and View on the canvas toolbar), which looked like the buttons beside them.

| Menu | Holds |
|---|---|
| **File** | What is done with the whole project, as below, then **Save as PNG** (§8) |
| **Edit** | Undo, Redo, Cut, Copy, Paste, Duplicate, Delete, Select all (§8) |
| **View** | Zoom, the grids and rulers (§8), Outlines, **Show all hidden elements** (§6.3), the four side panels, each ticked while it is open, and **Reset layout** (above) |
| **Arrange** | Order, Group and Ungroup, Lock, Unlock and **Unlock all**, Align and Distribute (§8) |
| **Help** | The quickstart, the tutorials, the reference, *Messages explained* and **Keyboard shortcuts**; **Report a bug** and **Suggest a feature**; **About U8G2GL** |

- **It works as a desktop's does.** A click opens a menu, and with one open, pointing at another name switches to it. ← and → do the same; from an entry with a submenu → opens that first. F10 puts the keyboard on the bar and takes it back. It is a `menubar` to a screen reader, and one stop for Tab.
- **An entry that does not apply keeps its place, disabled**, and an entry shows its keys.
- **File, View and Arrange act on the project and the canvas.** **Edit acts on whichever had the keyboard last**, the canvas (or the element tree) or an XML editor, so that Undo while typing XML does not undo something else. On the XML the menu says which file, and Duplicate is disabled.
- **After an entry the keyboard is where it is of use**: on the canvas for a canvas command, and otherwise back where it was before the bar, so choosing Save all while typing does not end the typing. Escape leaves it on the menu's name, and again gives it back.
- **One table of commands** (`edit-menu-items.ts`) makes Edit, Arrange and the canvas's right-click menu (§8), so they cannot disagree.
- **File** holds only what works where the project is:

  | Where the project is | File, before Save as PNG |
  |---|---|
  | The hosted demo | New · New project in a folder… (where the host has accounts) · Open a sample ▸ each by name · Open a zip… · Open a folder… (likewise) · Save project… · Download Arduino sketch · Download project and C++ (.zip) |
  | A folder on the author's computer | the same openings · Reopen *folder* · Forget this folder · Save all · Generate, or Save and generate |
  | The local designer | Save all · Generate, or Save and generate |

  Save all is disabled while nothing is unsaved, and Save project… while every change is downloaded. **Reopen** asks the browser for the folder again and reads it again, keeping unsaved edits; **Forget** makes the browser forget it and leaves the project open. Generate is not there in a read-only project, and is disabled while one is running. Opening anything else leaves the project, and the browser asks first while work would be lost: unsaved in a folder, not downloaded in the demo.
- **Help's pages** each open in a new tab with `noopener`. Nothing is contacted until one is chosen. *2026-12-31:* they are the documents of this build: at the release's tag, at the commit deployed for a site between releases, and on `main` in a checkout. So are *Customise with C++* and *Work in your own folder*.
- **Report a bug** and **Suggest a feature** *(2026-12-29, V-1)* each open a GitHub issue form in a new tab, with the facts of *About* below filled in. The menu says that issues are public and need a GitHub account. A link carries those facts and nothing else: no project or file name, path, XML or message. The forms are in `.github/ISSUE_TEMPLATE/`; they give their own label, because GitHub ignores one in a link for most people.
- **About U8G2GL** ends Help, below a line. *2026-12-29 (V-1).* A modal box that says which build this is: the version with its channel, or *pre-release* for a build between releases, the runtime's and the schema's versions, whether the designer is hosted or local, and the browser and system. **Copy details** copies them as plain text. A build that is no release also gives its commit, so two builds with one version can be told apart. The local designer gives the version `u8g2gl --version` prints. The box links to the release notes, the licence, GitHub and U8g2.

**The side bar.** *2026-12-27 (U-5).* Every button is a Lucide icon with its name under it, and the name is its accessible name: Generate `file-code`, Project `folder-tree`, Add `square-plus`, Data `table`, Fonts `type`. A view is on the bar once it is built, never before. It replaces the earlier bar of seven icons without names, three of them (Assets, Flow, Search) for views that did not exist; images are imported in `globals.xml`'s form (§6.4, §12).

- **A view's button** opens its panel, and pressed again closes it, which gives the panel's width to the editor area; `aria-expanded` says which. The view and whether the panel is open are remembered per browser (`u8g2gl.side-bar`); storage that refuses, or holds anything else, opens Project. A command that needs a view opens it, as *Browse fonts…* opens Fonts, and puts back what was there, a closed panel included.
- **Generate** is a button of its own, at the top, above the line that separates what acts from what opens a view. It is in the info colour, `file-code` over its name. *2026-12-28 (U-5).* It runs what File's entry runs. The button always reads *Generate*; its tooltip says when it will save first. While it runs it is disabled, with a turning icon (still, for reduced motion), `aria-busy`, and one announcement. In a read-only folder, or one the browser has lost access to, it is disabled and its tooltip says why. A disabled Generate keeps the keyboard's focus.
  - **It asks before it replaces an edited file.** *2026-12-29 (V-1 WO2g), in the local designer and a folder.* When Generate would replace or delete a generated file that no longer matches its fingerprint (design_spec §13.9), a box asks *Replace your changes?*. It names up to four files, or three and a count, says the changes will be lost, and links to *Customise with C++* for where code of your own goes. **Cancel** has the focus, Escape is Cancel, and Cancel generates nothing; the project's own unsaved edits were saved before the question, as every Generate saves first. **Replace** covers the files as they were when the question was asked: if one is edited meanwhile, nothing is written and the box asks again, saying so. A file that would stay as it is is never asked about, nor one from before fingerprints. The refusal to replace a file U8G2GL did not generate comes first.
  It writes the C++ `u8g2gl generate` writes, byte for byte, into the project's own output directory. It saves first, and stops before writing anything if a file with unsaved edits changed on disk. It never replaces a file with no GENERATED marker: it names the file and writes nothing. A project with errors writes nothing. Output gets a line for each file created, updated or deleted, then the counts, or why nothing was written.
  *2026-12-28 (U-5).* **In the local designer** the design server does it, by the command's own code, from the files on disk and for the first target. The request is behind the session token and the Host check of every route ([UD-2]) and carries nothing: the project is the one the server was started with, and the output directory is the one `u8g2gl.xml` on disk names, refused if it leads outside the project, symlinks followed, or into `.git` or `node_modules`. It takes its turn with the editor builds and test runs, so nothing reads the output while it is written. There is no bar for the outcome there, so the status bar has it, announced: how many files were written, or *nothing changed*, until the next run; a click opens Output. A refusal brings Output to the front. The command stays the way for scripts and CI.
- **In the demo, Generate and Save open a box.** *2026-12-28 (U-5, the owner's decision).* The page can't write to the author's computer, so the box says so and offers the ways on. *2027-01-02 (1.2.3):* they are the same three, in the same words, as the bar's **Download** menu, each with a line that says what it is for:

  | | |
  |---|---|
  | **Arduino sketch** | Opens in the Arduino IDE |
  | **Project and C++ (.zip)** | For PlatformIO or any other build |
  | **Work in my own folder…** | Saves straight to your computer. Free account, Chrome or Edge |

  The sketch has the focus. The folder asks for an account first, and is not there on a host without accounts *(H-1 B5)*; in a browser with no folders it opens the sign-in box, which says so and leaves the project open. Escape closes the box, and focus goes back where it was.
  If the project has errors, so that no C++ can be generated, the bar and Output say why, and the box, opened if it was not, offers **Project only (.zip)**, without the C++.
  Every general Save (the canvas toolbar's, the status bar's, File's, ⌘S and ⌘⌥S) saves into the tab, then opens the box. They are live while changes are **not downloaded**, not while a file is unsaved, so an author who cancels can come back; the status bar reads **● Not downloaded · Save**. Saving a sample set or a frame by name opens no box, and nor do the direct downloads, which save into the tab first. A folder and the local designer have no box.
- **The Arduino sketch** is a zip, `<name>-arduino.zip`, with one folder the Arduino IDE opens: `<name>.ino`, the same starter `u8g2gl init --arduino --display` writes, for the project's first target, with an empty function for each one its events call; the project and its generated code in `src/u8g2gl/`; and a README with the two libraries to install, the U8G2GL version the code needs and where it is. *2026-12-29 (V-1).* The same two libraries head the `.ino`'s comment, and once the download is made a box, *Before you compile*, says them with a link: to the library's ZIP in a release's build, to the releases page in any other. The sketch starts on the screen named `main`, or with none the first in file order, and so does the constructor code in the target's form. It is a download like the other: it makes the changes safe, and errors refuse it in the same way.
- **New project in a folder…** *2026-12-28 (H-1 B4).* A page, also linked from *Open a folder*'s, that asks **Arduino sketch** (chosen at first) or **PlatformIO**, then for the folder. It writes what `u8g2gl init --arduino` or `--platformio` writes there, named after the folder, and opens it as *Open a folder* does. It never overwrites: a name the Arduino IDE refuses, a project already there (which it offers to open) or any file in the way, named, stops it before anything is written, and a failure part-way takes back what it made and nothing else. The bar then says what is next: choose a display, then copy its pins and constructor from `u8g2gl.xml`'s form into the starter, which is the author's own file and is never rewritten.

**Beside the menus**, on the same row, is the project. *2027-01-02 (1.2.3, the owner's choice):* a vertical line ends the menus and another starts the buttons, and the project's name is in the middle of the space between them, brighter than the rest, so that it does not read as one more menu. In the demo and for a folder what is said of the project follows the name, quieter, with a · between: in the demo *Not downloaded* or *Downloaded*, and nothing before the first change; in a folder *Saved* or *Unsaved changes*. Then the privacy sentence, in the demo *Only in this tab* with the whole of it as its tooltip, and what the last command did. The demo has one button, **Download**, which opens the menu above; it replaces *Keep this project* and *Download .zip with generated code*. A folder and the local designer have no such button: there Generate writes where the project is.

**The account.** *2026-12-28 (H-1 B3).* Only the hosted designer has accounts: `design.u8g2gl.com` *(2026-12-28, H-1 B5)*, its development site and a copy served on this computer. A copy at any other address is the demo alone, with no sign of accounts or folders, and nor has the local designer any. At the far right of that bar is **Sign in**, or the initial of whoever is signed in. No picture is shown, because it would come from GitHub or Google.

- **One box** for new and returning people: *Continue with GitHub*, *Continue with Google*, what an account is for, and links to the privacy notice and the terms of service, each in a new tab. Signing in is a pop-up, so the open project stays as it is. There is no email sign-in (hosting_design §8).
- **The first time only**: *What are you building on?* (optional, 200 characters), *Email me occasional news about U8G2GL* (unticked), and *I agree to the terms of service*, without which **Create account** says it is needed. *Don't create it* and Escape delete the account just made. A tab closed at this step finds it again.
- **When the terms change** *(2026-12-28, H-1 B6)*, a member who agreed to an older version is asked again, on signing in and on their next visit: *The terms have changed*, a sentence or two on what is different, links to the terms and the privacy notice, and an unticked *I agree to the terms of service*. *2026-12-29 (V-1 WO3).* It asks about emails as well, unticked even after an earlier yes: that was to emails about the beta, which is not a yes to news. It asks nothing else. Until they agree a folder waits, and the demo and its zips work as for anyone. **Agree** changes the version and its date, records the answer about emails with a date of its own, and goes on to the folder if one was asked for. **Not now** and Escape change nothing, so they are asked another time. **Sign out** keeps the account, and **Delete my account…** is there too. A change that doesn't matter to a member, such as a spelling, asks nobody; whoever changes the terms chooses.
- **The account panel** shows everything held: name, email, provider, the dates, and the two answers, which can be changed there. **Sign out** forgets the last folder too. **Delete my account** asks first, asks for another sign-in if the last was more than a few minutes ago, and deletes the profile and then the account; stopped between the two, it says what is left and offers to finish.
- **A folder takes an account.** Signed out, *Open a folder…* and *New project in a folder…* stay in File and open the sign-in box, then go on to the folder. In a browser that cannot open folders they go straight to the page that says so, and the sign-in box says so too. Those two pages and the sign-in box link to the guide, [Work in your own folder](hosted-folder.md). Signing out or deleting closes a folder's project, and asks first if it has unsaved changes; in the demo the project stays.
- Every refusal is said in words, in the box: a blocked pop-up, no connection, sign-ups closed, an email that already signs in with the other provider (and which). *2026-12-28 (H-1 B5).* When sign-in can't be reached, or isn't set up on the site, the words also say what still works: the demo, and opening and downloading zips. A pop-up the author closed is not mentioned. *2026-12-29 (V-1).* On a site whose accounts are for invited people, someone not invited is told that, that the demo still works, and that the live designer is open to everyone.

**The Add view** is a grid of 56 px icon tiles, each its element's icon over its label (cut short with an ellipsis; the tag when there is no label), grouped Framework / Project / Drawing and filed by category: the framework's in a fixed order, then a project's own. A tooltip on hover and on keyboard focus gives the label, the `<tag>` and the description. The filter matches all three; tiles are drag sources onto the canvas; they are in the tab order, and the arrow keys move between them. An element's icon is its own, else its category's, else a generic one. The icons are [Lucide](https://lucide.dev), vendored whole (THIRD-PARTY-NOTICES.md), so a project widget's icon is not limited to the ones the framework uses.

**What a drop writes.** A tile dropped on the canvas inserts one element at the drop point, with a generated name and each prop its manifest requires at its default, else the simplest value of its type; an insert that would add an error is refused with the validator's reason. A required **font** takes the project's first declared font. *2026-12-16 (U-1).* **In a project that declares no font**, it takes the default label font (`DEFAULT_LABEL_FONT`, `u8g2_font_6x10_tr`, the one `u8g2gl init` declares) and declares it too, rather than being refused for an undeclared font: the `<builtin>` is added to `globals.xml` first, creating the file if the project has none (§6.4), then the element is inserted. That is **two edits in two documents**, each one undo stop undone in its own document, as *Browse fonts…* does (§6.4, §14); both are unsaved until saved.

**Selection geometry lives permanently in the status bar.** F2 depends on knowing exact coordinates without opening anything.

**The toolchain.** *2026-12-06 (T-1).* The status bar's editor Wasm item says what draws the project's widgets: **● editor Wasm: current *hash***, **◐ building the project renderer**, **◐ stale, rebuilding**, **✕ build failed**, or, where the design server has no Emscripten to build with, **○ editor Wasm: no toolchain, project widgets are placeholders**. *2026-12-27 (U-5).* That warning, in amber, and the offer below are for a project with something only a project build can draw: a widget with C++ source, or a placeholder on the canvas. In any other project the built-in renderer draws every pixel, and the item says so in the bar's own colour, **● editor Wasm: built-in renderer, all this project needs**; there is no install button, and Run, which does need a toolchain, names `u8g2gl toolchain install` in its reason. A target with no display yet (§8) is an unfinished project, not a failed build: the item reads **○ editor Wasm: waiting for a display**, the build adds nothing to Problems beyond the target's own `U8G2GL_TARGET_NO_DISPLAY` warning, and saving `u8g2gl.xml` with a display chosen builds it (the build job's `no-display` code). *2026-12-16 (U-1 WO4).* **The build follows saves.** Saving a file under `widgets/`, `u8g2gl.xml`, `globals.xml` or any screen requests a build, because subjects, bindings and flag conditions size the binding pool the project's build compiles in; the item reads **◐ stale, rebuilding** until it finishes. A request is not a rebuild: the server hashes exactly what it compiles, so a save that changes no capacity (a label's text, a subject's value, a position) finishes at the loaded hash and swaps nothing, at the cost of the server's generate-and-hash. A change to the style count or the busiest screen's object count does rebuild, although no runtime code the editor compiles reads either ceiling — accepted, so that no binding is ever missed. A successful build replaces a failed one's diagnostics, so a `U8G2GL_EDITOR_BUILD` error from a since-fixed file leaves Problems after the save that fixes it. The Emscripten is U8G2GL's own managed install unless the session was started with `--toolchain path` or `U8G2GL_TOOLCHAIN=path` (design_spec §6.5, *Where the toolchain comes from*); one installed elsewhere is never picked up by chance.

**Install toolchain…** With no toolchain and a C++ widget, the designer offers to install it where the author sees the placeholders, rather than sending them to a terminal:

- **Where it shows.** Beside the status bar's *no toolchain*, and beside Run, whose unavailable reason then reads *no toolchain: Install toolchain… or `u8g2gl toolchain install` sets one up*, and names `toolchain status` for a session whose missing toolchain an install would not supply. It is not offered when the source tree is missing, which an install would not fix, nor when the session asked for an em++ on `PATH`, which an install would not change.
- **Nothing is downloaded until the author confirms.** The button opens the designer's own confirmation, never an operating-system dialog, stating the size (*about 1.3 GB installed, about 2 GB once in use*), the source (emsdk's repository at the pinned release and commit, from which emsdk downloads and checks the compiler) and the destination (the managed directory in the user's cache). **Install** starts it; **Cancel** or Escape closes it and sends nothing.
- **The CLI's own installer.** The design server runs exactly what `u8g2gl toolchain install` runs, one install at a time, and refuses a start that does not carry the confirmation. While it runs the button reads **Installing toolchain…**, disabled, and each line of progress reaches Output as it arrives.
- **Then it rebuilds.** On success the project's editor Wasm is rebuilt, the placeholders give way to the widgets' own pixels, the offer goes and Run becomes available. On failure Output has the reason, a partial install is removed, and the offer stands.

**Responsive behaviour.** Below roughly 1200px the property panel collapses to an icon rail and expands on selection; below 900px the XML pane collapses by default, leaving the canvas. *2026-12-27 (U-5).* At 1024×768 nothing in the bars, the panels or the display picker is cut off: beside the XML the picker is about 200 px wide, so its facts wrap, and the chosen display's facts follow the list instead of lying over it. The tool assumes a desktop-class screen — this is not a mobile target.

### 6.1 Saving

Saving is **explicit**: nothing is written to disk until the author asks. There is no autosave, because the author's IDE may hold the same files, and a write they did not ask for makes a conflict out of nothing. So the ways to save are in sight:

- **The status bar** shows **● N unsaved · Save** while any file has unsaved changes, and nothing otherwise. A click saves every unsaved file; its tooltip lists them and the shortcuts.
- **The canvas toolbar** has **Save**, enabled while the screen the canvas draws has unsaved changes. It saves that file, so a layout with no editor tab can still save what was edited on the canvas.
- **The Project view** shows a **●** after the name of every file with unsaved changes. An editor tab shows one on its own tab.
- **⌘S / Ctrl-S** saves the active editor tab's file, or, when no editor tab is active, the file of the screen the canvas draws. **⌘⌥S / Ctrl-Alt-S** saves every unsaved file. Neither opens the browser's own "Save page".

Every save is the same conditional write: a file changed on disk since it was read is never overwritten, and its conflict bar offers keep, take or compare. Saving several files saves each in turn, and Output logs each one's outcome; a failure behaves as §6.2 describes.

### 6.2 Session lifecycle (served mode)

A served designer tab belongs to one run of `u8g2gl design`. The link carries that run's session token, so it stops working when the command stops or restarts. The designer says so, rather than looking alive until a save fails:

- **The session banner.** When the server can no longer be reached (Ctrl-C, a closed terminal, a reboot), a bar across the top of the window says the design server has stopped. It names the files with unsaved changes, which are still in the tab, and says to run `npx u8g2gl design` in the project folder for a new session; until then, saving is not possible. Editing stays possible. If the same server comes back, the banner clears and the project is listed and read again, so changes made in the gap are seen.
- **A failed save is visible.** It brings Output forward, which holds the reason, and the status bar shows **✕ not saved: *file*** until that file saves or its buffer is clean again. A conflict, where the file changed on disk while its buffer was unsaved, keeps its own bar on the editor.
- **Unsaved changes are guarded.** While any buffer is unsaved, reloading or closing the tab gets the browser's own "Leave site?" prompt. With nothing unsaved it never asks.
- **A stale link explains itself.** A browser opening a link the server refuses — the bare address, an old bookmark, a tab from an earlier run — gets a short page, still a 403, saying the link needs a running session and to run `npx u8g2gl design` in the project folder. The page is the same for every refusal and names no project, path or token. The designer's own requests are still refused with JSON.

Running `npx u8g2gl design` again while a session is live reopens that session in the browser rather than starting a second one. A new session has a new token, so unsaved edits in an old tab do not carry into it. The old tab keeps them on screen, and the guard stops a reload from discarding them.

**The address.** *2026-12-29 (V-1).* Without `--port` the server takes port 28264, or any free port when that is taken, because a browser keeps what it remembers by address: with a new port each time, nothing this document calls remembered would outlive the session. So a new session is usually at the old one's address, and an old tab reaches it. The new server refuses the old token on every route, as it refuses any wrong one: the tab's banner stays, its saves fail and say so, and a reload shows the page that says how to get back in. The Host check is unchanged. The port is only a preference: a second project's session has another, and what is remembered there is its own.

### 6.3 Hiding elements in the designer

Elements layered on top of each other are hard to see and to click. Each element row in the Project view has an **eye** at its right — always visible, faint until the row is hovered or focused — that hides the element **in the designer only**. The canvas promises to draw what the device draws, and a test run checks exactly that; this hide breaks the promise on purpose, so the break is contained, visible and impossible to export.

There are two kinds of hidden, and they never mix:

| | **Hidden in the designer** (the eye) | **Hidden on the device** |
|---|---|---|
| Who sets it | The author, with the eye | A binding (`bind_flag_if_eq … flag="hidden"` and its variants) with the sample data, or `hidden="true"` |
| Where it lives | This browser only. Never in the XML, the buffer, undo, generated code, the scene on disk, a test run or a bug report | The XML; it is part of the exported UI |
| What the canvas does | Does not draw it, cannot click it | Does not draw it (the device would not either) |
| How it reads in the tree | Eye shut, row dimmed | A quiet "hidden by data" mark, not the eye: *Hidden on the device: its hidden attribute, or its bindings with the current sample data — the device would not draw it* |

- **Never an edit.** Toggling writes no text, adds no undo step and marks nothing unsaved; Save and `u8g2gl build` are unaffected by construction.
- **In the renderer, not over it.** The editor Wasm skips a hidden element at draw time, so where elements overlap the pixels beneath are exactly what the rest of the screen draws. It never sets the runtime `hidden` flag, which bindings own and which a shape, having no object, does not have.
- **A hidden element takes its contents with it.** A row nested in a hidden one is dimmed, hidden by its parent, its eye disabled. A composite instance hides everything it expands to.
- **The canvas ignores it.** A hidden element is not a hit target, a marquee does not take it and Outlines do not box it, so a click lands on what is beneath. Selected from the tree or the XML, it is outlined **dashed and without handles**, and the property panel edits it as usual.
- **The canvas says so.** While anything on the drawn screen is hidden, the canvas toolbar shows **N hidden · Show all**, where N counts the rows the author hid, not their contents. Show all, or the screen's **Show all elements**, brings them back.
- **A test run draws the exported view.** The hide is forgotten whenever a scene is applied afresh, which a test run always does, so a run with elements hidden still reports parity; the canvas re-applies the hide after each of its own runs.
- **Remembered** per browser, by project and file. A name no longer in the file is dropped, so renaming an element shows it again. Where storage is unavailable the eye still works and is simply not remembered.
- **Old project builds.** A project editor Wasm built before the CLI could hide cannot; its eyes are disabled with the reason *Hiding needs the project's editor Wasm to be rebuilt*. The build hash covers the framework sources, so upgrading the CLI rebuilds it.

### 6.4 The project-file editors

*2026-11-14 (E-2k1).* `u8g2gl.xml` and `globals.xml` are edited through forms as well as XML, because principle 8 asks that everything they can say be visible: a setting nobody knows is there does not exist for them.

**Form ∥ XML.** Opening either file shows its form in the canvas half of the editor area, beside the XML, in the split, ratio and collapse the canvas has. The XML stays live. Every form change is a text edit on that buffer through the CST, one edit and one undo stop of that file's own undo (§10's round-trip rules apply: comments, order and layout survive). Selecting a screen's tab again shows the canvas. Opening either file does not change the screen the canvas holds (§7).

**Complete by construction.** The form is not written per file. It is generated from the **project-file vocabulary** (`cli/src/core/schema/project-vocabulary.ts`), one declarative entry per element and attribute: type, default, every spelling the parser accepts and **help**, which every field shows behind an ⓘ as the property panel does (§9.2). Repeating elements are lists with add, remove and reorder; attributes are fields of their type (text, number, toggle, choice, or a picker of what the project declares). Two tests hold it there: the CLI's fails when a parser reads an attribute the vocabulary lacks, or an entry has no help; the designer's fails when a vocabulary entry has no control. Later editors replace a section with a richer one; until then the generic section is shown, so nothing is XML-only.

**Reading and writing.** The form reads each value in the one place the parser accepts it. An edit to an existing value is written where that value is; a new one is written as design_spec §5.1 shows it, `<target name>` holding `<display setup rotation …>`. A retired spelling is flagged as an error on its field. Text that cannot be read keeps the last good form, read-only, under a banner naming the problem, as the canvas keeps its last frame.

**Problems where they are fixed.** A Problems row on a project file shows on the field it is about, with its code and the Problems panel's words: the field whose value it points at, else the attribute its message names.

**Selection, both ways.** Focusing a section, item or part highlights its element in the XML, scrolling it into view if need be; moving the XML caret into an element marks its form section and scrolls the form to it. Neither takes focus, and neither is an edit.

**`u8g2gl.xml`.** *Project:* `name` and `version` are edited; `schema` is shown, never edited, and its ⓘ says why (a schema change is a migration, §15.4). *2026-12-31 (2.1).* The designer raises it itself, within 1.x, when an edit in the panel, in a form or on the canvas adds an attribute, an element or a kind of subject a later schema brought; one undo takes back both. *Targets* are added (a new one starts with the first target's display, so it draws at once), renamed, reordered and removed, never the last. *Output:* `dir` and `prefix`, with a live example of the file names and symbols they produce.

**The display picker** replaces the bare `setup` field. *2026-12-29 (V-1 WO2B).* A display still written on the `<target>`, as `init` wrote it before 1.0, shows with *Move it to `<display>`*; that, choosing any display, or changing the rotation writes the `<display>` and takes `setup` and `rotation` off the target, as one undo stop, keeping the rotation. It steps **controller**, then **size and variant**, then **bus wiring**, or searches the setup name (every word of the query in the name, falling back to `u8g2gl find`'s matching). Every option shows what the catalogue knows: pixels, framebuffer bytes, bus family and wiring, driver and tiles, and nothing it does not. *2026-11-14 (E-4a).* A size and variant's row is its size and name (`128×64 NONAME`), so it fits the narrowest picker in every browser; its bytes and tiles are in its tooltip and in each wiring's facts. *2026-12-27 (U-5).* Pixels are the panel's own size, because that is the part being chosen; when the target's rotation turns it a quarter, the size it is shown at follows: `256×64 · shown 64×256 at R1`. The status bar's target names the panel the same way. The controller links to U8G2's setup reference. Choosing a setup shows it as a **candidate**: its name, its facts and *Use this display* sit under the results and stay in view while the picker scrolls, with the preview of every screen below them (*2026-12-25, U-2*); only *Use this display* writes it, as one edit. A target with no display yet shows *no display* here, and the canvas's *Choose a display…* opens this picker on it (§8).

- *2026-11-14 (E-4b).* **The constructor snippet, where the bus fields were.** Schema 0.7 removed the pin attributes and `<bus>` (design_spec §5.1, [D-22]), and their fields and the rules that hid them by bus family went with them. Each target ends instead with one line, "Pins and bus are configured by your firmware's board (e.g. `board.h`); U8G2GL describes the panel.", then the board-side code that constructs its display: the text of `constructorSnippet()` for the target's current setup and rotation, monospace and selectable, byte for byte what `u8g2gl display <setup> --snippet` prints (design_spec §16). It follows the display and the rotation as they change, and shows nothing when the setup is not catalogued (the setup field already says why). **Copy** writes it to the clipboard and says *Copied*, or says the clipboard refused, so a copy is never claimed that did not happen. It never writes to the project. A pin or `<bus>` still written in the file is reported in Problems as `U8G2GL_REMOVED_ATTRIBUTE` at its line, with the fix; the form has no field for it.
- `rotation` shows each value with its angle (`R1 · 90°`), and *2026-11-14 (E-4b)* the mirrors by their axis: `MIRROR · mirrored left–right` and `MIRROR_VERTICAL · mirrored top–bottom`. The mirrors are offered from schema 0.7 only, or shown when the file already writes one (the validator then says it needs 0.7). Choosing one applies at once, as `R0`↔`R2` does: no impact preview, and the canvas keeps its size. The field's help says when to use them (reflective or head-up-display glass), and that rotation is how the board constructs the display (`U8G2GL_TARGET_ROTATION`), not the controller's flip mode (`setFlipMode()`), which is the firmware's. `ram_budget` shows the display's framebuffer beside it, which the §18 budget counts.
- *2026-11-14 (E-4a).* **A rotation that resizes the layout is previewed.** `R1` and `R3` swap the panel's width and height (design_spec §5.1), which can push elements off it as a new display can. Choosing one from `R0` or `R2` (or the reverse) shows it as a candidate with the impact preview below, every screen at the turned size with what falls outside named; only *Use this rotation* writes it, as one edit and one undo stop, and *Cancel* writes nothing. A change that keeps the size, `R0`↔`R2`, `R1`↔`R3` or to or from a mirror without a quarter turn, applies at once with no preview.

**The impact preview.** A candidate display, or a candidate rotation that resizes the layout, is previewed before it is used: every screen drawn at the candidate's geometry, with each element that would fall outside it outlined and named. It renders the candidate in memory, through the same pipeline the canvas uses, in a second editor-module instance, so neither the document nor the canvas changes until the author confirms. It is measured: if drawing every screen would take more than about a second at the rate the active screen took, only the active screen is shown, and the preview says why. *Measured on the departures project:* one screen, 1–2 ms.

**The target switcher** ([U-3], closed below). One canvas, and a control in the status bar naming the active target with its controller and size; with more than one target it switches between them. The canvas, an insert from the Add view and the impact preview follow the active target. The choice is a view setting of this browser, kept by project: never written to the XML, never an undo step, never unsaved. A target no longer declared, as after a rename, falls back to the first, which stays the project's default (design_spec §5.1). A test run builds the first target, so Run says so while the canvas shows another.

**Any add to `globals.xml` creates it.** *2026-12-16 (U-1).* Every add the `globals.xml` form or the Fonts view makes (a subject, font, image, style or constant, and *Add to project*) works in a project with no `globals.xml`, where it used to fail with an Output line. The file is written to disk at once holding only its root (`<globals>` and `</globals>`), as New screen… writes a screen, and the add then lands on it as one edit and one undo stop, as any form change does, so the buffer holds `<globals>` with just what was added, unsaved until saved. **Undoing that first add leaves the file in place, empty of the entry**: the file is not deleted, since creating it was a file write and undo is the document's (§14). The new file's indentation is the CST's default step, since an empty `<globals>` has none to learn from.

**`globals.xml`: the font picker and the file chooser.** *2026-11-15 (E-6).* An element that names a font or a file is never added as an empty box to type into. Its kind's "+" opens a chooser first, inline below the list as the display picker is; choosing adds the element, with what was chosen, as one edit and one undo stop, and *Cancel* adds nothing. The same chooser stays behind the field that names it, beside a text box that is still typeable.

- **The font picker** serves `<builtin>`: on *+ Built-in font*, and behind *Change font…* on its `name`, which shows the current font's facts. It searches the name as the display picker does (every word in the name, shortest first) and filters by width (fixed or proportional), size (a named range of heights, or any range, in pixels), character set and U8G2's four glyph boxes. *2026-12-31.* **Width is measured**, not read from the name: a font is fixed-width when every character it has is equally wide (design_spec §14.1). Rows are in name order, a search's closest first, or **smallest first**. Every row shows the name, its height, its widths, its decoded set and box, and a **sample drawn by U8G2 itself**, 1-bit and scaled with crisp pixels. The set and box come from U8G2's naming scheme (`fontFacts()`, design_spec §14.1); a suffix that scheme does not explain is shown as *unknown*, never guessed. Fonts the project already declares are marked *declared*. U8G2's large fonts (design_spec §14.1) are marked **large (over 32 KB): needs U8G2_USE_LARGE_FONTS**, in their row and in the current font's facts, with a tooltip saying U8G2 enables the macro on unix, ARM and ESP targets (`u8g2.h`) and that a build without it stops with an error naming the font. They are listed by default, because the ESP and ARM boards U8G2 covers can use them, and a *Hide large fonts* filter, off by default, leaves them out. The picker links U8G2's own gallery (the wiki's `fntlistall`) for the full picture. The samples are one file, fetched the first time a picker opens in a session and never by the page load.
- **The file chooser** serves `<bdf>`, `<xbm>` and `<convert>`: on their "+" and behind *Choose file…* on their `src`. It lists the project's files of the kind (`.bdf`, `.xbm`, `.png`), the current one selected; sizes are not shown, because the project listing does not carry them. Choosing adds the element with its `src`, a `name` derived from the file (lower-cased, other characters made `_`, prefixed where it would start with a digit or be reserved, and unique among the list's names) and, for `<convert>`, the `width` and `height` read from the PNG's header; if the header cannot be read they are left empty, and the validator flags them for the author. *Import from your computer…* opens the browser's own file dialog, limited to the kind's extensions, and proposes `fonts/<file>` or `images/<file>`, which the author can change. **An import never replaces a file**: a path that exists is refused, before any write, with a request to rename, and the write itself asks the server for "must not exist". An import is a file write, not an edit of the document, and the chooser says so: undo removes the element that names the file, never the file.
- *2026-11-20 (E-2k2).* **"Browse fonts…" ends the property panel's font field.** The field's dropdown lists the project's fonts; *Browse fonts…* after it opens the Fonts view (§12) for that field, the view naming it (`plat_label.font`), and the font chosen there (*Use for plat_label.font*) returns to the field. A font the project has not declared is two edits in two documents: the `<builtin>` in `globals.xml`, then the field. Each is undone in its own document (§14 excludes cross-file undo), and the view says so before the choice. Choosing or cancelling returns the sidebar to the view it showed before. *2026-12-31.* The search has the keyboard at once, and Enter or a double click on a font uses it without the button. For a prop marked `fixed_width` (design_spec §6.3), such as a log's font, the list opens with **Width** on *fixed*, and says why; the author can change it.
- *2026-11-20 (E-2k2).* **Sizes, users and the remove guard.** Each item of `globals.xml`'s fonts and images shows its size in bytes — the array the firmware links — and how many elements and styles use it, listed when clicked. Remove is refused while an item is still used, naming its users in the form's refusal banner. `<bdf>` range presets and image previews are §12's.

**`globals.xml`: subjects, styles, constants, and renaming.** *2026-11-21 (E-2k3).* Who uses a name is answered once, by the CLI's **reference finder** (`cli/src/core/references/`), which every list, guard and rename below reads. It finds references structurally, never by searching text, in every file the project loads (`u8g2gl.xml`, `globals.xml`, every screen, every widget manifest wherever it lives), with the exact text of each: `bind_*` attributes and `<bind_flag_if_*> subject=`; props a manifest types `subject`, `style`, `font` or `image`, and their `default`s; `<style name>` children, `style=` and `focus_style=`; `style_font=` overrides and a style's `font`, global or a screen's own; and each `#name` the resolver's expression tokeniser reads in an attribute value, so `#margin` in `#margin_top + 1` is not one. A screen that declares a style of its own shadows a global style of the same name there, as the validator resolves it; a widget's template sees global styles only.

- **The subjects table** replaces the subjects list. Each row is one subject: its name; its type; **Initial value**, headed as the value the firmware boots with, its ⓘ saying it is compiled in until the application calls `ui_set_<name>()`; `max_len` for a string, with what its buffer costs (`max_len + 1` bytes, §18); and **Used by**, each binding by screen and element. A click on a user selects that element on its screen, as the Project view does. Every field is the generic form's control, committing on Enter or blur as one undo stop, with its own problems beneath it. *2026-11-24 (E-3b).* Sample values join as columns, one per set (§11.5). *2026-12-31 (3.1).* A series's row has its reading type under its type, and its `length` in the `max_len` column, with the RAM of the readings beside it; it has no initial value.
- **A style's card** keeps its §10 fields, driven by `STYLE_PROPERTIES`, and ends with a **preview**: a label and a button in the style, side by side, drawn by the real renderer on a one-screen project over the project's own `globals.xml`, as the Fonts view draws its ruler, and drawn again whenever that text changes. Each is captioned with what the runtime draws of a style on it: the label its font, draw colour, font mode, alignment, vertical alignment, and `border` (its width in pixels, rounded by `radius`); the button those but vertical alignment, which only a label draws by, plus `invert` (a filled box, when not disabled), `radius` (box and border), `padding` beside a left or right alignment, and `border`, which is 1 when the style leaves it unset. *2026-11-22 (R-border).* The framework now draws a style's `border` on every element (design_spec §10), so the captions name it, and the note that said no element drew it is gone. The card lists **Used by**, by screen and element, names the screens whose own style shadows it, and gives the **radius bound**: the largest radius its users with a literal `width` and `height` allow (`min(width, height) / 2` of the smallest, named), which explains the validator's existing check before it fires and adds no rule. A user that sets its own `radius` is left out, since its own value wins (§10); with no literal-sized user, the card says the radius is checked where each user is placed.
- **A constant** lists every `#name` reference by file and attribute, one inside an expression included, each a link to it.
- **Every kind refuses Remove while it is used**, subjects, constants, styles, fonts and images alike, naming every user the finder reports, a widget template's element or a prop's default included, so Remove can never leave the project failing to validate. A global style's uses on a screen that shadows it do not hold it.
- **Rename…** is on every subject, constant, style, font and image. The dialog takes the new name and, before anything is written, lists each file it changes with its number of changes, and the **generated symbols** whose names change, old → new: a subject's `ui_set_<name>()` and `ui_subject_<name>`, a font's `ui_font_<name>` (and a `<bdf>`'s `ui_fontdata_<name>`), an image's `ui_image_<name>`, a style's `ui_style_<name>`; a constant has none. It says that application code calling the old symbols is not changed and will not compile until it is updated by hand (U8G2GL never edits application code), and that each file is undone on its own. A global style's rename leaves the screens that shadow it alone, and lists them. It is refused, naming why, before any write: a name §13.4 forbids (the validator's own rule), or for a `<builtin>` a font U8G2 does not bundle, since its name is the font; a name the same kind already declares, a screen's own styles included; or a file it would touch that is not well-formed. It is applied as **one edit per document**, each one undo stop in that document's own history (§14).
- **A name field asks.** Fields commit only on Enter or blur, so the question comes once per change. When a name with references is changed in its field (a `<builtin>`'s *Change font…* included), the same dialog opens, headed *You're renaming* **old***. Rename it in the files that reference it too?*, with the files and symbols, and three choices: **Rename everywhere**, the declaration and every reference; **Only here**, the one `globals.xml` edit, leaving the validator to flag the references; and **Cancel**, which writes nothing and shows the old name again. A name nothing references commits at once, with no question.

### 6.5 Locking elements, and moving them in the tree

*2026-12-30, C-3.* Beside the eye each element row has a **padlock**, which keeps the canvas from selecting or changing the element: a background, say, that every drag would otherwise catch.

- **The canvas passes over it.** Clicks and marquees go to what is beneath, Select all leaves it out, and a drop goes into no locked container. Selected from the tree or the XML it is outlined without handles.
- **No canvas command changes it**: not a drag, an arrow key, an align button, Cut, Delete, Duplicate, an order command, Group or Ungroup, nor a drag in the tree. With several selected, the others change and the canvas names the ones it left alone. A container that holds a locked element may be moved or reordered, which takes the element along, but not deleted, cut or ungrouped.
- **Text still can.** The property panel and the XML editor edit it, Undo steps through its changes, and Copy copies it.
- **Its contents are locked with it**, their padlocks disabled, as the eye's are.
- **Never an edit, and remembered as the eye is** (§6.3): in this browser, by project and file, dropped with its name. Nothing is written to the project.
- **The canvas says so**: **N locked · Unlock all** on its toolbar.

**Dragging rows.** An element row dropped between two others moves the element's text there; a line shows where. Dropped on a container's row it goes inside, in front of what is there. A selected row takes the selection along. In the same container only the order changes. Into another container the element keeps its place on the display, its `x` and `y` rewritten, and the drop is refused, with the reason, where Group would refuse (§8).

---

## 7. Document Contexts

One editing surface; three contexts. Switching changes *what* is edited, not *how*.

**What the canvas shows.** The screen or widget last opened, and the project's first screen until one is. Only opening a screen or a widget, or bringing its tab forward, changes it. A file with no screen of its own (a sample set, `samples/widget-previews.json`, `globals.xml`, `u8g2gl.xml`, a widget's C++) opens in its own tab and leaves the canvas, and the Data dropdown with it, as they were, and so does closing a tab. *2026-12-29 (V-1, issue 214).*

### 7.1 Screen context
A screen's `<view>` against the active target's display bounds. The default.

**New screen…** *2026-12-16 (U-1).* In the Project view, beside New widget… and in its style, it asks for the **screen's name**: the author types `home`, not `screen_home` (which would name the screen `screen_home`, in `screen_screen_home.xml`). It writes `screens/screen_<name>.xml` holding `<screen name="<name>">` with an empty `<view>`, the file `u8g2gl init` writes as `screen_main.xml` with `name="main"`, in the same house style. Refused, naming why, before anything is written, as New widget… refuses: a name §13.4 forbids (the validator's own check, reserved prefixes and C++ keywords included); a name a screen already has, read from each screen file's `<screen name>`, so a screen the parser cannot read still holds its name; and the file it would write, if it exists, since New screen… never writes over a file. The file is written at once and opens on the canvas, ready for the Add view.

**A screen with no `<view>`** has nothing to draw or drop on. The validator reports it (`U8G2GL_MISSING_REQUIRED`, unchanged), and the designer recognises that case from the code and the screen's text: its Problems row carries **Add `<view>`** beside it, and the canvas, while it shows that screen, says the screen has no `<view>` with the same button. With no screen to draw, as on a first load where the only screen lacks its `<view>`, the canvas shows that message for the first such screen Problems reports, rather than a blank frame; this chooses the message, not the screen drawn. Either button works whether or not the screen is open: it opens the screen's tab, so the change is seen, and writes an empty `<view>` as the screen's last child, as one edit and one undo stop of that screen's document, indented as the designer's inserts are. *2026-12-16 (U-1).*

### 7.2 Element context
A user-authored element, edited on the canvas as a screen is, but in a **frame** rather than a display: an element has no inherent screen position or size. Opening a widget's manifest (its entry in the Project view, or its tab) puts the canvas in element context; a screen's tab returns it to that screen. *2026-12-01 (E-4).*

Per [D-18] there are no longer two kinds of user element, so the editor's split narrows to its real cause — **whether the element has a `<view>`**:

- **An element with a `<view>`** is fully editable: layout, properties, `<api>` props and defaults.
- **An element rendered by C++** exposes its `<api>` and a preview only. The editor shows whatever the Wasm runtime draws and cannot edit it. The panel says so, with **View source** and **Open in editor** for its sources, and a banner above the frame says the same with **View source** for its `.cpp` (§6), rather than appearing broken. Its `<api>` is read-only apart from each prop's default and help, and its binds: its props are its class's interface, which the designer cannot check (E-4 Q2a).
- **An element with both** ([D-18]) — a *layout + C++* widget — edits its `<view>`, and the canvas draws it **with its class running**, as the device does: each named element the class reaches is handed to it as a member, and its `on_view_ready()` runs before the first frame, so a child the class hides is hidden and one it moves is moved. The canvas is honest that it is showing a designed structure a class drives. *Revised 2026-12-06 (E-5).*

**Layout + C++ widgets** (*2026-12-06, E-5*). What the canvas adds for an element with both:

- **Layout only.** A toolbar toggle, shown only while the frame or screen drawn holds a layout + C++ widget — in element context and on screens alike — draws each such widget's `<view>` alone: built as the class it extends, with no members handed over, none of the class's own setter props called, none of the instance's static children added, none of the sample set's `<data>` rows applied to it and no `on_view_ready()`, exactly as a layout widget's container is built. It is a view setting remembered per browser (as Outlines is), never written to the project. Freeze still pins t = 0 either way. Selection, handles, drags and the panel act on the `<view>`'s XML geometry whether or not the class has moved an element since; the class's own changes are run-time, never written.
- **Member marks.** In the Project view's Layout group, each element the class reaches is marked with the member its generated base class declares for it — `u8g2gl_label* caption`, or `wd_meter* inner` for a nested widget — in place of its tag. A drawing element (`<u8g2gl_hline>`, say) has no object, so no member and no mark, as design_spec §6.5 rules.
- **Renaming or deleting a member.** A rename or delete the designer makes to an element of such a widget's `<view>` — from the canvas, the panel, the Project view or any other edit the designer writes into the XML — first searches the widget's own `.hpp` and `.cpp` (every `.hpp`, `.h`, `.cpp` and `.cc` beside its manifest) for each affected member name as a whole word; a delete's affected names include every named element it takes with it. With no use found it writes at once. Otherwise it lists each use — file, line and the line's text, each opening the read-only source at that line — and writes only when the author confirms; Cancel or Escape writes nothing. It never edits the C++: the author fixes it, knowing where. An edit typed in the XML editor is the author's own and is not intercepted; the build reports what it breaks (§10). Today the canvas's Delete is the designer's one such edit (the panel and the Project view rename and delete no element); any added later goes through the same guard.
- **C++ errors.** A compile error in the widget's class, from the project's editor build or from Run's firmware build, is a Problem at its file and line; a click opens the read-only source there (§10).

**The frame is not the element's.** It is a size, a value for each prop and rows for each collection, and choosing one writes nothing. The canvas toolbar's **Frame** picker offers, in this order:

- **each usage** — every instance in the project, a nested one included, at its own resolved size, with its own arguments and the static children written in it (`<column>`, §9.5): *screen › element · W×H*. An element opens on its first usage.
- **each saved frame** — a named size, prop values and rows kept in `samples/widget-previews.json` (§11.6), in the file's order: *name · W×H*. *2026-12-01 (E-4b).*
- **a free frame** — the props' defaults, or values set in the property panel with nothing selected. It is **fluid**: it starts at the frame cap, the largest display any of the project's targets declares (after rotation), and is held to at least 1×1 and at most that cap. The handle on its corner and the width and height steppers resize it. A drop, drag or resize on the canvas that puts a child past its right or bottom edge grows it to contain the child, up to the cap; it never shrinks on its own. A child tied to an edge — `right=`, `bottom=`, centring or `#parent_*` — moves with that edge, so it never grows the frame. An element no screen uses opens here.

A usage frame never grows: it is the real size on a screen, so a child past its edge is a reported overflow. A saved frame never grows either: it is the size it was saved at, so a child past its edge is hatched and reported at the child's line in the manifest, naming the frame (*…in the saved frame 'narrow' of <status_bar>, 96×12*). Below the cap the free frame grows instead, so an overflow there is not reported; a child past its edge **even at the cap**, which no growth can fit, is reported the same way, once (*…in the free frame of <status_bar> at the frame cap, 256×64*), and clears when fixed. *Revised 2026-12-01 (E-4); saved frames and the cap 2026-12-01 (E-4b).*

**Saving a frame.** Choosing a frame is a view setting of this browser, per project, like the active sample set (§11); so are the free frame's size, values and rows, which are kept while a usage or saved frame is shown. Only saving writes, and each save is written to disk at once:

- On the free frame, **Save frame…** asks for a name and saves its size, prop values and rows as a new frame, which is then shown. A prop the widget requires and gives no default for, that the free frame leaves out, is taken from the first usage's value, when there is a usage (so does **Update from free frame**).
- On a saved frame, **Rename…**, **Delete** (asked first, in the toolbar) and **Update from free frame**, which gives it the free frame's size, values and rows.
- Editing a saved frame's prop values or rows in the property panel shows the change at once and keeps it unwritten, marked as such, until **Update frame** writes it or **Revert** drops it.

A save the disk refuses because the file changed since it was read is held as a conflict, as a sample set's is (§11.1). An edit to the file made outside the designer shows at once.

**A frame without a required prop.** A saved or free frame that leaves out a prop the widget requires and gives no default for is **not drawn**: what it would draw is no instance's (a required font, say, would be replaced by the fallback), and the firmware could not be generated from it. The canvas keeps its last frame, dimmed, with a banner naming the prop; its gallery tile says the same; Run is unavailable, saying why; and a saved frame's check reports it in `samples/widget-previews.json` at the frame (§11.6). The panel marks the field *required*. A value given in the panel draws it again. *2026-12-02 (E-4b WO5).*

Because a composite is a real container with its own bounds ([D-18], [D-20]), switching frames is how its anchors are checked — a resizable element whose children are absolutely positioned looks correct at exactly one width.

**The gallery.** The toolbar's **▦ Gallery** toggle shows every saved frame and every usage at once in place of the single frame: one tile per frame, each drawn through the same synthetic-screen preview with its values and rows, labelled with its name and size, and laid out to fit the canvas at one integer zoom (at most 4×). Tiles are read-only; a click makes that frame the current one and leaves the gallery. An edit made in the single view (or in the XML) is in every tile when the gallery next shows. *2026-12-01 (E-4b).*

**Rows.** A frame fills its collections — the element's own `<data>`, and each collection in its `<view>` — through the editor's fill path, exactly as a sample set fills a screen's (§11, design_spec §9.4), and only rows that check clean are drawn:

- a **usage** takes the active sample set's rows for its instance, so it previews exactly as its screen does; a set addresses only an instance written in a screen, so a nested usage, and the collections inside an instance, have none;
- a **saved frame** takes its rows in `samples/widget-previews.json`, with any unwritten edits over them;
- the **free frame** takes the rows this browser keeps for it.

With nothing selected, the property panel's **Frame rows** edits the current frame's rows with the Data view's own rows editor (§11.2), one grid per collection: on a usage the edit is to the active set, as the Data view would make it. *2026-12-01 (E-4b).*

**How it is drawn.** A frame is drawn as a **synthetic screen** — one instance of the element at 0,0, on a display the frame's size — through the unchanged pipeline: parse, expansion, resolution, realisation, the scene and the editor Wasm. So a frame at a usage's size and arguments draws exactly the pixels that instance draws on its screen. The synthetic screen is never written, never listed, and never reaches `generate`.

**Editing.** The canvas, the Add view, the property panel, the Project view's tree, XML tab, undo and Problems all work as on a screen, and every edit is a minimal text edit to the manifest's `<view>` ([UD-3]):

- Elements are selected, hit and edited by their names **in the manifest's `<view>`** — never by the mangled name an instance gives them, and never a `<prop>` of the `<api>` that shares a name. A hit on an instance nested in the `<view>` selects that instance.
- A drag keeps the form the author wrote: a `right=` stays a `right=`, measured against the element's container, and an expression or a `$prop` takes the computed-value path (Detach, Edit in XML), never a silent rewrite.
- Each property field gains **from prop ▾** beside a value or a subject: the element's props of a type the field takes (an `int` prop for a number or geometry, a `subject` prop for a `bind_*`, a `font`, `image`, `style`, `string`, `bool` or `color` prop for that type, an `enum` prop whose values the field's enum accepts). It writes `$name`, and the field then reads *from prop name* with the frame's value beside it; choosing a value or subject again replaces it.
- A drop from the Add view is judged against every usage as well as the frame: one that would overflow an instance on a screen is refused, saying which.
- An element dropped **on a screen** from the Add view is sized from its first usage; otherwise from the reach its content takes in a free frame at the cap, where content tied to an edge takes that whole axis; otherwise 16×8, as any element. *2026-12-24.* A framework element written with a font, such as a label or a button, is that font's height instead of 8, so its text shows whole; a `<bdf>` font not compiled yet leaves 8. *2027-01-02.* A control or gauge starts at the size its manifest gives (`start_width` and `start_height` on its `<api>`), big enough to recognise: 40×40 for a gauge, 60 wide for a slider. An icon menu, which needs a display's height, moves up or left if it has to, so that it is whole.
- Not here: the **Input** section and the input preview (an element inside a widget joins no focus ring, §12.2).
- Problems are the project's, plus the element's own through its frame, so an element no screen uses still has them; one its template fixes is reported once, at the manifest's line.

**Run.** Run checks the element's frame as it checks a screen (§11.4): the current frame, or every tile while the gallery shows. Each frame's synthetic screen, with its prop values, static children and rows, is built by the same firmware-target harness a screen is, and compared with the live frame: parity, or a mismatch with its pixels drawn on the frame (in the single view). The firmware draws each frame at the top left of the project's first target's display, so its pixels are compared within the frame alone, and Run is off, saying so, for a frame larger than that display, a frame without a required prop, or a gallery with no frame. A problem the build reports in a frame's synthetic screen is put at the frame — in `samples/widget-previews.json`, at the usage, or at the manifest for the free frame — and named after it, never at a file the author cannot open. With several frames the verdict is per frame. *2026-12-01 (E-4b).*

**The `<api>` editor.** With nothing selected, the property panel lists the element's props: name, type, default (the control a field of that type gets), required, help and an enum's values, with add, remove and move up and down, each one undo stop. **Renaming** a prop lists every file it changes before anything is written, then rewrites its declaration, every `$name` in the `<view>` and the attribute on every instance in the project's screens and other elements' `<view>`s — one undo stop per file, as a globals rename is (§6.4). **Removing** a prop still in use is refused, naming each reference. Then its **Binds** (design_spec §13.1), edited as the props are: a row per `<bind>` with its name, its subject type, and its target — **setter**, a bind method's name, or, on a layout + C++ element, **prop**, one of its int, bool or string props, chosen from them; choosing a prop sets the bind's type to the prop's. × removes a row. **Add bind** appends one: on a layout + C++ element, for the prop chosen beside it (first offered: a prop no bind feeds yet), `<bind name="bind_<prop>" type="<its type>" prop="<prop>" />`; otherwise, or with *a setter* chosen, `<bind name="bind_N" type="int" setter="bind_N" />`. Each change is one undo stop, and each row shows the validator's problems located inside it, as a prop's row does. An element with C++ edits its binds here too, though not its props: a `prop=` bind is generated, and a `setter=` bind names a method its author writes. *2026-12-12 (DB-2 WO4, A9).* Then, on an element with a C++ class of its own (C++, or layout + C++: the validator's test for both, design_spec §6.5), its **Data** and **Static children**, so neither is XML-only. **Add data…** opens an inline form: a name; the access method, suggested as `add_` and the name made singular (`headlines` → `add_headline`) until it is typed over; help; and the capacity — none, one of the element's int props, or, on a layout + C++ element, *a new int prop* (`max_` and the name, default 4), written with no `setter=` beside the `<data>` as one undo stop. A setter-less prop of a layout + C++ element is a template parameter its class need not declare, so it is the one prop an element with C++ gains here (Add prop stays disabled); on a C++-only element every prop is a setter call, so its capacity is chosen from its int props. Each `<data>` row edits its name, access, capacity (a new prop chosen there is written by **Create**) and help, with Add field and Remove; each field its name, its type (the validator's field types: int, bool, string, enum), a string's `max_len`, an enum's `values` and help, with ×. A new field is `<field name="field_N" type="string" max_len="32" />`; a new type drops the attributes only the old one takes. **Add static child…** takes a name, access (`add_` and the name) and help; each `<element>` row edits those, with Add arg and Remove, and each arg its name, type (the validator's arg types, the same four), an enum's `values` and `emit`, and help, with ×. Every change is one undo stop in the manifest and leaves the C++ alone (§14); a refused add (a name or access that is not a C++ identifier, a name taken, a capacity prop that cannot be) says why and writes nothing; each row shows the validator's problems located in it; and the canvas, Problems and the instance-side editors (the static-children table, the Data view's rows) take the declarations as they take a hand-written manifest's. *2026-12-17 (S-1 WO4a).* Below the tables, the current frame's prop values (the free frame's on a usage, whose values are its arguments) and its rows.

**New widget…** in the Project view asks for a name and a **kind** — *Layout*, *Layout + C++* (the default) or *C++* — and refuses a name §13.4 forbids or an element already has. It writes `widgets/<name>/<name>.xml`: an empty `<api>`, and an empty `<view>` unless the kind is *C++*; a C++ kind `extends="u8g2gl_obj"`. For a C++ kind it also writes, **once, at creation**, `<name>.hpp` and `<name>.cpp`: a short header naming the file and its purpose, and no licence or author lines, since the project's licence is its author's; the class, deriving from the generated `<name>_view` (*Layout + C++*) or from `u8g2gl_obj` (*C++*); and empty `on_view_ready()` and `tick()` (*Layout + C++*) or `tick()` and `render()` (*C++*), each with a one-line comment saying when it runs. The stubs build and run as written. The C++ is written before the manifest, so the build the manifest starts finds its class. A file it would write that already exists is refused, named, before anything is written: New widget… never writes over a file. The designer never edits the stubs afterwards; they are the author's. It opens the manifest in element context on the free frame at the cap; it is in the Add view at once. *Extract to widget* — a selection on a screen made into an element and an instance — is a later project. *Kinds and stubs 2026-12-06 (E-5).*

### 7.3 Screen-flow context
A read-write graph. Nodes are screens; edges are `<screen_load_event>` and `<screen_back_event>` declarations already present in the XML. Dragging an edge writes the event; deleting removes it. Per [UD-7] this adds no framework capability.

**Excluded, deliberately:**

| Excluded | Reason |
|---|---|
| **Carousel configuration** | `CarouselEngine` and `BoardCatalog` are esp32-app-foundation concepts. Encoding one consumer's navigation policy into a general framework is the heritage anchoring [A-1] rejects — it belongs in `modules/U8G2GLDisplay` |
| **Modals / overlays** | Not a framework capability. Needs overlay rendering, z-order beyond document order ([D-4]), a focus stack and dismissal semantics — a `[D-n]` decision and runtime work must precede any editor surface |

**Related, but not excluded — a one-of-N container** ([design_spec.md](design_spec.md)
Q-15). Showing exactly one of several children, chosen by an integer subject, is
neither of the exclusions above. It is a *mechanism* that carousel policy in
`modules/U8G2GLDisplay` could drive, and it is not a modal: it draws in document
order, so it needs no overlay rendering or z-order. It is deferred until E-3's
navigation design needs it; this pointer is here so that design finds it.

---

## 8. The Canvas

The most important surface.

**A target with no display yet** (2026-12-16, U-1; design_spec §5.1). While the active target names no display, the canvas draws nothing — there is no panel size to draw at — and shows **Choose a display to start** in the frame's place, with a **Choose a display…** button. The button opens `u8g2gl.xml`'s form at that target with its display picker open (§6.4); *Use this display* writes `setup` as it always does, as one edit, and the canvas draws from the next frame. Nothing is stale: there is no older frame being stood in for. Problems shows the target's `U8G2GL_TARGET_NO_DISPLAY` warning; the Project view, the status bar and the property panel are unchanged, with nothing on the canvas to select. A new project from `u8g2gl init` without `--display` opens this way.

**A build out of date for the scene** (2026-12-16, U-1 WO4). A binding or flag condition added in the designer can outgrow the binding pool the loaded project build was compiled with, until the change is saved and the build follows (§6, *The toolchain*). The canvas then keeps the last good frame, dimmed, with **The canvas's editor build is out of date for this scene: save to rebuild.** and a **Save** button that saves every unsaved file, as Save all does, since such a change usually spans `globals.xml` and the screen; with nothing left unsaved it is disabled while the build catches up. It is not an error in the XML, and Problems has none. The refusal carries no code, so it is recognised by three things together: the editor Wasm's text is `…: binding '…' refused` or `…: flag directive '…' refused`; the model has no errors (the validator has refused every other cause of those texts); and the loaded module is the project's own build (the framework's admits any valid project). Known false positive: a project build older than a widget manifest just changed refuses a new binding with the same text; the banner is true there too, and the manifest's save is already rebuilding. Any other refusal keeps **The editor Wasm refused the scene: …**.

**Rendering.** The Wasm runtime draws the actual framebuffer. Scaled **nearest-neighbour** — never smoothed, because a blurred 1-bit pixel misrepresents the output. Presented on dark chrome so the display bounds read as a physical panel.

**Zoom and pan** (*2026-12-30, C-2*). Fit, or 1, 2, 3, 4, 6 or 8×, from **Zoom** on the canvas toolbar, from **View** and by these, which also work during the input preview and never edit or select:

| Input | View menu | What it does |
|---|---|---|
| ⌘ or Ctrl + scroll, or a pinch | | Zooms one step at a time about the pointer |
| `+` or `=`, `-` | **Zoom in**, **Zoom out** | One step, about the middle of the panel |
| `0` | **Fit to panel** | The largest whole factor that fits, up to 8×, following the panel's size |
| Space + drag, or a drag with the middle button | | Pans |
| Scroll | | Pans |

- **The keys have no modifier**, so the browser keeps its own page zoom. They are the canvas's while it has the keyboard, or while nothing has it and the pointer is over the canvas.
- **A zoom keeps the pixel it is about in place**, and a pan goes only as far as there is display to see: a display smaller than the panel stays centred and does not move. During a drag neither does anything.
- **Each display pixel is a whole number of screen pixels.** At a screen scaling such as 150%, where 5× would be 7½, the canvas is drawn at the nearest whole size, so no pixel is wider than another.
- **The status bar** gives the zoom drawn and, while the pointer is over the display, the pixel under it.

**Grids and rulers** (*2026-12-30, C-2*). Three switches in **View**, and two icon buttons beside Outlines on the canvas toolbar (*2026-12-31*): **Rulers**, and **Grid**, which is pressed while either grid is on and turns both off, or both on. They are drawn over and round the frame and never in it, so test runs and saved frames are unaffected. At first all three are on (*2026-12-31*, the owner's choice; before, the pixel grid alone).

- **Pixel grid**: a line where each pixel begins, from 4×. Below that it would hide the pixels, and the menu says it is waiting.
- **Tile grid**: a stronger line every 8 pixels from the display's top left, from 3× (*2026-12-31*: at 1× and 2× it crowds small text), because tile boundaries are real — partial refresh works in tiles. A widget on its own is measured from its own top left, which says nothing of where the tiles fall once it is placed.
- **Rulers** along the top and left of the display, in its pixels: a mark for each tile, one for each pixel from 4×, numbers as often as they fit, the pointer's pixel, and the selection's extent. They stay in view when the display is scrolled.

The zoom and the switches are remembered in this browser, for every project.

**Save as PNG** (*2026-12-30, C-4*). In **File**, at 1, 4 or 8 image pixels to a display pixel. The browser downloads it, named after the screen or the widget; nothing is written to the project.

- **It is the picture `u8g2gl render` makes**: the same two colours, one bit a pixel, never smoothed. It has no grid, ruler, outline, handle or hatching.
- **It is what the canvas shows now**: the sample set, the moment of an animation and the input preview's focus.
- **Except the eye** (§6.3). An element hidden in the designer is in the picture, because it is on the device; the entry then reads **Save as PNG (with hidden elements)**.
- **It is disabled** while the canvas shows no frame, or an old one.

**Selection.** Click selects; repeated clicks cycle down through overlaps, a container before what is inside it (*Containers first*, below); marquee selects many; Esc clears, and so does a plain click on the dark area round the display, which also gives the canvas the keyboard (*2026-12-25, U-2*); a drag that starts there does nothing. Selected elements show handles and a live `x, y, w, h` badge. A single selected line-shaped element shows end handles instead of box handles (below).

**Containers first** (*2026-12-30, C-3*). A click or a marquee on an element in a container picks the container, the outermost first, so a group moves as one; the next click there picks the element inside. While a container, or anything in it, is selected it is *open*, and a click picks what is inside it directly. A click elsewhere closes it. A drag on a selected element moves it, so an element inside a container is dragged once it is selected. Shift+click adds or removes the topmost element and never cycles. Locked elements (§6.5) are passed over by all of these.

**Resizing.** Every element is selected by its drawn box: its own rectangle, the box around a line's, triangle's or polygon's points, or, for a circle, an ellipse, an arc, an hline or a vline, the pixels it draws (one pixel thick across a line). A handle moves one edge of that box (two at a corner) and leaves the opposite edge where it is, written in the attributes that place the element:

- **A box** (`x`, `width`, or a far anchor) rewrites those attributes, as a move does.
- **A line, triangle or polygon** is placed by its points. Every point is scaled about the opposite edge of the box around them, rounded to a whole pixel; a line's box handles are shown only with several elements selected (below). Points that all share one `x` (or `y`) have no width (or height) to scale on that axis. A single selected triangle or polygon also shows a round handle on each vertex; dragging one moves that vertex alone, snapped as a move is. Vertex handles take precedence over the box's where they overlap, and are not shown with more than one element selected.
- **A circle or ellipse** is placed by a centre and radii. A circle's handles change `radius`, a side by its own axis and a corner by the larger of the two; an ellipse's change `rx` or `ry`, a corner both. The centre moves too where it must, so the opposite edge stays put: a whole circle reaches a radius on both sides of its centre, a quadrant (`segments`) on one.
- **An arc** is placed by a centre and a radius too, but its box reaches whatever fraction of the radius its sweep draws on each side (*W-1, 2026-12-24*). The **partial-reach rule** covers all three: where the box reaches `before` pixels before the centre and `after` after it, at radius *r*, an edge moved by *d* sets the radius to round(*r* + *d* × *r* / (`before` + `after`)), and the centre moves so the opposite edge stays on its pixel, measured from the arc drawn at the new radius. For a whole circle or a quadrant this is the rule above.

**A polygon's corners are added and removed on the canvas too** (*2.3, 2027-01-01*). It is placed by points, as a triangle is, but lists them in one attribute (a prop of type `points`), so each rule above holds for its corners and every drag rewrites that one list. `x` and `y` move the shape and are not changed by a resize.

- **Each edge has a smaller hollow handle** at its middle. Dragging it adds a corner there and moves it, as one undo step. Where the middle of one of the box's sides is, and so the box's own handle, it sits a third of the way along instead. An edge under 33 screen pixels long has none until the canvas is zoomed in, nor has a shape with 64 corners.
- **Pressing a corner chooses it**, drawn larger with its colours swapped. Delete removes it and chooses the one before, and an arrow moves it. At three corners Delete says why not, and that Esc comes first to delete the shape. Esc lets the corner go and leaves the shape selected.
- **The property panel lists the corners**, each with its `x`, its `y` and buttons to add one after it, move it and remove it. A list with a mistake in it is shown as text.

**Arcs have angle handles as well.** A single selected arc (an element whose manifest declares `start_angle` and `end_angle`) keeps its box handles, which change its centre and radius, and also shows a round handle on the arc at each end of its sweep. Dragging one moves that end around the circle: the pointer's angle about the centre, in whole degrees, clockwise from 3 o'clock (design_spec §6.2), is written to `start_angle` or `end_angle`, unsnapped, as one undo step. The end is written in 1–360 and the start in 0–359, so dragging the end of an arc that starts at 0 round to 3 o'clock gives the whole ring rather than an empty sweep. Where the two handles coincide, as on a whole ring, the end is on top. A bound or computed angle refuses its handle with its reason, in the property panel too; an unwritten angle is written by the drag. **A gauge has them too** (*2.8*): it is a box, so they sit on the largest circle that fits it, where its ticks start, and its box handles resize it as any box's do. They take precedence over the box's where they overlap.

**Lines have end handles, not a box's.** A line's box is redundant, and a horizontal or vertical one is flat, so its box handles would stack on the ends and win the grab. A **single** selected line-shaped element therefore shows one round handle at each end and **no box handles**; its outline and badge stay. Line-shaped is what the element is, never whether its box happens to be flat: an element placed by exactly two points (`u8g2gl_line`, diagonal or not), or one placed by `x`, `y` and a size on one axis only (`u8g2gl_hline`'s `width`, `u8g2gl_vline`'s `height`).

- **A line's** end handles are its vertex handles: dragging one moves that point alone.
- **An hline's** left end moves `x` and changes `width` so the right end stays put; its right end changes `width`. A **vline** is the same with `y` and `height`. Each end moves along the line's own axis only, is snapped as a resize edge is, and Shift has no ratio to keep. A line stays at least one pixel long, so an end cannot be dragged past the other.
- **Dragging the line's body** still moves the whole element.
- **With several elements selected**, a line keeps the box handles of its box, as every element does.

Every attribute a handle writes must be an integer literal. A binding or an expression refuses that axis with its reason, shown beside the pointer during the drag and, while the element is selected, as **Can't resize: …** in the property panel; the other axis still follows. A line is asked only about its ends, so the panel never reports an axis it has no handle on, while a real refusal on an end, such as a bound `width`, still shows. A box, radius or radii stay at least one pixel; a triangle may become degenerate, as the validator allows. Each drag is one undo step.

**Resizing from the middle** (*2026-12-30, C-4*). While Alt is held, a drag on a box handle, or on an end of an hline or a vline, moves the opposite edge out or in by the same whole number of pixels, so the middle stays where it is. Alt may be pressed and let go during the drag, and takes effect at once.

- **Only the dragged edge snaps.** With Shift the ratio is kept, about the middle.
- **A line, triangle or polygon** is scaled about the middle of its box. **A circle, ellipse or arc** changes its radius alone, so its own centre is what stays, not its box's: a gauge's arc grows round its pivot.
- **An element centred by `hcenter` or `vcenter`** can be resized only this way, and only its size is written. Without Alt the refusal says to hold it.
- **It keeps at least one pixel** of size, or two where the size is even.
- **A vertex, a line's point and an arc's angle** have no opposite edge, and ignore Alt.

**Movement.**

| Input | Effect |
|---|---|
| Drag | Move, snapping to guides |
| Arrow | **1 px** |
| Shift + arrow | 8 px (one tile) |
| Alt + drag | Duplicate |
| Drag handle | Resize; Shift constrains ratio, Alt resizes from the middle |
| Drag vertex | Move one vertex of a line, triangle or polygon |
| Drag an edge's hollow handle | Add a corner to a polygon |
| Delete, with a corner chosen | Remove the corner |
| Drag end | Move one end of a line, hline or vline |
| Drag angle | Move one end of an arc's sweep round its circle, in whole degrees |
| Property field | Exact value; steppers ±1 |

**Commands** (*2026-12-30, C-1*). They act on the screen or widget the canvas shows, from the canvas, from the Project view's element tree, and from **Edit** and **Arrange** on the menu bar, which hold every one with its keys; Undo, Redo and the align commands have buttons as well. Either ⌘ or Ctrl works, except that the browser takes only its platform's own key for the clipboard. The user's page is [reference/designer-keys.md](reference/designer-keys.md).

| On a Mac | On Windows and Linux | Menu entry | What it does |
|---|---|---|---|
| ⌘Z | Ctrl+Z | **Undo** | Takes back the last change |
| ⌘⇧Z | Ctrl+Y or Ctrl+Shift+Z | **Redo** | Puts it back |
| ⌘X | Ctrl+X | **Cut** | Copies the selection, then deletes it |
| ⌘C | Ctrl+C | **Copy** | Copies the selection |
| ⌘V | Ctrl+V | **Paste** | Pastes what was copied |
| ⌘D | Ctrl+D | **Duplicate** | Puts a copy beside the selection, and selects the copy |
| ⌫ | Delete or Backspace | **Delete** | Deletes the selection |
| `]` | `]` | **Bring forward** | Draws the selection one element further to the front |
| `[` | `[` | **Send backward** | One further to the back |
| Shift + `]` | Shift + `]` | **Bring to front** | In front of everything in its container |
| Shift + `[` | Shift + `[` | **Send to back** | Behind everything in its container |
| ⌘G | Ctrl+G | **Group** | Puts the selection in a new container |
| ⌘⇧G | Ctrl+Shift+G | **Ungroup** | Takes the container away and leaves what was in it |
| | | **Lock**, **Unlock** | As the padlock in the element tree (§6.5) |
| ⌘A | Ctrl+A | **Select all** | Selects every element that isn't inside another, except those hidden with the eye or locked |

- **A right-click on the canvas** *(2026-12-31)* has them for what is under the pointer: Cut, Copy, Paste, Duplicate and Delete, Order, Group, Ungroup, Lock, Unlock and Align. It selects that first, by the click rule (the container, then the element), unless it is already selected. On empty canvas, the dark area round the display included, it clears the selection, as a click does, and offers Paste and Select all. Shift+F10 or the Menu key opens it for the selection, and so does Control with a click on a Mac. It edits nothing by itself, and is off during the input preview. A locked element is empty canvas to it.
- **Each is one undo step.** A drag in progress ignores them. A text field, the XML editor and a dialog keep their own keys, and nothing edits during the input preview.
- **Undo steps the document's one history** ([UD-3]), so it may take back typing in the XML. An open run of nudges is closed first. Elements a step brings back are selected.
- **The clipboard holds XML as text**: the selected elements as written, with their children and comments, on the system clipboard. So a paste works in another tab, another project and the XML editor, and XML from anywhere pastes on the canvas.
- **A paste keeps a name nothing in the project uses**, and gives a fresh one otherwise. It goes into the container it was copied from where that is on the screen shown, else the `<view>`, last, and is the selection. On another screen it lands exactly as copied. Where copies of the same elements are still on the screen, it lands 8 px right and down for each; an axis that is bound or an expression is not moved.
- **A paste is refused only when it is impossible**: text that is not well-formed XML, something that is not an element for a screen, a document with no `<view>`, or a widget inside itself. The refusal says why, on the canvas, and changes nothing.
- **Anything else is pasted and its problems reported**: *Pasted with 2 problems: no font "small_9", no style "alert"*, on the canvas and in Output, with the errors in Problems as ever. An unknown widget is pasted too, and the message says to add it or remove the element. No file or declaration is copied with an element. A drop from the Add view keeps its own, stricter check, since it creates something new and can choose valid values.
- **Cut asks what Delete asks** when a widget's C++ uses the element (§7.2).
- **Duplicate** puts each copy after its original, 8 px right and down on the axes a paste would move. **Select all** takes the view's top-level elements, without any hidden with the eye or locked.
- **Order is document order** ([D-4]), so the order commands move the element's text, with the comments on it or directly above it, among its siblings. The bracket keys go by the character typed, since some keyboards need AltGr for it.
- **Group writes an ordinary `<u8g2gl_obj>`**, named `group_1` and on, the size of what it holds, at the frontmost element's place in the order. The elements keep their order and their place on the display; one with `overflow="visible"` gives it to the group. The elements must share a container. An axis that is centred, held from a far edge, bound or computed refuses, with the reason, because its position would mean something else inside the group. On the device a group costs one object's RAM.
- **Ungroup** takes away a container that only holds its children, and is refused, with the reason, where the container does something itself: a border, a style, a binding, an event, a place in the focus ring. It asks what Delete asks when a widget's C++ uses the container.
- **Neither changes the picture.** The edited text is run through the pipeline first, and refused if it adds an error or moves or resizes any element.
- **The menu's Cut, Copy and Paste** go through the browser's clipboard API, which may ask. If it refuses, a message says to use the keys, and a cut deletes nothing.

**Something missing** (*2026-12-30, C-1*). A screen that names something the project does not have is drawn live, with stand-ins: an unknown element, or one whose image is missing, is a box of its size labelled with what is missing, holding nothing; a missing constant is 0; a binding or condition on a missing subject, a missing style and an event that loads a missing screen are as if not written; a missing font is the fallback (design_spec §9). Only the picture is lenient: each stays the error it was in Problems, `validate` and `generate`. The canvas still keeps the last good frame, dimmed (§4.1), for a value its attribute cannot take, a required coordinate left out, and an unknown element inside a layout + C++ widget whose class is loaded, because the class expects exactly the members it was built with.

**Alignment.** Edge and centre guides against siblings and display bounds appear during drag, with a snap threshold of 3 *screen* pixels — not device pixels, so it stays usable at 1×. Snapping is to integers only; there is no sub-pixel position. An align toolbar (left/centre/right, top/middle/bottom, distribute) acts on the selection:

- **Several elements** line up with the box round them; distributing needs three.
- **One element** (*2026-12-30, C-4*) lines up with the container it is in, or with the display when it is in none. The buttons' labels name which: *Align to the left edge of 'panel'*. It is written as a position, never as `hcenter` or `vcenter`, so it does not follow a later change of size. A centre that falls between two pixels is rounded.
- **What cannot move stays**, and the toolbar names it with the reason: a position that is centred, bound or computed, or an element that is locked.

**Overflow is an error; past the panel is a warning.** An element extending past its container, or starting before the display's origin, is drawn with a hatched indicator and raised in Problems as an error, because the generator rejects it. A screen's top-level element that runs past the display's far edge, right or bottom, is allowed (design_spec [D-20], *DB1-GAPS Q1a, 2026-12-04*): its part off the panel is hatched in the warning colour, in the overlay's margin, and it is a warning in Problems, `U8G2GL_OFF_PANEL`. It keeps its declared size, the frame stays live, and Run is not blocked; the device draws only its part on the panel.

**Composite instances render inline** but are not editable in place — selecting one selects the instance and offers *Open element*.

**Animation** runs live; the freeze toggle (§4.2) pins t=0.

**Hidden in the designer.** While any element of the drawn screen is hidden with the Project view's eye (§6.3), the toolbar shows **N hidden · Show all**: the canvas is then not the exported view, and says so. Locked elements show **N locked · Unlock all** (§6.5).

**Input preview** (design_spec §12, PR-09). **◎ Preview input** on the toolbar runs the drawn screen's focus ring on the canvas through the editor Wasm — the device's own dispatch, focus and screen stack, not a model of them (ruling 7). Focus goes to the ring's first visible, enabled member, as on the device. *2027-01-02:* on a screen with no ring the toolbar says so, and **Add its controls** makes one of the screen's controls and previews it, as one undo step. Then:

| Button | Key | Does |
|---|---|---|
| ◀ Prev | ← or ↑ | `BUTTON_PREV`: focus back |
| Next ▶ | → or ↓ | `BUTTON_NEXT`: focus forward |
| Press | Enter | `BUTTON_PRESS`: the focused element's `press` — a switch or checkbox toggles and a radio button is chosen, writing the bound subject; a slider, number stepper, selector or list starts and finishes being adjusted, with Prev and Next stepping through its values between |
| Long | Shift+Enter | `BUTTON_LONG_PRESS`: its `long_press` |
| ↩ Back | Backspace | Back through the screen stack, as a `<screen_back_event>` does |
| ◎ Stop preview | Esc | Leave the preview |

The keys are the preview's while it runs, except where the author is typing (a form control or the XML editor). A `<screen_load_event>` or a back switches the canvas to the screen it lands on. A callback is never run: the toolbar shows it, with its target and trigger — `callback on_reset(btn_reset, press)`. The toolbar names the focused element: `focus: volume`, or `adjusting: volume` while next and previous change its value (design_spec §12.5). Any edit to the text ends the preview; stopping it applies the scene afresh and returns to the screen it began on, so a toggled subject goes back to what the text and the sample set say.

---

## 9. The Property Panel

**The differentiator.** LVGL Pro's weakness is here, and principle 6 exists because of it. Generated entirely from `<api>` manifests ([UD-5]).

In element context (§7.2) each field also offers **from prop ▾**, and with nothing selected the panel is the element's `<api>` editor and its free frame's values; there is no Input section there. *2026-12-01 (E-4).*

### 9.1 Editors by type

| `<prop>` type | Control |
|---|---|
| `int` | Number field with steppers; coordinates grouped as x/y and w/h pairs |
| `bool` | Toggle |
| `string` | Text field; multiline where the manifest says so |
| `enum` | Segmented control for ≤3 options, dropdown above that |
| The options of a selector or a list | One text field an option, each with ↑, ↓ and ×, and *Add option*; the bars between them are never shown (design_spec §12.6). With none, bound to an enum subject, it says which names it shows and offers to write others |
| The icons of an icon menu | A button an option, its icon and its caption, which opens every image of the project, or every character of `icon_font`, as pictures at 1:1. An option moved, added or removed takes its icon with it, in the same undo step. Starting with characters writes a font beside them, and removing them removes it. *2027-01-01 (3.4)* |
| The value of an element that chooses | Dropdown of its options, or of its enum subject's names; the `int` field when there are none, or for an expression |
| `font` | Dropdown, each option rendered in its own face |
| `image` | Picker with thumbnails at 1:1. On an element that is its image's size (`exact_size`), choosing one sets `width` and `height` in the same undo step; those two are read-only, their bindings are not offered, and the canvas refuses a resize with its reason |
| `subject` | Dropdown filtered to type-compatible subjects, ending with *Declare a subject…* ([FD-5]); with none compatible, that entry alone |
| `style` | Dropdown of styles in scope |
| `points` | One row a corner: its two numbers, with buttons to add one after it, move it up or down, and remove it. Removing is refused at three corners and adding at 64 |

**What an element does not use** *2026-12-29 (V-1 WO2B).* A property the manifest lists in `unused` (`padding` on a label) has no field, unless it is already written: then its field shows with the warning, so it can be removed. For several elements it is offered when any of them uses it. Of two properties that exclude each other (`glyph` and `glyphs`), writing one disables the other's field, with the reason. *2027-01-01 (3.2).* So does a property that depends on another, by its manifest's `used_when`, while that other does not have the value it needs: a chart's `bar_gap` has a field only when `type` is `bar`.

**Style.** *2026-12-17 (S-1 WO2a).* Every element with an object has a **Style** field, first in its own section, though no manifest declares `style=`: the validator accepts it on every element and the generator applies it (§10). It is the `style` control above: the styles in scope (the globals', and on a screen that screen's own) and *not set*; choosing one writes `style="…"`, choosing *not set* removes it, each one undo stop on every selected element. A drawing element has no Style field, because the validator refuses a style on one (§13.5). A name that no style declares is kept as its own entry, *name (not declared)*, with the validator's problem beneath, as `focus_style` keeps one (§9.6). A required prop the element's named style sets (a label's `font`) is not shown as missing: its required mark is muted, its dropdown's unset entry reads *from style big (u8g2_font_6x10_tr)*, and while the element writes no value of its own a line beneath says the value is the style's. So its Reset removes the element's own attribute and leaves it valid, exactly when `validate` accepts it: the same style scope and style table are read.

**Declare a subject…** *2026-12-16 (U-1 WO3).* Every binding control (a `<bind>` or a prop typed `subject`, in a screen or a widget) ends its dropdown with *Declare a subject…*; when no subject of a type it accepts is declared, the control is that entry alone, never an empty dropdown, and when subjects exist but none fit it says so (*3 subjects declared, none of type string*). It opens inline beneath the field, with no modal: **Name**, suggested from the element and the field (`label_1_text` for `label_1`'s `bind_text`, numbered past a name taken); **Type**, only the types the binding accepts, shown fixed when there is one (an enum subject is not offered: it needs its values, and an int binding takes an int subject); and a string's **`max_len`**, default 32, with its RAM cost beside it in the `globals.xml` form's words, following what is typed. The initial value is not asked: it is set in the `globals.xml` form. Refused, naming why, before anything is written: a name §13.4 forbids (the validator's own rule), a name `globals.xml` already declares (a subject, font, image, style or constant), or a `max_len` that is not a whole number of at least 1. *Declare* writes the subject to `globals.xml`, creating it if missing (§6.4), with `max_len` written only when not the default, then binds the field to it and shows it chosen: two edits, each undone in its own document (§14). *2026-12-31 (3.1).* For a binding that takes a series it asks for the reading type and the length, and shows the RAM they cost.

### 9.2 Guidance — what makes it teach

- **Descriptions on the field, one step away.** A property whose manifest gives `help` has a quiet ⓘ after its name. Hovering the name or the ⓘ, clicking the ⓘ, or focusing it from the keyboard, opens a tooltip beside the panel: the help, then one facts line — the type; an enum's values, or a binding's subject types, separated by ` | `; and the default, if there is one (`enum · clip | dots | scroll | scroll_circular · default clip`). Escape closes it and does nothing else; the selection stays. It is the Add view's tooltip (§6), so both look and behave alike. Opening one re-renders only its field. *2026-11-12 (E-2i), the owner's decision:* this replaces help rendered as text beneath every control, so a property is explained the way an element in the Add view is. The ⓘ marks every property that has help, so its meaning is still found without guessing where to hover.
- **What needs acting on stays inline.** Why a field is disabled, its problems, and the note on a computed value with Detach and Edit in XML are shown beneath the control, never only in a tooltip.
- **Live validation.** A value the compiler would reject is flagged as typed, with the reason.
- **Consequence shown where it is incurred.** The panel shows a memory cost only where the §18 budget model computes one, so a costly choice is felt when made rather than at build time. *2026-11-24 (PR-08, [Q-19] closed):* an element whose manifest declares `<data>` shows, in the header's notes, one RAM line per block with the bytes the build allocates and how they follow — `RAM 1520 bytes for rows: 10 rows × 152 bytes (cells: 6 × string, 25 bytes each, max_len 24 + 1, at 0; padded to 4)` (design_spec §6.5, §18). It is the instance's own figure, so editing `max_rows` from 10 to 1 changes it on the next run, and the capacity props' `help="Determines allocated RAM"` is now true. A block that cannot be sized says so instead, beside the problem that refuses it. A project widget without `<data>` keeps the muted line *RAM cost not reported for project widgets*, and a framework element shows no RAM line.
- **Constraint awareness.** Setting `right` disables `x` with an explanation rather than silently conflicting (§7.2 forbids over-constraint). Setting `bind_text` disables `text`.
- **Binding assistance.** Choosing a subject offers a format string with the correct conversion for its type and rejects mismatches (§8.4).
- **Font feedback.** Selecting a font shows pixel height and glyph coverage, and warns when bound text may exceed the element width at that font.
- **Defaults are visible.** A property at its default renders greyed, gaining a *reset* affordance once overridden, so what has been deliberately set is obvious at a glance. Where a named style sets it, a segmented control and a toggle show the **style's** value, greyed the same way and naming the style on hover, because that is what the canvas draws; a click still writes the element's own (*2026-12-25, U-2*).
- **A suggested name is there to be replaced.** *2026-12-25 (U-2).* A form that opens on one (*Declare a subject…*, *Rename…*) has it selected, and so has a name field when a click or Tab enters it, so typing replaces it; a second click places the caret.

### 9.3 Grouping

Geometry · Appearance · Content · Binding · Advanced. Order and grouping come from the manifest, so widget authors control their own panel. Advanced collapses by default.

### 9.4 Multi-selection

Shared properties show a common value or a mixed indicator; editing applies to all. Geometry shows the bounding box, with align and distribute acting on the set.

### 9.5 Static children

An element whose manifest declares `<element>`s (design_spec §6.5) ends with a
table of its **static children**, one per `<element>` kind, headed *`<column>`
children*: a row per child in document order, a column per `<arg>`, each cell the
control its type gets in §9.1 (a width is a number field with steppers, a
three-value `align` a segmented control). Below each row's arguments, ↑ and ↓
move it and × removes it; *Add `<column>`* adds a copy of the last row after it,
or the first with each argument's plainest value (0, false, the first enum
value, empty text). Every change, a committed value included, is one undo stop
and the smallest text edit, computed from the current text with the element
found by name, as every field is (§10). A table shows for one selected element
only. A static child is never named, so opening a screen never writes a name
into one ([U-1]).

### 9.5a Conditions: an element's flag conditions

*2026-12-12 (DB-2 WO4, A9).* An element's `bind_flag_if_*` conditions
(design_spec §8.4) are authored here, so none is XML-only. One selected element,
on a screen or in an element's `<view>`, has a **Conditions** section: a row per
condition in document order, each two lines — its subject, picked from the
project's int, enum and bool subjects, its variant and ×; then its `ref_value`
and its flag. Only the variants the subject's type takes are offered: all four
(`eq`, `not_eq`, `gt`, `lt`) for an int or an enum, `eq` and `not_eq` for a
bool. The reference is offered by name where it has one — an enum subject's
values, a bool's `true` and `false` — and typed for an int, committed on Enter or
on leaving the field. The flag is `hidden` or `disabled`; a drawing element,
which has no object, is offered `hidden` only. Several rows on one flag set it
while any of them holds (§8.4). **Add condition** appends
`<bind_flag_if_eq subject="…" ref_value="…" flag="hidden" />` on the first
subject, its reference the enum's first value, `true`, or 0. Choosing a subject
whose type does not take the row's variant or reference moves them to ones it
does (`eq`; the first value, `true` or 0), so the row stays valid. A value written
by hand that the table does not offer, such as a widget's `$prop` subject, is
shown as written. Every change is one undo stop and the smallest text edit, as
every field is (§10), and each row shows the problems located inside it.

### 9.6 Input: events, focus_style and the focus ring

Everything §12 of design_spec defines is authored here, so none of it is
XML-only (PR-09).

**An element's Input section.** One selected element has an **Input** section,
after the first section for a control and last for anything else: **In the focus
ring**, a switch that adds it at the end of its screen's ring or takes it out,
and its stop; its
`focus_style`, a dropdown of the styles in scope; and its events, a row each in
document order — the trigger (`press`, `long_press`, `value_changed`), then the
action: **Load screen**, with the target picked from the project's screens;
**Back**; or **Callback**, with the C function's name, committed on Enter or on
leaving the field. ↑ and ↓ move a row, × removes it, and **Add event** appends
one of the action chosen under **New event**, with trigger `press`. Changing a row's action rewrites
that event element, keeping its trigger. Each event is two lines, so the section
fits the panel at any width and never scrolls it sideways: the trigger, the
action and the row's ↑ ↓ ×, then its target (the screen, or the callback's name)
across the panel. `focus_style`, trigger, action and target each have an ⓘ for
their help, as a field does (§9.2), and so do the Focus ring's members and
`wrap`.

**The screen's Focus ring.** With nothing selected, the screen's panel has
its **Focus ring**: its members in order, each with ↑, ↓ and ×; `wrap`;
and **Add to ring**, whose dropdown offers only the named elements written in
the screen that are not members yet. An element left out never takes focus
(design_spec §12.2).

**Opening and closing.** Below the ring, **When it opens** and **When it closes**
name the screen's `on_open` and `on_close` functions (design_spec §12.4). Each
lands as one undo stop, an empty name removes the attribute, and a wrong one is
reported beside its field. Writing one raises the project's schema to 1.2. The
input preview lists each call, as `start_scan(networks, open)`, and runs none.

**Controls join by themselves.** *2027-01-02 (owner's decision, 1.2.3):* a
control, which is a built-in filed under *Controls*, joins the end of the ring
when it is dropped, pasted or duplicated on a screen, in the same undo step. It was opt-in, and
a control that ignored every press was the common result. Labels, shapes and
indicators do not join, and existing screens are not changed. Deleting an
element takes it out of the ring, and a cut pasted on the same screen joins again. Adding the first member writes `<focus_ring
wrap="true">` at the end of `<view>`; removing the last removes it, because an
empty ring and no ring mean the same — the screen ignores input.

**The Project view** marks each ring member's row with its stop, **◎2**, from the
ring as written; a ring's `<focus>` entries are no rows of their own.

**Problems where they are made.** Each event row and ring member shows the
diagnostics located inside it: an unknown target screen or an invalid callback
on its row; a ring member with no events whose value input does not change
(`U8G2GL_INERT_FOCUS_STOP`, a warning — a highlight-only stop can be
deliberate) or a duplicate on its member.

Every change is one undo stop and the smallest text edit, computed from the
current text with the element found by name, as every field is (§10).

---

## 10. The XML Editor

Monaco, configured for this schema.

- **Schema-driven completion** — valid elements and attributes at the cursor from PR-02's schema, including enum values and declared font, image and subject names.
- **Inline diagnostics** — [D-16] JSON mapped to markers; hovers carry the suggestion.
- **Two-way selection sync** (§4.3).
- **Go to definition** on an element tag, font, image, style or subject name.
- **Format on demand only, never on save** — formatting belongs to the author (principle 5).
- **Breadcrumbs** showing the element path at the caret.

**View source.** A widget's C++ opens in a read-only tab, highlighted as C++ and marked *read-only* in its title, read through the server's ordinary file route and refreshed when the file changes on disk. A Problems row on a C++ file — a failed widget build, say — opens the same tab at its line. Editing C++ is the author's editor's job (§14): **Open in editor** (§6) is one click away.

**A layout + C++ widget's class** (*2026-12-06, E-5*). Its compile errors — from the editor build and from Run's firmware build alike — are Problems at the file and line the compiler names: the widget's `.hpp` or `.cpp`, or its generated base class (`generated/<name>_view.hpp`). A member the class names that its `<view>` no longer has is such an error. Renaming or deleting an element in the XML editor is not checked against the class (§7.2): the next build says, at the line. The errors in the author's own files come first, then the rest in the compiler's order, since one mistake in a class can also fail in a library header and in generated code; a path outside the project is shown with the home folder as `~`, in the message too (*2026-12-25, U-2, #125*).

**Round-trip is non-negotiable.** A canvas nudge must produce a one-line diff. Comments, blank lines, attribute order and indentation elsewhere survive untouched. This constrains implementation ([UD-3]) and is the requirement most likely to be quietly compromised under delivery pressure — hence its restatement here.

---

## 11. Sample Data

**Design-time values for bindings and collections.** Without them the canvas renders empty labels and blank tables, and a layout cannot be judged.

This matters more in monochrome than in colour UI because **layout is length-dependent**: an 8-character station name and a 30-character one differ in whether text fits, scrolls or truncates. Designing against empty strings produces layouts that break on real data.

**Three kinds of value, which the UI never blurs** (E-3, approved 2026-11-17):

| | **Initial value** | **Sample value** | **Collection sample rows** |
|---|---|---|---|
| Lives in | `globals.xml` `value=` | A sample set | A sample set |
| Compiled into the firmware | **Yes**: the boot frame | Never | Never |
| Scope | Per subject | Per subject, per set | Per collection widget instance (screen + element name), per set |
| Edited in | Subjects table, "Initial value" | Subjects table, one column per set; Data view | Data view, a typed grid per instance |

- A set may leave a subject out. Then the initial value applies, and the UI shows that it was inherited. With neither, the element shows the visible placeholder below.
- **Sample sets live in `samples/<set>.json`** in the project (S1, closing [U-6]): shared through source control, read by the designer and by test runs, **ignored by `generate` and `validate`**, outside the schema. The active set is view state chosen per screen and remembered per browser, by project and screen (`u8g2gl.samples:<project>` in the browser's storage, §11.4), never written to the project. No set active is the initial values alone.
- **Beside them, `samples/widget-previews.json`** holds a widget's saved frames (§7.2, §11.6) under the same rules: shared through source control, never compiled, ignored by `generate` and `validate`. It is not a set: the set list, the switcher and a test run's cases never take it for one, and no set can be named `widget-previews`.
- **Collection widgets take sample rows** ([D-8]: collections are not subjects). A widget declares the shape of its rows with `<data>` in its manifest (design_spec §6.5), and the editor fills it by name through the registry (design_spec §9.4): every field of every row is typed, and every collection's capacity is the instance's own.
- **Never compiled** ([UD-6]).

An element bound to a subject with no sample value renders a visible placeholder rather than blank, so the omission is obvious rather than silent.

### 11.1 The set file

*E-3b, 2026-11-24.* One JSON file per set, `samples/<set>.json`, one level deep:

```json
{
  "u8g2gl_samples": 1,
  "screens": [ "screens/screen_departures.xml" ],
  "values": { "platform": "4", "box_fill": 3 },
  "rows": {
    "screens/screen_departures.xml": {
      "formation": [ { "number": 1, "class_type": "first", "wheelchair": false, "bike": false, "loading_pct": 40 } ],
      "services":  [ { "cells": ["10:15", "Reading", "3", "On time"] } ]
    }
  }
}
```

- `u8g2gl_samples` is the format version, 1.
- **Which screens a set fits** (*DB1-GAPS G13, Q4a, 2026-12-04*). `screens`, optional, lists screen files, keyed as `rows` is (the screen's project-relative file, forward slashes). With `screens`, the set fits exactly those screens. Without it, the set fits every screen its `rows` name. With neither, it fits every screen, so a project written before `screens` behaves as before. A screen's **own sets** are the sets that fit it: the Data dropdown lists them first, a screen opens on the first of them (§11.4), and Run checks a screen against them alone. A set with no rows, such as one that only sets the subjects a system screen shows, names its screens to belong to them. The format version stays 1: `screens` is optional, and a designer that predates it reports it as `U8G2GL_SAMPLE_SHAPE`, a warning, and still applies the set.
- `values` is keyed by subject name: a string, an integer (int, and time in seconds), or a boolean, by the subject's type. A series's is an array of whole numbers, the oldest first, where `null` is a missing reading: `"outside": [201, 204, null, 215]`. Left out, the series has no readings, as when the firmware boots. The bridge fills the runtime's own series, so the canvas shows what the device would.
- **A time subject's value is its value at t = 0, and it runs** (*DB1-GAPS G3, 2026-12-04*). At time t it reads `value + floor(t / 1000)`, in seconds, as an application setting it from an RTC would; with no set, or a set that leaves it out, the initial value plays the same part. The canvas counts t from the first frame after the scene, screen or set changes, so switching any of them restarts it at 0, and the freeze toggle (§4.2) pins t = 0. Run applies the same rule at each frame time, to both halves, so a seconds clock is checked as it ticks. The subject notifies only when its value changes, once a second. An unknown time (`U8G2GL_TIME_UNKNOWN`) stays unknown.
- `rows` is keyed by the screen's project-relative file, forward slashes, then the element's name. Each element's rows are an array of objects keyed by the manifest's `<field>` names; a `repeat` field is an array of strings. A set addresses an element's only `<data>`: an element whose manifest declares several is a problem.
- A set name is letters, digits, spaces, `_`, `.` and `-`, starting with a letter or digit, so the file name is portable.
- The designer writes two-space JSON with a final newline, in the document's own member order, so one edited value is one changed line. A series's readings are one line.

**Checks.** Every set is checked against the project on every run of the live loop, and each problem is a row in Problems (and a marker in the set's editor tab) naming the set file, the line and column of the value at fault, and its JSON path, e.g. `rows["screens/screen_departures.xml"].services[3].cells[1]`:

| Problem | Code | Severity |
|---|---|---|
| Not JSON (with the line and column) | `U8G2GL_SAMPLE_JSON` | error |
| A missing or unknown `u8g2gl_samples` | `U8G2GL_SAMPLE_VERSION` | error |
| A member of the wrong shape, or one the format lacks | `U8G2GL_SAMPLE_SHAPE` | warning |
| An unknown subject | `U8G2GL_SAMPLE_UNKNOWN_SUBJECT` | warning |
| A screen file the project does not read, in `screens` or `rows` | `U8G2GL_SAMPLE_UNKNOWN_SCREEN` | warning |
| A `screens` that is not an array of strings (then ignored: the set fits by its rows) | `U8G2GL_SAMPLE_SHAPE` | warning |
| Rows for a screen that `screens` leaves out (still applied when the set is chosen there) | `U8G2GL_SAMPLE_SCREEN_NOT_LISTED` | warning |
| An element the screen does not have | `U8G2GL_SAMPLE_UNKNOWN_ELEMENT` | warning |
| An element whose manifest declares no `<data>` (or several) | `U8G2GL_SAMPLE_NO_DATA` | warning |
| A field the `<data>` does not declare | `U8G2GL_SAMPLE_UNKNOWN_FIELD` | warning |
| A wrong type, a value outside `min`/`max` or not in `values`, a string over its `max_len` (resolved from the instance's props, counted in UTF-8 bytes), an array longer than its `repeat`, a missing field | `U8G2GL_SAMPLE_VALUE` | warning |
| Rows beyond the instance's capacity | `U8G2GL_SAMPLE_CAPACITY` | warning |

A set that does not parse, or has an unknown version, applies nothing. Otherwise **the parts that check clean still apply**: a bad value is left out (its subject inherits), a bad row is left out, rows beyond the capacity are left out. What reaches the bridge has been checked as the bridge checks it, so the canvas never loses its frame to a bad set. A set's problems never block a build or hatch the canvas: a set is never compiled.

**Set files are project documents.** They open in an editor tab (as plain text) and are saved and undone through the same model as the XML: every edit the designer makes to a set is one undo step on its document, and the set is unsaved until the author saves it (⌘S in its tab, ⌘⌥S, or the view's Save). A set edit never touches project XML. An edit made outside the designer reaches it as an XML edit does (§16.1). Creating, duplicating, renaming and deleting a set are file operations the author asks for by name, and happen on disk at once; the design server removes only sample sets, and only at the version the designer read.

### 11.2 The Data view

The side bar's **Data** view (§6). While it shows, the panel widens, so a service list's cells fit.

- **Sets.** Pick the active set, or *None* (the initial values). *New…*, *Duplicate…*, *Rename…* and *Delete…*; a delete asks first, in the view, naming the file and any unsaved changes it loses. *Save*, *Undo* and *Redo* act on the active set's file. A rename moves the active set with it.
- **Values.** One row per subject; the initial value, labelled as compiled in, and one column per set. A value a set leaves out shows the initial value, dimmed and marked *inherited*; editing it writes it into that set, and ↺ makes it inherited again.
- **A series's readings** *2026-12-31 (3.1).* The cell is a text box holding the readings as a list, `gap` for a missing one, with their count against the length (`12 / 96 readings`). A typed or pasted list may be separated by commas, semicolons, spaces, tabs or lines, in square brackets or not, so a spreadsheet column and a JSON array both paste. A word that is no number is said and nothing is written. *Fill…* offers two readings, from and to, and four shapes that fill the whole length between them: *Wave*, *Ramp*, *Random walk* and *Spikes*.
- **Collections.** Every collection instance on every screen, with its rows in the active set as a typed grid: a checkbox for a bool, a dropdown for an enum, a number within `min`/`max` (a typed 9090 for a 0–100 field is marked invalid, as the panel marks an invalid field, says why, and is not written — never clamped to a value the author did not type; PR-09, Q4a), a string counted against `max_len` (`12 / 24`, flagged when over, never cut), and a `repeat` field as its cells. Rows are added (a row of defaults), removed and reordered; the capacity is shown (`8 / 12`) and *+ Row* stops at it. Text and number cells commit on Enter or blur, so one edit is one undo step.
- **Paste.** A grid's *Paste…* takes a JSON array of row objects, or CSV with a header row (RFC 4180: quoted commas, doubled quotes and line breaks in quotes). Fields are mapped by name, exactly or ignoring case; a repeated field takes `cells[0]`, `cells.0`, or the bare name repeated, left to right. A field no column gives takes its default and a column no field has is ignored, each said once. **Every refused value is reported by row and field** (`row 2, cells[1]: 25 characters, over the max_len of 24`), a row with one is left out, rows beyond the capacity are refused, and **the accepted rows still land**. This is the route from a real departures feed into the designer.
- **Canvas link.** Selecting a collection element on the canvas opens its grid in the view and scrolls to it.

### 11.3 Generated and conventional sets

The view generates sets from the declarations, on request, as ordinary set files the author can edit afterwards (ruling 8):

- **Empty:** every collection with no rows, every string subject empty, numbers 0, bools false.
- **One row:** a single row per collection, each string its field's name so the row can be seen; subjects inherited.
- **Full, longest:** every collection at its capacity, every repeated field at its `repeat`, every string at its `max_len`, made of the printable ASCII glyph (`!` to `~`) with the largest advance in the font that draws it. The advance is measured by the real renderer (the bridge's `measureText(font, text)`, editor target only): `width("cc") − width("c")`, because the drawn width counts a string's last glyph by its ink (it is the runtime's measure, `u8g2gl_text_drawn_width()`, since runtime 0.26.0). A tie goes to `W` when it is among the widest, as in every monospaced font. A string with no measurable font (one set only through a style, say) uses `W`, and Output says so.

In every generated row a number takes its `min` (else 0 within its bounds), an enum its first value, a bool false.

**Conventional sets** (Q3a). There is no project-creation flow, so while `samples/` is empty the view offers one action, *Create the conventional sets*, which writes:

- **typical:** the initial values written out, and one row per collection;
- **empty:** the *empty* set;
- **longest-plausible:** a copy of *typical*, for the author to lengthen to the longest real data the product must survive;
- **worst-case:** the *full, longest* set.

The names are file names a shell needs no quoting for.

*2026-12-31 (3.1).* A series is a wave from 0 to 100 in *typical*, which has no initial value to write out; empty in *empty*; and in *longest-plausible* and *worst-case* full, swinging between the lowest and the highest reading its type holds.

### 11.4 The set switcher

The canvas toolbar's **Data** dropdown chooses the set the canvas shows: *no sample set*, then the current screen's own sets (§11.1), then the rest under an *Other sets* heading, each group in name order. **⌥] / Alt+]** and **⌥[ / Alt+[** cycle through them in the same order from anywhere in the designer, the XML editor included, with *no sample set* the stop before the first; the dropdown's tooltip names both keys. Switching only changes what is handed to the editor Wasm after the scene, so it is as quick as any frame, and one layout is swept against every set in seconds.

**The choice is made per screen, and remembered per browser, by project and screen** (*DB1-GAPS G13, 2026-12-04*), like every other view choice (§6): under `u8g2gl.samples:<project>`, one entry per screen file, never in the project. A screen whose set was never chosen, or whose remembered set no longer exists, opens on its **first own set**; a screen with no own sets opens on *no sample set*. Choosing *no sample set* is a choice, and is kept and remembered. Where the browser's storage is unavailable, the choices last the page. The Data view's active set (§11.2) is the current screen's choice; in widget context it is that of the screen the drawn usage is in. Renaming a set moves every screen's choice with it; deleting the set the current screen shows leaves that screen on *no sample set*.

**Test runs check each screen's own sets** (design_spec §9.6). Run compares every screen with the initial values and with each of its own sets, and reports parity per set and per screen: *✓ parity · 5 cases* with one chip per case, or the first mismatch with its case (*≠ 1 px differ at 0 ms with worst-case*), and the bug report records the case's screen and set.

**A widget's run checks its frames** (§7.2, design_spec §9.6). In the element context Run checks the current frame, or every gallery tile, each drawn with the canvas's subject values and the frame's rows: *✓ parity · 3 cases* with one chip per frame (*name · W×H*), or the first mismatch with its frame. The bug report sets the live frame at the top left of the first target's display, beside the firmware's whole frame. *2026-12-01 (E-4b).*

### 11.5 The subjects table's set columns

The subjects table (§6.4) has one **sample** column per set beside **Initial value**, which stays labelled as what the firmware boots with. Each is the Data view's own value cell: a value a set leaves out is shown inherited, and an edit writes the set's file, never `globals.xml`.

### 11.6 Saved widget frames

*E-4b, 2026-12-01.* One file, `samples/widget-previews.json`, holds every widget's saved frames (§7.2): for each widget tag, an ordered list of named frames.

```json
{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_board": [
      {
        "name": "busy",
        "width": 128,
        "height": 32,
        "props": { "cars": 2, "title": "Platform 4" },
        "rows": {
          "train": [ { "number": 1, "class_type": "first", "wheelchair": true, "bike": false, "loading_pct": 40 } ],
          "list":  [ { "cells": ["10:15", "Reading"] } ]
        }
      }
    ]
  }
}
```

- `u8g2gl_widget_previews` is the format version, 1.
- `width` and `height` are whole pixels from 1 to the frame cap, the largest oriented display the project's targets declare.
- `props` holds values for the widget's props by name, each in JSON's own type: an `int` prop a number (or a `#const` string naming an int const), a `bool` prop `true` or `false`, every other type a string, as an instance attribute writes it. A prop left out takes its default.
- `rows` fills the frame's collections, in the row shape a sample set uses (§11.1). A collection is keyed by its path of names from the widget down: `.` for the widget's own `<data>`, else the element's name in the `<view>`, and through a nested composite the names joined by `/` (`panel/list`). No element name can be `.` or contain `/`, so a key is never ambiguous.
- A frame holds no static children (`<column>`, §9.5): a widget configured by them is drawn with them only at a usage, which carries the ones written in it.
- The designer writes it with the version first, widgets in tag order, each frame's members in the order above, props and rows by name, two-space JSON and a final newline, so a save that changes one frame changes only its lines.

**Checks.** The file is checked against the project on every run of the live loop, and each problem is a row in Problems naming the file, the line and column, and the JSON path, as a set's are. A missing file is no frames and no problem.

| Problem | Code | Severity |
|---|---|---|
| Not JSON | `U8G2GL_PREVIEW_JSON` | error |
| A missing or unknown `u8g2gl_widget_previews` | `U8G2GL_PREVIEW_VERSION` | error |
| A member of the wrong shape, or one the format lacks | `U8G2GL_PREVIEW_SHAPE` | warning |
| A widget the project does not declare | `U8G2GL_PREVIEW_UNKNOWN_WIDGET` | warning |
| A prop the widget does not declare | `U8G2GL_PREVIEW_UNKNOWN_PROP` | warning |
| A value of the wrong type, not among an enum's values, or naming no subject | `U8G2GL_PREVIEW_VALUE` | warning |
| A size that is not a whole number from 1 to the cap | `U8G2GL_PREVIEW_SIZE` | warning |
| A missing or unusable name, or a name another frame of the widget has | `U8G2GL_PREVIEW_NAME` | warning |
| Rows for no collection of the frame, or for one with several `<data>` | `U8G2GL_PREVIEW_ROWS_COLLECTION` | warning |
| A frame that leaves out a prop the widget requires and gives no default for (at the frame, naming the prop) | `U8G2GL_PREVIEW_REQUIRED` | error |
| A row that does not check, or rows beyond the capacity the frame's values give | the sample sets' codes (§11.1) | warning |

A file that does not parse, or has an unknown version, gives no frames, and the designer carries on with the usages and the free frame. Otherwise only what is at fault is left out: an unknown widget's frames, a frame whose name or size is unusable, a bad prop (which then takes its default), a bad row. The file opens in an editor tab as plain text, like a set.

---

## 12. Fonts and Assets

**Font browser** (F8). Glyph grid for a selected font; metrics for a chosen glyph — width, ascent, descent, bounding box. A **string ruler**: type a string, see its rendered width in pixels against a target width.

*2026-11-20 (E-2k2).* **The Fonts view** is the side bar's *Fonts*, and is this browser's first release; its panel is wide enough for the search and its rows without scrolling sideways. It lists the project's fonts, then every U8G2 built-in through the font picker (§6.4) — its search, filters and samples — with all 2,039 rows listed and each sample drawn only as its row nears the view. Selecting a font shows:

- **its glyph grid**, every glyph its table carries in a cell of its largest glyph box (the first 192 of a larger font, saying how many it has);
- **the string ruler**: type a string and read its width and height in device pixels, as drawn — the lit box, which is the width the canvas draws the same text at.

Both are drawn by the real renderer: each is a one-screen project of its own run through the canvas's text pipeline and drawn by the editor Wasm with the font injected (design_spec §9.5). A built-in the project has not declared has **Add to project**, which writes its `<builtin>` into `globals.xml` as one undo stop. Opened by a field's *Browse fonts…*, the view returns its choice to that field (§6.4). *2026-12-31.* The chosen font's name, its buttons and what is being chosen for stay at the top of the panel as the list scrolls; before, a font chosen far down the list left its **Use for** button out of sight. The glyph grid and ruler are there too, behind **Show glyphs** and **Hide glyphs**: shown when browsing, folded away when choosing for a field. Per-glyph metrics are not shown yet.

**Range presets.** *2026-11-20 (E-2k2).* A `<bdf>`'s `range` field offers **All** (no `range`), **Printable ASCII**, **Latin-1**, **Digits and time** and **Only what this project uses**, each with the size the in-page `bdfconv` compiles it to, the current one marked. The last is derived from the project's static text and formats in that font, and is flagged unsafe, naming them, when an element bound to a string subject draws in it. Choosing one writes `range` as one undo stop. Static text using a glyph outside a `<bdf>` range is a Problems warning, `U8G2GL_GLYPH_OUTSIDE_RANGE` (design_spec §14.1). Answers "does this fit in 40 pixels?" before a layout depends on it. Read-only in v1.

**Glyph / BDF pixel editor.** Draw and edit glyphs — genuinely useful for the icon fonts monochrome projects rely on. **Scoped after the first editor release** ([design_spec.md §20](design_spec.md) Phase 4): the browser answers the common question, and authoring glyphs is a separate tool with its own surface.

**Assets.** Import PNG/XBM; preview at 1:1 with the threshold/dither choice (§14.2) shown beside its result, since that choice is visual and belongs next to its outcome. *2026-11-20 (E-2k2).* Each image in `globals.xml`'s form is drawn at 1:1 beside its size and users, and a `<convert>` shows its threshold, or that it is dithered, beside it. The Assets view itself is not yet.

---

## 13. Build, Problems and Budget

**Continuous validation** as you type; **build** on demand.

- **Problems** — severity, file, line, column, message, suggestion. Click to navigate. Sorted by severity then position, a failed build's own rows after the live ones and in the build's order (§10's class errors); filterable by severity and file.
  - *Each fault once.* The project's editor build and a test run both run `generate`, so their failure repeats errors the live pipeline already shows. A build or test-run problem (`U8G2GL_EDITOR_BUILD`, `U8G2GL_TEST_RUN_BUILD`) with the same file, line, column and message as a live one is dropped; one with no live twin, a compiler error in a widget's C++ say, is shown.
  - *Learn more* (2026-12-25, U-4). A row whose code the manual explains ends with **Learn more**, which opens that code's entry in [Messages explained](reference/messages.md) in a new tab, at the same address the terminal and `--json` give (design_spec §15.1). It is beside the row, not in it, so following it does not open the file, and it can be reached by keyboard; its accessible name gives the code and the place. A code with no entry has no link.
  - *The panel never scrolls sideways* (2026-12-25, U-4). A long message wraps in its column. As the panel narrows the message, then the code, take lines of their own, and a row's fix and link go below it.
  - *A failed test run's problems are about the text it ran.* They clear at the next edit, as its mismatch overlay does, and a run that fails after an edit made while it ran adds none. The verdict line keeps the result, with its "n edits since".
- **Output** — the CLI's raw output, for when something goes genuinely wrong.
- **Budget** — the §18 memory report per target, over-budget items highlighted. Visible during design rather than after.

The status bar carries build state, duration and RAM total, so the cost of a design is ambient rather than something to go looking for.

---

## 14. Deliberately Not In Scope

Per [design_spec.md §1.5](design_spec.md), omission is the default.

| Excluded | Reason |
|---|---|
| Plugin / extension system | An application, not a platform ([UD-1]) |
| Integrated terminal, git UI | The user has an IDE; not competing with it |
| Multi-user collaboration | No demand established; large cost |
| Animation timeline | Animation is widget-internal ([D-5]); nothing to sequence |
| Flex/grid layout tooling | No layout engine exists ([D-7]) |
| `<row>`/`<col>` UI | Not in schema 0.3 (§7.2). Arrives with the schema feature, if it does |
| Theme / skin editor | Monochrome. The whole style set is ten properties (§10) |
| Carousel configuration | Belongs to the consuming application (§7.3) |
| Modals / overlays | Not a framework capability yet (§7.3) |
| Cross-file undo | Per-document undo only. Large problem, narrow benefit. An edit that spans files is one undo step in each document it changes: a rename (§6.4), which says so; *Browse fonts…* choosing a font the project has not declared, the `<builtin>` in `globals.xml` then the field (§6.4); a drop from the Add view that declares the default font in a project with none, the `<builtin>` then the element (§6); and *Declare a subject…* on a binding, the subject in `globals.xml` then the binding (§9.1, ui_flows §3.3, owner decision Q3a, which chose this over ui_flows' `[FD-6]` atomic group). Creating a missing `globals.xml` for its first add is a file write, not an edit: undoing the add leaves the file, empty of the entry (§6.4) |
| Firmware build / flashing | The user's toolchain does this |
| Editing C++ | A widget's C++ is shown read-only (View source, §10) and handed to the author's own editor (Open in editor, §6). The designer edits the XML it understands, not code it cannot check |

---

## 15. Schema Requirements — gates PR-02

*Status, 2026-10-26 (E-D).* PR-02's deadline passed without most of this table. Schema 0.4 has `help=` and nothing else here that is schema surface; whether the rest was deferred or missed is not recorded. The status notes below say where each now stands. Adding schema surface is the owner's decision ([.agents/rules/03-versioning.md](../.agents/rules/03-versioning.md)), and E-D recommends taking it once, at checkpoint C4, with E-2's panel in front of the decision.

*Status, 2026-10-31 (S-1).* The C4 decision is taken. Schema 0.5 adds palette metadata, without icons; `<previews>` is deferred to E-3; property grouping and `visible_when` are declined.

*Status, 2026-11-10 (S-2).* Schema 0.6 adds the icon: `icon` on `<api>`, a name from the vendored Lucide set. The Add view's metadata is complete.

*Status, 2026-12-04 (DB1-GAPS Q3a).* Schema 0.7, still unreleased, gains one optional attribute without a version change: `overflow="clip|visible"` on every element with a box (design_spec §11.3). The panel shows it in the Geometry section, after the size, with its default `clip` greyed (§9).

*Status, 2026-12-04 (DB1-GAPS Q1a).* A screen's top-level element past the display's far edge, right or bottom, is now a warning, `U8G2GL_OFF_PANEL`, and no longer a reason for the generator to reject the screen (design_spec [D-20]). It changes no schema surface: the canvas shows the off-panel part hatched as a warning (§8), and the element keeps its declared size.

*Status, 2026-12-24 (W-3).* Schema 0.7, still unreleased, gains three pieces of manifest vocabulary without a version change: `<buffer>` on `<api>` (bytes the framework owns per instance, design_spec §9.7), `min` and `max` on an int `<prop>`, and `fixed_width` on a font `<prop>`. None needs designer code: `<u8g2gl_log>`'s tile in the Add view, its panel fields, defaults and help, and its `bind_line` binding all come from its manifest, and the canvas previews it from the active sample set through `bind_line`, sizing its cells from the registry's buffer factors. A sample value is one line in the Data view's field, so a value of several lines is typed in the set's own tab (`\n` in the JSON); a multi-line field for string samples is a possible later change.

**This section has a deadline.** PR-02 freezes schema 0.3. The schema must be an editor's document model first and a compiler input second ([design_spec.md §1.2](design_spec.md)): a compiler can ignore what it does not need, but an editor cannot invent what was never stored. Risk R-8 tracks this.

| Requirement | Detail | Status |
|---|---|---|
| **`<previews>`** | Named preview configurations per element — size and context for isolated rendering (§7.2) and palette thumbnails. Present in LVGL Pro; dropped from ours as "editor-only" | **Deferred to E-3** — *2026-10-31: decided at C4 ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §8); not in schema 0.5* |
| **`help` on every `<prop>`** | Description text, shown in a tooltip behind an ⓘ (§9.2). The core of principle 6 | **Must formalise** — *2026-10-26: done, schema 0.4* |
| **Property grouping and order** | `group="geometry\|appearance\|content\|binding\|advanced"`; declaration order drives panel order | **Declined at C4** — *2026-10-31 ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §8): the panel keeps declaration order, geometry first* |
| **Add-view metadata** | Display name, category, icon per element | **Done (0.5; icons done, 0.6)** — *2026-10-31: `label`, `category` and `description` on `<api>` ([design_spec.md §13.1](design_spec.md)); the Add view files by category and shows the label and description. 2026-11-10: `icon` on `<api>`, which every framework manifest declares; a tile shows its element's icon, else its category's* |
| **Conditional property visibility** | `visible_when` — `scroll_px_per_sec` is meaningless unless `long_mode` scrolls ([D-19]). Tracked as [Q-7] | **Declined at C4** — *2026-10-31 ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §8): every prop shows* |
| **Editor-target generation** | Manifests must generate a registry and property thunks for the `editor` target as well as setters for `firmware` ([UD-4]) | **Must add to PR-04 scope** — *2026-10-26: done, fixture-bound; E-1d makes it project-driven* |
| **Sample data** | Named sets of design-time subject values, including collection rows. Never compiled | **Must add** ([U-6]) — *2026-10-26: not in schema 0.4; E-3's, outside the schema (E-D's leaning: `samples/*.json`). 2026-11-17: [U-6] closed by S1, `samples/<set>.json` outside the schema (§11); a collection's row shape is schema 0.7's `<data>` (design_spec §6.5). 2026-11-24: settled; E-3b specified the format, its checks and the view (§11)* |
| **Stable element identity** | The editor must address elements across edits | **Settled** ([U-1], PR-03). `name` is required. The CLI errors on a missing name; the editor generates one and persists it on save |
| **Round-trip fidelity** | Comments, attribute order and whitespace preserved. Not a schema feature but a parser contract ([UD-3]) | **Must state** — *2026-10-26: no CST exists yet; E-1a delivers it* |
| **Editor view state** | Zoom, grids, panel sizes, active sample set | **In the browser**, *not* the project — per-user, and would otherwise make every zoom a source-control change. *2026-12-30 (C-2): the `.u8g2gl-editor.json` sidecar first planned here was never built; each setting is kept in the browser's own storage* |

---

## 16. Open Questions

| ID | Question | Blocks |
|---|---|---|
| **U-7** | Does the palette support user-authored categories, or is the taxonomy fixed? | Phase 3 |

*(**U-1** closed in PR-03 — see §16.1. **U-3** closed 2026-11-14, E-2k1: a switcher on one canvas, see below. **U-6** closed 2026-11-17, E-3: see below.)*

**`[U-6]` Where sample data lives — closed 2026-11-17 (E-3, the owner's decision S1).** In `samples/<set>.json` in the project: shared through source control, read by the designer and by test runs, ignored by `generate`, and outside the schema (§11). JSON, because it is data, never compiled, and what a live feed produces. The active set is view state, chosen per screen and remembered per browser, by project and screen (§11.4, DB1-GAPS G13). The format, specified by E-3b, is in §11.1, and `validate` ignores `samples/` as `generate` does. Collection rows no longer wait on PR-08: E-3a delivered the editor's fill path (design_spec §9.4).

**`[U-3]` Multi-target — closed 2026-11-14 (E-2k1, the owner's decision D1).** One canvas with a target switcher in the status bar (§6.4). The canvas, inserts, the impact preview and any budget figure follow the active target, which is per-browser view state and never written to the XML; a missing or renamed target falls back to the first. [Q-1], per-target overrides in the screen files, is unaffected: the switcher shows each target as its display resolves it.

### 16.1 `[U-1]` Element identity — closed, PR-03

**`name` is required on every element. The CLI errors when one is missing; the
editor generates one and writes it into the document.**

The split is by *journey*, not by command, and the reason is that **auto-correction
requires a human who can see it and undo it**. The editor has a canvas, a property
panel, an undo stack and a save cycle. A build pipeline has none of those — if the
build invents identity it does so silently, into generated code, in CI, with nobody
looking.

**Why not synthetic ids.** Any identity derived from document position is unstable
under insertion. Generated code binds to the name, so a name that renumbers when an
element is inserted above it silently rebinds the user's application code to a
different widget, with no diagnostic. Auto-generation is therefore only safe where it
is *persisted* — which is what the editor does and the build refuses to.

**Mechanism.** The policy is a parameter on the parser (`'error' | 'generate'`,
defaulting to `'error'`) rather than a branch, because `src/core/` is isomorphic and
serves both journeys; branching would let them drift into two implementations.
Write-back inserts a `name="…"` attribute at the element's recorded source location,
so it needs no serializer and preserves comments, attribute order and whitespace —
which is also how `[UD-3]` round-trip fidelity is satisfied for this case. `u8g2gl
validate --fix-names` exposes the same mechanism to the CLI as an explicit opt-in:
the build never *silently* invents identity, but the user may ask it to.

**Requirement on the editor.** Generate names on load so a hand-authored file opens,
but persist them on **save**, not on open — opening a file to look at it must not
rewrite it.

---

## Appendix A — Platform Research

**Eclipse Theia**
- LVGL Pro Editor is built on it — `.theia/launch.json` appears in its generated project directories. Its preview uses `preview-bin/lved-runtime.wasm`, the LVGL runtime compiled to WebAssembly, independently validating [D-9].
- Not a VS Code fork: an independent TypeScript framework embedding Monaco, with a compile-time extension API.
- **EPL-2.0.** Closed-source commercial products permitted; the obligation is upstreaming changes to Theia *core* only.
- Embedded-tooling adopters: Arduino IDE 2.0, Arm Mbed Studio, TI Code Composer Studio, STMicroelectronics STM32CubeMX2 (2026), Samsung Sokatoa (2026).
- **Browser-only mode** merged January 2024 (v1.46); still **MVP as of the 2026-05 community release**. Syntax highlighting explicitly not planned — *"just as much work as adding real support for VS Code extensions."* Plugins are backend-only.

**Monaco** — VS Code's editor standalone; built-in XML tokenisation without VS Code extensions; positioned for embedding a DSL editor or a focused browser IDE "without the overhead".

**LVGL Pro, other** — the CLI splits `compile --target editor|cli`, the editor consuming a runtime the CLI builds. Adopted as [UD-4]. `<previews>` and `help=` are the two editor-facing schema features it carries that ours lacks (§15).

Sources: [Theia FAQ](https://theia-ide.org/docs/faq/) · [Theia Platform](https://theia-ide.org/theia-platform/) · [Eclipse Theia project](https://projects.eclipse.org/projects/ecd.theia) · [Browser-only Theia PR #12853](https://github.com/eclipse-theia/theia/pull/12853) · [Running Theia without a backend](https://eclipsesource.com/blogs/2024/01/29/running-eclipse-theia-without-a-backend/) · [Theia Community Release 2026-05](https://eclipsesource.com/blogs/2026/06/19/the-eclipse-theia-community-release-2026-05/) · [TypeFox — Custom IDEs](https://www.typefox.io/cloud-and-desktop-ides/)
