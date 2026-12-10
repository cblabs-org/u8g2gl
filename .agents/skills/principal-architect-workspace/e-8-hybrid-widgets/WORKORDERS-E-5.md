---
name: e-5-wo1-wo5
description: Work Orders of E-5 — widget transparency in the Explorer, hybrid (layout + C++) widgets in the generator, runtime and designer, New widget… with C++ stubs, and docs with versions
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branches beyond the five named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - repeaters (Q-8);
  - a hybrid's own `<focus_ring>`, which stays refused;
  - run-time anchors;
  - editing C++ in the designer;
  - the departures-board replica (Q4a: a later step);
  - anything in either foundation repository.

Execute **WO1, then WO2, then WO3, then WO4, then WO5**.

**Parent project:** `e-8-hybrid-widgets` ([PROJECT.md](PROJECT.md)). The plan is
[PLAN-E-5.md](PLAN-E-5.md).
- **Read first:** the whole of PROJECT.md and PLAN-E-5.md, including the section under Q3 on how
  the layout and the C++ stay in step. The owner's approval is recorded in both status logs
  (rule 00).
- **Spec:**
  - design_spec [D-6], [D-7], [D-18], [D-20], §6.4–6.5, §11.3, §13.5–13.7;
  - ui_spec §6 (the Explorer, element rows, View source and Open in editor), §7.2 (element
    context), §10 (View source), §14.
- **Read the code you build on:**
  - `cli/src/core/validator/validate-not-yet-supported.ts` (the hybrid refusal) and
    `cli/src/core/realise/realise.ts` (`typed_child_pointer`, `hasOwnClass`);
  - `cli/src/core/generator/emit/`, including `editor-registry.ts`;
  - the runtime's `u8g2gl_obj` (`set_x/y/width/height`, `set_coords`, `set_hidden`,
    `on_size_changed()`, `tick()`, `render()`);
  - how the editor Wasm and the test-run harness compile a project's C++ widgets;
  - `designer/src/ui/explorer.tsx`, `element-tree-view.tsx` ("No named elements"),
    `explorer-menu.ts`, `new-widget-form.tsx`, `panel/property-panel.tsx`, the View source tab;
  - the prop rename guard (ui_spec §7.2, the `<api>` editor).

# Where you work

- **Worktree:** `../U8G2GL-gdb1`, on `u8g2gl-e5/wo1-transparency`, based on main at `66c7f1b` with
  no upstream set. Its first commit holds these PA records. `extern/u8g2` is checked out,
  `node_modules` are installed, and `build-wasm` exists from the previous project. Rebuild the
  ones that are stale.
  - Cut each later branch from the previous tip with `git checkout -b <name>`:
    `u8g2gl-e5/wo2-hybrid-generation`, `u8g2gl-e5/wo3-hybrid-editor`, `u8g2gl-e5/wo4-new-widget`,
    then `u8g2gl-e5/wo5-docs`.
- **Boundary:** the designer (`designer/**`), the CLI (`cli/src/**`), the runtime (`include/`,
  `src/`), `wasm/`, tests and fixtures, and in WO5 the docs and versions.
  - **Not touched:** the schema and its version (0.7: no vocabulary change is needed),
    `extern/`, the foundation repositories, the departures-board repositories.
  - **Goldens:** every existing golden stays byte-identical until WO5's runtime bump. New
    fixtures get new goldens.
  - If a step seems to need anything outside the Boundary, or a design choice this plan doesn't
    settle, **stop and report**.
