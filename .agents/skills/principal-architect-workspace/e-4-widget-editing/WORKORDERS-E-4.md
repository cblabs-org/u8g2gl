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

## Report (worker, 2026-12-01)

Provenance was checked before starting. This work order names `e-4-widget-editing`. The status logs in PROJECT.md and PLAN-E-4.md both record the owner's "Approve as recommended".

### Commits

The branches are stacked from `b10c9f1`. Nothing was pushed, tagged or published.

| WO | Branch | Commits |
|---|---|---|
| WO1 | `u8g2gl-e4/wo1-preview-model` | `73b3086` feat(core): widget preview model |
| WO2 | `u8g2gl-e4/wo2-widget-context` | `82f7b00` feat(designer): the widget context |
| WO3 | `u8g2gl-e4/wo3-api-editor` | `ed5467f` feat(designer): the `<api>` editor |
| WO4 | `u8g2gl-e4/wo4-new-widget-docs` | `7f980be` New widget…, docs and CLI 0.29.0; `c428273` readability review fixes; and this report |

### Suites

Each suite was run on its own, with Emscripten 5.0.3 sourced, at the WO4 tip.

**Baselines at the start (`b10c9f1`):**
- CLI: 3321. Without emsdk, 3294 passed and 27 were skipped.
- Designer unit: 358/358.
- e2e: 174/174.

**At the WO4 tip:**
- CLI (vitest): **3354/3354**. Lint is clean (`eslint` and `tsc -p tsconfig.test.json`).
  - At WO1, one test failed in the full run: `integration/generate.test.ts`, "stamps the package version", a 5 s vitest timeout under load. It is a known flake and passed alone (29/29).
- Designer unit: **375/375** (358 + 17 new).
- e2e (build:e2e): **187/187**.
  - Last full run: 186 passed and 1 failed. The failure was `widget-api.spec.ts:82`, a race in my own new test: it typed into the default field before the type change had remounted it as an int field. It failed alone too, twice. I fixed the test to wait for the int control, and it then passed alone 3 times in a row.
  - In the WO2 full run, `project-targets.spec.ts:82` and `rename.spec.ts:103` failed with ENOENT on their trace artifacts. **I caused this:** I ran a unit test while the e2e suite was running, and that cleared `designer/test-results/`. Both passed alone.
  - The known flakes (`performance.spec.ts:168`, `drag-performance.spec.ts:189`, `design-hidden.spec.ts:144`) did not fail.
- Production: `npm run build` then `test:e2e:production`, **3/3**.
- `scripts/check-package.mjs`: **PASS**. `u8g2gl-0.29.0.tgz`, 869 files, and the editor-wasm and test-run builds both succeeded.
- The new Wasm parity test `widget-preview-parity.test.ts`: **4/4** (details under Findings).
- Goldens: `refresh-goldens.mjs` left every file unchanged.
- Home-path guard: passes.
- **Not run:** ctest and the wasm/ suite. Nothing in `include/`, `src/`, `wasm/` or the schema was touched. The framework `build-wasm` was rebuilt once, before `build:e2e`.

### Frame cap

The frame is at least 1×1. At most, it is the largest oriented width and the largest oriented height among the project's targets' displays, each axis taken separately (`previewFrameCap()`).
- Why: a free frame never asks the bridge for a buffer that no target of this project could need.
- Taking each axis separately is the simple, permissive reading of "the largest display". For a project with a 128×64 R0 target and a 64×128 R1 target it allows 128×128.
- With no known display the cap is 256×256 (`FALLBACK_FRAME_CAP`). Such a project has no scene anyway.

### Creating a file through the served file system

**No server change was needed.** `ProjectDocuments.create()` writes through `PUT /api/file` with `U8G2GL-Expected-Version: absent`. `disk-project.ts` already creates missing directories with `mkdirSync(..., { recursive: true })`, and only refuses an existing file (conflict). This is the route sample sets already use. `cli/src/node/design/**` is untouched.

### Findings outside scope

