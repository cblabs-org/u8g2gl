# 2.2: turned and double-size text

**Status: MERGED into `next`, 2027-01-01. Board test passed, 2027-01-02.** Decisions accepted 2026-12-30.
**Roadmap:** project 2.2 of [phase 2](../PLAN.md).
**Branch:** `project/2.2-turned-text`, one pull request into `next`, merge commit.
**Ships:** in CLI and runtime 1.2.1.

## What someone will be able to do

| Attribute | On a label or a glyph |
|---|---|
| `rotation` = 0, 90, 180, 270 | Text or an icon turned clockwise |
| `scale` = 1 or 2 | Twice the size, from the same font |

Both together work, and so do alignment, dots and scrolling.

## Where we start from

- U8g2 turns text correctly in all four directions (trialled). It can be compiled out
  with `U8G2_WITHOUT_FONT_ROTATION`.
- **U8g2's double size is not usable for text.** It doubles each letter but not its
  offset, so letters sit in the wrong place: a "g" rises off the line. It also ignores
  rotation. Icons that fill their cell can look right, which hides the fault.
- One routine of our own, 410 to 500 bytes, drew both sizes in all four directions
  exactly, in three fonts. It reads U8g2's font data through functions U8g2 does not
  declare in its public header.
- The label is 36 bytes with no gap to spare. The glyph has two spare bytes.
- The scrolling label is a separate class, linked only when used.

## Rulings

1. **`width` and `height` are the box as seen on the screen**, never swapped. A label
   turned 90 degrees that is 10 wide and 50 high holds 50 pixels of text.
2. **Alignment follows the text.** `left` is where the text starts, `top` is the top
   of its letters. At 90 degrees, a left-aligned label starts at the top of its box.
3. **Overflow, dots and scrolling work along the text**, by the same rules as now.
4. **Only turned or enlarged labels pay.** They compile to their own class, one for
   still text and one for scrolling. Plain labels keep their code and 36 bytes.
5. **Changed when built: one routine does both.** U8g2 sends each horizontal line it
   draws through a callback. While turned text is drawn, `u8g2gl_turn_scope` stands in
   for that callback, and turns, doubles and clips each line. So the font reading,
   modes and colours are all U8g2's own, and nothing undeclared is used.
6. **No longer needed.** U8g2's own text rotation is not used, so a firmware that
   compiles it out with `U8G2_WITHOUT_FONT_ROTATION` still draws turned text.
7. **Fixed in the design**, not bindable, in 1.2.
8. **Buttons, clocks and logs are not included.** A button's caption stays level.

## Work orders

### WO1: turned drawing and measuring
- Drawing, width, left offset and clip along the text, as functions both classes use.
- **Done when** a turned label is, pixel for pixel, a level one turned, for every
  alignment, with dots, and when cut by its box on each side.

### WO2: double size
- Our glyph routine for size 2, solid and transparent, in every colour.
- **Done when** it equals each font pixel drawn as four, in at least ten fonts
  including two with descenders and one icon font, at all four angles.

### WO3: label and glyph
- The two classes and the glyph's, chosen by the rule from 2.1. Scrolling included.
- The build stop of ruling 6, tested by compiling with rotation left out.
- **Done when** `rotation` and `scale` work in generated firmware, and designs
  without them are the same size.

### WO4: designer and docs
- Both attributes in the panel; the selection box and text editing on turned text;
  overflow warnings measured along the text; reference pages and an example.
- **Done when** a vertical title can be made, moved, resized and edited on the canvas.

## Boundary

In: `src/widgets/label/`, `src/widgets/glyph/`, text measuring in the CLI. Out: any
other angle, any other scale, images, other text elements.

## Risks

- **U8g2's callback table could change shape.** It is declared in `u8g2.h`, and the
  tests draw with the pinned version.
- **The editor always used the scrolling class** so any mode could be set live.
  Settled: it now uses the turned scrolling label, which can do everything.

## As built

| ESP32, ESP32-C3, RP2040 | Flash | RAM |
|---|---|---|
| First turned or enlarged label | 1924, 1772, 1528 | 4 each |
| First turned or enlarged glyph | 1412, 1408, 1204 | 0 |
| A plain label | 0 (ESP32-S3) | 0 |
| A design with a scrolling label, none turned | 72 (ESP32-S3) | 0 |
| A design with a level glyph, none turned | 84 (ESP32-S3) | 0 |

- **Tests:** turned text is the level text's pixels turned, at every alignment and
  overflow mode. Double size is each font pixel as four, at all four angles, in ten
  fonts including an icon font. Cut by its box, its container and the display.
- **Double size is placed and scrolled to the screen pixel**, not to the doubled one.
- **WO4's text editing does not apply:** the canvas edits no text in place.
- **Not combinable with 2.7's `wrap`** in this version.
- **On the board:** the owner ran the [board test](board-test/README.md) on 2027-01-02:
  "rotated text seems good". The frame time was not recorded.

## Decisions for the owner

[9](../PLAN.md#the-owners-decisions) our own double-size drawing.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
| 2027-01-01 | Built under the owner's go-ahead for the rest of the phase. Rulings 5 and 6 changed, as written there |
| 2027-01-02 | Owner ran the board test: "rotated text seems good" |
