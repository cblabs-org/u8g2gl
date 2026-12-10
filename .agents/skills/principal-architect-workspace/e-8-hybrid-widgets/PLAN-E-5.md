# E-5: hybrid widgets (layout + C++) and widget transparency

**Status: APPROVED by the owner 2026-12-05 ("Approve as recommended"): Q1a, Q2a, Q3a and Q4a.** Project records: [PROJECT.md](PROJECT.md).

**Base:** `main` @ `66c7f1b` (DB1-GAPS and its records merged). Schema 0.7 (unreleased), runtime
0.18.0, CLI 0.31.0.

**Why.** The owner, 2026-12-05:
- "I was actually thinking that we should have something a bit more like visual basic 6.0 and the
  approach it would have with activex controls … the canonical approach should be to have an
  initial view and then the c++ would modify, rezize, hide, animate and edit the properties."
- "I'd also like to design in a bit more transparency into all the 3 types. Rather than listing
  'No named elements' it would be good to be able to view the c++ files instead and see how the
  widget is built. Same in the hybrid varieties."

## Where things stand

| | Layout only (`<view>`) | C++ only | Layout + C++ (hybrid) |
|---|---|---|---|
| **Spec** | design_spec §6.4 | §6.5 | [D-18], ui_spec §7.2: "edits its `<view>`, drawn under its C++" |
| **Generator** | built | built | **refused**: `U8G2GL_NOT_YET_SUPPORTED` (`validate-not-yet-supported.ts`) |
| **Runtime** | built | built | mostly there: `set_x/y/width/height`, `set_coords`, `set_hidden`, `set_flag`, `on_size_changed()`, `tick()`/`render()` all exist |
| **Child pointers** | — | — | modelled in realisation (`typed_child_pointer`), never emitted |
| **Explorer** | lists the `<view>`'s elements | "No named elements" | — |
| **C++ files** | — | panel only: View source, Open in editor | — |

## What E-5 delivers

### Part A: transparency, all three kinds (designer only)

- **The Explorer shows how each widget is built.** Expanding a widget lists:
  - **Layout:** the `<view>`'s elements, as today. A layout-only widget shows only these.
  - **Source:** its `.hpp` and `.cpp`, and any other file in its folder. A click opens the
    read-only View source tab (ui_spec §10). A C++-only widget shows only these, instead of
    "No named elements".
  - **A hybrid** shows both. Each element the class can reach is marked with the C++ member name it
    has (`condition` → `u8g2gl_label* condition`), so the link between the two is visible.
- **A kind badge** on each Widgets entry and in the panel heading: *layout*, *C++*,
  *layout + C++*.
- **A canvas banner** for a C++-only widget, saying it draws itself and has no layout to edit, with
  **View source**. It replaces the current impression that something is broken.
