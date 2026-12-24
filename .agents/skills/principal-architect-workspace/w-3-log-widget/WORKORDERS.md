---
name: w-3-wo1-wo4
description: Work Orders 0–4 of W-3 — <u8g2gl_log>, a scrolling text console on U8G2's log engine
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the five named here, push, or start
  other work. Execute WO0 to WO4 in order.
- **Stop and report** on anything outside a WO's Boundary, or any choice this order and
  PROJECT.md don't settle.

**Parent project:** `w-3-log-widget` ([PROJECT.md](PROJECT.md)). Its rulings are binding. The
owner's approval, with `bind_line` and no schema bump, is in its status log (rule 00).

**Since approval: the runtime's layout and header gate (L-1, [D-23]).** Paths in this
order are the new ones. Every header sits beside its source under `src/`, and includes
are written from `src/` (`#include "core/u8g2gl_coord.h"`). Each new or changed `.cpp`
needs an `Implements:` summary and each header a complete `Exported …:` list
(u8g2gl-standards documentation.md §1). `node scripts/check-source-headers.mjs` must report
zero findings, because CI fails on any.

**Read first:**
- `extern/u8g2/csrc/u8log.c` and `u8log_u8g2.c`, and `U8G2LOG` in `extern/u8g2/cppsrc/U8g2lib.h`
- `u8g2gl_label` (a widget with a font and a string binding) and `u8g2gl_progress_bar` (the
  dirty lifecycle)
- how a string subject's `max_len` storage is emitted and reported (design_spec §8.2, §9, §18)
- a hybrid widget's `<data capacity=…>` emission, the other framework-owned-storage precedent

# Where you work

- **Worktree:** `../U8G2GL-w3`, starting on `u8g2gl-w3/wo1-log` from `origin/main` @ `6b818075`, no upstream. `extern/u8g2` (2.36.18) is already
  checked out.
  - Its first commit is these PA records.
  - For each later WO, `git checkout -b u8g2gl-w3/woN-<name>` from the previous tip.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else. Use U8G2GL's managed
  Emscripten only.
- **googletest:** use FetchContent pointed at the main checkout's googletest
  (`../U8G2GL/build/_deps/googletest-src`) with downloads off.
- **Commits:** run `git branch --show-current` as its own command before each commit
  (rule 04). Do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first, one suite at a time.** Never run two suites at once. Report every failure
  you see.
- **Standards:** load `u8g2gl-standards` before writing code. `node
  scripts/check-home-paths.mjs` must pass.
- **Browsers:** Playwright headless. Never open a window, editor, Finder or OS dialog.
- **Ports:** **5440–5449** for anything started by hand. W-1 uses 5430–5439 beside you.
- **Versions:** never tag, never publish. Bump only what WO4 names.
- **Running beside W-1.** W-1's worker may be running in `../U8G2GL-w1`. Never touch another
  worktree.
  - Your version numbers are provisional. The second of W-1 and W-3 to merge rebases and
    re-bumps.
  - Don't resolve that yourself. Report the numbers you used.

# WO0 — the `<buffer>` declaration (`u8g2gl-w3/wo0-buffer`)

Added 2026-12-23 (ruling 3, owner-approved). Branch from the PA records' tip. When it is
done, move `u8g2gl-w3/wo1-log` to its tip (`git checkout u8g2gl-w3/wo1-log && git merge
--ff-only u8g2gl-w3/wo0-buffer`) and do WO1 there.

**Boundary:** ruling 3's additions to PROJECT.md's Boundary, with tests. Nothing about the log.

- [ ] Manifest: `<buffer name bytes help>` parsed, with `bytes` as `*`-separated int literals
      or the element's own int props. Each mistake is a manifest error, and each is tested.
- [ ] Runtime: `u8g2gl_obj::attach_buffer()`, a no-op by default, documented with its
      contract (called once per buffer after the props are set; the editor may call it again
      with a new block).
- [ ] Generator: a static array per buffer per instance, attached in `ui_init()` after props.
      §18's memory report lists it with its derivation.
- [ ] Editor: the registry's buffer entries; `wasm/bridge.cpp` allocates, re-attaches after a
      change to a factor prop, and frees the old block only afterwards.
- [ ] A test widget under `test/` that declares a buffer, with host tests, a generated fixture
      with goldens, and a Wasm test that changes a factor prop and sees the new size.
