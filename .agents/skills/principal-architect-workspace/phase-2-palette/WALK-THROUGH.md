# Phase 2: the manual walk-through

Required by [docs/testing.md](../../../../docs/testing.md#the-manual-walk-through) for work that
changes the designer. Done on 2027-01-02 by an agent, on the polygon branch (1.2.2), which
drove the mouse and the panel through a script. **No person has done it.**

**Task:** from an empty folder, build a heating panel: the room temperature on a gauge, a target
the encoder sets, a mode to choose, a notice on several lines, an arrow and a slider. No XML typed.

**It could be done**, with nothing reported in Problems at the end. In **Preview input**, a press,
two turns and a press moved the target from 5.0 to 6.0, and the selector chose its second option.

## Found

1. **New elements land too small.** A dropped gauge and slider are 16x8 pixels and a number
   stepper is 16x10: a gauge that size can't be recognised. The author has to guess what it is and
   drag it larger. A selector and a list are fine, because they have a width of their own in
   `designer/src/editing/insert-element.ts`. Every other element without a default size gets
   `INSERT_SIZE`. **Not fixed: the owner decides.** Suggested: each element's manifest says what
   size it starts at, so the designer needs no list of names.
2. Binding to a newly declared subject blanks the canvas until you save. That is how the designer
   works for every element, and the message over the canvas says so.

## Not covered

Checkbox, radio button and list, which have tests of their own; rotated and double-size text; a
display other than 256x64; a person's judgement of how it feels.
