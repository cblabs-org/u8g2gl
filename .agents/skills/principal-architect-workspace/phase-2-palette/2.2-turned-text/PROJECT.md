# 2.2: turned and double-size text

**Status: DRAFT, not approved to build.** Decisions accepted 2026-12-30. Look again after phase 1's project 1.2.
**Roadmap:** project 2.2 of [phase 2](../PLAN.md).
**Branch:** `project/2.2-turned-text`, one pull request into `phase-2`, merge commit.
**Ships:** in CLI and runtime 1.2.0.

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
5. **Turning at normal size uses U8g2. Double size uses ours**, at any angle.
6. **If rotation is compiled out, the build stops** with a message naming
   `U8G2_WITHOUT_FONT_ROTATION` and the element. It never draws text unturned.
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

- **U8g2's undeclared functions could change.** They are in 2.36.18. A test against
  the pinned version catches it; if they went, the fallback is our own reader.
- **The editor always uses the scrolling class** so any mode can be set live. It now
  needs one class that can do everything, or to rebuild the element on a change. WO3
  settles which.

## Decisions for the owner

[9](../PLAN.md#the-owners-decisions) our own double-size drawing.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
