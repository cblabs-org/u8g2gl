# M-3 WO2: "Customise with C++"

**Parent:** M-3, [PROJECT.md](PROJECT.md), [PLAN-M-3.md](PLAN-M-3.md) (PR 2). **Branch:** `u8g2gl-m3/wo2-cpp-guide`, on top of
WO1's. **Versions:** none. This is documentation and tests; if a fault in the product turns up, report it, don't fix it.

## Reader

Someone who has finished tutorial 1, writes Arduino sketches, and now wants the sketch to change the screen. They know
C++ a little. They have not read the design spec and should not need to.

## The page

`docs/reference/customising-with-cpp.md`, titled "Customise with C++". Plain British English, short sentences.

1. **Which way to use.** One table: bind a value; call a named element; apply a style; handle an event; write a widget
   class. For each: when it fits, and what it costs in RAM and flash. Binding comes first, as the usual answer.
2. **Reaching an element.** Names in `ui.hpp`, which header to include for each class, when an element has no name to
   call, when it is safe to start (after `ui_init()`), and that nothing needs a redraw call.
3. **Recipes.** Each is complete and can be pasted: change text safely; move and resize; hide and disable; switch to an
   alert style and back; a style worked out while running; change screen; draw something of your own in a widget class;
   redraw during a long job.
4. **What you can't do, and what to do instead.** The plan's twelve rows, plus any other you confirm. Check every row
   against the source before writing it: correct or drop a wrong one, and list those in your report. Known facts from the
   PA's tests on 0.29.9, to confirm again: `set_text()` on a label with bound text changes nothing on screen; a bound
   position set from C++ returns when its value next changes; an element hidden by C++ as well as by a binding needs
   its exact behaviour stated.
5. **What each way costs.** Figures only from `RESULTS.md` or measured here, with the board named.

## Links

From `docs/README.md`, `docs/reference/README.md`, the root README, the quickstart, tutorials 2, 3 and 4 (one line each,
where the reader would want it), `attributes.md` (styles, bindings) and `project-files.md` (widgets).

## Keeping it true

- Every C++ sample on the page is compiled in CI against the real runtime and U8g2: extracted from the page, not a copy.
  Follow the pattern of `test/snippet_compile` and `cli/test/catalogue/snippet.test.ts`. A sample that stops compiling
  fails the build, and the test must be shown failing once on a deliberate break.
- Each behaviour the limitations section claims is held by a test, new or existing. List which test holds which row.

## Strict boundary

`docs/` (the page and the links above), `README.md`, `test/`, `cli/test/`, `scripts/` only for the extraction, this
folder. Not `src/`, `cli/src/`, `designer/`, `wasm/`, workflows, or version files. No download beyond `npm ci`. Never use port 5321,
never flash, never run `pio` in a shell. A changed tutorial must still pass the anchor check.

## Done when

The samples compile, ctest and the CLI suite pass, and the reference, examples, anchors and home-path checks pass.
Every link on the page resolves. Tree clean, commits on the branch, nothing pushed, a PROJECT.md row added. The PA then
has someone new follow three recipes from the page alone.
