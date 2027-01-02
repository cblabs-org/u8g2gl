# 3.2: chart

**Status: approved to build, 2027-01-01.**
**Roadmap:** project 3.2 of [phase 3](../PLAN.md). Needs 3.1 and 2.5, both in `phase-3`.
**Branch:** `project/3.2-chart`, one pull request into `phase-3`, merge commit.
**Ships:** in CLI and runtime 1.3.0, schema 1.2.

## What someone will be able to do

Place a chart and bind it to a series:

```xml
<u8g2gl_chart x="0" y="0" width="128" height="64" type="line" scale="auto"
              show_range="true" font="small" decimals="1" bind_series="outside" />
```

![Nine charts on a 128x64 display](looks.png)

Drawn by a trial, with the real U8g2 and the 3.1 series:

| | Left | Middle | Right |
|---|---|---|---|
| **Top** | A day of temperatures, fixed scale of 0.0 to 40.0, with a failed sensor | The same, `scale="auto"` | Automatic, with numbers and three grid lines |
| **Middle** | Bars | Bars with peak marks | Bars either side of zero |
| **Bottom** | Trace, with the gap where the next reading goes | Scale that follows the readings exactly: 17.2 to 24.0 | Scale rounded outwards: 16.0 to 24.0 |

## Where we start from

- **2.5's range** is a constant in flash, shared by elements with equal ranges.
- **A series knows where its newest reading sits** in its memory. The trace needs exactly
  that, so the series needs one small function to say it, and no more RAM.
- **The rule that picks a label's scrolling class cannot pick a kind of chart.** The
  canvas always builds the last class listed and expects it to do everything the others
  do. Three kinds side by side do not fit that.

## Rulings

1. **One class, and the kind is a pointer to its drawing function.** The generator already
   turns an attribute's value into a C++ name, so `type="bar"` can name the function that
   draws bars. Only the kinds a design names are linked, the canvas can switch between
   all three, and the generator needs no new rule. It costs 4 bytes of RAM for each chart.
   The automatic scale and the numbers are linked the same way.
2. **Line and trace are one function.** Each reading has a fixed column, by its place in
   the series's memory. The trace draws it there. The line turns the whole picture so that
   the newest is at the right.
3. **More readings than columns:** each column is drawn from its lowest to its highest
   reading, so a spike is never lost. **Fewer:** the line joins them.
4. **The past does not shimmer.** Sharing readings out by their position in the list, the
   obvious way, changes about 28 of 128 columns at every new reading (1000 noisy readings).
   Ruling 2's way changes 0.3.
5. **A part-full series:** the line and the bars grow from the right, the trace from the left.
6. **A missing reading** breaks the line and leaves out the bar.
7. **Fixed scale:** `min_value` and `max_value`, 0 to 100 unless set. A reading outside is
   drawn at the nearest edge.
8. **Automatic scale** (decision 6): the ends are multiples of 1, 2 or 5 times a power of
   ten. `smallest_range`, 10 unless set, stops a steady reading from filling the chart with
   noise. Bars always include zero, since a bar that starts elsewhere misleads.
9. **Bars** are one for each place in the series, `bar_gap` apart, 1 unless set. They grow
   from zero, or from the nearest edge if zero is off the scale. More bars than fit is a
   warning that says to shorten the series or use a line.
10. **Peak marks** (`peaks="true"`, bars only) stay at the highest recent level and fall at
    `peak_fall_px_per_sec`, 20 unless set. They need one byte for each bar, and redraw the
    display until they have landed. Nothing is redrawn after that.
11. **Numbers** (`show_range`, decision 7): the top and bottom of the scale in a column at
    the left, in `font`, with `decimals` as the number stepper has it.
12. **Grid** (`grid_lines`, decision 7): that many dotted lines, evenly spaced between top
    and bottom. 0 unless set.
13. **An attribute that does nothing warns**, such as `peaks` on a line, as elsewhere.
14. **The chart takes no input and does not animate** apart from peak marks.
15. **With no series bound** it draws nothing on the device. The palette's chart arrives
    with its outline showing on the canvas and "Declare a subject…" offered for its binding.

## What it costs

Measured in linked firmware on ESP32, ESP32-C3 and RP2040, over a program that already has
the series. The approved estimates are beside them.

| | RAM | Flash | Approved estimate |
|---|---:|---:|---|
| First chart, line or trace, fixed scale | 64 to 72 | 1852 to 2914 | 68 to 80 RAM, 1100 to 1500 flash |
| First chart, bars | 64 to 72 | 1236 to 2122 | none |
| Having both line and trace | 0 | 40 to 84 | under 50 |
| Bars as well as a line | 0 | 288 to 474 | 250 to 350 |
| Automatic scale | 0 | 300 to 436 | 440 to 610 |
| Numbers, without their font | 0 | 517 to 857 | 200 to 330 |
| Peak marks | 8, and 1 for each bar | 708 to 1092 | 200 to 300 |
| Each further chart | 64 to 80 | 60 to 146 | 68 to 80 RAM, 80 to 130 flash |

**RAM came out as planned or lower; flash came out higher** for the line, the numbers and the
peak marks, which had been judged from the slider. The first line chart was 3180 on ESP32
until it stopped using the general line drawing, which saved 800.

## Work orders

In order, except that WO3 can start once WO2's header is settled.

