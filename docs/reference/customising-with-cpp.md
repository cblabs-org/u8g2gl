# Customise with C++

Most of what a screen does needs no C++ of your own: you design it, bind it to
values, and your sketch sets the values. This page is for the rest. It shows how
to change an element from your sketch, what C++ can't do, and what to do instead.

It assumes you have finished [tutorial 1](../tutorials/01-first-screen.md) and
have a sketch that runs.

- [Which way to use](#which-way-to-use)
- [Reaching an element](#reaching-an-element)
- [Recipes](#recipes): text, position, hiding, styles, screens, drawing, long jobs
- [What you can't do, and what to do instead](#what-you-cant-do-and-what-to-do-instead)
- [What each way costs](#what-each-way-costs)

## Which way to use

Start at the top and stop at the first one that fits. **Binding is the usual
answer.**

| You want to | Use | Typical cost on an ESP32 |
|---|---|---|
| Show a value that changes: a number, some words, on or off | **Bind it.** Declare the value in the design, bind the element to it, and call `ui_set_<value>()` ([bindings](attributes.md#bindings), [conditions](attributes.md#conditions)) | 350 bytes of flash, 40 of RAM |
| Change something no binding covers, such as the words on a label you did not bind, or a position your sketch works out | **Call the element by its name:** `ui_main_status.set_text("Ready")` | Under 150 bytes of flash, no RAM |
| Change how an element looks: inverted, another font, a border | **Apply a style:** `ui_main_status.apply_style(ui_style_alert)` | 200 bytes of flash, no RAM |
| Do something when a button is pressed | **Handle an event:** `<event_cb>` in the design, and a function in your sketch ([events](attributes.md#events)) | 24 bytes of flash, once your design has buttons |
| Draw something no element draws | **Write a widget class** ([recipe](#draw-something-of-your-own)) | 450 bytes of flash, 28 of RAM, for a small one |

A bound element looks after itself. It redraws when its value changes, it is
right as soon as its screen appears, and you can try it in the designer with
sample values. The other four need code that runs at the right moment.

[What each way costs](#what-each-way-costs) says what those figures measure.

## Reaching an element

`u8g2gl generate` writes `ui.hpp`, which your sketch already includes. It gives
your sketch these names:

| In the design | In your sketch |
|---|---|
| The element `status` on the screen `main` | `ui_main_status` |
| The screen `main` | `ui_screen_main` |
| The value `temperature` in `globals.xml` | `ui_set_temperature()` |
| The style `alert` in `globals.xml` | `ui_style_alert` |

**The element's class must be included.** `ui.hpp` only says that the classes
exist. The line `#include <u8g2gl.h>` in your sketch brings in every built-in
one. A widget of your own needs its own header too:
`#include "src/u8g2gl/widgets/wd_gauge/wd_gauge.hpp"`. If it is missing, the
compiler says something like `invalid use of incomplete type`.

**Some elements have no name to call:**

- **Plain shapes:** lines, boxes, circles, arcs and the like. They are drawn
  straight to the display, and there is nothing in memory to change. You can
  still bind them.
- **Elements inside a layout widget.** You get the widget as a whole, so you can
  move it or hide it. Its parts are its own business.

**Wait for `ui_init()`.** It sets up every element, so change them only after it
has run in `setup()`. After that, you can change an element on any screen, even
one that is not showing.

**You don't need to ask for a redraw.** Every call on this page that changes
what an element shows also marks it as changed. The next `ui_handler(display)`
in your `loop()` draws it.

## Recipes

### The project the recipes use

The recipes change a small boiler display. To follow along, make a sketch for
it:

```bash
u8g2gl init boiler --arduino --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C
cd boiler
```

Then replace or add these three files, and run `u8g2gl generate`.

`src/u8g2gl/globals.xml`:

<!-- sample: src/u8g2gl/globals.xml -->
<!-- check: globals -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<globals>
    <subjects>
        <int name="temperature" value="20" />
        <int name="progress" />
        <bool name="heating" />
    </subjects>
    <fonts>
        <builtin name="u8g2_font_6x10_tr" />
    </fonts>
    <styles>
        <style name="alert" invert="true" />
        <style name="selected" invert="true" />
    </styles>
</globals>
```

`src/u8g2gl/screens/screen_details.xml`:

<!-- sample: src/u8g2gl/screens/screen_details.xml -->
<!-- check: screen -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<screen name="details">
    <view>
        <u8g2gl_label name="maker" x="0" y="0" width="128" height="10" font="u8g2_font_6x10_tr" text="Larkspur boiler" />
        <u8g2gl_label name="service" x="0" y="16" width="128" height="10" font="u8g2_font_6x10_tr" text="Service due in May" />
    </view>
</screen>
```

`src/u8g2gl/screens/screen_main.xml`:

<!-- sample: src/u8g2gl/screens/screen_main.xml -->
<!-- check: screen -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<screen name="main">
    <view>
        <u8g2gl_label name="status" x="0" y="0" width="128" height="10" font="u8g2_font_6x10_tr" text="Ready" />
        <u8g2gl_hline name="rule" x="0" y="12" width="128" />
        <u8g2gl_label name="reading" x="0" y="16" width="60" height="12" font="u8g2_font_6x10_tr" bind_text="temperature" bind_text_fmt="%d C" />
        <u8g2gl_label name="flame" x="70" y="16" width="58" height="12" font="u8g2_font_6x10_tr" text="Heating">
            <bind_flag_if_eq subject="heating" ref_value="false" flag="hidden" />
        </u8g2gl_label>
        <u8g2gl_progress_bar name="bar" x="0" y="32" width="128" height="10" bind_value="progress" />
        <u8g2gl_button name="details" x="0" y="50" width="60" height="14" font="u8g2_font_6x10_tr" text="Details" focus_style="selected">
            <screen_load_event trigger="press" screen="details" />
        </u8g2gl_button>

        <focus_ring wrap="true">
            <focus name="details" />
        </focus_ring>
    </view>
</screen>
```

Open `boiler.ino` and replace each `FILL_IN_PIN`, as in
[tutorial 1](../tutorials/01-first-screen.md#arduino-ide). `U8X8_PIN_NONE` keeps
U8G2's own choice.

**Where the code goes:** put each recipe's code above `setup()`. Each one then
says what to call, and where. A recipe that shows a `loop()` replaces the one in
the sketch. The recipes use different names, so you can keep several at once.

### Change the text of a label

For words that never change, pass them in quotes:

<!-- sample: samples/fixed_text.inc -->
```cpp
void show_ready() {
    ui_main_status.set_text("Ready");
}
```

For words you build, keep them in a buffer that stays put:

<!-- sample: samples/built_text.inc -->
```cpp
static char status_text[24];  // static: the label reads it every time it draws

void show_minutes(int minutes) {
    snprintf(status_text, sizeof(status_text), "%d min left", minutes);
    ui_main_status.set_text(status_text);
    ui_main_status.refresh_text();  // the same buffer, with new words in it
}
```

**Try it:** call `show_minutes(5);` at the end of `setup()`.

- **`set_text()` does not copy the words.** It remembers where they are. A buffer
  inside a function is gone when the function ends, and the label then draws
  whatever took its place. That is why this one is `static`.
- **`refresh_text()` is for a buffer you write to again.** The label sees the
  same buffer as before and would not know that the words changed.
- **A button has no `refresh_text()`.** Call its `set_text()` again instead.
- **Is the label bound?** Then this shows nothing. Set the value instead: see
  [the limits](#what-you-cant-do-and-what-to-do-instead).

### Move and resize an element

<!-- sample: samples/move.inc -->
```cpp
void make_room_for_icon() {
    ui_main_status.set_x(20);   // 20 pixels in from the left of the screen
    ui_main_status.set_w(108);  // and narrower, so it still ends at the right edge
}

void take_whole_width() {
    ui_main_status.set_coords(0, 0, 128, 10);  // x, y, width, height
}
```

**Try it:** call `make_room_for_icon();` at the end of `setup()`.

- `set_y()` and `set_h()` do the other two.
- Positions are always counted from the top left of the screen, even for an
  element inside a container.
- Moving a container moves what is inside it, as long as its screen is showing.
  Show the screen first, then move the container.

### Hide or disable an element

<!-- sample: samples/hide.inc -->
```cpp
void set_locked(bool locked) {
    ui_main_bar.set_hidden(locked);        // not drawn at all
    ui_main_details.set_disabled(locked);  // drawn, but it can't be selected
}
```

**Try it:** call `set_locked(true);` at the end of `setup()`. The bar goes, and
the button is no longer highlighted. `set_locked(false);` brings the bar back.

- Hiding an element hides everything inside it.
- If a value decides whether an element shows, let the design do it with a
  [condition](attributes.md#conditions), as `flame` does. Use one way or the
  other for an element, not both.

### Switch to an alert style and back

Declare the style in `globals.xml`, as `alert` is above. Then:

<!-- sample: samples/alert.inc -->
```cpp
void set_boiler_temperature(int celsius) {
    ui_set_temperature(celsius);  // the bound label shows the number
    if (celsius >= 75) {
        ui_main_reading.apply_style(ui_style_alert);
    } else {
        ui_main_reading.clear_style();  // back to how it was designed
    }
}
```

**Try it:** call `set_boiler_temperature(80);` at the end of `setup()`, then try
`60`.

- The style goes over the element's own look. Only what the style sets changes,
  so here the font stays.
- You can call this as often as you like. Applying the style an element already
  has does nothing.
- An element has one applied style. Applying another replaces it.

You can also write a style in the sketch. `constexpr` keeps it in flash:

<!-- sample: samples/sketch_style.inc -->
```cpp
static constexpr u8g2gl_style kFramed = u8g2gl_style()
    .with_align(U8G2GL_ALIGN_CENTER)
    .with_border(true);

void frame_status() {
    ui_main_status.apply_style(kFramed);
}
```

### Work out a style while the sketch runs

When there are too many combinations to declare one by one, keep a style in a
variable and change it:

<!-- sample: samples/variable_style.inc -->
```cpp
static u8g2gl_style reading_style;  // static: the label keeps using it

void mark_reading(bool too_hot, bool from_sensor) {
    reading_style.set_invert(too_hot);
    reading_style.set_border(from_sensor);
    ui_main_reading.apply_style(reading_style);  // apply it again after every change
}
```

**Try it:** call `mark_reading(false, true);` at the end of `setup()`.

- Changing the variable changes nothing on screen until you apply it again.
- It uses 20 bytes of RAM. A declared style uses none, so if there are only two
  or three looks, declare them.
- It is still the element's one applied style: it replaces `alert`, and `alert`
  replaces it.

### Change screen

A button can change screen with no C++ at all: the `details` button does, once
your sketch [reads your buttons](../tutorials/03-settings-menu.md#the-c-your-firmware-gets).
To change screen from your own code:

<!-- sample: samples/screens_loop.inc -->
```cpp
void loop() {
    static uint32_t changed_ms = 0;
    if (millis() - changed_ms >= 3000) {  // every three seconds
        changed_ms = millis();
        if (!u8g2gl_screen_back()) {               // go back, if there is a way back
            u8g2gl_screen_load(&ui_screen_details);  // otherwise, go on
        }
    }
    ui_handler(display);
}
```

- `u8g2gl_screen_load()` remembers the screen you leave.
  `u8g2gl_screen_back()` returns to it, or returns `false` if there is none. It
  remembers up to four.
- To jump home and forget the way back, call
  `u8g2gl_set_active_screen(&ui_screen_main);` and then
  `u8g2gl_screen_stack_clear();`.

### Draw something of your own

A widget class draws whatever U8G2 can draw. You place it in a design like any
other element. This one is a gauge, and it takes four new files.

`src/u8g2gl/widgets/wd_gauge/wd_gauge.xml` tells U8G2GL what the widget takes:

<!-- sample: src/u8g2gl/widgets/wd_gauge/wd_gauge.xml -->
<!-- check: widget -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_gauge" extends="u8g2gl_obj">
    <api label="Gauge" description="A frame that fills from the left.">
        <prop name="level" type="int" default="0" setter="set_level" help="How full it is, 0 to 100." />
    </api>
</widget>
```

`src/u8g2gl/widgets/wd_gauge/wd_gauge.hpp` is its class:

<!-- sample: src/u8g2gl/widgets/wd_gauge/wd_gauge.hpp -->
```cpp
#ifndef WD_GAUGE_HPP
#define WD_GAUGE_HPP

#include "core/u8g2gl_obj.h"

class wd_gauge : public u8g2gl_obj {
public:
    void set_level(int32_t level);          // 0 to 100
    void render(U8G2& display) override;    // draws it

private:
    int32_t level_ = 0;
};

#endif
```

`src/u8g2gl/widgets/wd_gauge/wd_gauge.cpp` does the drawing:

<!-- sample: src/u8g2gl/widgets/wd_gauge/wd_gauge.cpp -->
```cpp
#include <U8g2lib.h>  // for the drawing calls
#include "wd_gauge.hpp"

void wd_gauge::set_level(int32_t level) {
    if (level < 0) level = 0;
    if (level > 100) level = 100;
    if (level == level_) return;
    level_ = level;
    mark_dirty();  // tells ui_handler() there is something new to draw
}

void wd_gauge::render(U8G2& display) {
    display.setDrawColor(1);
    display.drawFrame(get_x(), get_y(), get_w(), get_h());
    const int32_t filled = (get_w() - 4) * level_ / 100;
    if (filled > 0) {
        display.drawBox(get_x() + 2, get_y() + 2, filled, get_h() - 4);
    }
}
```

`src/u8g2gl/screens/screen_gauge.xml` puts one on a screen:

<!-- sample: src/u8g2gl/screens/screen_gauge.xml -->
<!-- check: screen -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<screen name="gauge">
    <view>
        <u8g2gl_label name="caption" x="0" y="0" width="128" height="10" font="u8g2_font_6x10_tr" text="Oil tank" />
        <wd_gauge name="tank" x="0" y="16" width="128" height="20" level="50" />
    </view>
</screen>
```

Run `u8g2gl generate` again. In the sketch, add the class's header under the
line that includes `ui.hpp`:

<!-- sample: samples/gauge_include.inc -->
```cpp
#include "src/u8g2gl/widgets/wd_gauge/wd_gauge.hpp"
```

and this above `setup()`:

<!-- sample: samples/gauge.inc -->
```cpp
void show_tank(int percent) {
    ui_gauge_tank.set_level(percent);
    u8g2gl_screen_load(&ui_screen_gauge);
}
```

**Try it:** call `show_tank(75);` at the end of `setup()`.

- **`render()` draws and nothing else.** It draws at the element's own place:
  use `get_x()`, `get_y()`, `get_w()` and `get_h()`. Anything outside that box is
  cut off. You may change the font or colour without putting them back.
- **Call `mark_dirty()` when what you draw changes.** Without it, the screen
  keeps the old picture until something else changes.
- **The designer runs this class,** so you see your own drawing on the canvas.
- For a widget made of ordinary elements plus a class, see
  [tutorial 4](../tutorials/04-layout-cpp-widget.md). For everything a widget can
  take, see [project files](project-files.md#widgets).

### Keep drawing during a long job

Nothing is drawn while your code is busy, because `ui_handler()` is waiting its
turn. The best answer is to do a little of the job on each pass of `loop()`:

<!-- sample: samples/long_job.inc -->
```cpp
static int job_step = -1;  // -1: no job is running

void start_job() {
    job_step = 0;
    ui_main_status.set_text("Working");
}

void run_job() {
    if (job_step < 0) {
        return;
    }
    delay(200);  // one tenth of the job: put your own work here
    ++job_step;
    ui_set_progress(job_step * 10);
    if (job_step == 10) {
        job_step = -1;
        ui_main_status.set_text("Done");
    }
}
```

<!-- sample: samples/long_job_loop.inc -->
```cpp
void loop() {
    run_job();
    ui_handler(display);
}
```

**Try it:** call `start_job();` at the end of `setup()`.

If you can't split the job up like that, draw between its parts yourself:

<!-- sample: samples/blocking_job.inc -->
```cpp
void run_job_in_one_go() {
    for (int part = 1; part <= 10; ++part) {
        delay(200);  // one tenth of the job
        ui_set_progress(part * 10);
        ui_handler(display);
    }
}
```

Call that from `setup()` or `loop()`, after the first screen is active. Don't call
it from a timer or from a function that runs when a value changes: `ui_handler()`
is already running then, and must not be started twice. If a button starts the
job, let its function call `start_job()`, and do the work in `loop()`.

## What you can't do, and what to do instead

| You can't | Because | Do this instead |
|---|---|---|
| Set one style property on an element: `ui_main_status.set_font(…)` | An element keeps a style, not its parts. The line does not compile, and the error says what to do | [Apply a style](#switch-to-an-alert-style-and-back) that sets that one property |
| Have two styles applied to one element | The second replaces the first | Declare one style that sets both, or [work one out](#work-out-a-style-while-the-sketch-runs) |
| Have the design change a style when a value changes | A condition can hide or disable an element, and nothing more | Apply the style from C++ where you set the value. Or put two elements in the same place, each with its own style, and [hide them in turn](attributes.md#conditions) |
| Change a bound label with `set_text()` | The value it is bound to always wins. Your words are never shown | Set the value: `ui_set_…()`. Or don't bind that label |
| Move a bound element for good | `set_x()` moves an element with `bind_x`, but it goes back the next time the value changes. The same goes for `y`, width and height | Set the value it is bound to. Or don't bind it |
| Hide an element from C++ when a condition also hides it | They share one switch, and the last to touch it wins. Your `set_hidden()` lasts until the condition's value next changes | Leave it to the condition, with one value that your sketch works out from both reasons |
| Pass `set_text()` words that won't last | It remembers where they are. It does not copy them | Use quotes or a `static` buffer, or bind the label to a string value, which does copy |
| Call an element inside a layout widget | Only the widget itself gets a name in `ui.hpp` | Give the widget a [prop or binding](project-files.md#widgets) for it, or [give the widget a class](../tutorials/04-layout-cpp-widget.md) |
| Call a line, box, circle or other plain shape | It is only drawn. There is no object to call | Bind it, or [draw it in a widget class](#draw-something-of-your-own) |
| Add an element to a screen while the sketch runs | A screen's list of elements is fixed when you generate | Place the element in the design with `hidden="true"`, and show it with `set_hidden(false)`. For a number of things you can't know, draw them in a widget class |
| Add a binding while the sketch runs | Room is set aside for the design's bindings and no more. A `bind_…()` call returns `false` and does nothing | Declare the binding in the design |
| Make a plain label scroll | A label that never scrolls leaves the scrolling code out | Set a scrolling `long_mode` in the design. C++ can then [turn it off and on](optional-features.md#scrolling-labels) |
| Choose which element is selected | There is no call for it | Move there with `ui_dispatch(U8G2GL_EVENT_BUTTON_NEXT)`. Or change the order of the [focus ring](attributes.md#focus-ring): the first one is selected when its screen loads |
| Try your sketch's code in the designer | The designer runs your widgets' classes, and not your sketch | Use [sample values](project-files.md#sample-sets) for what the sketch would set. Put drawing in a widget class |
| Edit the files in `generated/` | The next `u8g2gl generate` writes them again | Keep your code in the sketch and in `widgets/` |
| Change the screen from an interrupt or another task | Nothing stops two of them changing it at once | Set a `volatile` flag there. Check the flag in `loop()`, and change the screen there |

## What each way costs

Little enough that you can choose by what fits, not by size. These are the bytes
each one added to the boiler display on this page, on an ESP32:

| Added to the sketch | Flash | RAM |
|---|---:|---:|
| A number shown by a binding: the value, the binding and one call to set it | 348 | 40 |
| The same number shown without one: a buffer, `snprintf()`, `set_text()` and `refresh_text()` | 232 | 8 |
| One `set_text("Go")` | 36 | 0 |
| The [move](#move-and-resize-an-element) recipe | 128 | 0 |
| One `apply_style(ui_style_alert)` | 188 | 0 |
| The [alert](#switch-to-an-alert-style-and-back) recipe | 284 | 0 |
| The [variable style](#work-out-a-style-while-the-sketch-runs) recipe | 204 | 20 |
| An `<event_cb>` and an empty function for it | 24 | 0 |
| The [gauge](#draw-something-of-your-own): its class, and one on the main screen | 444 | 28 |

- **The first use of each one costs the most.** The next style you apply shares
  the code that the first one brought in.
- **The first button costs more.** A design with no focus ring leaves out all the
  code for moving between elements and pressing them. Bringing it in takes 1720
  bytes of flash and 40 of RAM on an ESP32
  ([optional features](optional-features.md#focus-and-input)).
- **Declared styles use no RAM,** however many you have.
- **The display's own buffer is far bigger than any of this:** 1024 bytes of RAM
  for a 128×64 display.

**How it was measured** (2026-12-25, runtime 0.29.10, U8G2 2.36.18): the sketch
was built with and without each addition, for the **ESP32 Dev Module**, with the
Arduino IDE's own command-line builder and Espressif's ESP32 core 3.3.8. Flash is
the difference between the two sizes it reports. RAM is the size of what was
added, read from the finished program, because the reported total only moves in
steps of 16 bytes. Another board, or another version, will differ a little.
