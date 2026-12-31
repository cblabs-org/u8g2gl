# 2.4: checkbox, and adjusting a value

**Status: DRAFT, not approved to build.** Decisions accepted 2026-12-30.
**Roadmap:** project 2.4 of [phase 2](../PLAN.md).
**Branch:** `project/2.4-checkbox-adjusting`, one pull request into `phase-2`, merge commit.
**Ships:** in CLI and runtime 1.2.0.

## What someone will be able to do

- Put a checkbox with a caption on a screen. A press ticks or clears it.
- Change the focused control's value with the buttons or encoder they already have:

| Event | Moving between controls (now) | Adjusting (new) |
|---|---|---|
| Next, encoder right | Next control | Value up |
| Previous, encoder left | Previous control | Value down |
| Press | Starts adjusting, if the control can | Finishes |
| Long press | `long_press` | Stops, choosing nothing new |

The checkbox itself never adjusts: a press is enough. 2.5 and 2.6 bring the controls
that do.

## Where we start from

- `u8g2gl_dispatch()` always moves focus on next and previous, and a press goes to the
  element, which says whether its value changed. The switch works this way, writes its
  bound value back, and fires `value_changed`.
- The active screen's 8 bytes include two unused ones.
- The CLI keeps a list of controls whose value a press can change. It has one entry,
  and a warning says "only a switch" does.
- Input preview runs the device's real dispatch, so it gains adjusting by itself.

## Rulings

1. **Adjusting is a state of the screen, not of each control**, held in a spare byte
   of the screen. No control grows. The element's last free flag bit stays free.
2. **One new hook on the base class**, told *start*, *step*, *finish* or *stop*. By
   default it says "I do not adjust", so every existing control and user widget
   behaves as it does today.
3. **The press that starts adjusting fires no `press` event.** The one that finishes
   does. So a "save" on `press` runs once, with the final value.
4. **`value_changed` fires whenever the value is written**: at each step or on the
   finishing press, whichever that control does (decision 5).
5. **Adjusting ends** if the control is hidden or disabled, or the screen is left.
   What was written stays written.
6. **At the end of a range the value stops** and the event is still used up. Focus
   never moves by surprise.
7. **A screen whose focus ring has one member adjusts from the start** (decision 4),
   if that member can. A finishing press then chooses, and adjusting carries on.
   There is nothing to stop, so a long press puts a highlight back and still fires
   `long_press`, which such screens use for "back".
8. **Steps are one for each event.** Speeding up when an encoder spins is the
   sketch's to do, by sending more events.
9. **`u8g2gl_checkbox`**: `text`, `font`, `value`, `bind_value` (two-way) and
   `bind_text`. The mark is a square as tall as the font's capitals, holding a tick,
   with the caption to its right. Too long a caption is clipped.

## Work orders

### WO1: adjusting in the runtime
- The state, the hook, dispatch, and how a control asks "am I being adjusted?".
- **Done when** a test control passes every row of the table and every ruling, and a
  design without a focus ring grows only by the hook's 4 bytes for each class linked.

### WO2: checkbox
- The class, its two-way binding, and its pixels at small and large fonts.
- **Done when** it draws clearly in a 5-pixel-high font, focused and not, and a press
  writes the bound value.

### WO3: the CLI
- The value-changing list, the two warnings and their wording. A control that adjusts
  is a kind of its own in that list, held to the runtime by the same test.
- **Done when** no message says only a switch can change its value.

### WO4: designer and docs
- Palette, panel and reference page for the checkbox. Input preview shows when a
  control is being adjusted. A page on adjusting for people writing sketches, and one
  on the hook for people writing widgets.
- **Done when** a settings screen can be built and worked in the designer alone.

## Boundary

In: `src/input/`, `src/core/`, one new widget, `input-model.ts`, input preview. Out:
sliders and lists (2.5, 2.6), touch, key repeat, new events for direction pads.

## Risks

- **A user widget that already acts on next and previous** by other means is unchanged,
  because it does not implement the hook. A test keeps a 1.0-style widget to that.
- **This rule is hard to change later.** Sketches and habits will rely on it. Trying it
  on the real board with an encoder and with buttons is part of WO1, not left to the end.

## Decisions for the owner

[3](../PLAN.md#the-owners-decisions) press to start and finish · 4 single control ·
5 when the value is written · 6 long press · 12 how adjusting looks.

## Status log

| Date | Event |
|---|---|
| 2026-12-30 | Drafted |
| 2026-12-30 | Owner accepted the phase's decisions |