### WO1: bring phase 2 up to date
- Bring 2.6 into `phase-3` with a direct git merge from `next`, which has held phase 2
  since [pull request 283](https://github.com/cblabs-org/u8g2gl/pull/283). A trial merge shows
  conflicts in one source file, `sample-shape.ts`, and in six generated ones, which are
  made again.
- **Done when** the C++, CLI and designer unit tests pass on the merged `phase-3`.

### WO2: the chart in the runtime
- `src/widgets/chart/`: the class, line and trace, bars, automatic scale, numbers and peak
  marks, each in its own file so that it links alone. One function on the series for the
  place of its newest reading.
- **Changes:** those files, `u8g2gl_series.h` and `.cpp`, `u8g2gl.h`, `test/`.
- **Done when** these hold against the real U8g2: every kind stays inside its box at sizes
  from 1x1 to 256x64; a single spike in 16383 readings shows; the scale is right at the
  ends of all four types; a full turn of the series moves no past column except by sliding.
  The link test shows each part only where it is used, and no existing program changes.

### WO3: schema, generator and report
- The manifest, its checks and messages. Peak memory sized by the bound series. Budget lines.
- **Changes:** `u8g2gl_chart.xml`, `cli/src/core/` in `schema/`, `validator/`, `realise/`,
  `generator/`; a fixture with every kind.
- **Done when** the fixture compiles with no warnings in both C++ standards CI uses, and
  the existing expected files change only in the editor's list of elements.

### WO4: canvas, Run and the designer
- Palette entry and icon, the full property panel, and only the fields that apply to the
  chosen kind. Binding offers series only.
- **Done when** Run finds canvas and firmware the same for every kind, empty, part-full,
  full and with gaps; and a browser test places a chart, declares its series, fills it with
  a wave and switches through the three kinds, with no XML typed.

### WO5: documents, example, sizes and board test
- Reference page, both specs, `messages.md`, the optional-features page. The C++ guide's
  graph stays, and points to the chart. An example with a day of temperatures and an
  equalizer.
- Firmware sizes on three boards. A board test with its sketch (decision 11).
- **Done when** the estimates above are measured ones and the full suites pass once on the
  final commit.

## Boundary

**In:** the above. **Out:** two series in one chart (place two charts on the same spot with
the same fixed scale); scatter charts; filled areas; numbers along the bottom, or a time for
each reading; vertical grid lines; a cursor; zooming.

## Risks

- **Speed of a live trace.** Each new reading sends the whole display: about 25 ms for
  128x64 over I2C, estimated. A trace cannot move faster than the display can be sent.
  Nobody has measured how it looks. That is why decision 11 asks for an early board test.
- **Very long series.** Every frame reads all the readings, and the automatic scale reads
  them twice. 96 or 1000 should not matter; 16383 on an RP2040 might. WO2 counts the work,
  the board test times it, and the page gives a figure.
- **The scale still moves sometimes.** A reading that hovers at a round number can move it
  and move it back: in the trial, 20 to 27 times in 59 days. Remembering the last scale
  would stop that, for more RAM and a picture that depends on history.
- **Attribute names are permanent** once released: decision 10.

## Decisions for the owner

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 6 | How automatic scaling avoids jumping about | **Round outwards to steps of 1, 2 or 5.** Over 59 days of trial temperatures, one reading every 15 minutes, the scale moved 72 to 104 times | Follow the readings exactly: it moved 406 to 832 times |
| 7 | Numbers and grid | **Both off at first.** When on: the top and bottom numbers at the left, which take 18 of 128 columns with a 4x6 font, and dotted lines. (The phase plan said they cost rows. They cost columns.) | Numbers on top of the chart: no columns lost, but the line runs through them |
| 10 | How the kind is written. **Permanent once released** | **`type="line"`, `"bar"` or `"trace"`.** One choice, and each of the three makes sense | LVGL's two: `type="line"` or `"bar"`, and `update_mode="shift"` or `"circular"`. Familiar to its users, but it allows bars in circular mode, which would have to be drawn or refused |
| 11 | When to try it on the board | **During 3.2, as soon as WO2 works,** with 3.1's board test at the same time. How the trace feels may change the design. I ask before flashing | With the other tests at the end of the phase. Less interruption, but a change then is dearer |

## What was checked, and what was not

**Tried,** in a throwaway program outside the repository: all nine pictures, the counts in
ruling 4 and decision 6, and the compiled sizes. The temperatures and the noise were made up.
**Read in the source:** how kinds, ranges, buffers and bindings are generated and built for
the canvas. **Not done:** nothing was linked into firmware, timed, or run on a board, and
falling peak marks were drawn once, not moved.

## Status log

| Date | Event |
|---|---|
| 2027-01-01 | Drafted for the owner's review |
| 2027-01-01 | **Approved by the owner in the phase 3 session** ("Approve 3.2"), with decisions 6, 7, 10 and 11 as recommended |
| 2027-01-01 | **WO1 to WO5 built.** `type` must be written, so that a design with bars alone does not link the line. `smallest_range` is also the step a nearly steady scale moves by. Peak memory is sized by the bound series. A project's own widgets cannot use the new manifest marks (`used_when`, `needs`, `column_each`) yet |
| 2027-01-01 | [Pull request 285](https://github.com/cblabs-org/u8g2gl/pull/285) opened into `phase-3`. Board test compiled, waiting for the owner's yes to flash |
| 2027-01-01 | Merged into `phase-3` by the owner |
| 2027-01-01 | `next` merged in on `project/3.2-cpp11`, and the chart made C++11 |
| 2027-01-01 | Board test run on an Arduino Nano ESP32, at the owner's request with Arduino's own package: 49 to 76 frames a second, 33.4 ms for 16383 readings. The owner is pleased with the look, and asked for a sample app of the charts |
