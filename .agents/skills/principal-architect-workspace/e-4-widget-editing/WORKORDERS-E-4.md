---
name: e-4-wo1-wo4
description: Work Orders of E-4 — the widget preview model in the CLI core, the designer's widget context with from-prop binding, the <api> editor, and New widget with docs and versions
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branches beyond the four named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - E-4b: saved frames (`samples/widget-previews.json`), the gallery, collection rows in a preview,
    or test-run parity for a widget on its own;
  - Extract to widget;
  - editing C++ in the designer (ui_spec §14);
  - anything in either foundation repository.

Execute **WO1, then WO2, then WO3, then WO4**.

**Parent project:** `e-4-widget-editing` ([PROJECT.md](PROJECT.md)). The plan is
[PLAN-E-4.md](PLAN-E-4.md). Its decisions Q1c, Q2a and Q3a, and its PA rulings 1–8, bind this
project.
- **Read first:** the whole of PROJECT.md and PLAN-E-4.md. The owner's approval is recorded in both
  status logs (rule 00).
- **Spec:** ui_spec §7.2 (the element context), §6 and §9 (the shell and the property panel), §11
  (sample data); design_spec §6.4 (composites), §7.2 and D-18/D-20 (containers and anchors), §13.6
  (expansion).
- **Read the code you build on:** `cli/src/core/resolver/expand.ts` (each expanded element keeps
  its `source` node and location in the manifest, and its instantiation chain),
  `cli/src/core/generator/emit/scene.ts`, `designer/src/pipeline/edit-loop.ts`,
  `designer/src/panel/`, `designer/src/editing/`, `designer/src/ui/explorer-groups.ts` and
  `designer/src/project/project-model.ts`.

# Where you work

- **Worktree:** `../U8G2GL-e4`, starting on `u8g2gl-e4/wo1-preview-model`, which is based on main
  at `38a0adb` with no upstream set. Its first commit holds these PA records.
  - Cut each later branch from the previous tip with `git checkout -b <name>`:
    `u8g2gl-e4/wo2-widget-context`, then `u8g2gl-e4/wo3-api-editor`, then
    `u8g2gl-e4/wo4-new-widget-docs`.
