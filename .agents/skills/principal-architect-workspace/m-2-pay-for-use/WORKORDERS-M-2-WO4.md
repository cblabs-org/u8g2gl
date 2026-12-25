# M-2 WO4: show which optional features a project links, and keep them optional

Parent project: M-2 ([PROJECT.md](PROJECT.md), [PLAN-M-2.md](PLAN-M-2.md)). Approved by the owner on
2026-12-24, recorded word for word in PROJECT.md. WO1 #155, WO2 #157 and WO3 #158 are merged.
Branch: `u8g2gl-m2/wo4-report-guard`, from `origin/main` at `fe905d33`. Worktree: `U8G2GL-m2`.
The last work order: its PR closes issue #114.

## 1. The report

`generate` gains an OPTIONAL FEATURES section, and `--json` the same as structured data in `budget`.

- One row per feature: scrolling labels, rounded shapes, focus and input, timers, printf number formats.
  Add another only if it is truly optional and links by use, and say why.
- Each row says whether the design links it, and what in the design does: the elements, styles or
  bindings by the names the author wrote, in document order. Long lists are cut short in the text with a
  count; `--json` has them all.
- Take each cause from what the generator emits or already resolved, never from a second reading of the
  XML that could disagree with it. Include causes that are not obvious, such as the switch, whose code
  always draws rounded shapes.
- Say plainly that it covers the design only: C++ in the firmware or in custom widget classes can link
  more, and the report cannot see that.
- **No byte figures in the report** (§1.3, §13.7: the generator cannot substantiate them). It points to
  the reference page, which has measured ones.
- Wording is for someone who has never read the spec.

## 2. The guard

A test in the existing ctest run, so in the `cpp-tests` CI job, with no new download and no new job:

- Link small programs for the host as firmware is linked: optimised for size, a section per function,
  unused sections dropped (`--gc-sections`; `-dead_strip` on macOS). Read the symbols of the result.
- Programs: the four scenario projects, a minimal one using no optional feature, and one per feature
  using only that one. At least one hand-written C++ program too, using a feature through its public call.
- Check both ways: a feature not used has none of its symbols; a feature used has them.
- **Tie the report to the linker:** commit each project's expected feature list once. A CLI test checks
  that the report equals it, and the ctest checks that the symbols equal it. Then the report cannot
  drift from what is linked.
- Prove the guard works: put back a direct reference for each feature in turn, show the test fails and
  names the feature, then revert.
- It must work on both macOS and Linux CI. Only macOS can be run here, so say exactly what is unproven on
  Linux. A skipped or empty symbol listing is a failure, never a pass.

## 3. Documentation

- A new page, `docs/reference/optional-features.md`, linked from the reference README: each feature,
  what in a design links it, its measured cost on ESP32, ESP32-C3 and RP2040, how C++ links it, and the
  one case where the design must say so first (a label that C++ will scroll needs a scrolling mode).
  Include the 8-byte screens and how to change a screen's wiring from C++, or link to where that is.
- `docs/reference/cli.md` and `generate --help`: the new section and its JSON.
- design_spec §18: replace the invented 0.2.0 example with a real one, correct the figures, and
  describe the section. §17 if it lists the tests.
- `.agents/skills/u8g2gl-standards/references/cpp.md` still recommends `snprintf` in the runtime: point
  it to the integer routine, and say that a new optional feature needs a row here. If that file belongs
  to a submodule, leave it and report.

## 4. Measurement

Per-feature costs come from builds of the one-label app with and without each feature, on the three
boards, through the PlatformIO MCP. Say how they were measured. Re-run the 18 footprint builds: no
runtime code changes here, so expect no difference and explain any.

## Decided, do not reopen

The owner decided on 2026-12-24 to leave simple formats such as `"%d C"` on `snprintf` until there is a
clear need.

## Boundary

`cli/src/core/generator/report`, `cli/src/node/format-budget.ts` and `cli.ts`, their tests; reading other
generator modules is fine, and a small export from one is allowed; `test/` (the guard, its fixtures,
`footprint`), `CMakeLists.txt` files, docs named above, `ChangeLog`, version files, this project's
`PROJECT.md`. **No change to `src/`**, to generated output apart from the version stamp, or to the
designer unless its types need the new field.

## Stop and report if

- the guard finds an unused feature already linked, or the runtime would have to change;
- a feature's cause cannot be read reliably from what the generator knows;
- a schema change, or a new CI job or download, looks necessary.

## Versions

CLI 0.47.11. Runtime stays 0.29.6.

## Checks

In parallel where independent, at most 5 jobs in all: ctest, CLI suite and lint, scripts' tests, designer
typecheck and unit tests, static checks (home paths, source headers, `gen-reference --check`, tutorial
anchors), and `check-package.mjs` if it runs offline. The guard should add under a minute to CI.

House rules: load `u8g2gl-standards` before writing code. Never push, merge, make other branches, flash
a board or run `pio` in a shell. Commit on this branch only, checking it first. Delete your build output.

## Amendment 1 (PA, 2026-12-24): square boxes link the rounded drawing on ESP32

The worker stopped correctly. The PA reproduced it with ESP32's GCC at `-Os`: three calls to
`u8g2gl_draw_box()` with a literal radius of 0, or two to `u8g2gl_draw_frame()`, refer to
`u8g2gl_draw_rounded_box`. With inlining forced, 2, 3 and 40 calls of either do not, and the object is no
larger. This is a defect in WO2's approved outcome, so its fix is within the approved project.

1. **Fix it with option A.** Force the inlining of `u8g2gl_draw_box()` and `u8g2gl_draw_frame()`, with a
   comment saying why a hint is not enough. The boundary widens to `src/draw/u8g2gl_draw.h` for this.
   No pixel may change; the generated code does not change apart from its stamps.
   **Then look for the same trap elsewhere:** any other link-by-use choice in WO1 to WO3 that depends on
   the compiler choosing to inline, `bind_text()`'s two overloads included. Show that each holds on the
   ESP32 compiler with many calls, or fix it the same way if the fix is as small. Stop if it is larger.
2. **Check it where it broke.** Add to `test/xtensa` and its existing CI job: a source with many square
   boxes and frames, failing if its object refers to the rounded drawing. No new job or download. Show it
   fails without the fix. `ci.yml` may change for this step only.
3. **The switch:** a small class-to-feature table in the report module is accepted, because no generator
   data says it and a manifest key would be a schema change. The guard must test it against one linked
   program per built-in class, so that a missing or stale row fails.
4. **Causes** are to be read from where the worker proposed. A `radius="0"` that still emits
   `set_radius()` counts as a cause, since it does link the code.
5. **Include the `console` scenario:** five, not four.
6. **Versions:** runtime 0.29.7, CLI 0.47.11. The ChangeLog says which designs were affected and by how
   much. The fix is its own commit, before the rest. Compare footprints with 0.29.6 and explain any change.
