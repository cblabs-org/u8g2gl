# Optional features

Twelve parts of the U8G2GL runtime are in your firmware only if something uses
them. You switch nothing on or off: a design that uses a feature links it, and
one that does not pays nothing for it. This page says what links each one, from
a design and from C++, and what it costs.

`u8g2gl generate` lists all twelve in its report, under `OPTIONAL FEATURES`, with
the elements, styles or bindings that link each one
([CLI](cli.md#u8g2gl-generate)). It can see only the design. What your C++ uses,
including the class of a custom widget, is for you to know, and each section
below says what to look for.

## What each one costs

Bytes added to a program with one label on a 128x64 SSD1306:

| Feature | `--json` id | ESP32 flash | ESP32-C3 flash | RP2040 flash | RAM |
|---|---|---:|---:|---:|---:|
| [Scrolling labels](#scrolling-labels) | `scrolling_labels` | 2196 | 2072 | 1824 | 16 for each scrolling label |
| [Text on several lines](#text-on-several-lines) | `wrapped_text` | 1396 | 1310 | 1156 | 4 for each such label |
| [Turned and double-size text](#turned-and-double-size-text) | `turned_text` | 1924 | 1772 | 1528 | 4 for each such label, 0 for a glyph |
| [Rounded shapes](#rounded-shapes) | `rounded_shapes` | 1672 | 1888 | 1376 | 0 |
| [Button shadows](#button-shadows) | `button_shadows` | 680 | 774 | 680 | 4 for each button with a shadow |
| [Filled lists](#filled-lists) | `filled_lists` | 944 | 946 | 696 | 16 for each filled list, and its rows |
| [Peak marks](#peak-marks) | `peak_marks` | 944 | 1092 | 708 | 8 for each chart with them, and 1 for each bar |
| [Inverted curves](#inverted-curves) | `inverted_curves` | 700 | 752 | 520 | 0 |
| [Focus and input](#focus-and-input) | `input` | 2100 | 2202 | 1560 | 32 to 40 |
| [Timers](#timers) | `timers` | 540 | 484 | 352 | 40 to 48, with one timer |
| [Printf number formats](#printf-number-formats) | `printf_formats` | none | none | 1176 | 0 |
| [Series](#series) | `series` | 472 | 512 | 392 | 24 and its readings, for each series |

The first use of a feature costs this much. A second scrolling label, rounded
box or timer adds only its own object and calls. The same feature costs a little
more or less in another program, because features share some code.

**How it was measured** (2026-12-24, runtime 0.29.7, CLI 0.47.11, U8G2 2.36.18):
seven programs a board, each a design with one label bound to a subject, built
with the platforms, compilers and `-Os` flags of the
[footprint builds](../../test/footprint/RESULTS.md#versions). Each figure is
PlatformIO's flash or RAM for the program with the feature, less the same
program without it. The symbols in each firmware confirm that it holds that
feature and no other. For printf formats, both programs bind the label to an
int, and only one has a format. The focus figure includes a ring with one stop,
its one event and the call that passes events in; the timer figure includes the
timer and its callback.

Button shadows and inverted curves were measured the same way on 2026-12-31, with
runtime 1.2.0 and CLI 1.2.0: a button with `shadow="2"` less the same button
without it, and a circle with `draw_color="xor"` less the same circle without it.
Filled lists too: a list with `rows="4"` and one row added, less the same list with
four written options. Turned text was measured on 2027-01-01, with runtime and CLI
1.2.1: a label with `rotation="90"` less the same label without it, and a glyph the
same way; text on several lines by `long_mode="wrap"`.

Focus and input includes [adjusting a value](attributes.md#adjusting-a-value),
added in runtime 1.2.0. That was measured on 2026-12-31 as 380, 344 and 272 bytes
more than the same two-button screen with the runtime before it, and no RAM, and
is added to the figure of 2026-12-24. A design with no focus ring grew by 6 to 32
bytes.

Series was measured the same way on 2026-12-31, with runtime 1.3.0 and CLI 1.3.0: a
series that the sketch adds to and reads, as a graph does, less the same program
without it. Peak marks on 2027-01-01: a bar chart with them, less the same chart
without.

## Scrolling labels

A label whose text moves when it is too long for its box.

- **In a design:** a label, or a widget based on one, with `long_mode="scroll"`
  or `long_mode="scroll_circular"`. So does a label inside a widget that takes
  its mode from a prop (`long_mode="$mode"`), whatever each use of the widget
  passes: the label's class is chosen once, for all of them.
- **From C++:** declaring a `u8g2gl_scroll_label`, or deriving a class from it.

**If C++ will make a label scroll, the design must say so first.** This is the
one feature C++ cannot add to an element that the design made without it. A
label with no scrolling mode is compiled to `u8g2gl_label`, which cannot scroll,
and `set_long_mode(U8G2GL_LONG_SCROLL)` on it does not compile. Give it a
scrolling `long_mode` in the XML. C++ can then switch it to any mode, `clip` and
`dots` included.

## Text on several lines

A label whose text fills its width and carries on below. The lines are found as
they are drawn and never stored, so a long text takes no more RAM than a short one.

- **In a design:** a label, or a widget based on one, with `long_mode="wrap"`.
- **From C++:** declaring a `u8g2gl_wrap_label`, or deriving a class from it.

As with scrolling labels, the class is chosen when the code is generated. Write
`long_mode="wrap"` in the XML, and C++ can then switch the label to `clip` or `dots`
and back. One label cannot both wrap and scroll.

## Turned and double-size text

Labels and glyphs turned by a quarter, a half or three quarters, or drawn at twice
their font's size. It draws with U8g2's own text routines and turns each line they
draw, so it holds no second copy of the font reader.

- **In a design:** a `<u8g2gl_label>` or `<u8g2gl_glyph>` with a `rotation` other than
  0 or a `scale` of 2, or with either taken from a widget's prop.
- **From C++:** declaring a `u8g2gl_turned_label`, `u8g2gl_turned_scroll_label` or
  `u8g2gl_turned_glyph`, or deriving a class from one.

The cost above is for a turned label. A turned glyph alone adds 1412, 1408 and 1204
bytes.

As with scrolling labels, the class is chosen when the code is generated. Write
`rotation` or `scale` in the XML, and C++ can then change both, back to level and the
font's own size included.

## Rounded shapes

Boxes and frames with a corner radius. Square ones are always there and use none
of this code.

- **In a design:** a `radius` above 0 in a `<style>` that an element uses, or on
  an element, as `radius` or `style_radius`; a `radius` above 0, or one that is
  not a plain number, on a `<u8g2gl_box>`; and every `<u8g2gl_switch>`, which
  draws itself with rounded corners. A `radius` of 0 links nothing, and neither
  does a style that nothing uses.
- **From C++:** using a `u8g2gl_style` given a radius above 0 with
  `with_radius()` or `set_radius()`, which includes applying a generated
  `ui_style_<name>` that has one; or calling `u8g2gl_draw_rounded_box()`, or
  `u8g2gl_draw_box()` with a radius above 0.

## Button shadows

A drop shadow on a button.

- **In a design:** a `<u8g2gl_button>` with a `shadow` above 0, or one that is not
  a plain number. A button without one is the same size as before.
- **From C++:** declaring a `u8g2gl_shadow_button`, or deriving a class from it.

As with scrolling labels, the class is chosen when the code is generated, so C++
cannot give a plain button a shadow. Write `shadow="1"` in the XML, and C++ can
then change it with `set_shadow()`, to 0 included.

## Filled lists

A list whose rows your sketch adds while it runs.

- **In a design:** a `<u8g2gl_list>` with `rows` above 0, or one that is not a plain
  number. A list with written `options` links none of it. The rows themselves take
  `rows` × (`max_len` + 1) bytes of RAM, each row rounded up to four, and the budget
  report lists them.
- **From C++:** declaring a `u8g2gl_row_list`, or deriving a class from it.

As with scrolling labels, the class is chosen when the code is generated.

## Peak marks

A mark above each bar of a chart, at its latest peak, which then falls back.

- **In a design:** a `<u8g2gl_chart>` with `peaks="true"`, or one that is not plainly
  true or false. It takes one byte of RAM for each place in the series, and the
  budget report lists them.
- **From C++:** declaring a `u8g2gl_peak_chart`, or deriving a class from it.

As with scrolling labels, the class is chosen when the code is generated.

## Inverted curves

Shapes with a curve or a closed outline, drawn with `draw_color="xor"`. U8g2
draws some of their pixels twice, which would put them back as they were. This
code flips each one once.

- **In a design:** `draw_color="xor"` on a circle, an ellipse, an arc, a polygon, a triangle
  outline, or a box with a `radius` above 0 or one that is not a plain number.
  Square boxes, lines, pixels and filled triangles invert without it, and no
  shape needs it for colours 0 and 1.
- **From C++:** a `u8g2gl_invert_scope` ([`u8g2gl_draw_color.h`](../../src/draw/u8g2gl_draw_color.h)).

It uses no RAM of its own, but about 100 bytes of stack while it draws. It draws
the shape once for each 64x8 block it touches, so a large inverted curve takes
longer than a plain one.

A colour of 0 or 1 is not a feature here: it adds 40 to 96 bytes of flash, once,
for the calls that set the colour and put it back.

## Focus and input

Moving between elements with an encoder or buttons, and pressing them.

- **In a design:** a `<focus_ring>` with at least one stop. The report lists
  every stop. An event on an element that no ring reaches links nothing.
- **From C++:** calling `ui_dispatch()` or `u8g2gl_dispatch()`, or
  `u8g2gl_screen_load()` and the other screen stack calls.
  `u8g2gl_set_active_screen()` does not link it, so a design with several
  screens and no input stays without.

`ui_dispatch()` exists only when the design has a ring or an event. Firmware
shared between designs puts its call inside `#if U8G2GL_UI_HAS_INPUT`, which
links nothing where the setting is 0. Calling `u8g2gl_dispatch()` instead
compiles with any design, but always links this feature
([input](attributes.md#focus-ring)).

The RAM is mostly the screen stack: 8 bytes for each of its
`U8G2GL_SCREEN_STACK_DEPTH` entries, 4 unless you change it.

## Timers

Callbacks that run after a time, or repeatedly.

- **In a design:** nothing. No design links timers, and the report always says
  so.
- **From C++:** `u8g2gl_timer_init()`, or `u8g2gl_wall_clock_init()`, which keeps
  a clock's time with a timer.

Marquees and clocks do not use timers: they are driven by the frame loop.

## Printf number formats

A number shown with a format of your own, such as `"%d C"` or `"%02d"`.

- **In a design:** `bind_text_fmt` on an element bound to an int. Without it,
  the number is written by a small routine that does not use `snprintf()`. A
  clock, a progress bar's percentage and text bound to a string never use it.
- **From C++:** `bind_text(subject, fmt)` with an int subject, or
  `u8g2gl_log::printf()`. Your own calls to `snprintf()` link it too.

The cost is the C library's `snprintf()`. On ESP32 and ESP32-C3, Arduino's own
code links that in every program, so a format adds nothing there; those builds
came out 228 and 166 bytes *smaller*, because the small routine was no longer
needed. RP2040 pays for it.

## Series

A list of readings that a chart or a widget of your own draws.

- **In a design:** an element bound to a `<series>`: a chart, or a widget with
  `<bind type="series">`. A series that nothing uses links none of this code, but
  it keeps its RAM and about 50 bytes of flash, so delete one you no longer need.
- **From C++:** a `u8g2gl_series_n`, or a call to `ui_add_<name>()`,
  `ui_set_<name>()` or `ui_clear_<name>()`.

Replacing all the readings and clearing them add 228, 262 and 272 bytes more, if
your sketch calls both. The code is shared, so each further series costs 40 to 48
bytes, or 72 to 84 if its readings are of another type. The RAM is for the
readings: 96 of `int16` are 192 bytes, and the series adds 24.
`generate` reports the readings of each one.

**The rest of a chart is linked part by part too**, though the report does not list
the parts: bars, the line and the trace, the automatic scale, and the numbers are
each there only if some chart uses them. [What a chart
costs](attributes.md#what-a-chart-costs) has the figures.

## Screens: 8 bytes of RAM each

This is not a feature to turn on, but it has the same aim. A screen's lists of
elements, its functions, its focus ring and its events never change, so they
stay in flash. What is left in RAM is 8 bytes a screen: a pointer to that
description, and what does change, whether it needs drawing and which element
has focus.

C++ can still change how a screen is wired while the firmware runs. Copy the
description, edit the copy, and point the screen at it while the screen is not
active:

```cpp
static u8g2gl_screen_desc edited = *ui_screen_home.desc;
edited.activate_fn = my_activate;
u8g2gl_set_active_screen(nullptr);          // only if the screen is active
ui_screen_home.desc = &edited;
u8g2gl_set_active_screen(&ui_screen_home);
```

The copy costs its own RAM, so only a firmware that needs it pays.
[`u8g2gl_core.h`](../../src/core/u8g2gl_core.h) has the details beside
`u8g2gl_screen`.

## How this is kept true

`test/feature_link/` links about thirty small programs as firmware is linked and
compares the symbols in each with one committed list, and a CLI test compares
the report with the same list. A new optional feature needs a line there and a
row on this page.
