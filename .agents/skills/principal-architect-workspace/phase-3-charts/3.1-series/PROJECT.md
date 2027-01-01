# 3.1: series

**Status: approved to build, 2026-12-31.**
**Roadmap:** project 3.1 of [phase 3](../PLAN.md).
**Branch:** `project/3.1-series`, one pull request into `phase-3`, merge commit.
**Ships:** the first part of phase 3's version (decision 3).

## What someone will be able to do

Declare a list of numbers once:

```xml
<subjects>
    <series name="outside" type="int16" length="96" />
</subjects>
```

Fill it from the sketch:

```cpp
ui_add_outside(215);             // one more reading; the oldest drops off when full
ui_set_outside(readings, 96);    // or replace them all
ui_clear_outside();              // or start again
```

And show it in any number of charts, on any screens, with sample readings in the designer.

**What will draw it:** the built-in chart is 3.2. In 3.1 a widget written in C++ can be
bound to a series, and the guide gains a small line graph as its example. That example
proves the series works end to end, as 2.4's volume bar did for adjusting.

## Where we start from

- A value is one number, text, on/off or time. Each keeps a list of who to tell when it
  changes, sized exactly by the generator. [D-8] says lists are not values.
- Every firmware contains the code that ties an element to a value and unties it. It has
  a case for each type, so a new type there would cost every design.
- Sample sets hold one value for each subject. Rows are for widgets with `<data>`.
- Schema 1.1's "added in a later schema" check covers elements and their attributes. It
  does not yet cover a tag in `globals.xml`.

## Rulings

1. **`<series>` sits in `<subjects>`** and shares their names, so a series and a number
   cannot be called the same. `name`, `type` and `length` are all required.
2. **Types** `int8`, `uint8`, `int16`, `int32`. A reading that does not fit is held at the
   nearest end, never wrapped round.
3. **Length** is 2 to 16383, so that length and type fit in two bytes that are otherwise
   wasted. That saves 4 bytes of RAM for each series. One reading is an ordinary number, and the trial showed that
   a length of 1 would miss changes.
4. **It starts empty**, and knows how many readings it has. The oldest is number 0.
5. **Adding always tells the charts.** Replacing tells them only if something changed.
6. **Replacing copies.** The sketch's array can go at once. Too many readings: the last
   ones are kept. Too few: the series holds just those. The array has the series's own
   type, so a wrong one does not compile.
7. **A missing reading** (decision 5) is `U8G2GL_NO_READING`. It is stored as the type's
   lowest value, so real readings stop one above it. On a `uint8` series it is ignored,
   and the reference page says so.
8. **It costs nothing elsewhere.** A series carries a whole-number value inside it and is
   bound through that, so the runtime's binding code does not change. The spare number
   holds the position and count, so nothing is wasted.
9. **Only a binding that asks for a series takes one.** `bind_text`, `bind_value`,
   position and conditions refuse it, and the message says what to do: keep a number for
   the latest reading, and set both.
10. **`<bind type="series">`** lets a C++ widget take one. It is a 1.2 word too.
11. **The new functions cannot break a project.** No screen name becomes reserved. If a
    screen called `add` has an element named as a series is, the existing name-clash
    message says so, and that can happen only in a project that has a series.
12. **Room for the sketch's own memory later.** The class already reaches its readings
    through a pointer, so a later attribute can leave the array out and hand one over.
    That version must say who keeps the memory alive. Not built, and not promised.
13. **Sample readings are plain numbers** in a set's `values`:
    `"outside": [201, 204, null, 215]`, where `null` is a missing one. With no set, the
    canvas is empty, as the device is.
14. **The Data view fills them**: typed, pasted, or made as a wave, a ramp, a random walk
    or spikes between two numbers. The conventional sets get a wave (typical), nothing
    (empty), and a full series swinging between the type's ends (worst case).

## What it is expected to cost

| | RAM | Flash |
|---|---:|---:|
| A design with no series | 0 | 0 |
| The first series | 24 and the readings | 392 to 512 to add and read; 228 to 272 more to replace and clear |
| Each further series | 24 and the readings | 40 to 48, or 72 to 84 if its type is different |
| Each element bound to it | 20, and 8 after the first | about 50 (estimate) |

A day of temperatures every 15 minutes, on one chart: 24 + 192 + 20 = **236 bytes of RAM**,
before the chart itself. `generate` reports the readings of each series as a line of their
own, with the sum. The 24 is the runtime's, so the report counts it only where it counts
other objects.

**Measured in firmware, 2026-12-31**, with the released toolchains of `test/footprint`:
bytes over the same program with one label and no series, 96 readings.

| Flash | ESP32 | ESP32-C3 | RP2040 |
|---|---:|---:|---:|
| Declared, used by nothing | 52 | 56 | 48 |
| Added to | 300 | 354 | 272 |
| Added to and read, as a chart does | 472 | 512 | 392 |
| The same, also replaced and cleared | 700 | 774 | 664 |
| A second, same type, added to | 48 | 40 | 48 |
| A second, different type, added to | 84 | 78 | 72 |

RAM is 24 bytes and the readings, measured as 216 on ESP32 and RP2040. **A series nothing
uses keeps its RAM**, because its storage is set up as the firmware starts. The trial
before this work gave 612, 654 and 564 for everything: too low by 88 to 120.

