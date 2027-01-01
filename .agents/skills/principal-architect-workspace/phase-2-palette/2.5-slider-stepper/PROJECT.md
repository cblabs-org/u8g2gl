# 2.5: slider and number stepper

**Status: merged into `phase-2` 2026-12-31.** Not yet tried on the real board: that waits
for the end of the phase, with the other [board tests](../BOARD-TESTS.md).
**Roadmap:** project 2.5 of [phase 2](../PLAN.md). Needs 2.4.
**Branch:** `project/2.5-slider-stepper`, one pull request into `phase-2`, merge commit.
**Ships:** in CLI and runtime 1.2.0.

## What someone will be able to do

| Element | What it is |
|---|---|
| `u8g2gl_slider` | A track with a thumb, across or upright, such as a volume |
| `u8g2gl_spinbox` | A number between two arrows, such as a set temperature |

Both have a lowest value, a highest value and a step, are bound to a number, and are
changed by the buttons or encoder.

## Where we start from

- 2.4 gives them adjusting. The switch shows how to write a bound value back.
- An integer value is 32 bits. The progress bar is 0 to 100 only, in single bytes.
- Named styles already live in flash as constants that elements point to. A range can
  do the same.

## Rulings

1. **`min_value`, `max_value`, `step`**, the first two spelled as LVGL and the earlier
   plan had them. Defaults 0, 100 and 1.
2. **The range is one constant in flash** (decision 13). Each control holds a pointer
   to it, and controls with the same range share it. This is a small general rule in
   the manifest and generator, which 2.8 reuses.
3. **A value outside the range is shown at the nearest end, and not written back.**
   Only the user's input writes. The first step from there lands inside the range.
4. **Steps count from the lowest value**, and the last one stops at the highest even
   if it is short.
5. **Each step writes the value** and fires `value_changed` (decision 5).
6. **Slider:** `orientation`, `horizontal` by default. Left or bottom is the lowest.
   The track is a line, the part up to the thumb is thick, and the thumb is hollow
   when focused and solid when being adjusted.
7. **Number stepper:** the number is centred. Arrows show only when focused, solid
   while adjusting, and one disappears at its end of the range. `format` takes one
   `%d` with `+`, `0` and a width; `decimals` places a point, so 215 can show as 21.5.
   This is less than `bind_text_fmt` takes, changed while building: the runtime writes
   these numbers itself, so a stepper never links `snprintf()`.
8. **Neither animates.** The value follows the input at once.

## Work orders

### WO1: the range
- The flash constant, its generation, sharing and checks: lowest below highest, step
  above zero, starting value inside.
- **Done when** two controls with one range share one constant, and each mistake has a
  plain message.

### WO2: slider
- **Done when** every value of a small range lands on its own thumb position, both ends
  touch the ends of the track, and all three looks are distinct on a 40x8 slider.

### WO3: number stepper
- **Done when** negative numbers, decimals and the widest value in the range all fit or
  warn, and 32-bit extremes do not wrap.

### WO4: designer and docs
- Palette, panels, reference pages. An example settings screen using both, with input.
- **Done when** the example works in input preview. The board follows at the end of the phase.

## Boundary

In: two widgets, the range rule, their CLI entries. Out: two-thumb sliders, editing a
number digit by digit, floating-point values, animation.

## What it cost, measured 2026-12-31

Added to a screen with a bound label and a button in a focus ring:

| | ESP32 flash | ESP32-C3 flash | RP2040 flash | RAM |
|---|---:|---:|---:|---:|
| First slider | 1804 | 1808 | 1588 | 64 |
| First stepper | 2484 | 2454 | 2080 | 68 to 80 |
| One of each | 3356 | 3362 | 2848 | 132 to 144 |
| Each further slider | 88 | 128 | 84 | 64 |

RAM is the object (36 or 40 bytes) and its binding (28). A design that uses neither is
unchanged: apart from the designer's own code, no existing runtime source was edited.

## Found while building

- **The canvas and the firmware agree** after every step of the shared input script, which
  now adjusts both controls.
- **A solid thumb at the far end blended into the background** while the slider was
  selected, because its colours are swapped then. Owner, 2026-12-31: inset it. The thumb
  is now a pixel smaller on every side while selected, for 48 to 72 bytes of flash. A
  slider under 8 pixels deep keeps the full thumb, so that hollow and solid still differ.
  The looks are in [looks.png](looks.png).

## Risks

- **A press is easy to miss on a small slider.** The three looks are drawn for the
  owner on 128x64 and 256x64 before WO2 is finished.
- **The range rule is new generator surface.** It stays limited to whole numbers.

## Decisions for the owner

[12](../PLAN.md#the-owners-decisions) how adjusting looks · 13 range in flash · 14 the name.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
| 2026-12-31 | Owner said to start. Built, with the example and board test in `board-test/` |
