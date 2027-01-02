# 3.5: spinner

**Status: built, 2027-01-02. The board test is not yet run.**
**Roadmap:** project 3.5 of [phase 3](../PLAN.md). Needs no other project.
**Branch:** `project/3.5-spinner`, one pull request into `phase-3`, merge commit.
**Ships:** in CLI and runtime 1.3.0, schema 1.2.

## What someone will be able to do

Show that something is happening when there is no percentage to show, and take it away again
by changing one value:

```xml
<u8g2gl_spinner x="56" y="20" width="16" height="16" type="dots">
  <bind_flag_if_eq subject="busy" ref_value="false" flag="hidden"/>
</u8g2gl_spinner>
```

```cpp
busy.set(true);   // it appears and turns
busy.set(false);  // it goes, and costs nothing until the next time
```

`busy` is a bool subject, and the condition is the kind that exists today. 3.5 adds none.

![The three looks, turning at one turn a second](spin.gif)

![Each look at six sizes, and the eight steps of a turn](looks.png)

Drawn with the real U8g2 by a throwaway program. The moving picture is enlarged four times.

## Where we start from

- An arc can be drawn and bound today, but the sketch must then work out an angle many times a
  second, and remember to stop.
- **Every element gets its turn in each loop, hidden or not.** A spinner that only looked at the
  time would redraw the display for ever behind a hidden container.
- The framework calls an element's drawing function only when it can be seen: not when it is
  hidden, inside something hidden, or wholly outside its container.

## Rulings

1. **It stops itself when it is not drawn.** Each step asks for a redraw. If the redraw does not
   draw the spinner, it cannot be seen, and it goes idle until it is drawn again. This covers
   hidden containers without looking for them. Tried: 2 seconds in view took 17 frames, and 10
   seconds out of view took 1, whether the spinner or its container was hidden or it lay outside
   its container. It started again each time.
2. **Eight steps to a turn, taken from the clock.** A slow loop makes it skip steps, not slow
   down. All spinners turn together.
3. **It turns only while the sketch's loop runs.** During a long job it stands still, unless the
   sketch calls `ui_handler()` between parts of the job. The reference page says this first, with
   the tested example that the C++ guide already has.
4. **It fills the shorter side of its box,** centred, and draws nothing below 8 pixels, where
   dots run into each other. It is best from 9 pixels. It starts at 16x16 when added in the designer.
5. **It is not focusable and has no value to bind.** Conditions show and hide it, as they do any
   element.
6. **On the canvas it turns,** and the designer's freeze button stops it, as for a scrolling label.
   `u8g2gl render --at` chooses the step in a picture.

## What it costs

Measured in compiled firmware on three boards, with the finished code. Nothing for firmware that
does not use it.

| | RAM | ESP32 flash | ESP32-C3 flash | RP2040 flash |
|---|---:|---:|---:|---:|
| First, dots | 32 | 1008 | 1242 | 748 |
| First, arc | 32 | 980 | 1126 | 668 |
| Each further one | 32 | 80 | 100 | 60 |
| The other kind as well | 32 | 416 | 456 | 280 |

The trial took about the same for dots and 1384 to 1902 bytes for the arc. The arc is now drawn by
code of its own: U8g2's draws some pixels twice, which `xor` undoes, and needs an odd size.

**Time:** each step sends the whole display. At one turn a second that is 8 a second. With the
specification's estimate of 25 ms to send 128x64 over I2C, the sketch waits for about a fifth of
its time while the spinner is in view. SPI is much faster.

## Work orders

One worker at a time. Each ends with its own tests passing.

### WO1: the spinner in the runtime

`src/widgets/spinner/`, C++11, no heap. Rounder dots from 32 pixels up than the trial's.

**Done when** tests cover each look at each size and step; that it goes idle when it, its container
or its box cannot be seen, and starts again; that the sleep time returned by `ui_handler()` is right
in each case; the clock wrapping round; and `xor` drawing each pixel once.

### WO2: schema, generator, canvas and designer

The manifest, regenerated files, a palette entry under Indicators, a full property panel.

**Done when** everything can be set in the designer, the canvas matches the runtime pixel for pixel,
and a project without a spinner generates what it did before, apart from version numbers.

### WO3: documents, example, sizes and board test

The reference page; a spinner added to an existing sample and to a tested example with a job done in
parts; measured costs; a board test. Then the full suites once, and the pull request.

## Boundary

**In:** the above. **Out:** text beside it (use a label); a spinner that turns during a blocked
loop without `ui_handler()`; other numbers of dots; a percentage (the gauge and progress bar).

## Risks

- **People will expect it to turn during a blocking call,** such as connecting to Wi-Fi. Ruling 3
  is all that is offered, and the page must say so where nobody can miss it.
- **Names are permanent** once released: decisions 23 and 25.

## Decisions for the owner

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 23 | Which looks. **Permanent once released** | **`type="dots"` or `"arc"`,** which must be written, as the chart's is. A design links only the one it uses | Dots only: one thing fewer to choose, and the cheapest. Or all three: the spokes are faint at every size and cost the most |
| 24 | Speed at first | **One turn a second,** 8 redraws. The design can set from 0.4 to 10 seconds | Slower at first, such as 1.5 seconds: 5 redraws a second, and it looks less lively |
| 25 | Names. **Permanent once released** | **`u8g2gl_spinner`:** `type`, and `turn_duration_ms` (1000), after `animate_duration_ms` on the progress bar and icon menu | `animate_duration_ms` itself: one name to learn, but there it means how long a change takes, not a turn |

The board test is with 3.3's and 3.4's, in one sitting, as the owner decided in decision 16.

## What was checked, and what was not

**Tried,** in throwaway programs outside the repository: the three looks at six sizes, when it stops
and starts, and the costs, linked into firmware for three boards. **Read in the source:** how the
frame, hiding and the canvas's animation work. **Not done:** nothing was run on a board, and the
25 ms is an estimate that nobody has measured on an I2C display.

## Status log

| Date | Event |
|---|---|
| 2027-01-02 | Drafted for the owner's review |
| 2027-01-02 | **Approved by the owner in the phase 3 session** ("Approve 3.5"), with decisions 23 to 25 as recommended |
| 2027-01-02 | Built. Three things the plan did not say: nothing is drawn below 8 pixels, not 5; the arc is drawn by code of its own, which takes half the flash; and the example is `10_IconMenu`, whose Wi-Fi page now shows a spinner while it connects |
