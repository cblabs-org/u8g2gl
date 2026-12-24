# W-3: `<u8g2gl_log>` — a scrolling text console

**Status: COMPLETE 2026-12-24** (approved 2026-12-17; `<buffer>` approved 2026-12-23). Merged as cblabs-org/u8g2gl#134. Runs beside W-1.
**Base:** `main` @ `10d604bd` (S-1 merged): runtime 0.26.0, CLI 0.45.0, schema 0.7.
**Worktree:** `../U8G2GL-w3`, branch `u8g2gl-w3/wo1-log`.

## Why

A label *replaces* its text. A log *appends* lines and scrolls old ones away. No existing
element can do that. It serves:

- **The boot screen**: `WiFi… ok`, `NTP… ok`, `MQTT… FAIL`. Every foundation device goes
  through these stages before its real UI is ready.
- **Diagnostics with no serial cable** on a mounted device.
- **An activity feed**: the last N alerts, messages or readings.
- **A copy of `Serial`** shown on screen during bring-up.

U8G2 ships the engine for this (`u8log.c`, `u8log_u8g2.c`, the `U8G2LOG` class): a
character grid with a cursor, wrapping, scrolling, and `\n`, `\r`, `\t` and `\f` (clear).

## Owner decisions (chat, 2026-12-17)

1. Consider a log widget. Then: "Happy with the approach to wrapping the U8G2LOG".
2. Binding: **`bind_line`** (owner, 2026-12-17). See ruling 4.
3. Schema version: **no bump** — additive within the unreleased 0.7 (owner, 2026-12-17).

Approval: "Approved, proceed" (2026-12-17), recorded in the status log.

## The element

```xml
<u8g2gl_log name="boot" x="0" y="0" width="128" height="64"
            font="u8g2_font_5x7_mf" columns="25" rows="8" bind_line="status" />
```

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `font` | font, required | — | Should be fixed-width (ruling 5) |
| `columns`, `rows` | int | 21, 8 | Declared capacity: the buffer is `columns × rows` bytes, owned by the framework |
| `bind_line` | bind, string | — | Each new value of the subject is appended as a line |

Application code also writes directly: `ui.boot.print(…)`, `println(…)`, `printf(…)`,
`clear()`.

## Work orders

| WO | Topic |
|---|---|
| WO0 | The general `<buffer>` manifest declaration: runtime hook, generator, memory report, editor host (added 2026-12-23) |
| WO1 | Runtime: `u8g2gl_log` on U8G2's `u8log_t`, the U8G2 source lists, the stub, C++ tests |
| WO2 | CLI: manifest, capacity in the memory report, validation, generated storage, goldens |
| WO3 | Designer: preview through sample data, a scenario step |
| WO4 | Versions, ChangeLog, docs, readability review, PA verification |

## PA rulings

1. **What is wrapped (WO1).** We wrap U8G2's **C engine**, `u8log_t` with `u8log_Init` /
   `u8log_WriteString` / `u8g2_DrawLog`. That is the engine inside `U8G2LOG`, which is a
   thin C++ shell around it. The shell is not used because its `Print` base exists only
   under `ARDUINO`, and the host tests and the editor Wasm are not Arduino builds. We get
   the same behaviour everywhere, and add the Arduino part ourselves: on Arduino,
   `u8g2gl_log` derives from `Print`, so `ui.boot.println(x)` and any library that takes a
   `Print&` work. Everywhere else it has its own `print`/`println`/`printf`.
2. **Never U8G2's redraw callback (WO1).** In its "connected" mode `u8log` redraws the
   **whole panel** through `firstPage()`/`nextPage()` on every write. That is page mode,
   which [D-2] rejects, and it bypasses the render loop. We use the disconnected mode:
   - a write only updates the buffer and marks the widget dirty;
   - `render()` calls `u8g2_DrawLog()` at the box origin, inside the widget's clip, in the
     widget's font.
   - The frame gate decides when the panel updates ([D-15]).
3. **Storage (WO0, WO1, WO2). Revised 2026-12-23, owner-approved.** `columns × rows` bytes,
   fixed when the project is generated, with no heap. The first draft said "the way
   `max_len` works for string subjects" and named no mechanism; none existed, and the
   worker stopped on it, rightly. The mechanism is a **new, general manifest declaration,
   `<buffer>`** (WO0), not anything specific to the log ([D-17]):
   - **Declared in the manifest:** `<buffer name="cells" bytes="columns*rows" help="…"/>`.
     `bytes` is one or more `*`-separated factors, each an int literal or the name of one
     of the element's own int props. An unknown prop, or a non-int one, is a manifest
     error.
   - **Runtime:** a new virtual on `u8g2gl_obj`,
     `attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size)`, a no-op by default,
     as `attach_rows()` is. `buffer_index` is the declaration's index among the element's
     `<buffer>`s.
   - **Generator:** one static `uint8_t` array per buffer per instance, sized from the
     instance's props. `ui_init()` attaches it **after** the instance's props are set, so
     the widget sees its final `columns` and `rows`. §18's memory report lists each buffer,
     with its derivation (`columns × rows = N bytes`).
   - **Editor:** the generated registry describes each class's buffers, and the editor host
     (`wasm/bridge.cpp`) allocates them. After construction, and again after any property
     change that names a factor prop, it allocates the new size and re-attaches. The old
     block is freed only after the re-attach, so a widget never holds a freed pointer.
     The editor is the only place a buffer is allocated at run time.
   - **Bounds:** `columns` and `rows` must be 1–255, because `u8log_t` holds them as
     `uint8_t`, and the manifest's prop bounds say so.
   - Rows the box can't show are still kept. Only those that fit in the box are drawn. The
     CLI has no font metrics, so this can't be checked when the project is generated.