- [ ] design_spec §9 documents `<buffer>`; `gen-reference` shows buffers on element pages.

# WO1 — runtime (`u8g2gl-w3/wo1-log`)

**Boundary:** `src/widgets/log/u8g2gl_log.h`, `src/widgets/log/u8g2gl_log.cpp`, `CMakeLists.txt`'s runtime
sources, `src/widgets/log/u8g2gl_log.xml`, `wasm/CMakeLists.txt`,
`test/CMakeLists.txt`, `test/stubs/U8g2lib.h`, and new tests.

- [ ] `u8g2gl_log`, extending `u8g2gl_obj`, wraps a `u8log_t` (ruling 1).
  - `print`, `println`, `printf` (bounded, no heap), `clear()`.
  - It derives from `Print` only on a real Arduino build (ruling 8); elsewhere it has the
    same methods. Show both compile.
- [ ] Ruling 2, never U8G2's redraw callback:
  - a write marks the widget dirty;
  - `render()` calls `u8g2_DrawLog()` at the box origin, in the widget's font, inside its clip.
  - A test proves no `firstPage`/`nextPage` call happens.
- [ ] Storage per ruling 3: the manifest declares `<buffer name="cells" bytes="columns*rows">`,
      and `attach_buffer()` initialises the `u8log_t` on it. There is no heap, and `sizeof` is
      recorded in `test_sizeof_report`.
- [ ] `bind_line` (rulings 4 and 9): each change of the string subject adds a line, its `\n`
      before the text, so N rows show N lines. The value at bind time is not logged.
- [ ] The manifest: `font`, `columns`, `rows`, `bind_line`; `label="Log"`, a category the
      palette already uses (say which), a description, and an `icon` from `icons.json`.
      The `help` text states the ASCII/Latin-1 limit (ruling 5).
- [ ] `u8log.c`, `u8log_u8g2.c` and `u8x8_u8toa.c` in the three U8G2 source lists (rulings 7, 10). The stub gets the minimum
      it needs to log `drawLog`.
- [ ] Real-U8G2 frames for:
  - scrolling past `rows`;
  - `\r` rewriting a line;
  - `\f` clearing;
  - wrapping at `columns`;
  - `bind_line` appending.

# WO2 — CLI (`u8g2gl-w3/wo2-cli`)

**Boundary:** CLI schema, validator, generator storage emission, the memory report,
`manifests.json` (through `npm run build:manifests`), tests, fixtures and goldens.

- [ ] The log's buffer comes out of WO0's mechanism unchanged, in the memory report as
      `columns × rows` bytes. Nothing in the CLI names the log.
- [ ] Diagnostics, each tested:
  - `columns` and `rows` must be 1–255 (an error);
  - the fixed-width font warning (ruling 5) fires for a proportional built-in font, not for an
    `_m?`/`_8?` one, and never for a BDF-converted font;
  - `font` is required.
- [ ] A fixture project using a log with `bind_line`. Regenerate the goldens and diff them:
      only the new element's entries may appear.

# WO3 — designer (`u8g2gl-w3/wo3-designer`)

**Boundary:** designer tests and scenarios. Designer `src/` **only if** something fails to show
the log, in which case stop and report first. No tag-specific code ([D-17]).

- [ ] Confirm, with tests, that the palette, the property panel and the canvas preview
      through the sample set work from the manifest alone.
- [ ] A scenario step (UI only):
  1. add a log;
  2. declare a string subject from its `bind_line` field;
  3. through the sample set's JSON tab, give it one value, `"one\ntwo\nthree"` (ruling 11);
  4. check the frame shows three lines and `validate` is 0/0.

# WO4 — versions, docs, review (`u8g2gl-w3/wo4-docs-review`)

- [ ] Runtime minor bump and CLI minor bump, from whatever `main` holds at your base, in every
      place the last bump touched. **Schema unchanged** (owner decision).
- [ ] Regenerate the goldens and diff them. Only version-stamp lines may move, plus WO2's new
      fixture.
- [ ] `ChangeLog` entries in the U8G2 format, naming U8G2 2.36.18.
- [ ] Sync the xtensa corpus stamps as earlier PRs did. Do not install PlatformIO platforms.
- [ ] A final run of every suite, one at a time:
  1. home-path guard
  2. CLI, lint and tsc
  3. goldens
  4. C++
  5. Wasm, then `build:e2e`
  6. designer unit
  7. e2e
  8. scenarios
  9. production and its no-hook grep
  10. `check-package.mjs`
  11. the xtensa cross-compile, if the toolchain is present; if not, say so
