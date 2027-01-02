# 2.3: polygon

**Status: MERGED into `next`, 2027-01-02. Passed on the owner's board the same day.** Decisions accepted 2026-12-30.
**Roadmap:** project 2.3 of [phase 2](../PLAN.md).
**Branch:** `project/2.3-polygon`, one pull request into `next`, merge commit.
**Ships:** in CLI and runtime 1.2.2.

## What someone will be able to do

Draw a shape with any number of corners, filled or outlined, in any colour. On the
canvas: drag a corner, add one on an edge, delete one, or move the whole shape.

## Where we start from

- **U8g2's fill stops at six corners** and handles only shapes with no dents. It
  silently ignores a seventh. The limit is written into `u8g2_polygon.c`, so raising
  it means editing U8g2, not setting a build flag.
- Our own fill, 280 to 370 bytes, drew a ten-corner star correctly, keeping the
  corners in flash and using no RAM.
- The two fills differ at the edges: 50 of 1,033 pixels on one five-corner shape.
- Line and triangle corners can already be dragged (`planVertex()`).
- There is no attribute type for a list of points.

## Rulings

1. **`<u8g2gl_polygon x="40" y="10" points="0,0 20,5 8,30" filled="true"/>`.** Points
   are whole pixels from `x`, `y`, and may be negative. Commas or spaces separate them,
   as in SVG.
2. **3 to 64 corners.** Expressions and constants work in `x` and `y`, not in `points`.
3. **`x` and `y` can be bound**, which moves the whole shape. Corners cannot.
4. **Any shape fills**, dented or crossing itself. Where edges cross, a doubly
   enclosed part is empty.
5. **The fill includes its outline**, so filled and outlined shapes are the same size.
   This matches the triangle.
6. **Points live in flash**, 4 bytes a corner. The element has no object and no RAM.
7. **Invert flips each pixel once**, outline corners included.
8. **Bounds are checked by the corners**, as the triangle's are.

## Work orders

### WO1: the drawing
- Fill and outline in `src/draw/`, clipped before looping, safe at 16-bit extremes.
- **Done when** filled shapes cover their outline, `xor` equals colour 1 on a blank
  screen, and dented, crossing, flat and off-screen shapes all behave.

### WO2: the attribute type
- `points` in the manifest model, parser, validator, generator and editor scene, with
  plain messages for an odd number of values, too few corners and too many.
- **Done when** it validates, generates a constant in flash and draws the same on the
  canvas as in firmware.

### WO3: the canvas
- Drag a corner; add one by dragging the middle of an edge; delete the selected one,
  refused at three. Move and resize the whole shape. Snapping as other shapes do.
- **Done when** a star can be drawn from the palette's starting shape with the mouse
  alone, and each action is one undo step.

### WO4: panel and docs
- A list of corners in the panel: edit, add, remove, reorder. Reference page, example.
- **Done when** everything the canvas does can also be done from the panel.

## Boundary

In: `src/draw/`, the new type through the CLI, `designer/src/editing/`. Out: curves,
holes, bound corners, SVG import, changing the triangle.

## Risks

- **Speed.** The fill looks at every corner for every row. 64 corners on a full screen
  must be timed on the slowest board; the limit drops if it is noticeable.
- **Outline and fill round differently** at steep edges. Drawing the outline over the
  fill settles it in colours 0 and 1, but not in `xor`, where WO1 needs a combined
  pass. If that proves costly, a filled `xor` shape may be up to a pixel smaller,
  and the owner is asked.

## Decisions for the owner

[10](../PLAN.md#the-owners-decisions) any shape can be filled · 11 the `points` attribute.

## As built

| | Flash: ESP32, ESP32-C3, RP2040 | RAM |
|---|---|---|
| First polygon, a ten-corner star | 1728, 1702, 1432 | 0 |
| Each corner | 4 | 0 |
| A design with no polygon | 0: the linker leaves the routine out | 0 |

- **Larger than the trial's 280 to 370 bytes.** The trial filled only. This also draws
  outlines, flips each pixel once in `xor`, and stays exact at 16-bit extremes.
- **Time, on a Mac, for a shape the size of a 128x64 display:** 4 to 10 corners about 13
  µs, 64 corners 55 µs; a triangle takes 10. The limit stays at 64 until the board's own
  times are in.
- **On the canvas** a hollow handle on each edge adds a corner. A click chooses a corner:
  the arrow keys then move it and Delete removes it, refused at three. Edges shorter than
  33 screen pixels have no handle; zoom in, or use the panel's list.
- **An edit puts the list on one line.** XML turns a line break written inside an attribute
  into an escape, so a list laid out over several lines is joined when it is edited.
- **Board test:** passed, 2027-01-02, built with Arduino's own ESP32 package, which compiles as
  C++11. **Not done:** its four fill times were not recorded, and the 64-corner limit depends on them.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
| 2027-01-02 | Built under the owner's go-ahead for the rest of the phase |
| 2027-01-02 | Merged into `next` |
| 2027-01-02 | Passed on the owner's board |