4. **`bind_line` (WO1, WO2). Owner-approved.** A string subject whose every
   change appends its text plus `\n`. It makes the log declarative like every other widget,
   and it is what lets the designer preview a log from sample data (ruling 6). Without it,
   a log is written only from C++ and the canvas can show nothing real. `print`/`printf`
   stay available either way.
5. **Text and fonts (WO1, WO2).**
   - **One byte per cell.** U8G2 draws each byte as one glyph, so only ASCII and Latin-1
     render. UTF-8 multi-byte text, which labels support, shows as junk. This is documented
     on the element and in its `help`.
   - **Fixed-width fonts.** `u8g2_DrawLog` steps by each glyph's own width, so a
     proportional font misaligns the columns. The validator gives a **warning** (not an
     error) for a built-in font whose name doesn't mark it fixed-width (U8G2's `_m?` / `_8?`
     suffixes, for example `_mf`, `_mr`, `_8f`). A font converted from BDF can't be judged
     by its name and gets no warning.
6. **Designer (WO3).** Palette and property panel come from the manifest.
   - With `bind_line`, the canvas shows the active sample set's lines.
   - Without it, the canvas draws the empty log.
   - One scenario step adds a log, binds `bind_line`, gives the sample set one value holding
     three lines (see ruling 11) and checks that the frame shows three lines.
   - No tag-specific designer code ([D-17]).
7. **U8G2 sources (WO1).** `u8log.c` and `u8log_u8g2.c` are added to `WASM_U8G2_C_SOURCES`,
   `U8G2GL_U8G2_BOUND_SOURCES` and `PARITY_U8G2_C_SOURCES`. The stub gets the minimum it
   needs to log a `drawLog` call. PlatformIO builds compile all of U8G2 already.

8. **Which build is Arduino (WO1). Settles ruling 1.** The editor Wasm and the real-U8G2
   host tests define `ARDUINO` against a stub `Print` with no `print()`, so `ARDUINO`
   alone does not mean "a real Arduino". `u8g2gl_log` derives from `Print` only when
   `ARDUINO` is defined **and** `U8G2GL_EDITOR` is not and the build is not a host test
   (say which macro marks that, or add one to `core/u8g2gl_config.h`). There it brings
   `Print`'s overloads in with `using`, so `println(42)` works. In every build it has its
   own `printf`, bounded and with no heap: ESP32's `Print::printf` can allocate.
9. **Lines, repeats and the first value (WO1).**
   - **The newline goes before a line, not after.** Since U8G2 2.36 (`u8log.c`, issue
     2319) a `\n` on the last row scrolls at once, so appending "text\n" shows at most
     `rows − 1` lines. `bind_line` writes `\n` and then the text, except for the very first
     line written, so a log of N rows shows N lines.
   - **A repeated identical value adds no line**: a string subject notifies only on a
     change. This is documented on `bind_line`, with `notify()` as the way to log a repeat.
   - **The value a subject holds when bound is not logged.** Ruling 4 says "each change",
     and an empty subject would otherwise add a blank line.
10. **Sources (WO1). Adds to ruling 7.** `u8log.c` calls `u8x8_u8toa()`, so `u8x8_u8toa.c`
   joins the three U8G2 source lists too.
11. **The scenario's sample value (WO3). Corrects ruling 6.** A sample set holds one value
   per subject, and the sample-value field is a single-line input, so "three values" cannot
   be entered. The step enters **one** value, `"one\ntwo\nthree"`, through the sample set's
   **JSON tab**, which the UI already offers, and checks the frame shows three lines. No
   designer `src/` change: a multi-line field for string samples is a possible later change,
   outside W-3.

## Boundary

- `src/widgets/log/u8g2gl_log.h`, `src/widgets/log/u8g2gl_log.cpp`, `CMakeLists.txt`'s runtime sources,
  `src/widgets/log/u8g2gl_log.xml`
