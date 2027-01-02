# Phase 2: a fuller palette

**Status: 2.1, 2.4, 2.5 and 2.6 are merged into `phase-2`. Those four are being tested on the board now: [BOARD-TESTS.md](BOARD-TESTS.md). The rest is DRAFT, not approved to build.** The owner accepted all 18 decisions on
2026-12-30. Each project still needs the owner's go-ahead.
**Roadmap:** [phase 2](../../../../ROADMAP.md#phase-2-a-fuller-palette), projects 2.1 to 2.8.
**Ships:** CLI 1.2.0 and runtime 1.2.0 (the runtime skips 1.1), schema 1.1 (decision 1).
**Branches:** `project/2.<n>-<name>`, one small pull request each into `phase-2`, with the full
local suite run once per project and merge commits only. After each 1.1.0 fix merges into
`next`, merge `next` into `phase-2`. If the version files conflict, keep 1.2.0. `phase-2` goes into `next` only when 1.1.0 is stable
and the owner says so.

## Order

| Step | Project | Why here | Needs |
|---|---|---|---|
| 1 | [2.1 Drawing colour, button shadow](2.1-colour/PROJECT.md) | Opens schema 1.1 and the 1.2.0 version files. Builds the class-choosing rule that 2.2, 2.7 and 2.8 use | Nothing |
| 2 | [2.4 Checkbox, and adjusting](2.4-checkbox-adjusting/PROJECT.md) | Every control that follows is adjusted by its rules | 2.1 |
| 3 | [2.5 Slider and stepper](2.5-slider-stepper/PROJECT.md) | First real use of adjusting. Builds the range that 2.8 shares | 2.4 |
| 4 | [2.6 Choosing from a list](2.6-choosing/PROJECT.md) | Proves adjusting with a choice as well as a number | 2.4, 2.5 |
| 5 | [2.8 Gauge, bar range](2.8-progress-arc-gauge/PROJECT.md) | Uses the range from 2.5 | 2.1, 2.5 |
| 6 | [2.2 Turned and double-size text](2.2-turned-text/PROJECT.md) | Changes the label. Best done after phase 1 has settled the canvas | 2.1 |
| 7 | [2.7 Multi-line text](2.7-wrapped-text/PROJECT.md) | Changes the same label code as 2.2 | 2.2 |
| 8 | [2.3 Polygon](2.3-polygon/PROJECT.md) | Largest canvas change, so it gains most from waiting for phase 1 | 2.1 |

**What could run side by side.** After 2.1, two lanes touch mostly different code:
controls (2.4, 2.5, 2.6) and drawing (2.2, 2.7, 2.3). 2.8 waits for 2.5. Never two
lanes on the label, or two on input. Every project still edits the same few shared
files (`manifests.json`, `ChangeLog`, the optional-features page, the element index),
so the second to merge has conflicts to settle. Decision 2.

**Look again when phase 1's grid, zoom and pan project (1.2) lands:**

| Project | What to look at again |
|---|---|
| 2.3 | Corner handles, adding and removing corners, snapping: all of its designer work order |
| 2.2 | The selection box and text editing on a turned label |
| 2.8 | The angle handles, which it reuses from the arc |

The others use the ordinary box handles and need no second look.

## Asked for since: what the scroll wheel does on the canvas

**Closed 2026-12-31, nothing to build.** The owner is leaving the canvas as it is: scroll
pans, Cmd or Ctrl + scroll zooms. (Passed on by the phase 1 session.)

## The owner's decisions

One list for the phase. Each project repeats only the numbers it needs.
**All 18 accepted as recommended, 2026-12-30.**

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 1 | Schema version | **1.1, once, for the whole phase**, added by 2.1. `schema="1.0"` stays valid. The designer raises a project to 1.1 when it first uses something new | A number for each project: eight steps to explain, for one release |
| 2 | One project at a time, or two lanes | **One at a time.** Shared files make two lanes save less than they seem to | Two lanes after 2.1, as above |
| 3 | How a user changes a value | **Press to start, next and previous change it, press to finish.** Works with one encoder, or with two or three buttons | Separate "increase" and "decrease" events: needs two more buttons, and an encoder cannot send them |
| 4 | A screen with only one control | **It is adjusting from the start**, so a menu screen scrolls at once. Next and previous have nowhere else to go | Always press first |
| 5 | When the value is written | **Slider and stepper: at every step. Selector and list: on the finishing press**, so passing an option does not choose it | At every step for all four: simpler, but scrolling a menu would trigger every row |
| 6 | A long press while adjusting | **Stops adjusting, and fires no `long_press`.** A selector or list goes back to what was chosen. On a screen with only one control, `long_press` still fires, so it can still mean "back" | It keeps firing `long_press`: then nothing backs out of a list |
| 7 | Invert (XOR) on curved shapes | **Draw curves ourselves when the colour is `xor`.** Built in 2.1 as one guard around U8g2's own drawing instead. Trialled for circles and ellipses: exact, about 500 to 650 bytes of flash for each kind, only if used | Refuse `xor` on curves. That rules out nearly every curved shape, not only ellipses |
| 8 | Where a button's shadow goes | **Inside the button's box**, so the face shrinks and nothing is clipped | Outside it, as U8g2 does: the shadow would need clipping rules of its own |
| 9 | Double-size text | **Our own drawing.** U8g2's puts letters in the wrong place, and cannot turn them | U8g2's, for fixed-size icons only |
| 10 | Which polygons can be filled | **Any**, dented ones included, with our own fill. U8g2's stops at six corners | U8g2's fill, outward-curving shapes of up to six corners |
| 11 | How a polygon is written | **`points="0,0 20,5 8,30"`**, measured from its `x` and `y` | A `<point>` element for each corner: longer, but each could be bound to a value |
| 12 | How adjusting looks | **Each control shows its own mark** (slider: solid thumb; stepper, selector: arrows). The focus look does not change | One shared look, such as a blinking frame: costs a timer on every screen with a control |
| 13 | Where a control's range is kept | **In flash**, 4 bytes of RAM for each control. It cannot change while running | In RAM: 12 bytes each, and it could be bound |
| 14 | Name of the number stepper | **`u8g2gl_spinbox`**, LVGL's name, shown as "Number stepper" in the designer | `u8g2gl_stepper` |
| 15 | Where options come from | **Written in the design** for the selector; **either the design or the sketch** for the list | Design only: a list of Wi-Fi networks would be impossible |
| 16 | Multi-line text: a label mode, or its own element | **`long_mode="wrap"` on the label**, as LVGL does. This reverses [D-19], which left it out on purpose | A `u8g2gl_text_area` element: keeps [D-19], adds a second text element to learn |
| 17 | Can a progress arc be changed by input? | **Not in 1.2.** It shows a value, as the progress bar does | Yes, as LVGL's arc can: a dial. Easy to add later on top of 2.4 |
| 18 | Numbers on a gauge's ticks | **Not in 1.2.** Labels beside it do the job | Built in: more flash, and awkward to fit on small displays |

Decisions 3 to 6 are needed before 2.4 starts. Decisions 1, 7 and 8 are needed first.

## What it costs a device

Nothing for firmware that does not use it, with one exception: adjusting adds
**4 bytes of flash for each kind of element linked**, in every design. No design
gains RAM without using something new.

| New part | RAM for each one | Flash, first use | Basis |
|---|---:|---:|---|
| `draw_color` on a shape | 0 | about 20 for each call | estimate |
| `xor` on circle / ellipse | 0 | about 500 / 650 | compiled trial |
| Button shadow | 4 more than a button | 200 to 300 | estimate |
| Turned or double-size label | 0 to 4 more than a label | 800 to 1200 | glyph routine compiled (410 to 500), rest estimated |
| Polygon | 0 | 300 to 400, and 4 for each corner | compiled trial |
| Checkbox | 32 | 600 to 700 | switch is 581 |
| Adjusting | 0 | 200 to 300, with a focus ring | input code is 1048 |
| Slider / number stepper | 36 / 40 | 700 to 1000 each | switch, progress bar |
| Radio / selector / list | 36 / 32 / 40 | 600 / 700 / 1200 | switch, button, log |
| Wrapped label | 4 more than a label | 500 to 800 | label is 1199 |
| Gauge, any of its three styles | 36 | see [2.8](2.8-progress-arc-gauge/PROJECT.md) | progress bar is 1147 |

Any control bound to a value also takes the usual 20-byte binding. Compared sizes
are object files compiled for ESP32 with `-Os`, before linking. Each project
replaces its estimates with measured firmware sizes on the three usual boards.

## Rules every project follows

- **Unused means free.** Each new drawing or class is linked only if used, with a row
  in `docs/reference/optional-features.md` and a line in `test/feature_link/`.
- **Existing output does not move.** Apart from version numbers, a 1.0 project
  generates the same code. `test/compatibility/generated/` compiles unedited.
- **Existing projects keep passing.** Element names are reserved (`u8g2gl_`), so none
  can clash. A new attribute on a label, glyph, button or progress bar can meet a
  user widget's own attribute of the same name: theirs must win. The registry merges
  by name; each such project adds a test that the result also compiles.
- **Nothing is XML-only.** Palette entry, property panel, reference page, tested example.
- **LVGL names**, where LVGL has the thing.

## Checks before each pull request

- The full C++, CLI and designer suites, once, on the final commit.
- New pixels compared with real U8g2, not only the test stub.
- Firmware size on ESP32, ESP32-C3 and RP2040, with and without the feature.
- The browser canvas and generated firmware draw the same pixels.
- A row in [BOARD-TESTS.md](BOARD-TESTS.md). All board tests run together at the end of the
  phase, before its beta. Flashing needs the owner's yes each time.

## What was checked, and what was not

**Tried, in throwaway programs against U8g2 2.36.18** (128x64, not kept in the repository):
- Every curved shape is wrong in `xor`: circle, disc, ellipse, rounded box and frame,
  arc. A circle of radius 2 vanishes entirely. The one exception is
  the outline of a quarter ellipse. A triangle's outline is wrong at its
  corners. Box, frame, line and filled triangle are right.
- Our own circle and ellipse drawing gives exactly U8g2's pixels in `xor`: 300
  circles and discs, 15,000 ellipses, whole and quarters. The arc and rounded box
  followed in the U8g2 patch, also exact. **Not yet tried** for the triangle outline,
  which U8G2GL draws as three lines.
- U8g2's turned text is exact in all four directions, in three fonts.
- U8g2's double-size text misplaces letters: 30 to 59% of the lit pixels, in those
  three fonts. Our own routine is exact in both sizes and all four directions.
- Our own fill draws a ten-corner star, also in `xor`.

**Read in the source:** everything else stated as fact here and in the projects.

**Not done:** no U8G2GL test was run, nothing was tried in the designer or on a
display, and the costs marked "estimate" are judgements.

## U8g2 itself

Checked on 2026-12-30 against U8g2's latest source (`761f68c0`, newer than 2.36.18).
Two fixes are submitted and waiting for U8g2's author; see [UPSTREAM.md](UPSTREAM.md).

| Problem | Known upstream? | What to do |
|---|---|---|
| Double-size text misplaced | Yes: a two-line fix is waiting in [olikraus/u8g2#2812](https://github.com/olikraus/u8g2/pull/2812). In our check it leaves no wrong pixels in three fonts | Nothing: the owner chose not to comment |
| `xor` on curves | Yes: reported at least three times. U8g2's manual says circles and ellipses do not support it, and its author would need someone to work out the method | Submitted: [olikraus/u8g2#2838](https://github.com/olikraus/u8g2/pull/2838), for every curve U8g2 draws |
| Vertical mirroring with a page buffer writes outside its memory | Mentioned in olikraus/u8g2#2806, not fixed | Submitted: [olikraus/u8g2#2837](https://github.com/olikraus/u8g2/pull/2837) |

Decision 9 stands either way: the fix is not merged, users may have an older U8g2,
and U8g2 ignores the text direction at double size.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted for the owner's review |
| 2026-12-30 | Owner accepted all 18 decisions. U8g2's own issue list checked |
| 2026-12-30 | Two patches for U8g2 built and tested: XOR on every curve, and vertical mirroring |
| 2026-12-30 | Owner submitted both to U8g2 as olikraus/u8g2#2838 and #2837 |
| 2026-12-30 | Owner: project 2.1 waits until phase 1 is finished |
| 2026-12-31 | Moved to the new branch rules: `phase-2`, and roadmap numbers for projects |
| 2026-12-31 | Owner: start 2.1. Built; pull request into `phase-2` |
| 2026-12-31 | Owner merged 2.1. `next` brought into `phase-2` |
| 2026-12-31 | Owner: start 2.4. Built; pull request into `phase-2` |
| 2026-12-31 | Scroll wheel on the canvas: passed on by the phase 1 session. The owner is still choosing |
| 2026-12-31 | Owner merged 2.4 |
| 2026-12-31 | Owner: run all board tests together at the end of phase 2 |
| 2026-12-31 | Owner: start 2.5. Built; pull request into `phase-2` |
| 2026-12-31 | Scroll wheel on the canvas: closed, stays as it is. Passed on by the phase 1 session |
| 2026-12-31 | Owner merged 2.5, and before it the install wording for the homepage and READMEs |
| 2026-12-31 | Owner: start 2.6. Built; pull request into `phase-2` |
| 2027-01-01 | Owner merged 2.6, and asked to test what is built so far on the board, with an Arduino build |
| 2027-01-01 | Owner ran all five board test sketches from the Arduino IDE: all worked perfectly |
| 2027-01-01 | Owner merged 2.8 and the selector warning into `next`, and gave the go-ahead for 2.2, 2.7 and 2.3. 2.2 built; pull request into `next` |
| 2027-01-01 | Owner merged 2.2 into `next`. 2.7 built; pull request into `next` |
| 2027-01-02 | Owner merged 2.7 into `next`. 2.3 built; pull request into `next` |
| 2027-01-02 | 2.3 merged into `next`: all eight projects are in. Docs corrected and the [walk-through](WALK-THROUGH.md) done, on `docs/phase-2-release` |
