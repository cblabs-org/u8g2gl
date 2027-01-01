# 2.1: drawing colour and button shadow

**Status: merged into `phase-2` on 2026-12-31.** The owner approved building it on 2026-12-31.
**Roadmap:** project 2.1 of [phase 2](../PLAN.md).
**Branch:** `project/2.1-colour`, one pull request into `phase-2`, merge commit.
**Ships:** CLI 1.2.0, runtime 1.2.0, schema 1.1.

## What someone will be able to do

| In the designer | On the display |
|---|---|
| Set **Colour** on any shape: 1, 0 or invert | Light it, clear it, or invert what is beneath |
| Set **Shadow** on a button | A drop shadow, right and below |

## Where we start from

- The nine drawing elements have no colour. They draw in whatever colour is current,
  which is the sketch's own. Objects have had `draw_color` through styles since 1.0.
- A drawing element is one function call with no object, so colour costs no RAM.
- **Invert is broken for every curve, not just ellipses.** U8g2 draws some pixels
  twice, and the second time undoes the first (trialled; see the plan).
- **Styled objects have the same fault today**: a rounded box, border or fill with
  `draw_color="xor"`. The code notes it for thick borders.
- U8g2's own button shadow has square corners only and cannot invert. We draw our
  own buttons already, so the shadow is ours too.
- `<variant>` lets one element compile to a second class, chosen by the value of
  one attribute. Only the label uses it.

## Rulings

1. **`draw_color`** (`0`, `1`, `xor`) on all nine shapes. Left out, nothing changes:
   the shape draws in the current colour, and the generated call is as it is today.
2. **A coloured shape leaves no trace.** The colour is put back after the call.
3. **Not bindable** in 1.2. The value is known when generating, which is what lets
   the curve drawing be left out when no curve inverts.
4. **Invert means each pixel flips once**, for every shape. In `xor`, a curve uses
   our own routine, which must light exactly the pixels colour 1 lights.
5. **The same routine mends styled rounded corners** in `xor`, if it adds nothing to
   designs without `xor`. If it would, it is reported to the owner first, not done.
6. **`shadow`** on the button: thickness in pixels, 0 by default. It lies inside the
   button's box (decision 8), and follows `radius`. The shadow uses the button's
   colour, with a 1-pixel gap.
7. **A shadow costs only buttons that have one.** They compile to
   `u8g2gl_shadow_button`; a plain button stays 28 bytes.
8. **`<variant>` learns two things**: to be chosen because an attribute *is written*,
   and to be chosen by more than one attribute. 2.2, 2.7 and 2.8 rely on it.
9. **Using a 1.1 word in a 1.0 project** is `U8G2GL_NEWER_SCHEMA_REQUIRED`, which has
   been reserved for this. The designer raises the number itself when it adds one.

## Work orders

### WO1: open the phase
- Version files to 1.2.0, schema to 1.1, and both `ChangeLog` entries.
- Each new word records the schema it arrived in. The error of ruling 9, and the
  designer's change of number, undone with the edit that caused it.
- **Done when** a 1.0 project validates and generates as before apart from version
  numbers, and one using a new word names the line to change.

### WO2: colour on straight shapes
- The attribute on nine manifests; the generator, the editor scene and the budget.
- **Done when** all nine take 0 and 1, and box, lines, pixel and filled triangle also
  invert, with the same pixels in firmware and on the canvas.

### WO3: invert on curves
- Single-pass circle, disc, ellipse, arc, rounded box and frame, and triangle outline.
  Quarters and thick arcs included.
- **Done when**, for every size up to the display, inverting on a blank screen gives
  the colour-1 picture, and a design without `xor` links none of it.

### WO4: button shadow
- The `<variant>` rules of ruling 8, then the button class and its attribute.
- **Done when** a shadow draws at every radius, border and inverted state, and a
  design with plain buttons is the same size as before.

### WO5: the coverage check
- A script listing U8g2's public drawing routines against a kept list: covered, or
  left out and why. It runs in CI and names anything new.
- **Done when** it passes on 2.36.18 and fails on a made-up new routine.

### WO6: designer and docs
- Colour and shadow in the property panel, reference pages, one example of each.
- **Done when** both can be set without opening the XML.

## What was built differently

- **Invert (ruling 4) does not redraw each curve ourselves.** One guard,
  `u8g2gl_invert_scope`, lets U8g2 draw the shape into a 64x8 tile at a time and
  flips each pixel it touched once. It is one routine for every shape, thick arcs
  included, where the plan had one for each. It draws a shape once for each tile it
  touches, so a large inverted curve is slower. About 100 bytes of stack, no RAM.
- **Styled rounded corners in `xor` (ruling 5) are not mended.** Rounded borders and
  fills on objects still lose pixels. The style code serves every object, so a mend
  risks a cost to designs without `xor`, and would miss merged styles and thick
  borders. Left for the owner to decide.
- **Choosing a class by more than one attribute (half of ruling 8) moves to 2.2**,
  the first project that needs it. Being chosen because an attribute is written is
  done.
- **"Designs without them are the same size as before"** holds by the link test, which
  compares the symbols in small programs, not by measuring every example.

## Boundary

In: `src/draw/`, `src/widgets/button/`, the generator's draw emission, variants,
`src/editor/`, version files. Out: colours on objects (they have them), bound colour,
patterns, shadows on anything but a button.

## Risks

- **The arc is the hard curve.** The method is now proven on U8g2's own arc, at every
  angle ([UPSTREAM.md](../UPSTREAM.md)). Thick arcs overlap between passes and are not
  yet trialled. If they cannot be exact, inverting a thick arc is refused with a plain
  message, and the owner is told.
- **The `<variant>` change touches generated class names.** Goldens must not move.

## Decisions for the owner

[1](../PLAN.md#the-owners-decisions) schema 1.1 · 7 invert on curves · 8 shadow inside the box.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
| 2026-12-30 | Owner: wait until phase 1 is finished. Building still needs their go-ahead |
| 2026-12-31 | Owner: "Start 2.1". Built on `project/2.1-colour` |
| 2026-12-31 | Owner merged it into `phase-2` |