- [ ] Docs:
  - design_spec §6.3: the element, the byte-per-cell limit and the fixed-width advice;
  - §18: the log's storage;
  - ui_spec's status column.
- [ ] `readability-reviewer` on the diff. Resolve P1–P3, and decide P4 with reasons.

# Report

Write a completion report at the end of this file, in S-2's shape
(`s-2-icon-attribute/WORKORDERS.md`):
- provenance, read from PROJECT.md;
- commits per branch;
- versions before and after;
- suites before and after, with counts;
- the golden diff summary;
- where the buffer is emitted, and why;
- anything you stopped on.

# Status report: stopped at WO3 (worker, 2026-12-23)

This is a stop, not the completion report. WO4 has not started.

**Provenance.** PROJECT.md's status log records the owner's own approvals: "Approved, proceed"
(2026-12-17) for the decomposition, and "Yes, approve" (2026-12-23) for `<buffer>`. This
order names W-3 as its parent.

## Commits

| WO | Branch | Commit | Status |
|---|---|---|---|
| WO0 | `u8g2gl-w3/wo0-buffer` | `6e40bf92` | Done |
| WO1 | `u8g2gl-w3/wo1-log` | `909f781b` | Done. The branch also holds WO0, fast-forwarded |
| WO2 | `u8g2gl-w3/wo2-cli` | `c85ace88` | Done |
| WO3 | `u8g2gl-w3/wo3-designer` | `fc153984` | Unit tests done. **The scenario step is held** |
| WO4 | — | — | Not started |

Each branch is cut from the one before it. Nothing is pushed or tagged.

## Why WO3 stopped

Ruling 6 asks for one scenario step: "gives the sample set three values and checks that the
frame shows three lines". The designer cannot do that for one `bind_line` subject:

- A sample set holds **one value per subject**.
- The edit loop calls `applyScene` → `selectScreen` → `applySampleData` once per run
  (`designer/src/pipeline/edit-loop.ts`), with the declared values merged in. So a bound log
  gets **at most one line**.
- The Sample data view types a string into a single-line text box
  (`addSampleSet` in `e2e/support/scenario-steps.ts`). An author cannot enter a `\n` there.

I measured this against the editor Wasm, using the `log-project` scene (lit pixels per 8-px
row):

| Sample value | Rows lit |
|---|---|
| none | `0,0,0,…` |
| `"Mounting flash"` | `104,0,0,…`: one line |
| `"one\ntwo\nthree"` | `22,41,16,0,…`: three lines |

Three lines appear only if a single value carries newlines. Getting that through the UI needs
one of these, and each is a decision this order does not settle:

1. A sample value that can hold several lines: a multi-line string field. That is designer
   `src/`.
2. A sample-set shape for a sequence of values per subject, applied in order. That is
   designer `src/` and the sample format.
3. A scenario that writes the newlines in the set's JSON tab. This is UI-only, but not how
   ruling 6 reads.
4. Narrow the step to one value and one line.

## Suites (WO2 tip, then WO3)

- CLI: lint and tsc rc=0. Tests: 198 files, **4029 passed**.
- C++: build has 0 warnings. ctest: 841 tests, **100% passed**, 1 skipped
  (405 `SizeOfReport.ThirtyTwoBitTarget`, skipped on the baseline too).
- Wasm: all 10 `wasm/test/*.test.mjs` pass.
- `check-source-headers`: 0 findings in 47 files. Home-path guard: pass.
  `gen-reference --check`: current, 19 pages.
- Designer: typecheck passes. Unit tests: **505 passed** at WO3. At WO2's tip,
  `palette-icons` failed 1, because its count of 16 framework manifests went stale. WO3
  fixed it.
- Not run yet: `build:e2e`, e2e, scenarios, production, `check-package`, xtensa. These are
  WO4's final run.

## Goldens (WO2)

Every existing editor registry gains only the `u8g2gl_log` class: its properties, its
bindings, the buffer factor table, and `class_count` going from 8 to 9. No firmware golden
moved. The new `log-project` fixture is committed with `expected/` and `expected_editor/`.

## Where the buffer is emitted, and why

Emission is WO0's generic `<buffer>`. In each screen unit, every instance of a widget that
declares a buffer gets an array:

```cpp
alignas(4) static uint8_t ui_buffer_<el>_<buf>[N];
```

Its size comes with a derivation comment, for example `columns 25 × rows 8 = 200 bytes`. The
`attach_buffer(i, …)` call comes after the instance's setters and collection attach, and
before the bindings. That way the log is sized before `bind_line` can write to it. §18 lists
the buffer as `screen.element.buffer`. Nothing in the CLI names the log.

## Interpretations to confirm

- **Prop bounds.** Ruling 3 says bounds come from the manifest, so I added generic
  `min=` / `max=` to `<prop>`:
  - Pass 1 checks the declaration.
  - Pass 6 refuses an instance value outside the bounds with `U8G2GL_OUT_OF_BOUNDS`.
- **Fixed-width fonts.** Ruling 5 has no generic hook, so I added `fixed_width="true"` to
  `<prop>`. Pass 10b raises the new warning `U8G2GL_PROPORTIONAL_FONT`. Neither attribute is
  gated on the schema version.
- **Files changed outside the listed Boundary:**
  - `src/u8g2gl.h`, for the umbrella include;
  - `scripts/gen-reference.mjs`, for the example and the bounds in the Values cell;
  - `docs/reference/elements/u8g2gl_log.md`, generated;
  - `test/test_editor.cpp`, for the class count.
- **Gaps left open:**
  - `ci.yml` does not run `wasm/test/buffer.test.mjs` or build `u8g2gl_editor_buffers`;
  - `test/editor_host` does not attach buffers;
  - design_spec §15.3's diagnostics table lacks the new codes.

# Completion report (worker, 2026-12-24)

This supersedes the WO3 stop report above. Ruling 11 (`d5030b8d`) settled that stop, and WO3
and WO4 are now done.

**Provenance.** As above: the owner's own "Approved, proceed" (2026-12-17) and "Yes, approve"
(2026-12-23) are in PROJECT.md's status log, and this order names W-3 as its parent.

## Commits

| WO | Branch | Tip | Commits |
|---|---|---|---|
| WO0 | `u8g2gl-w3/wo0-buffer` | `6e40bf92` | `6e40bf92` `<buffer>` |
| WO1 | `u8g2gl-w3/wo1-log` | `909f781b` | `909f781b` the runtime widget |
| WO2 | `u8g2gl-w3/wo2-cli` | `c85ace88` | `c85ace88` the generator, prop bounds, fixed-width fonts |
| WO3 | `u8g2gl-w3/wo3-designer` | `0819dbf9` | `fc153984` unit tests; `9f3bb713` stop report; `d5030b8d` ruling 11 (PA); `0819dbf9` console scenario |
| WO4 | `u8g2gl-w3/wo4-docs-review` | this commit | `6e994010` versions and docs; `9bffe299` readability fixes; this report |

Each branch is cut from the one before it. Nothing is pushed or tagged.

## Versions

| Component | Before | After |
|---|---|---|
| runtime | 0.28.0 | **0.29.0** (MINOR, as WO4 directs) |
| CLI | 0.46.1 | **0.47.0** (MINOR, as WO4 directs) |
| schema | 0.7 | 0.7, unchanged |

`release-version.mjs next` gives `runtime-v0.29.0-beta.1` and `cli-v0.47.0-beta.1`. These
numbers are **provisional**: W-1 runs in parallel from the same base, so whichever merges
second must rebase onto the other's numbers.

## Suites (baseline, then the WO4 tip)

| Suite | Baseline `6b818075` | WO4 tip |
|---|---|---|
| Home-path guard | pass | pass |
| `check-source-headers` | 0 findings | 0 findings |
| CLI lint and tsc | rc=0 | rc=0 |
| CLI tests | 194 files, 3947 passed | 198 files, **4051 passed** |
| Goldens refresh, `build:manifests`, `gen-reference --check` | clean | clean: 0 files changed, 19 pages |
| C++ build | 0 warnings | 0 warnings |
| ctest | 800, 1 skipped | **842, 100% passed**, 1 skipped (405 `SizeOfReport.ThirtyTwoBitTarget`, skipped on the baseline too) |
| Wasm build | — | rc=0, 0 warnings |
| Wasm tests | — | all 10 pass, including the new `buffer` (10) |
| Designer typecheck and unit | — | rc=0; **505 passed** |
| e2e (`build:e2e`) | — | **259 passed** |
| Scenarios | — | **5 passed**: console, departures, hybrid, settings, smoke. Tutorial anchors and the UI-only check pass |
| Production build, no-hook grep, `test:e2e:production` | — | built; grep clean; **3 passed** |
| `check-package` | — | PASS: `u8g2gl-0.47.0.tgz`, 932 files |
| xtensa `esp32dev_std17` and `esp32dev_injected` (PlatformIO MCP, build only) | — | both build, with no warnings from U8G2GL's sources |
| xtensa positive controls `ctl_*` | — | fail as CI expects, **but for the wrong reason**: see "Found on the baseline" |