- **Shared C++ folders** with no manifest (DB-1's `widgets/db_legacy/`) are listed under Widgets as
  *shared code*, not under Other files.

Editing C++ stays out of the designer (ui_spec §14): source is read-only, and **Open in editor**
hands it to the author's editor.

### Part B: hybrid widgets (generator, runtime, designer, docs)

- **Authoring.** A widget with both `<view>` and `extends` is built instead of refused. The
  schema needs no change: both already parse.
- **The generated base class (Q1).** For a hybrid `wd_weather`, the generator writes a base class
  holding a typed pointer to each named element of its `<view>`, nested ones included, named after
  the element:

  ```cpp
  // generated: wd_weather_view.hpp
  class wd_weather_view : public u8g2gl_obj {
  protected:
      u8g2gl_xbm*   icon;
      u8g2gl_label* condition;
      u8g2gl_label* temperature;
  };
  ```

  The author's class derives from it (`class wd_weather : public wd_weather_view`), so the
  layout's elements are members, as VB6 controls were on a form. The generator constructs the
  children from the `<view>` and sets the pointers before the class's first hook runs. There is no
  lookup by name ([D-6]).
- **Hooks.** The class gets the existing `tick()` and `render()`, `on_size_changed()` (already in
  the runtime), and a new `on_view_ready()`, called once after the pointers are set. In these the
  class moves, resizes, hides and animates its children and sets their properties through the
  setters they already have.
- **Run-time geometry.** Anchors (`right=`, `#parent_width`) are still resolved at build time
  ([D-7]). When a hybrid is resized while running, its class repositions its children in
  `on_size_changed()`. This is documented, not hidden.
- **Both targets.** The editor target compiles the author's class beside the generated base,
  exactly as C++ widgets are compiled today, so the canvas and Run show it working.
- **The designer (Q2).** A hybrid's `<view>` is edited as a layout widget's is. The canvas draws
  the layout with the class running over it. A **Layout only** toggle in the canvas toolbar
  draws the `<view>` without the class, so the designed initial state can always be seen. The
  freeze toggle still pins t = 0.
- **New widget… (Q3)** asks which kind: *Layout*, *Layout + C++* (the default) or *C++*. For a C++
  kind it writes `.hpp` and `.cpp` stubs once: the licence header, the class deriving from the
  right base, and empty hooks. The designer never edits them afterwards.
- **Docs.** design_spec §6 says the hybrid is the canonical widget, with layout-only and C++-only
  as its two simpler cases. A worked example fixture is included: a status bar whose C++ hides the
  Wi-Fi icon and slides the title.
- **Not in E-5:** repeaters (Q-8, "N rows" or "N coaches", VB6's control arrays), which stay Phase
  2; a hybrid with a `<focus_ring>` of its own (still refused); run-time anchors.

### Part C: the replica (a later step, Q4)

Once E-5 merges, port two DB-1 widgets to hybrids. `wd_weather` (an icon and text) and
`wd_wifi_status` are the likely pair. The parity check must still give 0 unexplained. It is the
real test that the model works for a product, as DB-1 was for C++ widgets.

## The decisions

**Q1. How the class reaches its children.**
- **Q1a (recommended): a generated base class.** The author derives from `wd_weather_view`, and
  the children are members. It's the closest to VB6, needs no boilerplate, and the compiler
  catches a renamed element.
- **Q1b: a generated struct the class holds** (`view.condition`). It's looser, and the class can
  keep its own base. It needs one more line per widget, and reads less like a form.

**Q2. What the canvas shows for a hybrid.**
- **Q2a (recommended): the class running over the layout**, with a **Layout only** toggle. You
  see what the device shows, and can still see the designed state.
- **Q2b: the layout only**, with the class shown only in Run. It's simpler, but the canvas then
  disagrees with the device.

**Q3. New widget… writes C++ stubs.**
- **Q3a (recommended): yes, once, at creation**, for the two C++ kinds. The designer never edits
  them afterwards.
- **Q3b: no.** The author writes the files, and the designer only reads them.

  **How it works as the layout changes** (asked by the owner, 2026-12-05):
  - **The stubs are the author's, and are written once.** The generated base class is not a stub.
    It lives in `generated/` (and `generated_editor/`) and is rewritten on every build, like the
    rest of the generated code.
  - **Adding an element** adds its member to the base class at the next build. The author's class
    can use it at once and needs no edit to keep building.
  - **Renaming or removing an element** the class uses would break the C++ build. The designer
    guards this as a prop rename is guarded (ui_spec §7.2): before writing, it lists every use of
    the member in the widget's `.hpp` and `.cpp` (a whole-word search), and the author confirms.
    The designer does not edit the C++. If the build then fails, the compiler's error is a
    Problem at the C++ line, opening the read-only source there.
  - **Which elements get a member:** every named element in the `<view>`, nested ones included,
    not only direct children, so the layout reads like a VB6 form. Each one becomes an object
    (≈40 bytes), which the budget report shows.

**Q4. The replica.**
- **Q4a (recommended): a later step**, after E-5 merges, as DB-1 WO7 followed DB1-GAPS.
- **Q4b: inside E-5.**

## Work orders (one branch each, stacked from `main`)

| WO | What | Done when |
|---|---|---|
| **WO1: transparency** | Part A: Explorer *Layout* and *Source* groups, kind badges, the C++ banner, shared code folders. Designer only. | Every DB-1 widget lists its `.hpp` and `.cpp`, opening read-only; no "No named elements" remains. |
| **WO2: hybrid generation** | The refusal lifted; the generated base class with typed child pointers; `on_view_ready()`; construction order; budget report counts. Firmware target. | A hybrid fixture generates, compiles and passes ctest; goldens unchanged for existing fixtures. |
| **WO3: hybrid in the editor** | The editor target and Wasm build the class; the canvas draws it over the layout, with **Layout only**; the Explorer marks reachable elements with their member names; a rename or removal lists the member's C++ uses first; a C++ build error is a Problem at its line; Run checks hybrids. | The example fixture edits on the canvas, shows its class running, and passes Run. |
| **WO4: New widget… and the example** | The kind choice and the stubs; the status bar example. | A new *Layout + C++* widget builds as written, with no edits. |
| **WO5: docs, versions and review** | design_spec §6 (the hybrid as canonical, run-time geometry), ui_spec §6, §7.2, §10; ChangeLog; runtime 0.19.0, CLI 0.32.0 (the CLI patch rule for the runtime floor); the readability review. | — |

## Risks

- **Construction order.** The class's constructor runs before its children exist. The pointers are
  set, and `on_view_ready()` called, only after construction. WO2 tests this, including a hybrid
  nested inside another.
- **Editor and firmware drift.** Both targets must construct the same children in the same order.
  Run checks it.
- **Budget.** Every direct child of a hybrid becomes an object (≈40 bytes each), which the budget
  report already counts by its realisation reason.

## Status log

| Date | Event |
|---|---|
| 2026-12-05 | PA drafted E-5 at the owner's request (the two quotes above). Q1–Q4 await the owner. Nothing is implemented. |
| 2026-12-05 | The owner asked "On Q3, how does that work as you edit the widget and add new elements to it?" PA added how the layout and the C++ stay in step (under Q3): the base class is regenerated, adding an element needs no C++ edit, a rename or removal lists the C++ uses before writing, and every named element gets a member. |
| 2026-12-05 | **Approved by the owner.** Asked "Approve E-5 with Q1a, Q2a, Q3a and Q4a?", the owner replied, in their own words: **"Approve as recommended"**. |
