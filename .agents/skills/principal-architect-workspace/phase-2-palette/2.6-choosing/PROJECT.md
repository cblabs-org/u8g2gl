# 2.6: choosing from a list

**Status: built, waiting to be merged into `phase-2`.** Decisions accepted 2026-12-30; owner said to start 2026-12-31.
**Roadmap:** project 2.6 of [phase 2](../PLAN.md). Needs 2.4.
**Branch:** `project/2.6-choosing`, one pull request into `phase-2`, merge commit.
**Ships:** in CLI and runtime 1.2.0.

## What someone will be able to do

| Element | What it is | Best for |
|---|---|---|
| `u8g2gl_radio` | One of several captions with a dot, all in view | 2 to 4 options |
| `u8g2gl_selector` | One line, `< Auto >`, showing one option at a time | A few options, little room |
| `u8g2gl_list` | Rows that scroll, one highlighted | Menus, or options found while running |

## Where we start from

- Enum subjects already give a value a set of names and a number for each.
- A user's own widget can take rows at run time through `<data>`, stored in a buffer
  the generator sizes. No built-in element uses it yet, apart from the log's own buffer.
- 2.4 gives the selector and list their adjusting. A radio button needs only a press.

## Rulings

1. **A radio group is a shared value, not a new thing.** Each radio has its own
   `value`. It is on when the bound subject equals that, and a press writes it. There
   is no group to declare.
2. **The value is the option's position**, from 0, for the selector and list, or an
   enum subject's name. A radio's can be any whole number or an enum name.
3. **Options are written `options="Off|Low|High"`**, one text in flash. `\|` writes a
   bar. The designer shows a list to edit, never the bars.
4. **Bound to an enum subject with no `options`**, the selector and list show the
   enum's names.
5. **The list can be filled by the sketch instead**: `rows` and `max_len` reserve the
   room, and the sketch adds, changes and clears rows. Only then does it use RAM,
   `rows` × (`max_len` + 1) bytes, shown in the budget. A list has one source or the
   other, never both.
6. **Moving only highlights. The finishing press chooses** and fires `value_changed`
   (decision 5). A long press puts the highlight back.
7. **Pressing the row that is already chosen** still fires `press`, so a menu can open
   the same page twice. It fires no `value_changed`.
8. **The list scrolls just enough** to keep the highlight in view, by whole rows. A
   thin bar shows the position when there are more rows than fit. Row height comes from
   the font. Long rows are clipped.
9. **The ends stop.** `cycle="true"` on the selector and list goes round instead.
10. **If the sketch removes the highlighted or chosen row**, the highlight moves to the
    last row, and the chosen value is not changed by itself.

## Work orders

### WO1: radio
- **Done when** three radios on one value always show exactly one, or none if the
  value matches none, whoever changed it.

### WO2: options and the selector
- The `options` attribute, enum names, and the selector.
- **Done when** every option can be reached and chosen, and a long press restores.

### WO3: list with written options
- **Done when** 1, exactly enough and 50 options behave, and a list alone on a screen
  scrolls at once and runs its `press` events.

### WO4: list filled by the sketch
- Uses the existing `<data>` machinery unless it cannot serve a built-in; if so, the
  reason comes back before anything new is added.
- **Done when** rows can be added, changed and cleared while running, on the canvas
  with sample data as well, and the budget shows the RAM.

### WO5: designer and docs
- Palette, an options editor, reference pages, and a menu example that opens screens.
- **Done when** the example is built without typing an option separator.

## Boundary

In: three widgets, the options attribute, their CLI entries. Out: drop-downs over other
elements (nothing can draw one screen over another), icons in rows, ticking several
rows, a different action for each written row beyond what `press` and the value allow.

## What it cost, measured 2026-12-31

Added to a screen with a bound label and a button in a focus ring:

| | ESP32 flash | ESP32-C3 flash | RP2040 flash | RAM |
|---|---:|---:|---:|---:|
| One radio button | 1532 | 1578 | 1284 | 64 |
| One selector | 2244 | 2298 | 1936 | 68 to 80 |
| One list, options written | 2492 | 2510 | 2032 | 68 to 80 |
| One list, 4 rows of 7 characters filled by the sketch | 3436 | 3456 | 2728 | 116 to 128 |

RAM is the object (36, 40, 40 or 56 bytes), its binding (28) and, for the last, the rows
(32). The stepper's arrows moved to a file of their own so that the selector shares them,
and its pixels did not change.

## Found while building

- **Nothing new was needed to fill a list from a sketch.** The `<data>` machinery that
  widgets use serves a built-in too, so WO4 stayed in the same pull request.
- **A list alone on its screen is not inverted.** It is always being adjusted, and the
  usual inverted look would light the whole panel. Only its row is solid. The looks are in
  [looks.png](looks.png).
- **Opening screens takes the sketch four lines**, a table of screens and one call. It
  reads well enough that "go to screen" for each option can wait for phase 5, if at all.
- **A widget made from the list takes written options only.** Rows are declared by the
  list itself and are not inherited; `validate` says so.
- **Nothing warns that an option is too wide** for a selector, as it does for a stepper's
  number. It is clipped, or touches the arrows. Added afterwards, for 1.2.1:
  `U8G2GL_OPTION_TOO_WIDE`.

## Risks

- **This is the largest project of the phase.** If it grows, WO4 becomes a second pull
  request; the rest is useful without it.
- **A menu usually wants a screen for each row.** Here the sketch reads the value and
  loads the screen. If that is clumsy in WO5's example, a "go to screen" for each option
  is put to the owner, for phase 5.

## Decisions for the owner

[4](../PLAN.md#the-owners-decisions) and 5, from 2.4 · 15 where options come from.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
| 2026-12-31 | Owner said to start. Built, with the example and board test in `board-test/` |
