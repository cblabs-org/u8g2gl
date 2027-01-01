# Tutorial 3: a settings menu

In this tutorial you build the settings menu of an invented weather station,
the Brightwater, on a 128×64 OLED: a menu of three items the user steps
through with buttons, a screen with a brightness bar, an on/off switch and a
dial, and an About screen. Along the way you meet **screens** and moving between them,
the **focus ring** that input moves along, **events**, an **enum** subject
shown through **conditions**, a **constant**, and the canvas's **input
preview**, which runs it all as the device will.

This is the menu at the end:

![The finished menu: Brightwater over the items Brightness, Units and About, and deg C](img/settings/14-generate.png)

**Finished project:** [open it in your browser](https://design.u8g2gl.com/?sample=settings&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-3),
with nothing to install, to try first or to compare with yours. It is also in
[`examples/03_SettingsMenu`](../../examples/03_SettingsMenu/) and, with the U8G2GL library installed, in the Arduino IDE
under **File › Examples › U8G2GL › 03_SettingsMenu**.

**What you need:**

- a computer with a browser, to
  [work in the browser](01-first-screen.md#in-your-browser-or-on-your-own-machine);
  or, to work on your own machine, the `u8g2gl` command, installed as
  [tutorial 1](01-first-screen.md#before-you-start-install-the-cli) shows;
- tutorial 1 done, or the ideas it teaches. [Tutorial 2](02-departures-board.md)
  helps with styles, but isn't needed.

**How long:** about 45 minutes.

Every step here is a step the designer's own end-to-end test takes on every
change (`designer/e2e/scenarios/settings.scenario.ts`), and every screenshot
was taken by that test. Under some steps, small pictures show the controls the
step uses, outlined; click one to see it full size.

## Start the project

**In your browser:** open
[the designer on an empty project](https://design.u8g2gl.com/?sample=empty&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-3),
and go on to [step 1](#1-choose-the-display). The project is called
`my_project`, where the steps say `settings`. Closing or reloading the tab loses
it, so to stop and carry on later, press **Download .zip with generated code**,
and open that file with **Open a zip…**, in the **File** menu, when you
come back. Saving there opens a box that offers the same zip: press **Escape** to
carry on. Tutorial 1 lists
[what else differs](01-first-screen.md#in-your-browser-or-on-your-own-machine).

**On your own machine:** in a folder where you keep projects, run:

```bash
u8g2gl init settings
u8g2gl design settings
```

`design` serves the designer on your own machine and opens it in your
browser. Leave it running while you work.

**For a board, the folder can be a sketch from the start.** Run
`u8g2gl init settings --arduino` for an Arduino IDE sketch, or
`u8g2gl init settings --platformio` for a PlatformIO project. Each puts this same
U8G2GL project in `settings/src/u8g2gl/`, where `u8g2gl design`, `validate` and
`generate` find it, whether you name the `settings` folder or run them inside it with
no path. Every step below is the same. With plain `init`, the project moves into a
sketch at the end, in [Run it on your board](#run-it-on-your-board).

<!-- step: settings/display -->
## 1. Choose the display

![The canvas at 3×: an empty 128×64 panel](img/settings/01-display.png)

**What:** give the project's target a 128×64 SSD1306 OLED on I²C.

**How:**

1. On the canvas, press **Choose a display…**, search for
   `ssd1306 128x64`, pick `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`, and press
   **Use this display**. Several names look alike and it isn't
   the first: add `noname hw_i2c` to the search to shorten the list.
2. Click `screen_main.xml` in the Project panel and save with **⌘⌥S** (Ctrl-Alt-S
   on Windows and Linux).
3. Set the canvas toolbar's **Zoom** to **3×**.

<p>
<a href="img/settings/display.v2.png"><img src="img/settings/display.v2.png" width="240" alt="1. The display search with ssd1306 128x64 typed, outlined"></a>
<a href="img/settings/display.v3.png"><img src="img/settings/display.v3.png" width="240" alt="2. The U8G2_SSD1306_128X64_NONAME_F_HW_I2C result, outlined"></a>
<a href="img/settings/display.v6.png"><img src="img/settings/display.v6.png" width="240" alt="3. The canvas toolbar's Zoom, 3× chosen, outlined"></a>
</p>

**Why:** the same panel as tutorial 1. If you need a reminder of any of this,
its [step 2](01-first-screen.md#2-choose-the-display) explains each part.

<!-- step: settings/styles -->
## 2. Two styles and a constant

![globals.xml's form: the styles title and selected, and the constant margin](img/settings/02-styles.png)

**What:** in `globals.xml`, a style `title` (the project's font, centred), a
style `selected` (inverted), and an int constant `margin`, 4.

**How:**

1. Click `globals.xml` in the Project panel. Its form opens in place of the
   canvas.
2. Press **+ Style**, click its suggested name and type `title`. Then set
   **font** to `u8g2_font_6x10_tr` and **align** to `center`. Most new names
   start as a suggestion like this one: the click that enters the field selects
   it, so what you type replaces it.
3. Press **+ Style** again, name it `selected`, and turn **invert** on.
4. Under **Consts**, press **+ Int constant**, name it `margin` and give it the
   value `4`.
5. Save with **⌘⌥S**.

<p>
<a href="img/settings/styles.v2.png"><img src="img/settings/styles.v2.png" width="240" alt="1. The + Style button, outlined"></a>
<a href="img/settings/styles.v5.png"><img src="img/settings/styles.v5.png" width="240" alt="2. The title style's align, center pressed, outlined"></a>
<a href="img/settings/styles.v9.png"><img src="img/settings/styles.v9.png" width="240" alt="3. The selected style's invert switch, outlined"></a>
<a href="img/settings/styles.v11.png"><img src="img/settings/styles.v11.png" width="240" alt="4. The + Int constant button, outlined"></a>
</p>

The form writes:

```xml
<styles>
    <style name="title" font="u8g2_font_6x10_tr" align="center" />
    <style name="selected" invert="true" />
</styles>
<consts>
    <int name="margin" value="4" />
</consts>
```

**Why:**

- `title` will centre each screen's heading.
- `selected` is a **focus style**: what an element looks like while it has
  focus. Inverted, a focused item is drawn dark on a lit box, the usual way a
  small monochrome menu shows where you are.
- A **constant** is a name for a number you'd otherwise repeat. Any field takes
  `#margin` in place of `4`, and changing the constant moves everything that
  uses it. It is resolved when `generate` runs, so nothing of it reaches the
  device. See [`<consts>`](../reference/project-files.md#consts-int-and-string).

<!-- step: settings/screens -->
## 3. Two more screens

![The Project panel: screen_about.xml, screen_brightness.xml and screen_main.xml](img/settings/03-screens.png)

**What:** add the screens `brightness` and `about` beside `main`.

**How:** in the Project panel, press **New screen…**, type `brightness` and press
**Create**. Do the same for `about`.

<p>
<a href="img/settings/screens.v1.png"><img src="img/settings/screens.v1.png" width="240" alt="1. The New screen… button in the Project panel, outlined"></a>
<a href="img/settings/screens.v2.png"><img src="img/settings/screens.v2.png" width="240" alt="2. The screen name field, brightness typed, outlined"></a>
<a href="img/settings/screens.v3.png"><img src="img/settings/screens.v3.png" width="240" alt="3. The Create button, outlined"></a>
</p>

**Why:** each screen is its own file, `screens/screen_<name>.xml`, and the
firmware shows one at a time. The canvas shows the screen you click in the
Project panel.

**Gotchas:**

- **New screen… saves as it creates.** The new screen's file is written
  straight away, so there is nothing to save after this step.

<!-- step: settings/events -->
## 4. The menu and its events

![The About item's Input section: a press loads the screen about](img/settings/04-events.png)

**What:** on `main`, a title and three buttons, **Brightness**, **Units** and
**About**, each doing something when pressed.

**How:**

1. Click `screen_main.xml`. From the **Add** panel, drag **Label** (under *Text*) to
   the top left, set **width** `128`, **height** `10` and **text**
   `Brightwater`, set **style** to `title`, and reset **font** with its **↺**.
2. Drag three **Button**s (under *Controls*) to the left edge at y 13, 26 and
   39. For each, set **width** `80`, **height** `12`, **text** (`Brightness`,
   `Units`, `About`), **x** `#margin`, and **focus_style** `selected`.
3. Select the Brightness button (`button_1`). In its **Input** section, choose
   **Load screen** under **New event**, press **Add event**, and
   choose the screen `brightness`.
4. Select Units (`button_2`): **Callback**, **Add event**, and type the
   callback's name, `on_units_pressed`, then press Enter.
5. Select About (`button_3`): **Load screen**, **Add event**, `about`.

<p>
<a href="img/settings/events.v18.png"><img src="img/settings/events.v18.png" width="240" alt="1. The x field, #margin typed, outlined"></a>
<a href="img/settings/events.v41.png"><img src="img/settings/events.v41.png" width="240" alt="2. The New event dropdown, Load screen chosen, outlined"></a>
<a href="img/settings/events.v42.png"><img src="img/settings/events.v42.png" width="240" alt="3. The Add event button, outlined"></a>
<a href="img/settings/events.v38.png"><img src="img/settings/events.v38.png" width="240" alt="4. The New event dropdown, Callback chosen, outlined"></a>
</p>

**Why:** an **event** is a child of an element that does something on a
trigger, here a press, the default:

```xml
<u8g2gl_button name="button_1" x="#margin" y="13" width="80" height="12"
               font="u8g2_font_6x10_tr" text="Brightness" focus_style="selected">
    <screen_load_event trigger="press" screen="brightness" />
</u8g2gl_button>
```

`<screen_load_event>` shows another screen and remembers this one, so a
**Back** can return to it. `<event_cb>` calls a C++ function your firmware
defines; `ui.hpp` declares it for you. See [Events](../reference/attributes.md#events).

**Gotchas:**

- **A press needs focus.** These events can't fire yet: a press goes to the
  element with focus, and nothing on this screen can take focus until the
  next step puts the buttons in a ring. Until then **Problems** lists warnings
  saying that the events can never fire and the focus styles can never apply.
  They clear in the next step.

<!-- step: settings/focus-ring -->
## 5. The focus ring

![The screen's Focus ring: button_1, button_2 and button_3, wrapping](img/settings/05-focus-ring.png)

**What:** put the three buttons in `main`'s **focus ring**, in order.

**How:**

1. Click the dark area around the display, so nothing is selected.
   **Properties** shows the screen, with its **Focus ring** section.
2. Choose `button_1` in the dropdown beside **Add to ring**, and press **Add
   to ring**. Do the same for `button_2`, then `button_3`.
3. Save with **⌘⌥S**.

<p>
<a href="img/settings/focus-ring.v1.png"><img src="img/settings/focus-ring.v1.png" width="240" alt="1. The ring member dropdown, button_1 chosen, outlined"></a>
<a href="img/settings/focus-ring.v2.png"><img src="img/settings/focus-ring.v2.png" width="240" alt="2. The Add to ring button, outlined"></a>
</p>

The Project panel numbers each ring member 1, 2 and 3, and the screen gains:

```xml
<focus_ring wrap="true">
    <focus name="button_1" />
    <focus name="button_2" />
    <focus name="button_3" />
</focus_ring>
```

**Why:** a small device has no pointer. The user moves **focus** along the
ring with a next and a previous button (or an encoder), and presses whichever
element has it. The ring is explicit and ordered: nothing joins on its own,
and a screen with no ring ignores input. With **wrap**, next on the last item
goes back to the first. Each item's `focus_style` applies while it has focus,
so the focused item draws inverted. See [Focus ring](../reference/attributes.md#focus-ring).

**Gotchas:**

- **Esc in a field doesn't clear the selection.** Esc in a field of the panel
  belongs to the field. Click the dark area around the display instead.
- **Elements added after a ring are written after it.** The labels you add in
  step 7 land below `</focus_ring>` in the file. That's fine: the ring's place
  in the `<view>` doesn't matter.

<!-- step: settings/enum -->
## 6. An enum subject

![globals.xml's Subjects table: the enum units, values metric and imperial, starting at metric](img/settings/06-enum.png)

**What:** a subject `units` that is either `metric` or `imperial`, starting at
`metric`.

**How:**

1. Click `globals.xml` in the Project panel.
2. Under **Subjects**, press **+ Enum subject**.
3. In the new row, type the name `units`, type the **values**
   `metric,imperial` and press Enter, then choose `metric` as its **Initial
   value**.

<p>
<a href="img/settings/enum.v2.png"><img src="img/settings/enum.v2.png" width="240" alt="1. The + Enum subject button, outlined"></a>
<a href="img/settings/enum.v4.png"><img src="img/settings/enum.v4.png" width="240" alt="2. The new row's values field, outlined"></a>
<a href="img/settings/enum.v5.png"><img src="img/settings/enum.v5.png" width="240" alt="3. The initial value, metric pressed, outlined"></a>
</p>

The table writes:

```xml
<enum name="units" values="metric,imperial" value="metric" />
```

**Why:** an **enum** is a subject with a fixed set of named values. In the C++
it's a real enum, `ui_units_t`, with `UI_UNITS_METRIC` and
`UI_UNITS_IMPERIAL`, so your firmware can't set a value the screens don't know.
Elements compare against it by name. See
[subjects](../reference/project-files.md#subjects-int-string-bool-time-enum-and-series).

**Gotchas:**

- **Declare a subject… never offers an enum.** The form in a binding's field
  makes int, string, bool and time subjects, but an enum needs its values, so
  enums are made here, in `globals.xml`'s **Subjects** table.
- **Not saved yet.** The next step saves it with the screen.

<!-- step: settings/conditions -->
## 7. Show the units by conditions

![On main, the label deg C beside Units; the label's Conditions table](img/settings/07-conditions.png)

**What:** beside **Units**, a label that reads `deg C` while `units` is
metric and `deg F` while it's imperial.

**How:**

1. Click `screen_main.xml`. Drag **Label** to x 90, y 28. Set **width** `36`,
   **height** `10` and **text** `deg C`.
2. In its **Conditions** section, press **Add condition** and set the row's
   dropdowns: subject `units`, comparison `not_eq`, **ref_value** `metric`,
   **flag** `hidden`.
3. Drag a second **Label** to the same place, x 90, y 28. Set the same size,
   **text** `deg F`, and a condition: `units`, `not_eq`, `imperial`,
   `hidden`.
4. Save with **⌘⌥S**.

<p>
<a href="img/settings/conditions.v9.png"><img src="img/settings/conditions.v9.png" width="240" alt="1. The Add condition button, outlined"></a>
<a href="img/settings/conditions.v11.png"><img src="img/settings/conditions.v11.png" width="240" alt="2. The condition's comparison, not_eq chosen, outlined"></a>
<a href="img/settings/conditions.v12.png"><img src="img/settings/conditions.v12.png" width="240" alt="3. The condition's ref_value, metric chosen, outlined"></a>
<a href="img/settings/conditions.v13.png"><img src="img/settings/conditions.v13.png" width="240" alt="4. The condition's flag, hidden chosen, outlined"></a>
</p>

Each label gets a condition child:

```xml
<u8g2gl_label name="label_2" x="90" y="28" width="36" height="10"
              font="u8g2_font_6x10_tr" text="deg C">
    <bind_flag_if_not_eq subject="units" ref_value="metric" flag="hidden" />
</u8g2gl_label>
```

**Why:** a **condition** sets one of its element's flags while a subject
compares true, and clears it otherwise. *Hidden while units isn't metric*
means *shown only while it is*, so exactly one label shows at a time. An enum
compares by value name; the generator compares the value's index. `disabled`
is the other flag: it takes an element out of the focus ring. See
[Conditions](../reference/attributes.md#conditions).

**Gotchas:**

- **The two labels overlap on purpose.** On the canvas you see `deg C`,
  because `units` starts at metric. Select the hidden one from the Project panel.

<!-- step: settings/brightness -->
## 8. The brightness screen: a bar and a switch

![The brightness screen: a title, a bar, a switch with Auto and Manual, and Back](img/settings/08-brightness.png)

**What:** on `brightness`, a title, a progress bar bound to an int subject
`brightness`, a switch bound to a bool subject `auto_brightness` with the
labels **Auto** and **Manual**, and a **Back** button. The switch and Back are
the ring.

**How:**

1. Click `screen_brightness.xml`. Add a title as in step 4: a label at the top
   left, 128 by 10, text `Brightness`, style `title`, font reset.
2. Drag **Progress bar** (under *Indicators*) to y 14. Set **x** `#margin`,
   **width** `120`, **height** `10`. In **bind_value**, choose **Declare a
   subject…** (a button, or the dropdown's last entry once a subject that fits
   exists), name it `brightness`, type `int`, and press **Declare**.
3. Drag **Switch** (under *Controls*) to y 28. Set **x** `#margin`, **width**
   `24`, **height** `12` and **focus_style** `selected`. In **bind_value**,
   declare `auto_brightness`, type `bool`.
4. Add a label at x 32, y 29, 24 by 10, text `Auto`; and one at x 70, y 29, 36
   by 10, text `Manual`, with the condition `auto_brightness`, `eq`, `true`,
   `hidden`.
5. Drag a **Button** to y 51: 40 by 12, text `Back`, **x** `#margin`,
   **focus_style** `selected`, and an event: **Back**, then **Add event**.
6. With nothing selected, add `switch_1`, then `button_4`, to the focus ring.
7. Save with **⌘⌥S**.

<p>
<a href="img/settings/brightness.v12.png"><img src="img/settings/brightness.v12.png" width="240" alt="1. The Progress bar item in the Add panel, outlined"></a>
<a href="img/settings/brightness.v22.png"><img src="img/settings/brightness.v22.png" width="240" alt="2. The Switch item in the Add panel, outlined"></a>
<a href="img/settings/brightness.v28.png"><img src="img/settings/brightness.v28.png" width="240" alt="3. The switch's bind_value Declare a subject… button, outlined"></a>
<a href="img/settings/brightness.v59.png"><img src="img/settings/brightness.v59.png" width="240" alt="4. The ring member dropdown, switch_1 chosen, outlined"></a>
</p>

**Why:**

- A **progress bar** draws an int from 0 to 100 as a filled bar.
- A **switch** shows a bool, and it is also an input: a press while it has
  focus toggles it and **writes the subject back**, so `auto_brightness`
  changes and everything bound to it follows. Here that's the **Manual** label,
  hidden while the switch is on.
- **Back** (`<screen_back_event>`) returns to the screen that loaded this one,
  with the focus it had.

See [the switch](../reference/elements/u8g2gl_switch.md) and
[the progress bar](../reference/elements/u8g2gl_progress_bar.md).

**Gotchas:**

- **Problems warns again** about focus styles and events until item 6 makes this
  screen's ring.
- **The bar is empty** until `brightness` has a value: an int subject starts at
  0. The sample sets in step 11 fill it.
- **A switch in the ring needs no event.** Its press is its own: it toggles.
  Any other ring member with no event is a warning, `U8G2GL_INERT_FOCUS_STOP`,
  because a press on it would do nothing.

<!-- step: settings/dial -->
## 9. The brightness screen: a dial

![The brightness screen with a three-quarter dial beside Manual, its two round end handles showing, and start_angle 180 and end_angle 90 in Properties](img/settings/09-dial.png)

**What:** beside **Manual**, a dial: an **arc** that goes three quarters of the
way round a circle.

**How:**

1. From the Add panel, drag **Arc** (under *Drawing*) to the right of
   **Manual**. Set **x** `116`, **y** `36` and **radius** `8`. For an arc, x and
   y are the circle's centre.
2. Save with **⌘⌥S**. The canvas shows a whole ring. The arc has two round
   handles, one at each end, and on a whole ring they sit together at the
   ring's right.
3. Drag that round handle down to the bottom of the ring. This moves the
   arc's **end**, which is the one on top, and leaves a quarter circle.
4. Drag the other round handle, still at the right, round to the left of the
   circle. This moves the arc's **start**. **Properties** now reads
   **start_angle** `180` and **end_angle** `90`.
5. Save with **⌘⌥S**.

<p>
<a href="img/settings/dial.v2.png"><img src="img/settings/dial.v2.png" width="240" alt="1. The Arc item in the Add panel, outlined"></a>
<a href="img/settings/dial.v5.png"><img src="img/settings/dial.v5.png" width="240" alt="2. The radius field, 8 typed, outlined"></a>
<a href="img/settings/dial.v6.png"><img src="img/settings/dial.v6.png" width="240" alt="3. The whole ring on the canvas, the end's round handle at its right, outlined"></a>
<a href="img/settings/dial.v7.png"><img src="img/settings/dial.v7.png" width="240" alt="4. The quarter circle on the canvas, the start's round handle at its right, outlined"></a>
</p>

The screen gains:

```xml
<u8g2gl_arc name="arc_1" x="116" y="36" radius="8" end_angle="90" start_angle="180" />
```

**Why:** angles are in degrees, **0 is at 3 o'clock, and they increase
clockwise**. So 90 is at 6 o'clock, 180 at 9 and 270 at 12. An arc is drawn
clockwise from its start to its end: this one leaves 9 o'clock, goes over the
top and past 3, and stops at 6, which is 270 degrees.

An arc is a drawing element, like tutorial 2's line: it can't take focus, and
it costs a draw call, not an object. This dial is fixed. To make one that
follows a value, bind **bind_end_angle** to an int subject that holds the
angle. See [the arc](../reference/elements/u8g2gl_arc.md).

**Gotchas:**

- **The square handles do something else.** They move the arc's edges, which
  changes its centre and radius. The round ones change its angles.
- **You can type the angles instead.** **start_angle** and **end_angle** are
  ordinary fields, and a handle on a circle this small is easy to miss by a
  few degrees.

<!-- step: settings/about -->
## 10. The About screen

![The credit line's Properties: long_mode scroll_circular](img/settings/10-about.png)

**What:** on `about`, a title, a version line, a credit line too long for the
panel that scrolls round, and a Back button in the ring.

**How:**

1. Click `screen_about.xml`. Add a title, `About`, as in step 4.
2. Add a label at y 14, 128 by 10, text `Version 1.4.2`.
3. Add a label at y 28, 128 by 10, text
   `Brightwater WS-2, made by an invented team of weather watchers`, and set its
   **long_mode** to `scroll_circular`.
4. Add a **Back** button as in step 8, and put it in the screen's ring.
5. Save with **⌘⌥S**.

<p>
<a href="img/settings/about.v25.png"><img src="img/settings/about.v25.png" width="240" alt="1. The credit line's text field, outlined"></a>
<a href="img/settings/about.v26.png"><img src="img/settings/about.v26.png" width="240" alt="2. The long_mode field, scroll_circular chosen, outlined"></a>
</p>

**Why:** nothing new but the screen: the credit line scrolls as tutorial 2's
message does, and Back returns to the menu. A screen whose only stop is Back
still needs its ring, or it ignores input and the user is stuck there.

<!-- step: settings/sample-sets -->
## 11. Two sample sets

![The Data panel: the sets defaults and night](img/settings/11-sample-sets.png)

**What:** a sample set `defaults` (metric, brightness 70, automatic off) and a
set `night` (imperial, 20, automatic on).

**How:**

1. Open **Data** in the side bar, press **New…**, name it `defaults`, **Create**. Choose
   `metric` for `units`, type `70` for `brightness`, and leave
   `auto_brightness` **unticked**.
2. Press **New…** again for `night`: `imperial`, `20`, and `auto_brightness`
   **ticked**.
3. Save with **⌘⌥S**.

<p>
<a href="img/settings/sample-sets.v13.png"><img src="img/settings/sample-sets.v13.png" width="240" alt="1. The New… button in the Data panel, outlined"></a>
<a href="img/settings/sample-sets.v14.png"><img src="img/settings/sample-sets.v14.png" width="240" alt="2. The new set name field, defaults typed, outlined"></a>
<a href="img/settings/sample-sets.v16.png"><img src="img/settings/sample-sets.v16.png" width="240" alt="3. units' defaults value, metric chosen, outlined"></a>
<a href="img/settings/sample-sets.v17.png"><img src="img/settings/sample-sets.v17.png" width="240" alt="4. brightness' defaults value, 70, outlined"></a>
</p>

**Why:** each screen has something to judge only with values: the bar's fill,
which units label shows, whether **Manual** shows. Switch sets with the canvas
toolbar's **Data** dropdown to see each case.

**Gotchas:**

- **To write `false` when it's already showing `false`, tick twice.** A value
  a set doesn't give is inherited from the initial value, shown greyed. A bool
  that should say `false` outright, when it already shows `false`, needs a tick
  and then an untick.
- **The set shown is chosen per screen.** Each screen remembers its own
  choice in your browser, so switching to another screen can show another
  set.

<!-- step: settings/preview -->
## 12. Try it with the input preview

![The input preview on main: Brightness focused, drawn inverted, and deg C](img/settings/12-preview.png)

**What:** run the menu on the canvas as the device will, with its buttons.

**How:** click `screen_main.xml`, then press **◎ Preview input** on the canvas
toolbar. The toolbar shows the preview's buttons, **◀ Prev**, **Next ▶**,
**Press**, **Long** (a long press) and **↩ Back**, and which element has focus.
The screen activates as it does on the device: focus goes to the first ring
member, **Brightness**, which draws inverted.

<p>
<a href="img/settings/preview.v2.png"><img src="img/settings/preview.v2.png" width="240" alt="1. screen_main.xml in the Project panel, outlined"></a>
<a href="img/settings/preview.v3.png"><img src="img/settings/preview.v3.png" width="240" alt="2. The Preview input button on the canvas toolbar, outlined"></a>
</p>

**Why:** the preview runs the real runtime with the project's ring, events and
subjects. **Next ▶** and **◀ Prev** move focus, **Press** fires the focused
element's press, and a load or a back changes the screen shown, exactly as the
firmware's `ui_dispatch()` calls do.

**Gotchas:**

- **The preview can't run your C++.** A press on **Units** fires
  `on_units_pressed`, which your firmware defines, so the designer has nothing
  to call, and the units label stays as the sample set has it.

<!-- step: settings/preview-press -->
## 13. Press, and go there and back

![The preview on brightness: the bar at 70, the switch focused and drawn inverted, the dial beside Manual](img/settings/13-preview-press.png)

**What:** press **Brightness**, look at the screen it loads, and walk the rest
of the menu.

**How:**

1. Press **Press**. The canvas shows `brightness`, focus on the switch, drawn
   inverted, and the bar at 70 from the `defaults` set.
2. **Next ▶** moves focus to **Back**. **Press** returns to `main`, focus
   back on **Brightness**.
3. **Next ▶** twice moves to **About**; **Press** shows `about`, and
   **Press** on its Back returns.
4. Press **◎ Stop preview** to go back to editing.

**Why:** this is the round trip a user makes. Load remembers where you were
and Back returns to it, focus included.

**Gotchas:**

- **A focused switch looks switched on when it's off,** because inverting it
  fills it in. Here **Manual** tells you: it shows while the switch is off.
- **The preview starts on the screen shown.** Start it on `main`. Started on
  `brightness`, its **Back** has no screen to return to, and a
  `<screen_back_event>` with nowhere to go does nothing.

<!-- step: settings/generate -->
## 14. Check and generate

![The finished menu, frozen at t = 0](img/settings/14-generate.png)

**What:** check the project and write its C++.

**How, in your browser:** check that Problems is empty, and press **Download
.zip with generated code**.

**How, on your own machine:** press **Generate** in the side bar, or run these from
the folder that holds `settings`. They also print the report:

```bash
u8g2gl validate settings
u8g2gl generate settings
```

```
Geometry checked against target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C, 128x64); 'generate --target' checks the target it builds.
Validation passed: 0 errors, 0 warnings.
```

`generate` writes ten files this time, one per screen among them:
`ui_screen_main.cpp`, `ui_screen_brightness.cpp` and `ui_screen_about.cpp`. Its
report counts **6 objects** on the busiest screen, `brightness`, **5
bindings** and **2 styles**. The dial isn't among the objects: the report lists
`arc_1` as *draw calls*.

**Why:** the menu shows **deg C**, the `defaults` set's units, and no item is
inverted: focus belongs to a running screen, and the editing canvas only draws
it. Your firmware activates a screen with `u8g2gl_set_active_screen()`, as in
tutorial 1, and focus goes to the ring's first member.

## The C++ your firmware gets

`ui.hpp` declares the subjects' setters, the three screens, the input entry
point and your callback:

```cpp
enum ui_units_t : int32_t { UI_UNITS_METRIC = 0, UI_UNITS_IMPERIAL = 1 };
void ui_set_units(ui_units_t value);
void ui_set_brightness(int32_t value);
void ui_set_auto_brightness(bool value);
extern u8g2gl_subject_bool_n<2> ui_subject_auto_brightness;

extern u8g2gl_screen ui_screen_main, ui_screen_brightness, ui_screen_about;

bool ui_dispatch(u8g2gl_event_t event);

void on_units_pressed(u8g2gl_obj& target, u8g2gl_trigger_t trigger);
```

Your firmware does three things the designer can't:

- **It reads the buttons.** U8G2GL owns no pins and does no debouncing. Read
  your buttons or encoder and pass each press on:

  ```cpp
  ui_dispatch(U8G2GL_EVENT_BUTTON_NEXT);   // or _PREV, _PRESS, _LONG_PRESS
  ```

  The screens, the ring and the events do the rest.
- **It defines the callback.** Without it the link fails, naming it:

  ```cpp
  static ui_units_t units = UI_UNITS_METRIC;

  void on_units_pressed(u8g2gl_obj&, u8g2gl_trigger_t) {
      units = units == UI_UNITS_METRIC ? UI_UNITS_IMPERIAL : UI_UNITS_METRIC;
      ui_set_units(units);
  }
  ```

- **It acts on what the user set.** The switch writes `auto_brightness`;
  read it with `ui_subject_auto_brightness.get()`, and set the bar with
  `ui_set_brightness()`.

See [Focus ring](../reference/attributes.md#focus-ring) for every input event.
To hide, move or restyle an element from your sketch, see [Customise with C++](../reference/customising-with-cpp.md).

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
[`examples/03_SettingsMenu`](../../examples/03_SettingsMenu/): in the Arduino IDE, open
**File › Examples › U8G2GL › 03_SettingsMenu**; in PlatformIO, open the folder.
Set the pins to the ones you wired. The steps below build the same sketch from
your own project.

[Tutorial 1](01-first-screen.md#run-it-on-your-board) shows how to install the
libraries, what the starter sketch holds and what each of its calls does. This
section shows only what is new here. The code was compiled for an ESP32, in
both builds below. It has not been run on a board.

### From your browser's download

Put your project into a copy of the finished example, **File › Examples › U8G2GL ›
03_SettingsMenu**, as
[tutorial 1 shows](01-first-screen.md#from-your-browsers-download). The example's
sketch already has the code below.

### Arduino IDE

If you started with plain `init`, move the project into a sketch, with the
designer stopped (Ctrl-C):

```bash
u8g2gl init settings_board --arduino
rm -r settings_board/src/u8g2gl
cp -R settings settings_board/src/u8g2gl
cd settings_board
u8g2gl generate
```

If you started with `init --arduino`, only run `u8g2gl generate` in the sketch
folder.

Open the `.ino` and make four changes.

**1. The display.** This is tutorial 1's panel, so the lines are the same. Put
them in place of the `FILL_IN_DISPLAY` line and the comment over it:

<!-- board: display -->
```cpp
#define DISPLAY_RESET U8X8_PIN_NONE
#define DISPLAY_CLOCK U8X8_PIN_NONE
#define DISPLAY_DATA  U8X8_PIN_NONE

U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2GL_TARGET_ROTATION, DISPLAY_RESET, DISPLAY_CLOCK, DISPLAY_DATA);
```

**2. The buttons and the callback.** Above `setup()`, add code that reads three
push buttons and passes each press to `ui_dispatch()`, and the function the
**Units** item calls:

<!-- board: above-setup -->
```cpp
// Three push buttons, each wired between its pin and GND.
struct push_button {
    uint8_t pin;
    u8g2gl_event_t event;
    bool down;
    uint32_t changed_ms;
};

static push_button buttons[] = {
    {32, U8G2GL_EVENT_BUTTON_PREV, false, 0},
    {33, U8G2GL_EVENT_BUTTON_NEXT, false, 0},
    {25, U8G2GL_EVENT_BUTTON_PRESS, false, 0},
};

// Sends one event per press. A change within 30 ms of the last is contact bounce.
static void read_buttons() {
    const uint32_t now = millis();
    for (push_button& button : buttons) {
        const bool down = digitalRead(button.pin) == LOW;
        if (down == button.down || now - button.changed_ms < 30) {
            continue;
        }
        button.down = down;
        button.changed_ms = now;
        if (down) {
            ui_dispatch(button.event);
        }
    }
}

// The Units item was pressed: switch to the other units.
static ui_units_t units = UI_UNITS_METRIC;

void on_units_pressed(u8g2gl_obj&, u8g2gl_trigger_t) {
    units = units == UI_UNITS_METRIC ? UI_UNITS_IMPERIAL : UI_UNITS_METRIC;
    ui_set_units(units);
}
```

The pins are an example: use the ones you wired.

**3. The start values.** At the end of `setup()`, set up the pins and give the
bar a value:

<!-- board: end-of-setup -->
```cpp
    for (const push_button& button : buttons) {
        pinMode(button.pin, INPUT_PULLUP);
    }
    ui_set_brightness(70);
```

**4. The loop.** Read the buttons each time round:

<!-- board: loop -->
```cpp
void loop() {
    read_buttons();
    ui_handler(display);
}
```

Press **Verify**, then **Upload**.

**Why:** the ring, the events and the screens are already in the generated
code. A press goes in through `ui_dispatch()`, and the UI moves focus, changes
screen, toggles the switch or calls `on_units_pressed()`.

**Gotchas:**

- **Nothing changes the panel's brightness yet.** The bar shows the number you
  set, and the switch sets `auto_brightness`. What they do to the hardware is
  your firmware's to write.

### PlatformIO

The same, with `--platformio` in place of `--arduino`.

If you started with `init --platformio`, only run `u8g2gl generate` in the
`settings` folder. If you started with plain `init`, move the project across, with
the designer stopped:

```bash
u8g2gl init settings_pio --platformio
rm -r settings_pio/src/u8g2gl
cp -R settings settings_pio/src/u8g2gl
cd settings_pio
u8g2gl generate
```

Make the same four changes in `src/main.cpp`. Then build with `pio run`, and upload with
`pio run --target upload`.

## What you learned

- A project has as many **screens** as it needs; `<screen_load_event>` and
  `<screen_back_event>` move between them, and Back remembers the focus.
- A **focus ring** is the explicit, ordered list input moves along. A screen
  without one ignores input. A **focus_style** draws the focused element.
- An **arc** is drawn clockwise from its start angle to its end angle, in
  degrees from 3 o'clock.
- An **event** fires on a trigger; `<event_cb>` calls C++ your firmware
  defines.
- An **enum** subject has named values and becomes a C++ enum; it's made in
  `globals.xml`'s Subjects table.
- A **condition** hides or disables an element while a subject compares true.
- A **constant** is a build-time name for a number.
- The **input preview** runs the menu on the canvas, without your C++.

## Next

[Tutorial 4](04-layout-cpp-widget.md) makes a **layout + C++** widget: a list
whose rows your firmware fills at run time, with a class of your own that
handles them.