1. **The canvas misdrew any display whose width is not a multiple of 8.** U8G2's buffer rows are whole tiles wide (`memory_display.cpp`: `tile_w * 8`). `blitFrame` used the width as the stride. No real display hit this, but a free frame does.
   - Fixed in `designer/src/canvas/framebuffer.ts`.
   - `framebuffer.test.ts`'s first case used width 4 with stride 4, which encoded the wrong layout. I changed it to width 8 and added a case for width 5.
   - `test-run/verdict.ts` and `fonts/font-view-model.ts` decode the same way. They only ever see real displays and fonts, so I left them alone.
2. **Run's availability was decided from the previous run.** It was recomputed on `frameState`, which the edit loop sets before it publishes `lastRun`. It now also follows `lastRun`. Only the new widget reason exposed this, but a target switch reads the same field.
3. **A Palette drop of a new widget onto a screen can be refused when the widget is not empty.** The instance gets the insert size (16 px), and a child laid out beyond that overflows it. The refusal is correct and is worded well. A drop sized from the widget's free frame would be friendlier, but no ruling covers that, so I did not decide it.
4. **Pixel parity for C++ widgets is vacuous today.** The fixtures' C++ widgets are collections and draw nothing without rows, so the parity test leaves them out. This awaits E-4b's rows.

### Deviations and choices the rulings didn't settle

- **Selection keys in widget context.** Selection is keyed by the element's `name` as written in the manifest's `<view>`. That name is derived from the source node's location (`PreviewElement.loc`) and is never the mangled identifier. Every lookup by name is scoped to `<view>` (`documents/element-scope.ts`), so a `<prop name="caption">` in `<api>` is never matched. This let the whole existing name-keyed edit path work on manifests unchanged. I read it as meeting "keyed by manifest location", but it is an interpretation.
- **Which diagnostics a preview reports.** A preview reports the manifest's diagnostics except those whose instantiation chain names the synthetic instance. Those are about the frame, not the widget; an overflow at a small free frame is one example. Template-fixed defects are reported word for word as in the project run, and dedupe there.
- **The parity test's subject override.** On the screen side, the parity test sets `show_panel: true` for `generated_fixture`. The panel instance carries its own `bind_flag_if_eq`, and a binding written on an instance belongs to the screen, not the widget.
- **Synthetic names.** The screen is `widget_preview` and the instance is `preview`. Both are valid §13.4 names. They cannot collide because the synthetic model holds no other screen.
- **Run ordering.** In widget context Run is disabled first, before the toolchain reason, because that reason holds whatever the toolchain is.
- **Free-frame values.** Setting a free-frame value from the panel switches the canvas to the free frame.
- **Required toggle.** "Required" is disabled while a default is written, with the §13.1 reason, so the table cannot write the required-with-default error.
- **Enum values column.** The props table also edits an enum prop's `values`. Without it an enum prop could not be valid from the UI.
- **The `<api>` table for a C++ widget.** Whether a widget "has C++" is decided as the Explorer groups it: C++ sources beside the manifest. Only default and help are enabled, and the controller refuses everything else as well.
- **Readability review.** There were no P1 findings. I fixed:
  - P2-1: the `TextPipelineResult.screen`/`screenFile` docs;
  - P2-2: the `Workspace.canvasFile` doc;
  - P3-1 and P3-2: the source comments cited "E-4 ruling N", "WO3" and "Q2a/Q3a", which point at this workspace. They now cite ui_spec §7.2, which now describes the rulings;
  - P3-3: added `FreeFrame` to the export list;
  - P3-4 in part: a why-comment on the frame handle's drag.

  Left as reported:
  - P3-4, the remaining long JSX components (`ApiRowView`, `NewWidgetButton`). They are declarative.
  - P4: ui_spec says "element context" and the code says "widget context".
  - P4: some long doc lines. The `tokenFor` why-comment was added.

## WO4b: verification fixes (`u8g2gl-e4/wo4-new-widget-docs`, on top of `ac9a5b5`)

**Authority:** PLAN-E-4.md ruling 2 as revised 2026-12-01, approved by the owner in their own
words (status log of PLAN-E-4.md and PROJECT.md). Same Boundary as WO1–WO4. Same branch: no new
branch.

Found by PA verification in the browser:

