# Tutorial 2: a departures board

In this tutorial you build a departures board for an invented station, on a
256×64 SSD1322 OLED: the station's name and a clock across the top, three
departures under them, and a message scrolling along the bottom. On the way you
make your first **widget** of your own, a row of four labels, and place it
three times. You also meet the **clock**, the **style**, the label's
**long_mode**, and what a string's **max_len** costs and limits.

This is the board at the end, with a sample set's values on it:

![The finished board: Fernbrook Junction and 07:42 over three departures and a message](img/departures/11-generate.png)

**Finished project:** [open it in your browser](https://design.u8g2gl.com/?sample=departures&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-2),
with nothing to install, to try first or to compare with yours. It is also in
[`examples/02_DeparturesBoard`](../../examples/02_DeparturesBoard/) and, with the U8G2GL library installed, in the Arduino IDE
under **File › Examples › U8G2GL › 02_DeparturesBoard**.

**What you need:**

- a computer with a browser, to
  [work in the browser](01-first-screen.md#in-your-browser-or-on-your-own-machine);
  or, to work on your own machine, the `u8g2gl` command, installed as
  [tutorial 1](01-first-screen.md#before-you-start-install-the-cli) shows;
- tutorial 1 done, or the ideas it teaches: a project, a target and its
  display, an element, a subject and its binding, a sample set, saving.

**How long:** about 45 minutes.

Every step here is a step the designer's own end-to-end test takes on every
change (`designer/e2e/scenarios/departures.scenario.ts`), and every screenshot
was taken by that test. Under some steps, small pictures show the controls the
step uses, outlined; click one to see it full size.

## Start the project

**In your browser:** open
[the designer on an empty project](https://design.u8g2gl.com/?sample=empty&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-2),
and go on to [step 1](#1-choose-the-display). The project is called
`my_project`, where the steps say `departures`. Closing or reloading the tab loses
it, so to stop and carry on later, press **Download** and choose
**Project and C++ (.zip)**, and open that file with **Open a zip…**, in the **File** menu, when you
come back. Saving there opens a box that offers the same zip: press **Escape** to
carry on. Tutorial 1 lists
[what else differs](01-first-screen.md#in-your-browser-or-on-your-own-machine).

**On your own machine:** in a folder where you keep projects, run:

```bash
u8g2gl init departures
u8g2gl design departures
```

`design` serves the designer on your own machine and opens it in your
browser. Leave it running while you work.

**For a board, the folder can be a sketch from the start.** Run
`u8g2gl init departures --arduino` for an Arduino IDE sketch, or
`u8g2gl init departures --platformio` for a PlatformIO project. Each puts this same
U8G2GL project in `departures/src/u8g2gl/`, where `u8g2gl design`, `validate` and
`generate` find it, whether you name the `departures` folder or run them inside it with
no path. Every step below is the same. With plain `init`, the project moves into a
sketch at the end, in [Run it on your board](#run-it-on-your-board).

<!-- step: departures/display -->
## 1. Choose the display

![The canvas: an empty 256×64 board](img/departures/01-display.png)

**What:** give the project's target a 256×64 SSD1322 on four-wire hardware
SPI.

**How:**

1. On the canvas, press **Choose a display…**, type `ssd1322 256x64` in the
   search, pick `U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI`, and press
   **Use this display**.
2. Click `screen_main.xml` in the Project panel, and save with **⌘⌥S** (Ctrl-Alt-S
   on Windows and Linux).

<p>
<a href="img/departures/display.v2.png"><img src="img/departures/display.v2.png" width="240" alt="1. The display search with ssd1322 256x64 typed, outlined"></a>
<a href="img/departures/display.v3.png"><img src="img/departures/display.v3.png" width="240" alt="2. The U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI result, outlined"></a>
</p>

**Why:** this is tutorial 1's step 2 on a bigger panel. The setup
name says the controller (SSD1322), the panel (NHD, 256×64), the full-frame
buffer (`F`) and the bus (`4W_HW_SPI`). A full frame for 256×64 is 2048 bytes
of RAM, twice the 128×64 panel's; `generate` reports it.

**Gotchas:**

- **Leave Zoom at *fit*.** A 256-pixel board at 3× is 768 pixels wide, wider
  than the canvas beside the other panels, and the canvas then scrolls. *fit*
  is 1× here. Every drop in this tutorial gives its position, so the size you
  see it at doesn't matter.

<!-- step: departures/header -->
## 2. The header: the station's name, a clock and a rule

![The header: an empty name, the clock reading 00:00, and a line across the board](img/departures/02-header.png)

**What:** across the top, a label for the station's name and a clock, each
bound to a subject, and a horizontal line under them.

**How:**

1. From the **Add** panel, drag **Label** (under *Text*) to the top left corner
   of the board. Select it (`label_1`), and set **width** to `200` and
   **height** to `10`.
2. In **bind_text**, press **Declare a subject…**, name it `station_name`,
   keep the type `string` and press **Declare**.
3. Drag **Clock** (under *Text*) to the top right, at x 226. Select it
   (`clock_1`), and set **width** to `30` and **height** to `10`.
4. In **bind_time**, press **Declare a subject…**, name it `clock_time`. Its
   type is fixed at `time`. Press **Declare**.
5. Drag **Horizontal line** (under *Drawing*) to the left edge at y 11.
   Select it (`hline_1`), and set **width** to `256`.
6. Save with **⌘⌥S**.
7. On the canvas toolbar, press **▶ live** so it reads **❚❚ frozen**.

<p>
<a href="img/departures/header.v7.png"><img src="img/departures/header.v7.png" width="240" alt="1. bind_text's Declare a subject… button, outlined"></a>
<a href="img/departures/header.v11.png"><img src="img/departures/header.v11.png" width="240" alt="2. The Clock item in the Add panel, outlined"></a>
<a href="img/departures/header.v18.png"><img src="img/departures/header.v18.png" width="240" alt="3. The Horizontal line item in the Add panel, outlined"></a>
<a href="img/departures/header.v22.png"><img src="img/departures/header.v22.png" width="240" alt="4. The canvas toolbar's live toggle, outlined"></a>
</p>

**Why:** a **clock** draws a time as text, `HH:MM` by default, with a colon
that blinks. Its `bind_time` takes a `time` subject, which is why the form
offers no other type. A time subject holds Unix seconds: the clock shows the
time of day they fall on, and your firmware sets it from its own clock. See [the clock](../reference/elements/u8g2gl_clock.md)
and [subjects](../reference/project-files.md#subjects-int-string-bool-time-enum-and-series).

The horizontal line is a **drawing primitive**: it has a position and a width,
and no text, font or subject.

**Gotchas:**

- **The clock reads 00:00.** A time subject starts at 0, and 0 Unix seconds is
  midnight. The sample set in step 10 gives it a time.
- **Live or frozen.** A live canvas runs time: the clock's colon blinks, and a
  scrolling label moves. Frozen draws every frame at t = 0, so what you see
  holds still while you lay it out. It is a view choice and changes nothing
  in the project.
- **Save to rebuild.** With the toolchain installed, each new binding dims the
  canvas until you save, as in
  tutorial 1. Declare both, then save once.
- **A button or a dropdown.** While the project has no subject the binding
  could take, **Declare a subject…** is a button. Once one exists, the field
  is a dropdown of them, and **Declare a subject…** is its last entry.

<!-- step: departures/clock -->
## 3. Look at the clock's properties

![The clock's Properties: bind_time set to clock_time, of type time](img/departures/03-clock.png)

**What:** check what the clock is bound to, and see what else it can do.

**How:** select `clock_1` in the Project panel and read **Properties**.

**Why:** the clock's **format** is `hh_mm` (the default) or `hh_mm_ss`,
**secondary_font** draws the seconds in a second font, and **blink** turns the
colon's blinking off. The whole list, with each default, is on
[the clock's reference page](../reference/elements/u8g2gl_clock.md). Hover the
ⓘ beside any field for the same help in the designer.

**Gotchas:**

- **`time` on the clock is not the subject.** It is the time drawn while
  nothing is bound. Once `bind_time` is set, the subject drives it.

<!-- step: departures/style -->
## 4. A style for the rows

![globals.xml's form: the style row_text, its font u8g2_font_6x10_tr](img/departures/04-style.png)

**What:** a **style** called `row_text` that sets the font every label in a
departure row will use.

**How:**

1. In the Project panel, click `globals.xml`. Its form opens in place of the canvas.
2. Under **Styles**, press **+ Style**.
3. In the new style's card, set **name** to `row_text`, and **font** to
   `u8g2_font_6x10_tr`.

<p>
<a href="img/departures/style.v2.png"><img src="img/departures/style.v2.png" width="240" alt="1. The + Style button, outlined"></a>
<a href="img/departures/style.v3.png"><img src="img/departures/style.v3.png" width="240" alt="2. The new style's name field, row_text typed, outlined"></a>
<a href="img/departures/style.v4.png"><img src="img/departures/style.v4.png" width="240" alt="3. The style's font, u8g2_font_6x10_tr chosen, outlined"></a>
</p>

The form writes:

```xml
<styles>
    <style name="row_text" font="u8g2_font_6x10_tr" />
</styles>
```

**Why:** a style is a named set of visual properties: font, colours,
alignment, padding, border. An element takes one with `style="row_text"`, and
changing the style changes every element using it. Anything set on the element
itself overrides the style. See [Styles](../reference/attributes.md#styles).

**Gotchas:**

- **Nothing changes on the canvas yet.** A style does nothing until an
  element takes it, which the row's labels do in step 7.

<!-- step: departures/new-widget -->
## 5. Make a widget

![The new widget wd_service_row open in widget context: an empty 256×64 frame](img/departures/05-new-widget.png)

**What:** make a widget called `wd_service_row`: the departure row you'll
place three times.

**How:**

1. In the Project panel, press **New widget…**.
2. Choose **Layout** as its kind, type `wd_service_row` as its name, and press
   **Create**.

<p>
<a href="img/departures/new-widget.v1.png"><img src="img/departures/new-widget.v1.png" width="240" alt="1. The New widget… button in the Project panel, outlined"></a>
<a href="img/departures/new-widget.v2.png"><img src="img/departures/new-widget.v2.png" width="240" alt="2. The Layout kind, chosen, outlined"></a>
<a href="img/departures/new-widget.v3.png"><img src="img/departures/new-widget.v3.png" width="240" alt="3. The widget name field, wd_service_row typed, outlined"></a>
</p>

The canvas changes to **widget context**: its toolbar reads
`widget wd_service_row`, and it shows the widget's own frame rather than a
screen. The Project panel lists the widget under **Widgets**, marked `layout`.

**Why:** a **widget** is an element you define yourself, in
`widgets/wd_service_row/wd_service_row.xml`. A **layout** widget is made only
of other elements, arranged in a `<view>`, with **props** that each place
fills in. Once made, it appears in the Add panel under *Project* and you place it
like any built-in element. Layout + C++ and C++ widgets add a class of your
own, which [tutorial 4](04-layout-cpp-widget.md) covers. See
[Widgets](../reference/project-files.md#widgets).

**Gotchas:**

- **The frame isn't the widget's size.** A widget has no size of its own: it
  takes the size each place gives it. The frame (*Free frame*, 256×64 here)
  is only room to lay it out in.

<!-- step: departures/widget-props -->
## 6. Give the widget props

![The widget's props table: time, destination, platform and expected, each a subject](img/departures/06-widget-props.png)

**What:** four **props**, each of type `subject`: `time`, `destination`,
`platform` and `expected`.

**How:** with nothing selected in widget context (click the
dark area around the display), **Properties** shows the widget's **Props** table.
For each prop:

1. Press **Add prop**. A row appears, named `prop_1`.
2. Set its type to `subject`.
3. Type its name and press Enter.

<p>
<a href="img/departures/widget-props.v1.png"><img src="img/departures/widget-props.v1.png" width="240" alt="1. The Add prop button, outlined"></a>
<a href="img/departures/widget-props.v2.png"><img src="img/departures/widget-props.v2.png" width="240" alt="2. The new prop's type, subject chosen, outlined"></a>
<a href="img/departures/widget-props.v3.png"><img src="img/departures/widget-props.v3.png" width="240" alt="3. The new prop's name field, time typed, outlined"></a>
</p>

**Why:** a prop is a parameter of the widget. A `subject` prop says "each place
binds this to a subject of its own", which is what lets one row design show
three different departures. Other prop types pass a plain value: a string, an
int, a font. See [A layout widget](../reference/project-files.md#a-layout-widget).

**Gotchas:**

- **The props table shows only while nothing is selected.** If **Properties**
  shows an element instead, click the dark area around the display.
  Esc in a field of the panel belongs to the field, and doesn't clear the
  selection.

<!-- step: departures/row-labels -->
## 7. Lay out the row

![The row's four labels in widget context, the last one, expected, right-aligned](img/departures/07-row-labels.png)

**What:** four labels in a row, one per prop, each taking its text from its
prop and its font from the style.

**How:** for each prop, drag **Label** into the widget's frame, select it, and
set:

| Label | x | width | from prop | also |
|---|---|---|---|---|
| `label_2` | `0` | `30` | `time` | |
| `label_3` | `36` | `138` | `destination` | **long_mode** `dots` |
| `label_4` | `180` | `18` | `platform` | |
| `label_5` | `202` | `54` | `expected` | **align** `right` |

For every one, also set **y** `0` and **height** `10`, set **style** to
`row_text`, press the **↺** beside **font** to reset it, and in **bind_text**
choose **from prop**, then the prop. Then save with **⌘⌥S**.

<p>
<a href="img/departures/row-labels.v7.png"><img src="img/departures/row-labels.v7.png" width="240" alt="1. The style field, row_text chosen, outlined"></a>
<a href="img/departures/row-labels.v8.png"><img src="img/departures/row-labels.v8.png" width="240" alt="2. The font field's reset button, outlined"></a>
<a href="img/departures/row-labels.v34.png"><img src="img/departures/row-labels.v34.png" width="240" alt="3. The align field, right pressed, outlined"></a>
</p>

The widget's file now reads:

```xml
<view>
    <u8g2gl_label name="label_2" x="0" y="0" width="30" height="10" style="row_text" bind_text="$time" />
    <u8g2gl_label name="label_3" x="36" y="0" width="138" height="10" style="row_text" bind_text="$destination" long_mode="dots" />
    <u8g2gl_label name="label_4" x="180" y="0" width="18" height="10" style="row_text" bind_text="$platform" />
    <u8g2gl_label name="label_5" x="202" y="0" width="54" height="10" style="row_text" bind_text="$expected" align="right" />
</view>
```

**Why:**

- **`$time`** is the prop, not a subject. Each place substitutes the subject
  it gives for `time`, so each row's labels bind to that row's subjects.
- **Reset the font** so the style's applies. A dropped label is given the
  project's font outright, and a font set on the element beats the style's.
  Reset removes the attribute; **Properties** then reads *from style
  row_text*.
- **The widths come from the font**: `u8g2_font_6x10_tr` is 6 pixels a
  character, so 138 pixels holds 23 characters of destination and 54 holds
  "Cancelled".
- **long_mode `dots`** draws as many whole characters as fit and an ellipsis,
  so a long destination is shortened, not cut mid-letter. **align `right`**
  lines the expected times up on the board's right edge. See
  [the label](../reference/elements/u8g2gl_label.md).

**Gotchas:**

- **The labels are `label_2` to `label_5`, not `label_1` to `label_4`.** Names
  are numbered across the project, and the screen already has `label_1`. The
  names don't matter here, but they're what the Project panel lists.
- **The canvas shows nothing in the row.** Its labels are bound to props with
  no value yet; they show text once the widget is placed and its subjects have
  values.

<!-- step: departures/place-rows -->
## 8. Place the row three times

![service_row_3 selected on the board, its four props bound to service_3 subjects](img/departures/08-place-rows.png)

**What:** three rows on the board, at y 14, 26 and 38, each prop bound to a
subject of its own: `service_1_time` to `service_3_expected`, twelve in all.

**How:** for each row:

1. Click `screen_main.xml` in the Project panel to go back to the screen.
2. From the Add panel's *Project* group, drag **wd_service_row** to the left
   edge at the row's y.
3. Select it (`service_row_1`, `_2`, `_3`). **Properties** lists its four props
   under **Properties**, each with a subject dropdown.
4. For each prop, choose **Declare a subject…** in its dropdown, name the
   subject `service_<row>_<prop>` (so `service_1_time` for the first row's
   time), keep `string` and press **Declare**.

Then save with **⌘⌥S**.

<p>
<a href="img/departures/place-rows.v3.png"><img src="img/departures/place-rows.v3.png" width="240" alt="1. The wd_service_row item in the Add panel's Project group, outlined"></a>
<a href="img/departures/place-rows.v6.png"><img src="img/departures/place-rows.v6.png" width="240" alt="2. The time prop's subject dropdown, outlined"></a>
<a href="img/departures/place-rows.v7.png"><img src="img/departures/place-rows.v7.png" width="240" alt="3. The subject form, service_1_time typed, outlined"></a>
<a href="img/departures/place-rows.v8.png"><img src="img/departures/place-rows.v8.png" width="240" alt="4. The Declare button, outlined"></a>
</p>

**Why:** a placed widget is one element on the screen, and each prop is one of
its attributes:

```xml
<wd_service_row name="service_row_1" x="0" y="14" width="256" height="10"
                time="service_1_time" destination="service_1_destination"
                platform="service_1_platform" expected="service_1_expected" />
```

`generate` expands each place into its four labels with each `$prop`
replaced, inside one container object for the row. Your firmware sets twelve
subjects: there's no "row" to call in the C++.

**Gotchas:**

- **A dropped row comes in 256 by 10**, so it fills
  the board's width with nothing more to set.
- **Twelve strings with no `max_len`.** Each one takes the runtime's default
  size, `U8G2GL_MAX_STRING_LEN` (32 characters and the terminator, 33 bytes),
  so `generate` reports them as *unmeasured*. A real board would give each a
  `max_len` that fits its label: 5 for a time, 23 for a destination.

<!-- step: departures/message -->
## 9. A scrolling message

![The message label's Properties: long_mode scroll_circular, bind_text message](img/departures/09-message.png)

**What:** a label along the bottom whose text scrolls round when it is wider
than the board, bound to a string subject `message` of up to 64 characters.

**How:**

1. Drag **Label** to the left edge at y 54. Select it (`label_6`), and set
   **width** to `256` and **height** to `10`.
2. Set **long_mode** to `scroll_circular`.
3. In **bind_text**'s dropdown, choose **Declare a subject…**, name it
   `message`, keep `string`, set **max_len** to `64` and press **Declare**.
4. Save with **⌘⌥S**.

<p>
<a href="img/departures/message.v7.png"><img src="img/departures/message.v7.png" width="240" alt="1. The long_mode field, scroll_circular chosen, outlined"></a>
<a href="img/departures/message.v8.png"><img src="img/departures/message.v8.png" width="240" alt="2. bind_text's dropdown, where Declare a subject… is the last entry, outlined"></a>
<a href="img/departures/message.v10.png"><img src="img/departures/message.v10.png" width="240" alt="3. The subject form, max_len 64 typed, outlined"></a>
<a href="img/departures/message.v11.png"><img src="img/departures/message.v11.png" width="240" alt="4. The Declare button, 65 bytes of RAM above it, outlined"></a>
</p>

**Why:** 42 characters of this font fit across 256 pixels, and a message is
often longer. `scroll_circular` runs the text across the label and round
again; `scroll` is the other way to marquee it. Each waits `initial_delay_ms`
before it starts, and moves at `scroll_px_per_sec`. Text that fits doesn't
move: it's drawn in place, centred unless you set `align`.

**Gotchas:**

- **A value longer than `max_len` is cut off.** The subject's buffer holds
  `max_len` bytes (`é` and `°` take two), and a longer value is cut to fit, never
  overflowing.
  The default, 32, is too short for a message, so this one takes 64 (65 bytes
  of RAM, which the form shows as you type).
- **The canvas is frozen**, so the message sits still at its start. Press
  **❚❚ frozen** to make it live and watch it move.

<!-- step: departures/sample-set -->
## 10. A sample set for the morning peak

![The Data panel: the set morning_peak, a value for every subject](img/departures/10-sample-set.png)

**What:** a sample set called `morning_peak` with a value for each of the
fifteen subjects.

**How:**

1. Open **Data** in the side bar, press **New…**, name it
   `morning_peak` and press **Create**.
2. Type each value into its row's **morning_peak** column and press Enter:

| Subject | Value |
|---|---|
| `station_name` | `Fernbrook Junction` |
| `clock_time` | `27720` |
| `service_1_time`, `_destination`, `_platform`, `_expected` | `07:48`, `Hollin Cross`, `2`, `On time` |
| `service_2_time`, `_destination`, `_platform`, `_expected` | `07:55`, `Ashcombe Parkway via Tidmarsh`, `4`, `08:01` |
| `service_3_time`, `_destination`, `_platform`, `_expected` | `08:03`, `Wrenmoor`, `1`, `Cancelled` |
| `message` | `Platform 3 is closed this morning: please use the footbridge.` |

3. Save with **⌘⌥S**.

<p>
<a href="img/departures/sample-set.v1.png"><img src="img/departures/sample-set.v1.png" width="240" alt="1. The Data button in the side bar, outlined"></a>
<a href="img/departures/sample-set.v3.png"><img src="img/departures/sample-set.v3.png" width="240" alt="2. The new set name field, morning_peak typed, outlined"></a>
<a href="img/departures/sample-set.v6.png"><img src="img/departures/sample-set.v6.png" width="240" alt="3. clock_time's morning_peak value, 27720, outlined"></a>
</p>

**Why:** a board's layout is judged with real-length text: the longest
destination, a cancellation, a message that has to scroll. `27720` is 7 hours
and 42 minutes in seconds, so the clock reads 07:42. Keep a second set with the
longest values you must survive, and switch between them with the canvas's
**Data** dropdown.

**Gotchas:**

- **A time is typed in seconds.** The sample data view takes a time subject's
  value as a number of seconds, not as `07:42`.
- **In live mode a sample time runs.** The value is the time at the moment the
  set is applied, and the clock counts on from it, as a real one would.

<!-- step: departures/generate -->
## 11. Check and generate

![The finished board, frozen at t = 0 with morning_peak's values](img/departures/11-generate.png)

**What:** go back to the board, check the project, and write its C++.

**How:**

1. Open **Project** in the side bar, click `screen_main.xml`, then click the
   dark area around the display, so nothing is selected.
2. In your browser, check that Problems is empty and press **Download**,
   then **Project and C++ (.zip)**. On your own machine, press
   **Generate** in the side bar, or run these from the folder that holds
   `departures`. They also print the report below:

```bash
u8g2gl validate departures
u8g2gl generate departures
```

```
Geometry checked against target 'main' (U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI, 256x64); 'generate --target' checks the target it builds.
Validation passed: 0 errors, 0 warnings.
```

```
Generated 8 firmware file(s) in departures/generated for target 'main':
  …
  RAM (static)
    framebuffer (256x64)                  2048 bytes
    element objects (18)                  unmeasured
    string subject storage (1)              65 bytes
    string subject storage, no max_len (13) unmeasured
    …
  CAPACITY (generated — see u8g2gl_generated_config.h)
    objects, busiest screen        18 / 254   main
    …
```

**Why:** the board shows the second destination shortened with dots, the
cancellation right-aligned like the times, and the message cut at the board's
edge because frozen is t = 0. **18 objects**: the name, the clock, the
message, three rows and their twelve labels. The line isn't an object: it has
nothing to change, so it is drawn with plain draw calls, as the report's
**REALISATION** section lists. **65 bytes** is `message`'s 64 characters and its terminator.
The thirteen strings with no `max_len` are *unmeasured*, for the reason tutorial
1 gave.

**Gotchas:**

- **Save before you run them.** Both read the files on disk.

## The C++ your firmware gets

`generate` wrote the same eight files as in tutorial 1. Your firmware includes
`ui.hpp`, calls `ui_init()` once and `ui_handler(display)` in its loop, and
talks to the board only through the subjects' setters:

```cpp
ui_set_station_name("Fernbrook Junction");
ui_set_clock_time(local_unix_seconds);     // uint32_t, Unix seconds in local time

ui_set_service_1_time("07:48");
ui_set_service_1_destination("Hollin Cross");
ui_set_service_1_platform("2");
ui_set_service_1_expected("On time");
// … service_2 and service_3 the same way

ui_set_message("Platform 3 is closed this morning: please use the footbridge.");
```

- There is one setter per subject, and none for the widget: each row's labels
  are bound to that row's subjects.
- To change an element itself from your sketch, see [Customise with C++](../reference/customising-with-cpp.md).
- `ui_set_clock_time()` takes Unix seconds, as a `uint32_t`. The clock applies
  no time zone, so give it your local time. The board below has a helper keep
  it up to date.
- The SSD1322 is an SPI panel, so its U8G2 constructor takes chip-select,
  data/command and reset pins:
  `u8g2gl display U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI --snippet` prints a
  starting point with a placeholder for each
  ([CLI reference](../reference/cli.md#u8g2gl-display)).

## Run it on your board

> **Using the Arduino IDE? Install two libraries first.** You need to do this only once:
>
> 1. **U8g2**, by oliver: choose **Tools › Manage Libraries…**, search for `U8g2` and
>    press **Install**.
> 2. **U8G2GL**: on the [releases page](https://github.com/cblabs-org/u8g2gl/releases),
>    open the newest **runtime** release and download `u8g2gl-runtime-<version>.zip`.
>    Don't unzip it. Then choose **Sketch › Include Library › Add .ZIP Library…** and
>    pick that file.
>
> To update U8G2GL, or if the IDE reports an error, see
> [Installing the Arduino library](../reference/arduino-library.md#update-it).
> PlatformIO fetches both libraries itself.

**To see it running first,** build the finished project,
[`examples/02_DeparturesBoard`](../../examples/02_DeparturesBoard/): in the Arduino IDE, open
**File › Examples › U8G2GL › 02_DeparturesBoard**; in PlatformIO, open the folder.
Set the pins to the ones you wired. The steps below build the same sketch from
your own project.

[Tutorial 1](01-first-screen.md#run-it-on-your-board) shows how to install the
libraries, what the starter sketch holds and what each of its calls does. This
section shows only what is new here. The code was compiled for an ESP32, in
both builds below. The finished example has also been run on a real board, an
ESP32-S3 with this display.

### From your browser's download

Put your project into a copy of the finished example, **File › Examples › U8G2GL ›
02_DeparturesBoard**, as
[tutorial 1 shows](01-first-screen.md#from-your-browsers-download). The example's
sketch already has the code below.

### Arduino IDE

If you started with plain `init`, move the project into a sketch, with the
designer stopped (Ctrl-C):

```bash
u8g2gl init departures_board --arduino
rm -r departures_board/src/u8g2gl
cp -R departures departures_board/src/u8g2gl
cd departures_board
u8g2gl generate
```

If you started with `init --arduino`, only run `u8g2gl generate` in the sketch
folder.

Open the `.ino` and make three changes.

**1. The display.** In place of the `FILL_IN_DISPLAY` line and the comment over
it, put the `#define` lines and the constructor that
`u8g2gl display U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI --snippet` prints, with
your pins:

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

These three are an example: use the pins you wired. The panel's clock and data
go to the board's own SPI pins, on most ESP32 boards GPIO 18 (SCK) and GPIO 23
(MOSI).

**2. The time.** Above `setup()`, add a function that reads the time, and a
**wall clock**, the runtime's helper that sets a time subject every second:

<!-- board: above-setup -->
```cpp
// Starts at 07:42 and counts on. A real board returns the local time here,
// from a clock chip or the network, and false until it knows it.
static bool read_time(uint32_t* seconds, uint16_t* millis_into_second) {
    const uint32_t now = millis();
    *seconds = 27720 + now / 1000;
    *millis_into_second = now % 1000;
    return true;
}

static u8g2gl_wall_clock wall_clock;
```

**3. The values.** At the end of `setup()`, start the wall clock and set the
other fourteen subjects:

<!-- board: end-of-setup -->
```cpp
    u8g2gl_wall_clock_init(&wall_clock, &ui_subject_clock_time, read_time);
    ui_set_station_name("Fernbrook Junction");

    ui_set_service_1_time("07:48");
    ui_set_service_1_destination("Hollin Cross");
    ui_set_service_1_platform("2");
    ui_set_service_1_expected("On time");

    ui_set_service_2_time("07:55");
    ui_set_service_2_destination("Ashcombe Parkway via Tidmarsh");
    ui_set_service_2_platform("4");
    ui_set_service_2_expected("08:01");

    ui_set_service_3_time("08:03");
    ui_set_service_3_destination("Wrenmoor");
    ui_set_service_3_platform("1");
    ui_set_service_3_expected("Cancelled");

    ui_set_message("Platform 3 is closed this morning: please use the footbridge.");
```

Your firmware calls the same setters again whenever a departure changes.
`loop()` stays as it is: `ui_handler()` also runs the wall clock and scrolls
the message. Press **Verify**, then **Upload**.

**Gotchas:**

- **Nothing on the board comes from `morning_peak`.** Sample sets never reach
  the firmware, so a subject you don't set shows its initial value, here an
  empty label.

### PlatformIO

The same, with `--platformio` in place of `--arduino`.

If you started with `init --platformio`, only run `u8g2gl generate` in the
`departures` folder. If you started with plain `init`, move the project across, with
the designer stopped:

```bash
u8g2gl init departures_pio --platformio
rm -r departures_pio/src/u8g2gl
cp -R departures departures_pio/src/u8g2gl
cd departures_pio
u8g2gl generate
```

Make the same three changes in `src/main.cpp`. Then build with `pio run`, and upload with
`pio run --target upload`.

## What you learned

- A **clock** draws a `time` subject, Unix seconds, as a time of day. Frozen
  holds the canvas at t = 0; live runs it.
- A **style** names a set of visual properties; an element's own setting
  overrides it, and **↺** removes that setting.
- A **layout widget** is a `<view>` of elements with **props**; `$prop` inside
  it is each place's value. `generate` expands it, so it costs nothing at run
  time.
- A label's **long_mode** handles text wider than it is: `dots` shortens it,
  `scroll_circular` scrolls it round.
- A string subject's **max_len** sets its RAM and its limit: a longer value is
  cut off.

## Next

[Tutorial 3](03-settings-menu.md) builds a settings menu with three screens:
buttons the user moves between, events that change screen, an enum shown by
conditions, and the input preview that tries it all on the canvas.
