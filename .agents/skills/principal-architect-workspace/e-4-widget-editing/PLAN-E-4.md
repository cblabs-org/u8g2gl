# E-4: designing and editing widgets

**Status: APPROVED by the owner 2026-12-01 ("Approve as recommended"):** Q1c now and Q1b in E-4b, Q2a, Q3a, and PA rulings 1–8. The owner asked for it on 2026-12-01 ("Draft the plan"), after describing the gap: widgets can't be designed or edited in the designer; editing their layout matters even if their C++ isn't editable; and unlike a screen, a widget's canvas size isn't fixed.

**Base:** `main` @ `38a0adb` (#69). Schema 0.7 (unreleased), runtime 0.17.0, CLI 0.28.1.

## What's there today (checked at `38a0adb`)

| # | Topic | Today |
|---|---|---|
| 1 | The spec | ui_spec §7.2, the *element context*, already describes this. A widget renders on its own, against its `<previews>`, and the editor splits by content: a widget with a `<view>` is fully editable; a widget drawn by C++ shows its `<api>` and a preview only; a widget with both edits its `<view>`. Several preview sizes form a gallery, to check that anchors hold. **None of it is built.** |
| 2 | `<previews>` | Only in the docs. The parser, schema and generator have no such element. |
| 3 | Opening a widget | The Explorer groups a widget's manifest with its C++ (`explorer-groups.ts`). Opening the manifest gives the XML editor only, and the canvas keeps showing the last screen. |
| 4 | Rendering | The pipeline already draws composites: `expand.ts` copies a widget's `<view>` into each instance with its arguments substituted. **Every expanded element keeps its source node, so its location in the manifest**, plus the instantiation chain. C++ widgets are compiled into the project's editor Wasm, which exists in served mode. The bridge sizes its display buffer from each scene, so nothing about it is fixed to the target display. |
| 5 | Geometry | Children are placed against their container: `right=`, `#parent_width`, `#parent_height` (D-20). So a widget's layout can be right at one width and wrong at every other. |
| 6 | Props | A child refers to a prop as `$name` (`bind_text="$title_subject"`). The property panel has no way to write one: it offers a value or, on `bind_*`, a subject. |
| 7 | C++ | Out of scope by ui_spec §14: shown read-only, with **Open in editor**. |
| 8 | Sample data | Sample sets give subjects values, and collection rows keyed by screen file and element name. Nothing addresses a widget on its own. |
| 9 | Input | An element inside a widget can't join a screen's focus ring, and a widget's own `<focus_ring>` is refused (PR-09). |

## The decisions

**Q1. Where a widget's preview frames live** (finding 2). A frame is a size, plus values for the widget's props.
- **Q1a: `<previews>` in the manifest, as ui_spec §7.2 says today.** Frames are shared and versioned with the widget. But it's schema surface, which §1.5 calls the costly kind. 0.7 is unreleased, so it would be an additive change inside 0.7, and that's still your decision.
- **Q1b (recommended, later): a design-time file, `samples/widget-previews.json`.**
  - **Where:** `samples/` is already the folder that's never compiled and that `generate` and `validate` ignore (S1).
  - **Same rules as sample sets:** shared through source control, outside the schema.
  - **Collection rows:** they'd key a widget preview the way they key a screen instance today.
  - **ui_spec §7.2** would be amended to match.
- **Q1c (recommended, now): nothing saved in the first pass.** The frames come from how the project already uses the widget, plus a free frame you resize. The size you last chose is remembered per browser, like the active sample set.

My recommendation is **Q1c in E-4 and Q1b in E-4b**, the gallery, once you've used the widget context and know which sizes you want to keep.

**Q2. Editing a C++ widget's `<api>`** (finding 7).
- **Q2a (recommended):** for a widget with C++, the `<api>` is read-only apart from each prop's default and help. Its props are the class's interface, and the designer can't check C++, so renaming or retyping one here would break the build with nothing to warn you. A widget with only a `<view>` gets the full `<api>` editor.
- **Q2b:** everything is editable, with a warning on a widget that has C++.

**Q3. Creating widgets** (finding 3).
- **Q3a (recommended):** **New widget…** goes in E-4. Without it you can't start a widget from the UI, which goes against your rule that the designer exposes everything. It asks for a name and a starting size, and writes `widgets/<name>/<name>.xml` with an empty `<api>` and `<view>`. **Extract to widget** (turning a selection on a screen into a widget plus an instance) is a later project, because it rewrites two documents at once.
- **Q3b:** both later.

## PA rulings (settling what §7.2 doesn't, inside the scope above)

1. **The widget context.** Opening a widget's manifest puts the canvas in widget context. The canvas, palette, property panel, Explorer tree, XML tab, undo and Problems all work as they do on a screen. Every edit lands in the manifest's `<view>`, as minimal text edits ([UD-3]). Switching back to a screen tab returns to that screen.
2. **The frame isn't the widget's.** The frame sets the size and prop values to preview at. Changing it writes nothing. The frame picker offers:
   - **each usage:** every instance in the project, at its own size and with its own arguments, for example *screen_departures › status · 128×12*. It opens on the first usage.
   - **a free frame:** with the props' defaults, resized by a handle on the frame or by width and height steppers. An unused widget opens here, at the display's size.
   - **Revised 2026-12-01 (the owner, after PA verification): the free frame is fluid.**
     - **Start:** at the frame cap (the project's largest display after rotation). New widget… starts there too and no longer asks for a size.
     - **Grows:** a drop, drag or resize that puts a child past the free frame's right or bottom edge grows the frame to contain it, up to the cap; past the cap the edit is refused as today. It never shrinks on its own; the handle and steppers shrink it. It is still never written.
     - **Not for anchored children:** a child placed by `right=`, `bottom=` or `#parent_*` moves with the edge, so it never grows the frame.
     - **Not for usage frames:** a usage is the real size on a screen, so a child past its edge stays a reported overflow.
     - **Placing on a screen:** a widget dropped from the Palette is sized from its first usage; otherwise from the extent its content takes in the free frame (edge-anchored content takes the whole frame); otherwise 16 px.
3. **How it renders.** A preview is a **synthetic screen**: one instance of the widget at 0,0, on a display the size of the frame, run through the unchanged pipeline (parse, expand, resolve, realise, scene, the editor Wasm).
   - **Why it's cheap:** expansion already keeps each element's location in the manifest, and that's what selection, hit-testing and edits use.
   - **What it doesn't touch:** the synthetic screen is never written, never shown in the project, and never reaches `generate`, so generated output and the goldens can't change.
   - **Where it lives:** one isomorphic core function builds it, so a later test run can use the same one.
4. **Binding a child to a prop.** In widget context, each property field gains a third choice besides a value or a subject: **from prop ▾**.
   - **What it offers:** only props of a compatible type: an `int` prop for a number or geometry, a `subject` prop for a `bind_*`, a `font` prop for a font, and so on.
   - **What it writes:** `$name`.
   - **How it shows:** *from prop title_subject*, with the frame's value as the preview.
   - **Why it's a ruling, not a question:** this follows from your rule that the designer exposes everything. Without it, the most common thing a widget does is XML-only.
5. **Anchors survive a drag.** Moving or resizing a child keeps the form the author wrote. A `right=` stays a `right=`, and an expression or a `$prop` takes the existing *computed value* path (Detach or Edit in XML), never a silent rewrite. That's how screens behave already. WO2 verifies it for anchors measured against a container that isn't the display.
6. **Widgets drawn by C++.** The canvas shows what the Wasm draws, and the panel says the drawing can't be edited and offers **View source** and **Open in editor**. A widget with both a `<view>` and C++ edits its `<view>`, under the C++.
7. **Not in widget context:**
   - the Input section, because a child can't join a ring (finding 9);
   - the input preview;
   - **Run**, disabled with its reason. Test-run parity for a widget on its own is a follow-up.

   Collection widgets preview with no rows until E-4b (Q1b) gives them rows.
8. **Diagnostics.** A widget's problems are reported at the manifest's lines, once each, even when several instances and the preview all expand them. `expand.ts` already reports a defect fixed by the template once. That now also covers a widget the project doesn't use yet.

## Work orders (one branch each, stacked from `main`)

**WO1, the preview model** (`u8g2gl-e4/wo1-preview-model`), in `cli/src/core`
- **`widgetUsages()`:** every instance of a widget in the project, with its screen, element, resolved size and arguments.
- **The preview function:** builds the synthetic screen and the scene description for a widget, a frame and prop values (ruling 3).
- **Tests:**
  - **Parity:** a widget previewed at a usage's size and arguments draws exactly the pixels of that instance's region on its screen. Checked against every composite in the fixtures, including nested ones and `#parent_*` anchors.
  - **Locations:** each previewed element maps back to its line in the manifest.
  - **Goldens:** unchanged.

**WO2, the widget context** (`u8g2gl-e4/wo2-widget-context`), in `designer/`
- **Canvas:** widget context (ruling 1) and the frame picker with its handle and steppers (ruling 2).
- **Editing:** the Explorer tree of the widget's `<view>`; select, move, resize, insert from the palette, delete, align and reorder, all editing the manifest.
- **Panel:** *from prop* (ruling 4); the C++ note (ruling 6); the exclusions (ruling 7).
- **Screens follow:** an edit to a widget redraws a screen that uses it as soon as you return to it.
- **Tests:** unit and e2e, including "resize the free frame and the anchored children follow" and "a drag keeps `right=`".

**WO3, the `<api>` editor** (`u8g2gl-e4/wo3-api-editor`)
- **The props table:** name, type, default, required and help, with add, remove and reorder.
- **C++ widgets:** read-only except defaults and help (Q2a).
- **Renaming a prop:** rewrites its `$name` references in the `<view>` and the attribute on every instance in the project's screens. That's one undo step per document, said up front, as globals renaming does (ui_spec §6.4).
- **Removing a prop that's still referenced:** refused, naming the references.
- **The free frame's prop values:** edited in the panel with nothing selected.
- **Tests:** unit and e2e.

**WO4, New widget, docs and versions** (`u8g2gl-e4/wo4-new-widget-docs`)
- **New widget…:** in the Explorer (Q3a). It checks the name against existing widgets and the generated-name rules, then opens the new widget in widget context.
- **Docs:** ui_spec §7.2, reworded for the frames (Q1c, with Q1b's later step noted) and rulings 1–8; implementation_plan's E-4 row; the ChangeLog.
- **Versions:** CLI 0.29.0, because the core gains an API. Runtime and schema are unchanged.

**E-4b, later, a separate plan:** saved frames and the gallery (Q1b), collection rows in a preview, and test-run parity for a widget on its own.

**Boundary:**
- **Code:** `designer/**`, a new preview module in `cli/src/core/`, and `cli/src/node/design/**` only if creating a file needs a route the served file system lacks.
- **Fixtures and tests; docs and versions.**
- **Not touched:** the runtime, `wasm/bridge.cpp`, the schema, the generator's output (the goldens stay byte-identical), foundation.

## Verification (PA)
- **Suites:** every suite, one at a time; goldens unchanged; check-package.
- **Browser, from the UI alone:**
  - open `status_bar`, switch between its usages, and resize the free frame: the anchored children track the edge;
  - drag a child: the manifest gets a one-line diff, and the screen that uses the widget shows the change;
  - bind a child to a prop with *from prop*;
  - add a prop in the `<api>` editor and rename it: the references and instances follow;
  - create a new widget, lay it out, and place it on a screen from the palette;
  - a C++ widget shows its preview and the read-only note;
  - the XML on disk is exactly what the forms wrote.

## Risks
- **Selection identity.** Selection is keyed by element names in the shown file. Template children have names that are unique within their manifest, but each instance mangles them. WO2 keys widget-context selection by manifest location, so it never sees a mangled name.
- **Display limits.** The bridge sizes its buffer from the scene, but a very large free frame should be capped (to the largest display the project's targets declare). WO1 states the cap.
- **Diagnostics.** WO1 must not double-report a template defect that the synthetic instance also expands.

## Status log

| Date | Event |
|---|---|
| 2026-12-01 | PA drafted E-4 against `main` @ `38a0adb`, at the owner's request ("Draft the plan"). Findings 1–9 are above. |
| 2026-12-01 | **Approved by the owner.** Asked "Approve E-4 with Q1c now (Q1b later), Q2a and Q3a?", the owner replied, in their own words: **"Approve as recommended"**. PA branched `u8g2gl-e4/wo1-preview-model` from `origin/main` @ `38a0adb` in `../U8G2GL-e4`. |
| 2026-12-01 | **Ruling 2 revised by the owner.** PA verification found a new widget could not be placed on a screen (the 16 px drop size refused its content). Offered a fluid free frame (start at the display size, grow to fit right/bottom edits, never for anchored children or usage frames; a drop sized from the first usage, else the content's extent, else 16 px), the owner replied, in their own words: **"ok - proceed - let's try it this way"**. Work order WO4b. |
