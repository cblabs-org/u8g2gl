# W-3: `<u8g2gl_log>` — a scrolling text console

**Status: APPROVED 2026-12-17 — in progress.** Runs beside W-1.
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
3. **Storage (WO1, WO2).** `columns × rows` bytes. The size is fixed when the project is
   generated, with no heap, and the framework owns it, the way `max_len` works for string
   subjects (§8.2, §9).
   - The generator emits the buffer and §18's memory report counts it.
   - `columns` and `rows` must be 1–255, because `u8log_t` holds them as `uint8_t`.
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
   - One scenario step adds a log, binds `bind_line`, gives the sample set three values and
     checks that the frame shows three lines.
   - No tag-specific designer code ([D-17]).
7. **U8G2 sources (WO1).** `u8log.c` and `u8log_u8g2.c` are added to `WASM_U8G2_C_SOURCES`,
   `U8G2GL_U8G2_BOUND_SOURCES` and `PARITY_U8G2_C_SOURCES`. The stub gets the minimum it
   needs to log a `drawLog` call. PlatformIO builds compile all of U8G2 already.

## Boundary

- `src/widgets/log/u8g2gl_log.h`, `src/widgets/log/u8g2gl_log.cpp`, `CMakeLists.txt`'s runtime sources,
  `src/widgets/log/u8g2gl_log.xml`
- `wasm/CMakeLists.txt`, `test/CMakeLists.txt`, `test/stubs/U8g2lib.h`, new tests
- `cli/`: manifests, validator, generator storage emission, the memory report, fixtures, goldens
- `designer/`: scenario and tests only
- Version files, `ChangeLog`, design_spec §6.3 and §18, and ui_spec's status column

## Acceptance

- Writing more rows than fit scrolls. `\r` rewrites the current line and `\f` clears. Long
  lines wrap at `columns`. Each is checked on real U8G2 frames.
- A write redraws only through the frame gate. A test proves no `firstPage`/`nextPage`
  call happens.
- The buffer appears in the memory report at `columns × rows` bytes.
- A proportional built-in font warns; a fixed-width one doesn't.
- The same suites, run one at a time with counts, as W-1. The xtensa cross-compile passes.

## Versions (rule 03)

Runtime minor. CLI minor. Goldens move in their version stamps and the new fixture only.
Schema: unchanged (owner).

## Status log

| Date | Entry |
|---|---|
| 2026-12-17 | Drafted from the owner's chat decisions. Awaiting approval. |
| 2026-12-17 | Owner, verbatim: "Approved, proceed" — answering the PA's question "Do you approve the W-1, W-2 and W-3 work-order breakdowns as drafted, with no schema bump and `bind_line` on the log?". This covers the decomposition, the `W-` ids, no schema bump (0.7 unreleased: no `runtime-v*`/`cli-v*` tag on `origin`) and `bind_line`. |
| 2026-12-17 | S-1 merged (#106, #107; `main` @ `10d604bd`). Owner, verbatim: "Wait for S-1", then "proceed". No `runtime-v*`/`cli-v*` tag on `origin`, so schema 0.7 is still unreleased and no bump stands. PA created worktree `../U8G2GL-w3` from `10d604bd` with `extern/u8g2` at 2.36.18; these records are its first commit. Worker spawned on WO1–WO4. |
| 2026-12-23 | PA moved this plan's paths to the [D-23] layout after L-1b (cblabs-org/u8g2gl#120) merged, as L-1's Q3 ruling directs, and rebased its branch onto `main` @ `6b818075` (after #122 and #123). No design change. |
