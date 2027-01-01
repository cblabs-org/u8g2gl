# 2.8: progress arc, gauge, and a range for the progress bar

**Status: started 2027-01-01**, on the owner's word to go on with phase 2's remaining projects.
Decisions accepted 2026-12-30. An earlier plan was approved on 2026-12-17 and never
started. Its file is gone, and that approval does not carry over.
**Roadmap:** project 2.8 of [phase 2](../PLAN.md). Needs the range from 2.5.
**Branch:** `project/2.8-progress-arc-gauge`, one pull request into `next`, merge commit.
**Ships:** in CLI and runtime 1.2.1 or later.

## What someone will be able to do

| Element | What it is |
|---|---|
| `u8g2gl_progress_arc` | A ring or part of one that fills with a value |
| `u8g2gl_gauge` | A needle over a scale of ticks, like a speedometer |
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
