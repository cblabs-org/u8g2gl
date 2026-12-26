# Scenario tests

Where these fit among the project's tests, how a change is verified, and the
manual walk-through: [`docs/testing.md`](../../../docs/testing.md).

Real projects built from nothing, through the designer alone, the way an author
builds them (project S-1). Each scenario starts from `u8g2gl init`, works only
through the designer's UI, is checked at milestones, and ends pinned twice: by
its committed fixture and final frame here, and by ctest compiling the same
fixture's generated output and running its editor-parity check.

## Running them

They need the CLI built, the designer's end-to-end test build, and Emscripten
5.0.3 (`u8g2gl toolchain status`); without it they skip.

```sh
cd cli && npm run build && cd ../designer
npm run build:e2e
node ../scripts/with-toolchain.mjs npm run test:scenarios
```

`test:scenarios` runs the tutorial-anchor check first (its tests, then the
check), then the UI-only check, then the `scenarios` Playwright project
(Chromium, headless). `npm run test:e2e` never runs them; CI runs them in
their own job, `designer-scenarios`.

The scenarios of tutorials 1 to 3 also run against the online designer, with
no server and no toolchain (`playwright.online.config.ts`):

```sh
npm run build:static-e2e && npm run test:scenarios:online
```

## The rules every scenario keeps

1. **From nothing.** The only step outside the designer is the built CLI's
   `u8g2gl init` (`initProject`). No fixture is copied in and no file is written
   by the test, but one: a widget's C++, which the designer does not edit
   (ui_spec §14). An author writes it in their own editor after Open in
   editor; `editInAuthorsEditor` stands in for that editor, writing only the
   widget's `.hpp` and `.cpp`, and a scenario never asks for Open in editor.
2. **Through the UI only.** Clicks, keys, typing and the browser's own drag and
   drop, through the steps in `../support/scenario-steps.ts`. The test hook may
   be read but never used to act, and saves are ⌘⌥S, as a person does it.
   `scripts/check-scenario-ui-only.mjs` enforces this: a file here may import only
   Playwright, Node and the three `scenario-*` support modules, and may not name
   the hook or run script in the page; the step and end-state modules obey the
   same rule; and `scenario-read.ts`, the one module that reaches the hook, may
   only make the reads on its allow-list. It also refuses a file written
   anywhere but `editInAuthorsEditor`, and there anything but the widget's
   two class files.
3. **Checked at milestones, not every click.** `milestone()`: Problems is empty,
   the editor build is current, the canvas is not stale. A step that changes
   the view without an edit (Layout only) first waits for the new frame, not
   stale and unlike the one before, so the milestone after it is about the new
   view, not the frame from before the toggle.
4. **Invented content only.** Made-up stations, names and data.
5. **Waits on the condition that matters.** No sleeps, no retries, no blanket
   timeouts: each step waits for the designer to show its result.

## Tutorial anchors

The tutorials in `docs/tutorials/` are written from these scenarios, step for
step (D-1). A step a tutorial illustrates is marked with
`tutorialShot(scenario, '<anchor>')` once its result is visible. With
`U8G2GL_TUTORIAL_SHOTS=1` the anchor saves
`docs/tutorials/img/<scenario>/<nn>-<anchor>.png`; otherwise it only checks
that its id is well formed and unique, and writes nothing. With shots on, the
steps also take **vignettes**, a small outlined crop of each control they use,
which the next anchor saves as `<anchor>.v<N>.png`, keeping only those a
tutorial references (D-1 WO5). The anchor and the steps' vignettes are the
only screenshots a scenario takes, and the UI-only check holds them to that
(rule 5 there). `scripts/check-tutorial-anchors.mjs` pairs anchors with the
tutorials' markers both ways, and checks the vignettes they reference. The
convention, the regions a shot can be cropped to, choosing vignettes, and how
to regenerate the shots: [`docs/tutorials/README.md`](../../../docs/tutorials/README.md).

Each of the four scenarios is anchored throughout, as one tutorial's base:
`smoke` for tutorial 1, `departures` for tutorial 2, `settings` for tutorial 3
and `hybrid` for tutorial 4.

## The end state

`endState(scenario, '<name>')` checks, against `test/scenarios/<name>/`:

- nothing is unsaved, and the page threw nothing;
- the built project equals `project/`, file by file, normalised: XML by its
  elements, attributes (any order), text and comments; JSON parsed. A difference
  names the file and its first differing line;