- **Install:** `npm ci` in `cli/` before `designer/`, only if needed. Fetch nothing else.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** `tmp/` in the worktree. Any CLI `--out` stays inside `tmp/`.
- **Baselines:** record them first, one suite at a time. At `beddc71`/`9b55750` (the tree `main`
  now has) the PA saw: CLI 3390, ctest 595, Wasm 9/9, designer unit 412, e2e 207 (with 23
  skipped), production 3/3, check-package PASS.
  - **Framework editor Wasm:** rebuild `build-wasm` after every change under `wasm/`, `include/`
    or `src/`, before `npm run build:e2e`.
  - **e2e:** it needs `npm run build:e2e`, never the production build. Always rebuild
    `build:e2e` before `test:e2e`, and run `npm run build` before `test:e2e:production`.
  - **Goldens:** `node cli/test/generator/refresh-goldens.mjs` leaves every existing file
    unchanged, until WO5.
  - **Emscripten:** U8G2GL's own managed install, and no other:
    `source "$(node cli/dist/node/cli.js toolchain path)"`. `toolchain status` must say "using the
    managed install". Never source an emsdk from anywhere else (revised 2026-12-06 at the owner's
    direction; see PROJECT.md).
  - **Known flakes,** still to be reported: e2e `performance.spec.ts:168` and `:224`,
    `drag-performance.spec.ts:189`, `design-hidden.spec.ts:144`, webkit `editing.spec.ts:41`;
    CLI `sample-sets.test.ts` and integration tests near vitest's 5 s limit under load.
  - **Never run two suites at once, and never edit `wasm/` or the generator while a suite runs.**
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. The home-path guard must pass.
- **Browsers:** Playwright headless, `--no-open`. Never open a window, an editor, Finder or an OS
  file dialog. Never click **Open in editor** in a test against the real desktop.
- **Ports:** use 5410–5419. Never bind or stop 5321, 5399 or 5401.
- **Flakes:** re-run a failure alone and report both runs. Never weaken a test.
- **Versions:** never tag, never publish. Bump only in WO5.

# WO1 — transparency (`u8g2gl-e5/wo1-transparency`)

Designer only. It covers the two kinds that exist today. WO3 adds the hybrid marks.

- [ ] **Widget rows.** Expanding a Widgets entry lists up to two groups:
  - **Layout:** the `<view>`'s elements, as today's element rows. A widget without a `<view>`
    has no Layout group.
  - **Source:** every file in the widget's folder other than the manifest, `.hpp` first, then
    `.cpp`, then the rest by name. A click (or Enter) opens the file read-only in the View source
    tab (ui_spec §10). Each row's context menu has **View source** and **Open in editor**.
  - "No named elements" goes. A widget with neither group, a manifest alone with no `<view>`,
    says *no layout and no source files*.
  - The groups are part of the existing WAI-ARIA tree, keys included, and their expansion is
    remembered with the screens'.
- [ ] **Kind badges.** Each Widgets entry, and the property panel's heading in element context,
      shows *layout*, *C++* or *layout + C++*, read from the manifest (`<view>` present,
      `extends` declared, or both). The badge's title explains the kind in one sentence.
- [ ] **The C++ banner.** In element context, a widget without a `<view>` shows a banner on the
      canvas: it draws itself in C++ and has no layout to edit, with **View source** opening its
      `.cpp`. The banner never covers the frame's pixels.