The "—" cells were not measured on the baseline in this session.

## Goldens

- In WO2, every editor registry gained only the `u8g2gl_log` class, and `class_count` went
  from 8 to 9.
- In WO4, the runtime bump moved only `U8G2GL_REQUIRE_RUNTIME_AT_LEAST` in 26 generated
  configs, from 0.28.0 to 0.29.0.
- New fixtures: `log-project`, and the `console` scenario.
- The xtensa corpus is unchanged. Its stamps follow the schema, which did not move.

## Where the buffer is emitted, and why

This is unchanged from the stop report above. A per-instance
`alignas(4) static uint8_t ui_buffer_<el>_<buf>[N]` goes in the screen unit, with its
derivation comment. `attach_buffer` comes after the setters and before the bindings, so the log
is sized before `bind_line` writes to it.

## The WO3 stop, and how it was settled

Ruling 11 is the stop report's option 3. The console scenario enters one sample value,
`"one\ntwo\nthree"`, through the sample set's JSON tab, using Monaco's Find and Replace. It
then checks that the frame shows three lines, in 8-px bands `[1,1,1,0,0,0,0,0]`, and that
validation reports 0 errors and 0 warnings. Designer `src/` did not change.

Playwright's Desktop Chrome profile has a Windows user agent, so Monaco takes `Control+F`, not
`Meta+F`. The step has a comment saying so.

## Found on the baseline, outside this order

**The xtensa positive control has gone vacuous.** `ctl_esp32dev_*` is meant to fail on the
xtensa overload ambiguity. It now fails earlier, on a missing header:

```
ctl_corpus/u8g2gl_generated_config.h:34:10: fatal error: core/u8g2gl_version.h: No such file or directory
```

The cause is L-1b (`ea617c45`), which moved `test/xtensa/ctl_corpus` to the [D-23] include,
`core/u8g2gl_version.h`. The frozen `test/xtensa_control/pre_fix` library still ships
`include/u8g2gl/u8g2gl_version.h`. CI's step only asserts that the build fails, so it stays
green, but it no longer proves that the check detects the defect class. W-3 did not touch
either directory. Fixing this is not this order's work.

## Changes outside the listed Boundary, for review

- `src/u8g2gl.h`, for the umbrella include.
- `scripts/gen-reference.mjs`, and the generated `docs/reference/elements/u8g2gl_log.md`.
- `test/test_editor.cpp`, for the class count.
- `test/editor_host`: a generic `attach_buffers()`, sized from the registry's factors. The
  pinned console scenario's C++ parity test needs it. This closes the stop report's
  `editor_host` gap.
- `test/stubs/U8g2lib.h`: `u8g2_DrawLog` records the tape as the call's text, so parity can
  check what the log draws.
- `test/scenarios/scenario_u8g2_fonts.{h,cpp}`: a stand-in for `u8g2_font_5x7_mf`.

## Gaps left open

- `ci.yml` does not run `wasm/test/buffer.test.mjs` or build the `u8g2gl_editor_buffers`
  target.
- design_spec §15.3's diagnostics table lacks `OUT_OF_BOUNDS` and `PROPORTIONAL_FONT`.
- The new `<prop min max fixed_width>` attributes are not gated on the schema version.
- The scenario harness binds port 0, not a port in 5440–5449, as the harness already did.

## Readability review

`readability-reviewer` on the W-3 diff found P1 0, P2 0, P3 5 and P4 4.

- All five P3s were fixed in `9bffe299`. They covered work-order tags in comments, a long
  Purpose, a missing Exported list, field comments and a wrong sizeof comment.
- Two P4s were fixed, with why-comments.
- Two P4s were declined:
  - the `classTail` splice, because the goldens pin its output;
  - merging the two `Print` stubs, because they serve different targets.