- the canvas's final frame, frozen at t = 0 and read at the display's native
  resolution from the frame canvas's backing store, equals `final.pbm` exactly;
  a scenario of several screens passes `{ screens: [...] }`, and each screen,
  opened from the Explorer, is compared with its own `final-<screen>.pbm`. The
  canvas shows each screen with the sample set the designer chooses for it (a
  view choice per screen, ui_spec §11.4: the one picked there, else the
  screen's first own set);
- the built CLI's `validate` reports 0 errors and 0 warnings, and `generate`
  exits 0.

The CLI suite (`cli/test/generator/scenario-fixtures.test.ts`) holds the
committed `generated/` and `generated_editor/` to what `generate` writes today,
and ctest (`test/scenarios/`) compiles them and runs `parity.cpp`.

## Updating a scenario's goldens

Only deliberately, never on failure:

```sh
U8G2GL_SCENARIO_UPDATE=1 node ../scripts/with-toolchain.mjs npx playwright test --project=scenarios smoke
```

This rewrites `test/scenarios/<name>/project/` and `final.pbm` from the run, then
regenerates its `generated/` and `generated_editor/`
(`cli/test/generator/refresh-goldens.mjs --scenario <name>`). Review every line of
the diff, rebuild, and run ctest.

## The scenarios

- `smoke`: the smallest, proving the harness: a label bound to a declared
  subject, a sample set.
- `departures`: a 256×64 departures board for an invented station: a header
  (station label, clock, rule), a layout widget `wd_service_row` made with
  New widget… and placed three times, each prop bound to a subject declared
  from its own control, a style chosen in the Style field, dots, a
  right-aligned label, a scrolling message and a sample set.

- `settings`: a 128×64 SSD1306 settings menu for an invented weather
  station: three screens (`main`, and `brightness` and `about` made with
  New screen…), a `title` style (centred, its font) and a `selected` style
  (inverted) as each ring member's focus style, a constant `margin` used in x,
  a menu of three buttons in a focus ring whose presses load a screen or call
  back, back buttons, an enum `units` made in globals.xml's subjects table
  (Declare a subject… never offers an enum, since it would need the values)
  shown through a label per value with a flag condition, a progress bar and a
  switch bound to an int and a bool declared from their own controls, a label
  hidden by a condition on the bool, a scrolling credit line and two sample
  sets. It then walks the menu with the canvas's input preview (Press, Next,
  into a screen and back) before its end state, which pins a frame per screen.
  Its parity compares every screen under both sample sets.
- `console`: a 128×64 SSD1306 boot console: a `u8g2gl_log` dropped from the
  Palette over the whole panel, the project's font swapped for a fixed-width
  one with Change font… (a proportional font is a warning on a log), a
  string subject declared from `bind_line`, and a sample set whose one value,
  `"one\ntwo\nthree"`, is typed in the set's own tab with the editor's Find
  and Replace, because a sample field is a single line. The frame shows three
  text rows. Its parity sets the value after the screen is built on both
  targets, as the designer does, since a log does not log the value its
  subject holds when bound.
- `hybrid`: a 128×64 SSD1306 greenhouse controller for an invented
  "Larkspur", around a layout + C++ widget `wd_zone_list` made with
  New widget…: a header and three row slots laid out from the Palette, a
  `<data>` block and a `<column>` static child declared in the `<api>`
  editor, and its class, written with `editInAuthorsEditor`, which fills the
  slots from the rows in `on_view_ready()`, lays them out in the instance's
  columns, and turns the page in `on_child_event()` when its header's dwell
  ends. The event is the header's own: an element in a widget's view cannot
  join a screen's focus ring, so no press reaches one. Between declaring the
  data and writing the class the editor build fails, naming the missing
  methods, so that block's milestone comes after the class. The widget is
  placed once with two columns and a sample set of five zones; Layout only
  is checked each way (on, the view as designed; off, the class's first
  page again), and the live canvas is run until the page turns. The header
  is drawn centred: a scrolling label whose text fits is centred by design
  (`render_scroll` keeps the original widget's behaviour).
  ctest compiles the class into both targets (`WIDGETS` in
  `u8g2gl_add_scenario`) and compares the first page and the turned one.

## Known limits of the C++ side

- `test/editor_host` holds a string subject of at most 64 characters, so a
  scenario declares `max_len` 64 or less (the departures message does).
- The U8G2 stub (`test/stubs/U8g2lib.h`) is 128×64 unless told otherwise,
  and logs at most 512 calls. A scenario's `parity.cpp` sets the stub to its
  display's size (`display_width_val`, `display_height_val`), or the
  elements past 128 are clipped away on both targets and never compared; and
  it can give the font's advance (`custom_utf8_width`), so dots and alignment
  run as on the device.

## Adding a scenario

1. `<name>.scenario.ts` here, written in the steps, ending in `endState`.
2. Run it once with the update flag to write `test/scenarios/<name>/`
   (`final.pbm`, or `final-<screen>.pbm` for each screen it names).
3. Write `test/scenarios/<name>/parity.cpp` (the smoke scenario's is the
   pattern) and add the scenario to `test/scenarios/CMakeLists.txt`, naming
   under `WIDGETS` each widget whose own class the project holds (`hybrid`'s
   is the pattern).
