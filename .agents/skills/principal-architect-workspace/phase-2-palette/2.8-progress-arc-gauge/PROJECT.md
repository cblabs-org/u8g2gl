# 2.8: a gauge in three styles, and a range for the progress bar

**Status: MERGED into `next`, 2027-01-01. Board test passed, 2027-01-02.**
Decisions accepted 2026-12-30. An earlier plan was approved on 2026-12-17 and never
started. Its file is gone, and that approval does not carry over.
**Roadmap:** project 2.8 of [phase 2](../PLAN.md). Needs the range from 2.5.
**Branch:** `project/2.8-progress-arc-gauge`, one pull request into `next`, merge commit.
**Ships:** in CLI and runtime 1.2.1 or later.

## What someone will be able to do

| Element | What it is |
|---|---|
| `u8g2gl_gauge` | A value on a dial. `gauge_style` is `needle` (the default: tapered, with a hub), `line` (one pixel wide) or `arc` (a band that fills) |
| `u8g2gl_progress_bar` | Gains `min_value` and `max_value`, so −20 to 50 needs no arithmetic |

## Where we start from

- `u8g2gl_arc` draws thick arcs, with 0 degrees at 3 o'clock and angles clockwise, and
  can already be bound to an angle. The sketch has to turn its value into degrees.
- U8g2 draws arcs in steps of 1.4 degrees. An arc of nothing draws nothing, already
  handled.
- The progress bar keeps its value as a percentage in single bytes, and fills all 36 of
  its bytes. `get_value()` returns that percentage, which cannot change in 1.x.
- What survives of the earlier plan: the arc named after `lv_arc`, the gauge after
  `lv_scale` with a needle and ticks, and `min_value` / `max_value` on the bar.

## The owner's decision on memory, 2027-01-01

One gauge with all three styles, **its settings in one constant in flash**. This replaces
the two elements planned below and rulings 4, 5 and part of 9. Trial builds for the Nano
ESP32:

| Design | RAM, needle | RAM, arc | Flash for styles not used |
|---|---:|---:|---|
| Two elements | 44 | 40 | none |
| One, every setting in the object | 48 | 48 | 1.3 to 3.2 KB |
| **One, settings in flash** | **36** | **36** | **none** |

- A dial names its style's drawing function, so one that no gauge uses is not linked.
- Given up, and accepted: a sketch changes a gauge's value, not its style, angles or ticks.
- **The rule for new elements:** what the design settles goes in flash; RAM is for what
  changes while running.
- The bar with a range gives back only its percentage. Ruling 9 said 4 bytes and the real
  value too, which needs 8; the owner was told the smaller was being built.
- The bar's 8 bytes for animation stay, as sketches written for 1.0 may use them.

## Measured, 2027-01-01

Finished code, Nano ESP32, Espressif's package, against the same sketch with one plain
progress bar:

| Added | RAM for each | Flash, first use |
|---|---:|---:|
| Gauge, `needle` | 36 | 3064 |
| Gauge, `line` | 36 | 2196 |
| Gauge, `arc` | 36 | 1872 |
| Gauges in all three styles | 36 | 4460 |
| A bar with a range (`u8g2gl_range_bar`) | 40, where a plain bar is 36 | 400 |

Flash includes U8g2's line, circle and arc drawing, which another element may already
use. The tapered needle is drawn as a fan of lines: U8g2's filled triangle would take a
76-byte workspace in RAM, and 872 bytes more flash.

## Rulings

1. **All three share the range from 2.5**, in flash.
2. **Angles are the arc's**: `start_angle` and `end_angle`, 135 and 45 by default, which
   is the usual dial, open at the bottom.
3. **Both are boxes**, unlike the drawing arc: `x`, `y`, `width`, `height`, with the
   circle fitted inside. So they can be placed, aligned and resized as other objects.
4. **Progress arc:** `arc_width`, and a `track` drawn as a thin line or not at all. The
   filled part is the drawing arc. No number in the middle: a label does that.
5. **Gauge:** `ticks` and `major_every`, tick lengths, `needle_length` and
   `needle_width`. The needle turns about the circle's centre.
6. **The needle uses a small sine table in flash**, never floating point.
7. **Values outside the range** show at the nearest end.
8. **Neither animates in 1.2**, nor takes input (decision 17).
9. **A progress bar with no range is untouched**: same class, size and pixels. One with
   a range compiles to `u8g2gl_range_bar`, 4 bytes larger. `get_value()` stays the
   percentage, and the new class adds a way to read the real value.
10. **`show_percent_text`** shows how far through the range the value is.

## Work orders

### WO1: a range on the progress bar
- **Done when** −20 to 50 fills correctly at both ends and in between, animation
  included, and every design without a range generates and draws as before.

### WO2: progress arc
- **Done when** each value from lowest to highest never shrinks the arc, the ends are
  empty and full exactly, and it draws within its box at every size.

### WO3: gauge
- Ticks, needle, sine table.
- **Done when** the needle meets the first and last tick at the ends of the range, and
  every tick is evenly placed to within a pixel, from 24 to 128 pixels wide.

### WO4: designer and docs
- Palette, panels, angle handles as on the arc, reference pages, a dashboard example
  with all three.
- **Done when** a dial can be shaped with the mouse and bound to a value without
  arithmetic.

## Boundary

In: two widgets, one bar class, their CLI entries. Out: numbers on ticks, coloured
zones, several needles, a progress arc that input can turn.

## Risks

- **Small dials look rough.** One pixel in twelve is a lot. The owner sees 24, 32 and
  64 pixel samples before WO3 is finished.
- **1.4-degree steps** mean a large range moves the arc only every few values. That is
  beyond what these displays can show, and is documented.

## Decisions for the owner

[13](../PLAN.md#the-owners-decisions) range in flash, from 2.5 · 17 input on the
progress arc · 18 numbers on ticks.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
| 2027-01-01 | Owner saw [trial dials](looks.png) at 64, 32 and 24 pixels (a thin needle, a tapered needle with a hub, a progress arc) and chose the tapered needle with a hub as the best. Asked for the three to be a choice in the designer |
| 2027-01-01 | Owner asked for an assessment of memory, then chose one gauge with its settings in flash: "Build it that way" |
| 2027-01-01 | Built, and merged into `next` by the owner |
| 2027-01-02 | Owner ran the board test: "guages look great!! We should add that one to our samples". The hosted designer's samples and the Arduino examples (`08_Gauges`) have it from 1.2.1 |