## Work orders

Each names what it may change. WO2 and WO3 can run side by side; the rest in order.

### WO1: open the phase
- Version files and schema number (decision 3), both `ChangeLog` entries.
- The "added in a later schema" check, and the designer's raising of the number, for tags
  in `globals.xml` and for a manifest's `<bind type>`.
- **Changes:** version files, `schema-version.ts`, `newer-attributes.ts`,
  `project-vocabulary.ts`, `schema-raise.ts`.
- **Done when** a 1.0 and a 1.1 project generate as before apart from version numbers, and
  one that uses `<series>` names the line to change.

### WO2: the series in the runtime
- `src/binding/u8g2gl_series.h` and `.cpp`: a base with the logic, and a template with the
  storage, as the other values have. Add, replace, clear, read, count, length.
- **Changes:** those two files, `u8g2gl.h`, `test/`. **Not** `u8g2gl_obj.cpp`.
- **Done when** every type passes against a plain list through many wraps, at both ends of
  its range, at lengths 2 and 16383, with missing readings; and the link test shows that no
  existing program gains a symbol or a byte.

### WO3: declare, check, generate, report
- Reading and checking the tag, with a plain message for each mistake. `ui_add_`,
  `ui_set_` and `ui_clear_`. Counting who is told. The budget line. Finding and renaming.
- **Changes:** `cli/src/core/` in `schema/`, `parser/`, `validator/`, `resolver/`,
  `realise/`, `generator/`, `references/`; a new `series-project` fixture.
- **Done when** the fixture's code compiles with no warnings on the computer and for ESP32
  in both C++ standards CI uses; no existing expected file moves apart from version
  numbers; and each refused binding of ruling 9 has a message that says what to do.

### WO4: sample readings, canvas and Run
- Starts after 2.5 is merged into `phase-2`, and `phase-2` into `phase-3`.
- The set file, its checks, the canvas and the test run's firmware half.
- **Changes:** `cli/src/core/samples/`, `cli/src/core/canvas/`, the scene and registry
  emitters, `sample-set-unit.ts`, `wasm/bridge.cpp`, `src/editor/`.
- **Done when** Run finds the canvas and the firmware the same with an empty, a part-full,
  a full and a gappy series, and a wrong reading in a set names its place in the file.

### WO5: the designer
- A series in the subjects table: add, change type and length, rename, delete, with its
  RAM beside it. The binding field offers series only where one fits. The Data view's
  readings and the four shapes.
- **Changes:** `designer/src/forms/`, `designer/src/samples/`, `designer/src/panel/`.
- **Done when** a browser test declares a series, fills it with a wave and sees it drawn by
  the guide's widget, with no XML typed.

### WO6: documents, example and sizes
- [D-8] amended with its reason, spec §8.1 and §9, ui_spec §11, `project-files.md`,
  `messages.md`, the optional-features page, and the C++ guide's line graph.
- Firmware sizes on ESP32, ESP32-C3 and RP2040, with and without a series.
- A row for the phase's board tests, with a sketch that compiles.
- **Done when** the figures above are replaced by measured ones, and the full suites pass
  once on the final commit.

## Boundary

**In:** the above. **Out:** any built-in element that draws a series (3.2); memory supplied
by the sketch; decimals; two numbers for each reading; a time for each reading; saving
readings through a restart; adding from an interrupt or another task (values may only be set
from the UI's thread, and this is the same).

## Risks

- **The series borrows a whole-number value's workings.** It is compact, but unusual, so
  the reason is written in the source and the link test guards it. If a reviewer finds it
  too clever, the plain way costs 4 more bytes for each series and still nothing elsewhere.
- **A full-scale sound sample looks like a missing one** on `int8` and `int16`, if the
  lowest value is kept for that. Real readings stop one above it when added one at a time;
  an array copied in whole is not changed. The reference page says to use `uint8` for sound.
- **Large series.** 1000 readings of `int32` are 4 KB. The designer shows the figure as the
  length is typed, and the existing RAM budget warning covers it.
- **A burst of readings.** Each one tells the charts, which only mark the display to be
  redrawn. Hundreds between two frames cost one redraw. WO2 measures one add.

## Decisions for the owner

[1](../PLAN.md#decisions-for-the-owner) lists can be bound · 2 starting now · 3 version
numbers · 4 how it is written · 5 missing readings.

## Status log

| Date | Event |
|---|---|
| 2026-12-31 | Drafted |
| 2026-12-31 | Flash and RAM measured at the owner's request; longest length set to 16383 |
| 2026-12-31 | **Approved by the owner in the phase 3 session** ("Approve 3.1"), with decisions 1 to 5 as recommended |
| 2026-12-31 | WO1 to WO6 built on `project/3.1-series`. Firmware sizes measured on three boards. The board test compiles; it has not been flashed. In the designer, the forms had never raised the schema number, for phase 2's words either; they do now |
| 2026-12-31 | 3.1 finished: [pull request 281](https://github.com/cblabs-org/u8g2gl/pull/281) into `phase-3`, for the owner to merge |
| 2027-01-01 | Merged into `phase-3` by the owner |
| 2027-01-01 | Board test run: one reading takes 1.5 µs, the slowest frame 13.6 ms |