- **Boundary:**
  - **CLI core:** a new preview module under `cli/src/core/` (and its export from the core's
    index), plus whatever small, additive helper it needs from the resolver or realisation. **The
    generator's output must not change:** if a step seems to need a change to emission, stop and
    report.
  - **Designer:** `designer/**`.
  - **Design server:** `cli/src/node/design/**` only if creating a new file (WO4's New widget)
    needs a route the served `ProjectFileSystem` lacks. Check first; report what you found either
    way.
  - **Tests and fixtures** these changes need. **Docs and versions** in WO4.
  - **Not touched:** the runtime (`include/`, `src/`), `wasm/`, the schema and its version (0.7),
    the generator's emitted output (every golden stays byte-identical), `extern/`, either
    foundation repository.
  - If a step seems to need anything outside the Boundary, or a design choice the rulings don't
    settle, **stop and report**.
- **Install:** run `npm ci` in `cli/` before `npm ci` and any build in `designer/`. Fetch nothing
  else from the network.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Scratch:** put scratch files in `tmp/`. Any CLI `--out` path stays inside the worktree's `tmp/`.
- **Baselines:** record them first, running the suites one at a time. At `38a0adb` the PA saw:
  CLI 3321 (two vitest 5 s timeouts under load, passing alone), designer unit 358, e2e 174,
  production 3/3. Wasm 8/8 and ctest 587/587 were last seen at `999cf2f`; nothing since touched
  them, and nothing here may.
  - **Framework editor Wasm:** build it (`emcmake cmake -B build-wasm -DCMAKE_BUILD_TYPE=Release &&
    cmake --build build-wasm -j8`) before `npm run build:e2e`, if `build-wasm` is missing or stale.
  - **e2e:** it needs `npm run build:e2e`, never the production build. A production `npm run build`
    overwrites the e2e build, so always rebuild `build:e2e` before `test:e2e`.
  - **Production:** checked with `npm run build` and `test:e2e:production`.
  - **Goldens:** `node cli/test/generator/refresh-goldens.mjs` must leave every file unchanged.
  - **Emscripten:** `source ~/Documents/Projects/departures-board/tools/layoutsim/emsdk/emsdk_env.sh`.
    Never commit that path.
  - **Known flakes,** still to be reported if they fail: e2e `performance.spec.ts:168`,
    `drag-performance.spec.ts:189` and `design-hidden.spec.ts:144`; CLI integration tests hitting
    vitest's 5 s limit under a full parallel run.
  - **Load:** the machine may be heavily loaded by other processes. Re-run any failure alone before
    judging it.
- **Standards:** load `u8g2gl-standards` before writing code. No workspace pointers in source
  comments or test titles. The home-path guard (`node scripts/check-home-paths.mjs`) must pass.
- **Browsers:** Playwright runs headless, with `--no-open`. Never open a window, an editor, Finder or
  an OS file dialog on the owner's desktop.
- **Ports:** the owner's demo server listens on 5321, and the PA's on 5399 and 5401. Never bind them,
  never stop them.
- **Flakes:** if any test fails, re-run it alone and report both runs. Do not weaken a test to pass.
- **Versions:** never tag, never publish. Bump only in WO4: CLI 0.29.0. Runtime and schema
  unchanged.

# WO1 — the preview model (`u8g2gl-e4/wo1-preview-model`)

- [ ] **Usages.** A core function that lists every instance of a widget in the project: its screen
      file, its element name (and the chain, for an instance nested inside another widget), its
      resolved width and height, and the arguments it binds (each prop's supplied value or
      default). Deterministic, in document order.
- [ ] **The preview (ruling 3).** A core function that, given the project, a widget manifest, a
      frame (width, height) and prop values, builds a **synthetic screen**: one instance of the
      widget at 0,0 with the frame's size and the given arguments, on a display the frame's size.
      It runs through the same parse, expansion, resolution, realisation and scene description
      the screens use, and returns:
      - the scene description the editor Wasm applies;
      - for each drawn element, its rectangle and its **location in the manifest** (from
        expansion's `source` node), which the designer uses for hit-testing, selection and edits;
      - diagnostics located in the manifest.

      It is isomorphic, writes nothing, and the synthetic screen never appears in the project
      model `generate` sees.
- [ ] **Caps and names.** State and enforce a cap on the frame (at most the largest display any of
      the project's targets declares, and at least 1×1). The synthetic screen and instance names
      must not collide with an author's names or the generated-name check.
- [ ] **Diagnostics (ruling 8).** A defect fixed by the template is reported once, at the
      manifest's line, even when screen instances and the preview all expand it. A widget the
      project doesn't use still gets its diagnostics through the preview.
- [ ] **Tests:**
      - **Parity:** for every composite in the fixtures, including nested ones and children
        anchored with `right=` and `#parent_*`, the preview at a usage's size and arguments draws
        exactly the pixels of that instance's region on its screen. Use the editor target the
        existing parity tests use.
      - Each previewed element maps back to its line in the manifest.
      - A free frame at another size moves the anchored children by the size difference.
      - Usages, including a widget used twice and one used nowhere.
      - The goldens are unchanged.

# WO2 — the widget context (`u8g2gl-e4/wo2-widget-context`)

- [ ] **The context (ruling 1).** The active widget-manifest tab puts the canvas in widget context;
      a screen tab returns to that screen. The canvas, palette, property panel, Explorer tree, XML
      tab, undo and Problems work as on a screen, and every edit is a minimal text edit to the
      manifest's `<view>` ([UD-3]).
- [ ] **The frame (ruling 2).** A frame picker on the canvas toolbar: each usage
      (*screen › element · W×H*), opening on the first, and a free frame with the props' defaults,
      resized by a handle on the frame's edge and by width and height steppers. An unused widget
      opens on the free frame at the display's size. The chosen frame per widget is per-browser
      view state (as the active sample set is); changing it writes nothing.
- [ ] **Editing.** The Explorer shows the widget's `<view>` tree. Select, move, resize, insert from
      the palette, delete, align and reorder, all editing the manifest. **Selection in widget
      context is keyed by manifest location, never by a mangled instance name.**
- [ ] **Anchors (ruling 5).** A drag keeps the form written: `right=` stays `right=`, and a value
      written as an expression or a `$prop` takes the existing computed-value path (Detach, Edit in
      XML). Verify it for children anchored against the widget, not the display.
- [ ] **From prop (ruling 4).** Each property field in widget context gains **from prop ▾**
      beside a value and a subject. It offers only props of a compatible type (`int` for a number
      or geometry; `subject` for a `bind_*`; `font`, `image`, `style` or an enum for the same
      type), writes `$name`, and shows *from prop `name`* with the frame's value previewed.
      Choosing a value or subject again replaces the `$name`.
- [ ] **C++ widgets (ruling 6).** A widget drawn by C++ shows what the Wasm draws; the panel says
      its drawing can't be edited here, with **View source** and **Open in editor**. A widget with
      both a `<view>` and C++ edits its `<view>`.
- [ ] **Exclusions (ruling 7).** No Input section and no input preview in widget context. **Run**
      is disabled, saying why. A collection widget previews with no rows.
- [ ] **Screens follow.** After an edit to a widget, a screen that uses it draws the change when
      shown.
- [ ] **Tests:** unit, and e2e with the panels only: open a composite; switch usages; resize the
      free frame and see the anchored children follow; drag a child and check the one-line diff
      and that `right=` survives; bind a field with *from prop*; a screen using the widget shows
      the change; a C++ widget shows the note. The XML on disk is exactly what the forms wrote.

# WO3 — the `<api>` editor (`u8g2gl-e4/wo3-api-editor`)

- [ ] **The props table.** With nothing selected in widget context, the panel shows the widget's
      props: name, type, default, required and help, with add, remove and reorder, each one
      undo stop. Defaults are typed controls, as fields are.
- [ ] **C++ widgets (Q2a).** For a widget with C++, the table is read-only apart from each prop's
      default and help, and says why.
- [ ] **Rename.** Renaming a prop rewrites its `$name` references in the `<view>` and the attribute
      on every instance in the project's screens (and in other widgets' `<view>`s). One undo step
      per document, said up front, as the globals rename does (ui_spec §6.4).
- [ ] **Remove.** Removing a prop that is still referenced is refused, naming the references.
- [ ] **The free frame's values.** The free frame's prop values are edited from the same panel
      and are view state, like the frame.
- [ ] **Tests:** unit and e2e, including a rename across two screens and the refused removal.

# WO4 — New widget, docs and versions (`u8g2gl-e4/wo4-new-widget-docs`)

- [ ] **New widget… (Q3a).** In the Explorer: it asks for a name and a starting size, checks the
      name against existing widgets and the generated-name rules, writes
      `widgets/<name>/<name>.xml` with an empty `<api>` and `<view>`, and opens it in widget
      context on its free frame at that size. It must be placeable on a screen from the palette
      straight away. Tests: unit and e2e.
- [ ] **Docs:** ui_spec §7.2 reworded for the frames (Q1c, noting E-4b's Q1b) and rulings 1–8, and
      §6/§9 where the shell and panel gain controls; implementation_plan's E-4 row; the ChangeLog.
- [ ] **Versions:** CLI 0.29.0. Runtime and schema unchanged.
- [ ] **Review:** run the readability review over the whole diff from `38a0adb` and fix its P1 and
      P2 findings; list the rest in the report.

# Completion report

Append it here under `## Report (worker, <date>)`:
- commits per WO;
- every suite's result, and every flake with both runs;
- that the goldens are unchanged;
- the frame cap you chose and why;
- what you found about creating a file through the served file system;
- anything found outside scope;
- deviations, and choices the rulings didn't settle.