- `wasm/CMakeLists.txt`, `test/CMakeLists.txt`, `test/stubs/U8g2lib.h`, new tests
- `cli/`: manifests, validator, generator storage emission, the memory report, fixtures, goldens
- `designer/`: scenario and tests only
- Version files, `ChangeLog`, design_spec §6.3 and §18, and ui_spec's status column
- **Added 2026-12-23 for `<buffer>` (ruling 3, owner-approved):** `src/core/u8g2gl_obj.h`
  and `.cpp` (`attach_buffer()` only), `src/editor/` (the registry's buffer entries),
  `wasm/bridge.cpp`, the CLI's manifest parser and registry, its generator and editor
  registry emission, `scripts/gen-reference.mjs` (to show buffers on element pages),
  design_spec §9 (the `<buffer>` declaration), and a test widget under `test/` for WO0.
  Designer `src/` stays out: if the bridge's API forces a designer change, stop and report.

## Acceptance

- Writing more rows than fit scrolls. `\r` rewrites the current line and `\f` clears. Long
  lines wrap at `columns`. Each is checked on real U8G2 frames.
- A write redraws only through the frame gate. A test proves no `firstPage`/`nextPage`
  call happens.
- The buffer appears in the memory report at `columns × rows` bytes.
- `<buffer>` works for a test widget with no log involved (WO0), in firmware and on the canvas.
- A log of N rows shows N lines (ruling 9).
- A proportional built-in font warns; a fixed-width one doesn't.
- The same suites, run one at a time with counts, as W-1. The xtensa cross-compile passes.

## Versions (rule 03)

Runtime minor. CLI minor. Both bump from what `main` holds at the base (runtime 0.28, CLI 0.46.1), not the numbers this plan was drafted against. Goldens move in their version stamps and the new fixture only.
Schema: unchanged (owner).

## Status log

| Date | Entry |
|---|---|
| 2026-12-17 | Drafted from the owner's chat decisions. Awaiting approval. |
| 2026-12-17 | Owner, verbatim: "Approved, proceed" — answering the PA's question "Do you approve the W-1, W-2 and W-3 work-order breakdowns as drafted, with no schema bump and `bind_line` on the log?". This covers the decomposition, the `W-` ids, no schema bump (0.7 unreleased: no `runtime-v*`/`cli-v*` tag on `origin`) and `bind_line`. |
| 2026-12-17 | S-1 merged (#106, #107; `main` @ `10d604bd`). Owner, verbatim: "Wait for S-1", then "proceed". No `runtime-v*`/`cli-v*` tag on `origin`, so schema 0.7 is still unreleased and no bump stands. PA created worktree `../U8G2GL-w3` from `10d604bd` with `extern/u8g2` at 2.36.18; these records are its first commit. Worker spawned on WO1–WO4. |
| 2026-12-23 | PA moved this plan's paths to the [D-23] layout after L-1b (cblabs-org/u8g2gl#120) merged, as L-1's Q3 ruling directs, and rebased its branch onto `main` @ `6b818075` (after #122 and #123). No design change. |
| 2026-12-23 | The worker stopped before WO1: ruling 3 named no mechanism for the buffer, and none existed. PA asked: "Do you approve adding a general `<buffer>` manifest declaration, and widening W-3's scope to the manifest parser, generator, editor host and `wasm/bridge.cpp` to build it?" **Owner, verbatim: "Yes, approve".** PA revised ruling 3, added rulings 8–10 and WO0, and widened the Boundary. Schema unchanged: the project XML does not change. |
| 2026-12-23 | The worker held WO3's scenario step: ruling 6's "three values" cannot be entered (one value per subject, single-line field). PA ruling 11, a test correction with no design change: one three-line value through the JSON tab. |
| 2026-12-24 | Worker finished WO0–WO4 (completion report: WORKORDERS.md). PA reran C++, CLI, lint, type check and the header check, and generated the log fixture through the built CLI: all as reported. Opened as a draft (#134) under the owner's "Yes, proceed", to be renumbered after W-1. |
| 2026-12-24 | After #135 merged, PA merged `main` and renumbered W-3 to the next PATCH, **runtime 0.29.1, CLI 0.47.1**, as the plan says the second to merge does. Beyond version lines: (1) both projects added an element, so the counts became 9 classes and 9 drawings in the editor registry, 18 framework manifests and 20 reference pages; (2) `test/buffer_data` joined `refresh-goldens.mjs`, where it was missing, so its generated code takes A-1 WO3's relative includes, and the buffers Wasm target no longer puts the fixture's folders on the include path; (3) A-1's two host compiles over the stub `Print` (the sketch compile test, the Arduino library ZIP's check) now define `U8G2GL_HOST_TEST`, as ruling 8 requires; (4) the ChangeLog was rebuilt on `main`'s. Every suite reran clean, designer and ESP32 included. |
| 2026-12-24 | Merged as cblabs-org/u8g2gl#134 (merge commit `ad8adb16`). **W-3 complete.** One gap left open: CI's Wasm job builds a named list of targets and runs a named list of tests, and neither includes `u8g2gl_editor_buffers` or `wasm/test/buffer.test.mjs`, so the `<buffer>` Wasm test runs only locally. The spec gap the worker noted is not one: §15.3 names each diagnostic code beside its rule, and both new codes are named there. |