- [ ] **Shared code.** A folder under `widgets/` with no manifest is listed under Widgets as
      *shared code* (a row with the folder's name and a *Source* group of its files), not under
      Other files.
- [ ] **ui_spec §6** amended for all of the above.
- [ ] **Tests:** unit tests of grouping, ordering and kind detection; e2e tests that a C++
      widget's `.cpp` opens read-only from its row, that keys reach the Source rows, that the
      banner shows for a C++ widget and not for a layout widget, and that a shared code folder is
      under Widgets.

# WO2 — hybrid generation (`u8g2gl-e5/wo2-hybrid-generation`)

Firmware target.

- [ ] **Lift the refusal** for a widget with both `<view>` and `extends` in
      `validate-not-yet-supported.ts`. A hybrid's own `<focus_ring>` stays refused.
- [ ] **The base class.** For a hybrid `<name>`, generate `<name>_view` deriving from the class
      the manifest's `extends` names. It holds a **protected typed pointer to every named element
      of the `<view>`, nested ones included**, each named after the element's name in the
      manifest, typed as that element's class.
  - The author's class derives from `<name>_view`.
  - Decide where the file goes, following how generated units are laid out today, and say why in
    the report.
  - Every such element is realised as an object. Extend `typed_child_pointer` from direct
    children to every named element of a hybrid, and the budget report shows that reason.
- [ ] **Construction.**
  - The generated init constructs the hybrid and its `<view>` children, as for a composite.
  - It then sets every pointer, and only then calls a new virtual `on_view_ready()`, which
    defaults to nothing, declared on `u8g2gl_obj` or on `<name>_view`. Say which, and why.
  - The author's constructor must not touch the pointers. Document that on the hook.
- [ ] **Run-time changes.** The class moves, resizes, hides and sets properties on its children
      through their existing setters. Anchors stay build-time ([D-7]); `on_size_changed()` is
      where the class repositions its children. No new layout code ships.
- [ ] **Tests:**
  - a generator fixture `hybrid-project`, with a hybrid that has a nested named element, used
    twice on a screen;
  - goldens for it, and the existing goldens byte-identical;
  - ctest showing that `on_view_ready()` runs after the pointers are set, that every pointer is
    the right object for each of the two instances, and that the class can move, resize and hide
    a child, with the frame showing it;
  - a hybrid nested inside another hybrid;
  - the xtensa cross-compile still passes, if it can run locally (say if not).

# WO3 — hybrids in the editor (`u8g2gl-e5/wo3-hybrid-editor`)

- [ ] **Both targets.** The editor target and its registry, and the test-run harness, build a
      hybrid with its class, exactly as they build C++ widgets today, from the same generated
      base. Run on a hybrid gives parity.
- [ ] **The canvas (Q2a)** draws the `<view>` with the class running over it.
  - A **Layout only** toggle in the canvas toolbar draws the `<view>` without the class, using the
    view's own drawing as for a layout-only widget. The toggle shows only for a hybrid, in
    element context and on screens. Its state is remembered per browser, like the freeze toggle.
  - The freeze toggle still pins t = 0.
  - Selection handles and drags act on the designed geometry in the XML, as on any layout.
- [ ] **Explorer marks.** In a hybrid's Layout group, each element shows its C++ member's
      declaration, quieter, beside its name (`u8g2gl_label* condition`). The Source group is as in
      WO1.
- [ ] **Rename and remove guard.**
  - Renaming or deleting an element of a hybrid's `<view>`, from the canvas, the panel, the
    Explorer or an XML edit the designer makes, first searches the widget's own `.hpp` and `.cpp`
    for the member name as a whole word.
  - It lists each use (file, line, the line's text), and writes only after the author confirms.
  - With no uses, it writes at once. It never edits the C++.
  - An edit typed in the XML editor is the author's own and isn't intercepted. The build reports
    it.
- [ ] **C++ errors.** When the class fails to compile, in the editor build or the test-run build,
      each compiler error is a Problem at its C++ file and line. A click opens the read-only
      source there.
- [ ] **ui_spec §7.2 and §10** amended.
- [ ] **Tests:** e2e on the `hybrid-project` fixture:
  - editing the `<view>` on the canvas;
  - the class visibly running (a child the class hides is hidden);
  - **Layout only** showing it;
  - the member marks;
  - a rename listing a use and writing only on confirm;
  - a deliberate C++ error located at its line;
  - Run at parity.

# WO4 — New widget… and the example (`u8g2gl-e5/wo4-new-widget`)

- [ ] **The kind (Q3a).** New widget… asks the kind: *Layout*, *Layout + C++* (the default) or
      *C++*.
- [ ] **The stubs.** For a C++ kind, it writes, once, at creation:
  - `<name>.hpp` and `<name>.cpp`;
  - a short header naming the file and its purpose, with no licence or author lines (the
    project's licence is its author's);
  - the class deriving from `<name>_view` (hybrid) or `u8g2gl_obj` (C++ only);
  - empty `on_view_ready()`, `tick()` and `render()` as the kind needs, each with a one-line
    comment saying when it runs.

  Writing an existing file is refused, naming it. The designer never edits the files afterwards.
- [ ] **The example.** A worked hybrid in a fixture project the docs can point to: a status bar
      whose layout holds a title, a Wi-Fi icon and a clock, and whose class hides the icon on a
      flag and slides the title.
- [ ] **ui_spec §7.2** (New widget…) amended.
- [ ] **Tests:** a new *Layout + C++* widget builds and runs as written, with no edits, in the
      editor and through `generate` and ctest; a *C++* widget likewise; refusing to overwrite;
      the example at parity.

# WO5 — docs, versions and review (`u8g2gl-e5/wo5-docs`)

- [ ] **design_spec §6:** the hybrid is the canonical widget, with layout-only and C++-only as its
      two simpler cases. Cover the base class, `on_view_ready()`, construction order, run-time
      geometry in `on_size_changed()`, and the budget cost. Amend [D-18] and §13.5–13.6 where they
      describe the refusal or direct children only.
- [ ] **ChangeLog;** the ledger, if one is kept for this.
- [ ] **Versions:** runtime 0.19.0, CLI 0.32.0. Refresh the goldens and show that the only change
      in each existing golden is the runtime floor.
- [ ] **Review:** run the `readability-reviewer` agent over the branch's diff against `main` and
      fix what it finds.
- [ ] **Final run:** every suite, one at a time: CLI, ctest, Wasm, designer unit, e2e, production
      e2e, check-package, the home-path guard.

# Completion report

As your final message:
- the commits on each branch;
- the baselines and final results;
- where the base class file lives and where `on_view_ready()` is declared, with why;
- anything outside the obvious places and why;
- every flake with both runs;
- anything you stopped on.

## PA notes before resuming WO3 (2026-12-06)

- **Emscripten:** installed as U8G2GL's managed toolchain, 5.0.3 in the user cache. Use it as the
  Emscripten line above says, rebuild `build-wasm`, and re-run the Wasm suite and `check-package`
  before WO3.
- **Ruling on drawing elements:** a named drawing element (box, line, …) in a hybrid's `<view>`
  gets no member. It compiles to draw calls with no object to point at ([D-18]), and forcing an
  object would trip `DRAWING_ELEMENT_NEEDS_OBJECT`. "Every named element" means every element
  realised as an object. Document this in WO5's design_spec text.
- **The branch prefix:** an earlier, finished project also used `u8g2gl-e5/` (November). Its
  branches don't collide with these; leave them alone.

# WO6 — PA verification fix (`u8g2gl-e5/wo5-docs`, on top of `64d43ef`)

The PA verified WO1–WO5 at `64d43ef`, one suite at a time: CLI 3453 (`sample-sets.test.ts`
failed under load, passed alone twice), ctest 606, Wasm 9/9, designer unit 433, e2e 218,
production 3/3, check-package PASS; the 9 changed goldens differ only in the runtime floor.

**PA ruling on the worker's open point 1 (hybrid prop setters).** A hybrid is both kinds at once
([D-18]: one vocabulary), so its `<api>` props follow both rules:
- a `$name` in the `<view>` is substituted, as for a layout widget, which is today's behaviour;
- a prop that declares `setter=` has its setter called, as for a C++ widget. It is called after
  `u8g2gl_attach_view()`, and before `on_view_ready()`, so the class sees its values when the hook
  runs.

A prop may do both. Silently ignoring a `setter=` is the defect.

- [ ] **Firmware target:** the generated init calls a hybrid's setter props in the same place and
      form as a C++ widget's, between the attach and `on_view_ready()`.
- [ ] **Editor target:** the editor registry gives a hybrid the same setter thunks as a C++ widget,
      so the property panel's edits reach the class live, and the host calls them in the same
      order.
- [ ] **The example:** give the status bar a `connected` prop (`type="bool"`, `setter="set_connected"`,
      default `true`) in place of starting offline, and use it on the example screen.
- [ ] **Tests:**
  - a golden for the `hybrid-project` fixture with a setter prop;
  - ctest showing the setter runs before `on_view_ready()`, with the value visible there;
  - Wasm or e2e showing a panel edit of the prop changes the canvas;
  - Run at parity on the example.
- [ ] **design_spec §6.5:** state the rule above.
- [ ] Re-run every suite one at a time. Commit on `u8g2gl-e5/wo5-docs`, and report.

**Open point 2 (no element rename UI)** is accepted as it stands. The guard is wired into the name
commit and unit-tested, and a rename UI is not part of E-5.

**Open point 3:** the leftovers flagged against a stale `main` are accepted.
