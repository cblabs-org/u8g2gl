# M-2: pay only for what you use

Status: APPROVED by the owner, 2026-12-24 (PROJECT.md). A-1 WO1c merged as #147.

Owner, 2026-12-24: "Label's are almost guaranteed to be in any design - so basic, and rarely will
it use the advanced functionality, so a way to pare out functions that are not used when generating
is a good idea.  Are there occasions when a user may reach into generated code and want to force
inclusion even when not used in the design?" Covers issue #114.

## Measured

A one-label project, ESP32 (`esp32:esp32:esp32`, core 3.3.8), linked in full with each change
made in a scratch copy. "Before" already has the fallback pool removed.

| Change | Flash saved |
|---|---:|
| Plain label with no scrolling code | 1,848 |
| Rounded boxes and frames only when a radius is set | 1,132 |
| Focus and timers only when used | 956 |
| `assert` text out of normal builds | 432 |
| **All together** | **4,412** |

- U8G2GL adds about 11.8 KB to this project today, so about 7.3 KB after: roughly 38% less.
- RAM: a plain label goes from 68 to 52 bytes (trial class): about 200 bytes in departures. The
  hooks cost 8 bytes in total.
- RP2040 also saves up to 1.3 KB by not linking `snprintf` (M-1's attribution; not re-measured).
- These are the savings when the feature is absent. A project that uses a feature pays for it as now,
  plus a few bytes for the hook.

## The rule

**Calling a feature is what links it.** No build flags (the Arduino IDE can't pass them), no
feature list to maintain, no "force include" switch. The generator calls what the design uses;
firmware that calls a feature itself pulls it in the same way.

| Reaching in from C++ | What happens |
|---|---|
| Create a timer, move focus or dispatch input, `set_radius()`, bind with a number format | Works. The call links the code |
| Switch a named label to scrolling | Works if the design gives that label a scrolling `long_mode`; C++ can turn it on and off from there |
| Scroll a label the design made plain | **Compile error**, naming the fix. Never a silent no-op |
| A hand-written widget class making its own labels | It names the class it wants: plain or scrolling |

## Work orders (one PR each, in order)

**WO1. Two label classes.** `u8g2gl_label` (text, alignment, clip, dots) and `u8g2gl_scroll_label`,
derived from it (scroll, scroll_circular, their timing and SCROLL_CYCLE). XML is unchanged:
`<u8g2gl_label>`. The generator picks the class: scrolling if `long_mode` is a scrolling mode or
isn't a literal. Handles in `ui.hpp` and hybrid views get the matching type. The scroll modes become
their own type, so passing one to a plain label doesn't compile. The editor build always uses the
scrolling class, so changing `long_mode` in the designer still redraws live; the pixel-parity tests
cover it.

**WO2. Rounded shapes, focus and timers.** Each is reached through a hook that its own API
installs: `set_radius()`, a screen's focus ring, a timer's creation. A square border uses U8G2's plain
frame, proven pixel-identical. `u8g2gl_style::radius` can only be set through `set_radius()`, so a
direct write can't quietly draw square corners.

**WO3. Number formatting and asserts.** A binding with no `bind_text_fmt` uses a small integer
routine; `snprintf` links only with a format (or with a clock or percentage bar, which use it). The
observer-pool `assert` becomes part of the debug facility A-1 WO1c adds: on in debug builds, nothing
in others.

**WO4. Show it, and keep it.** `generate`'s budget says which optional features the project links and
what in the design caused each. A CI test links small projects and fails if an unused feature's
symbols appear, so savings can't quietly come back. Re-measure `test/footprint`, correct design_spec
§18's figures, and add a short reference page: what each feature costs and how to reach in from C++.
Closes #114.

## Not in this project

- Splitting `dots` out of the plain label too (about 250 bytes of flash, no RAM). Shortened text is
  common, and a third class isn't worth it.
- Shrinking the style each element carries (20 bytes). A bigger redesign; measure after this.

## Risks

- Pixels: nothing may change on screen. The pixel, scenario and editor-parity tests must pass with
  no golden image changed.
- Hand-written code that scrolls a `u8g2gl_label` must change class name. No outside users, so a clean
  break, noted in the ChangeLog.
- Any hook whose real saving turns out under 200 bytes is dropped rather than kept for tidiness.

## Versions

Runtime and CLI PATCH per PR, as the rules say. No schema change.