1. **The fluid free frame** (revised ruling 2):
   - [ ] The free frame starts at the frame cap. New widget… no longer asks for a size.
   - [ ] A drop, drag or resize that puts a child past the free frame's right or bottom edge grows
     the frame to contain it, up to the cap; past the cap it is refused as today. Never shrinks on
     its own. Still per-browser state, never written.
   - [ ] A child placed by `right=`, `bottom=` or `#parent_*` never grows the frame. Usage frames
     never grow.
   - [ ] A widget dropped on a screen from the Palette is sized from its first usage; otherwise
     from its content's extent laid out in the free frame (edge-anchored content takes the whole
     frame); otherwise 16 px. The new-widget e2e must place a widget whose child is **not** at 0,0
     (the PA's failing case: a box at 2,2 16×8 must drop at 18×10).
2. [ ] **A refusal leaks between widgets.** "gap is still used, so it is not removed: …" from
   `status_bar`'s props table stayed in a newly created widget's panel until the next edit. A
   refusal belongs to the widget and the attempt that caused it.
3. [ ] **"$font (not declared)".** In widget context, a child whose `font="$font"` refers to a
   declared `font` prop shows "$font (not declared)" in its font field. It must read as bound to
   the prop, as other fields do.
4. [ ] Docs: ui_spec §7.2 and the ChangeLog's 0.29.0 entry follow the revised ruling. CLI stays
   0.29.0 (unreleased).
5. [ ] Tests for each, unit and e2e; suites one at a time; goldens byte-identical. Append a short
   WO4b report below.


### WO4b report (worker, 2026-12-01)

Authority checked from the committed files:
- PLAN-E-4.md: ruling 2 has the "Revised 2026-12-01" block.
- Both status logs record the owner's "ok - proceed - let's try it this way".

The work is commit `fcd29db` on `u8g2gl-e4/wo4-new-widget-docs`, with no new branch and nothing pushed.

1. **Fluid free frame**
   - **Start:** the free frame starts at the cap, and New widget… asks only for a name.
   - **Growth:** the canvas editor reports each finished edit: a command, a nudge, or a gesture when it ends, not every frame of a drag. The next run then grows the free frame to the reach of the untied top-level `<view>` elements, up to the cap.
     - `contentExtent()` (new in `core/preview`) measures that reach.
     - A child tied by `right=`, `bottom=`, centring or `#parent_*` counts as anchored, not as reach.
     - A usage frame is never grown.
     - The frame never shrinks on its own.
   - **Drop on a screen:** a widget dropped from the Palette takes its first usage's size. Otherwise it takes its content's reach in a cap-sized frame, where a tied axis takes the cap. Otherwise it takes 16×8. The PA's case (a box at 2,2 sized 16×8) now drops at 18×10, and the new-widget e2e covers it.
   - **Past the cap:** growth stops at the cap. No new refusal was added. A child past the cap of a free frame is still not reported, because the preview's own overflow is filtered, as before.
2. **Refusals:** a refusal or a pending rename in the props table now belongs to its widget and to the table as it stood. It clears when another widget is shown.
3. **`$font`:** a choice field holding a declared prop's `$name` now reads "from prop name", and the bool field does the same.
4. **Docs:** ui_spec §7.2 and the ChangeLog's 0.29.0 entry are updated. The CLI stays at 0.29.0.

**Also fixed:** the frame steppers sent the other axis's size from a render one run behind. Filling width and then height could restore the old width. They now read the latest choice.

**Suites:**

| Suite | Result | Notes |
|---|---|---|
| CLI | 3350/3355 in the full run | 5 failures were vitest 5 s timeouts in `generate.test.ts` and `generate-convert.test.ts`, the known flake; both files pass alone, 33/33. Lint clean. |
| Goldens | unchanged | |
| Designer unit | 376/376 | |
| e2e | 190 passed, 1 failed | `samples.spec.ts:257` failed with ENOENT reading a set file before its write landed. This test is untouched by this work; it passed alone twice. |
| Production e2e | 3/3 | |
| New `widget-frame.spec.ts` | 4/4 | Five runs in a row. |
