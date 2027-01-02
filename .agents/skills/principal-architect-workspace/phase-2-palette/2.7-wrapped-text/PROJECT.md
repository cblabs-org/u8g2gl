# 2.7: multi-line text

**Status: MERGED into `next`, 2027-01-01. Board test passed, 2027-01-02.** Decisions accepted 2026-12-30.
**Roadmap:** project 2.7 of [phase 2](../PLAN.md). After 2.2, which changes the same code.
**Branch:** `project/2.7-wrapped-text`, one pull request into `next`, merge commit.
**Ships:** in CLI and runtime 1.2.1.

## What someone will be able to do

Set a label to **Wrap**. Its text fills the width and carries on below, aligned left,
centre or right, with a chosen line spacing and a limit on lines. It works for fixed
and bound text, and shows on the canvas exactly as on the device.

## Where we start from

- A label is one line. **Leaving out `wrap` was deliberate** ([D-19]), and is explained
  in the design spec, the manifest, `u8g2gl_types.h` and the label's header.
- The label does not copy its text. It points to it, and measures it when it changes.
- U8g2 stops drawing at a line break, so a label shows only the first line today.
- The log wraps by counting characters. It suits a console, not sentences.

## Rulings

1. **`long_mode="wrap"`** on the label (decision 16), compiled to a class of its own,
   `u8g2gl_wrap_label`. Other labels do not change in size.
2. **Lines break at spaces.** A word too wide for a line breaks between characters,
   never inside a UTF-8 one. A line break in the text always starts a new line; in XML
   it is written `&#10;`. No hyphens are added.
3. **Spaces at a break are not drawn**, so centred and right-aligned lines sit true.
4. **`line_spacing`**: extra pixels between lines, 0 by default, and may be negative.
5. **`max_lines`**: 0, the default, means as many whole lines as fit the height.
   Text left over ends in dots on the last line.
6. **Line breaks are worked out as it draws, and not stored.** No text is copied and no
   list of lines is kept, so a long text costs the same RAM as a short one: 4 bytes
   more than a label.
7. **`valign` places the block of lines**, as it places one line now.
8. **`overflow_changed` fires** when text starts or stops being left over.
9. **Not with `rotation` or `scale`.** Validation says so plainly.

## Work orders

### WO1: breaking lines
- One function: given a text, a font and a width, where does the next line start?
- **Done when** it is right for long words, several spaces, line breaks, UTF-8, an
  empty text and a width narrower than a letter, and it always moves forward.

### WO2: the label class
- Drawing, alignment, spacing, limits, dots. Three label classes to choose from now, so
  a widget that passes the mode through (`long_mode="$mode"`) needs a rule: it takes
  the class its uses need, and mixing wrap with scrolling in one widget is refused.
- **Done when** each ruling has a pixel test, and widgets that pass a mode through today
  generate the same code.

### WO3: designer and docs
- The mode, spacing and limit in the panel. Multi-line editing of the text. The
  overflow warning counts lines. [D-19] and the four notes above rewritten.
- **Done when** a paragraph can be typed, wrapped and resized in the designer.

## Boundary

In: `src/widgets/label/`, class choosing, the text editor. Out: typing on the device,
scrolling a tall text, mixed fonts, justified text, right-to-left text, wrapped buttons.

## Risks

- **Drawing time.** Each frame measures the text again to find its breaks, and U8g2
  finds each letter by searching the font. A full 128x64 screen of small text is timed
  on the slowest board. If it is over 2 ms more than drawing the same text as separate
  labels, breaks are kept for the visible lines only, one byte each, and the owner is
  told.
- **The editor's one label class** has the same question as 2.2, settled there.

## As built

| | Flash: ESP32, ESP32-C3, RP2040 | RAM |
|---|---|---|
| First label that wraps | 1396, 1310, 1156 | 4 each, whatever its text |
| A plain label | 0 (ESP32-C3) | 0 |

- **Tests:** a wrapped label is pixel for pixel one label for each of its lines, at every
  alignment, in three fonts, with lines spread out and closed up. The line-breaking
  function loses nothing and always moves on, over 1200 made-up texts and widths.
- **In the designer** the text field takes line breaks (Shift+Enter) while the label
  wraps, or when its text already has one. It stays one line otherwise.
- **`wrap` through a widget's prop** (`long_mode="$mode"`) is refused, with the line to
  write instead. That label's class is chosen before the value is known, and stays the
  one that scrolls, so such widgets generate the same code as before.
- **No overflow warning to change:** the command line has none for text.
- **With `font_mode="solid"`** and lines closed up, each line paints over the foot of the
  one above. The attribute's help says so.
- **Fixed on the way, from 2.2:** the designer's test run linked the canvas's copy of the
  runtime with the design's firmware code. A label's classes are laid out differently in
  the two. A test run with a turned label stopped with a link error, and with 2.7 one with
  a scrolling label would have failed as well.
  The test run now compiles the runtime as the device's build does, and the parity tests
  cover every label class. Firmware was never affected.
- **On the board:** the owner ran the [board test](board-test/README.md) on 2027-01-02:
  "wrapped text looks fine". Its two times, a full 128x64 of small text against separate
  labels, were not recorded.

## Decisions for the owner

[16](../PLAN.md#the-owners-decisions) a label mode or an element of its own.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
| 2027-01-01 | Built under the owner's go-ahead for the rest of the phase |
| 2027-01-01 | Owner merged it into `next` |
| 2027-01-02 | Owner ran the board test: "wrapped text looks fine" |
