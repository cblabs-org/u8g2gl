# M-2 WO2: rounded shapes, focus and timers only where they are used

Parent project: M-2 ([PROJECT.md](PROJECT.md), [PLAN-M-2.md](PLAN-M-2.md)). Approved by the owner on
2026-12-24, recorded word for word in PROJECT.md. WO1 merged as #155.
Branch: `u8g2gl-m2/wo2-shapes-focus-timers`, from `origin/main` at `ce3b3bec`. Worktree: `U8G2GL-m2`.

**The owner's priority: "ram is more precious than flash ... bytes matter in ram esp for the smaller
devices."** Flash is what this work order saves; it may not cost RAM to do it.

## Outcome

Calling a feature is what links it. An app with no radius links no `drawRBox`/`drawRFrame` or the
U8G2 circle code behind them; one with no focus ring links no focus code; one with no timer links no
timer code. Trial figures on the one-label ESP32 app: 1,132 bytes for shapes, 956 for focus and timers.

## Design

1. **Focus: the hook lives in flash.** Today every `u8g2gl_screen` holds `ring`, `events`,
   `ring_count`, `ring_wrap` and `event_count` in RAM though they never change. Move them to a const
   table, `u8g2gl_screen_input`, with the enter and leave functions beside them. The screen keeps one
   pointer to it (null: no input) and `focus_pos`, packed beside `dirty`. Core calls enter and leave
   through the table, so only a screen that has one links them. Build the table with one constexpr
   helper that fills in the functions, so hand-written code can't forget them. Expect about 8 bytes of
   RAM saved per screen; assert the 32-bit size.
2. **Timers.** `u8g2gl_timer_init()` installs the handler core calls; with none, core uses
   `U8G2GL_IDLE`. One pointer of RAM at most, and the timer module's own statics go when it isn't
   linked. The wall clock uses a timer, so it needs nothing of its own.
3. **Rounded shapes.** `u8g2gl_style::set_radius()` and `u8g2gl_obj::set_radius()` install the rounded
   drawing, one pointer of RAM at most.
   - `u8g2gl_style::radius` can no longer be written directly; it gets a getter. `merge_from()` copies
     it only from a style that was set through the setter.
   - The runtime's own calls (the button, the focus fill, the style outline) go through an internal
     draw that uses the installed function when the clamped radius is above 0, and plain
     `drawBox`/`drawFrame` otherwise.
   - **The public `u8g2gl_draw_box()` and `u8g2gl_draw_frame()` keep honouring their radius argument
     with no setup.** A C++ widget that calls them with a radius must get round corners even if nothing
     called `set_radius()`. My trial broke this silently. Write the test first.
   - The switch calls U8G2's rounded functions itself and stays as it is.
4. **Square frames.** `drawRFrame` at radius 0 becomes `drawFrame`. Prove them pixel-identical against
   real U8G2 for every width and height from 1 to 40, clipped at each display edge, and in xor.
5. **No weak symbols.** The Arduino IDE links a library's object files directly, where a weak reference
   would keep the code. The design must not depend on archive linking.
6. The generator emits the new table. Goldens change only as this requires. The editor registry and
   bridge set radius and focus live, so the designer must behave as now.

## Boundary

`src/core`, `src/input`, `src/timing`, `src/draw`, `src/style`, `src/widgets` (call sites only),
`cli/src/core/generator`, `wasm`, `src/editor`, their tests and goldens, `test/footprint`, `ChangeLog`,
`docs/design_spec.md` (§10, §11, §12, §14, §18 where they describe these), generated reference pages,
version files, this project's `PROJECT.md`. Nothing else without asking.

Not here: number formatting and asserts (WO3), the budget report and CI link test (WO4), and moving the
rest of the screen descriptor to flash. If you measure what that last one would save, report it.

## Stop and report if

- a pixel, a timing or an existing behavioural expectation would have to change;
- RAM rises in any footprint build, by any amount;
- flash rises by more than 60 bytes in any footprint build;
- any one of the three saves under 200 bytes of flash where unused (the plan drops such a hook);
- a schema change looks necessary.

## Versions

Runtime 0.29.5, CLI 0.47.9 (#156, open, may take 0.47.8). ChangeLog: say plainly what breaks for
hand-written code (writing `style.radius`, building a `u8g2gl_screen` with a ring by hand).

## Checks

In parallel where independent, at most 5 jobs in all: ctest; CLI suite and lint; scripts' tests; Wasm
build and tests; designer typecheck, unit, scenarios and Chromium end-to-end; static checks (home
paths, source headers, `gen-reference --check`, tutorial anchors). Then the 18 footprint envs through
the PlatformIO MCP, before (`origin/main`) and after, with `RESULTS.md`, `footprint.json` and
`footprint-attribute --check` updated. Show with the symbol table that smoke links none of the three
features, and that each feature's scenario still does.

House rules: load `u8g2gl-standards` before writing code. Never push, merge, make other branches, flash
a board or run `pio` in a shell. Commit on this branch only, checking it first. Delete your build output.

## Amendment 1 (PA, 2026-12-24), after `e82c6a20`

1. **Square frames: `drawFrame` everywhere at radius 0.** The owner accepted the visible change: a
   square border in `draw_color="xor"` now has its four corner pixels. Colours 0 and 1 stay identical.
   Update the xor tests to pin complete corners, and the five tests that name `drawRFrame`. ChangeLog
   line. No other pixel may change.
2. **Timers: keep the hook** (`tmp/wo2-timers.patch`). It saves 168 to 194 bytes of flash, under the
   plan's 200-byte line, but also 4 to 8 bytes of RAM in every app without timers, and the owner ranks
   RAM first. The PA waives the line for this hook only.
3. **The whole screen descriptor goes to flash** (added by the owner). Everything that never changes
   moves to a const descriptor: `objs`, `parents`, `obj_count`, the lifecycle functions, and the ring
   and events with their enter and leave functions, in one table or two, whichever costs less. The
   `u8g2gl_screen` in RAM keeps a pointer to it, `dirty` and `focus_pos`: 8 bytes on 32-bit, asserted
   at compile time. Confirm in the map file that the descriptors really sit in flash on all three
   boards. The Wasm bridge edits its screens live, so it keeps its own writable descriptor. Design item
   1 otherwise stands: only a screen with a ring links the focus code.
4. **The boundary widens** to every file that builds or reads a screen: tests, `test/xtensa`,
   `examples`, and the docs that show one. ChangeLog: say what hand-written screens must change.
5. The RAM stop condition is judged on the finished PR against `origin/main`: no build may rise. The
   60-byte flash condition stands; if the descriptor alone breaks it, report the figures first.

Order: timers, screen descriptor with focus, shapes, then footprint, versions, docs and every check.
