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
| Show a value that changes: a number, some words, on or off | **Bind it.** Declare the value in the design, bind the element to it, and call `ui_set_<value>()` ([bindings](attributes.md#bindings), [conditions](attributes.md#conditions)) | About 400 bytes of flash and 40 of RAM for a number |
| Change something no binding covers, such as the words on a label you did not bind, or a position your sketch works out | **Call the element by its name:** `ui_main_status.set_text("Ready")` | 50 to 200 bytes of flash. No RAM, unless you keep a buffer |
| Change how an element looks: inverted, another font, a border | **Apply a style:** `ui_main_status.apply_style(ui_style_alert)` | About 200 bytes of flash and no RAM. A new font adds its own size |
| Do something when a button is pressed | **Handle an event:** `<event_cb>` in the design, and a function in your sketch ([events](attributes.md#events)) | 24 bytes of flash, once your design has buttons |
| Draw something no element draws, such as a [graph](#draw-a-graph-of-readings) | **Write a widget class** ([recipe](#draw-something-of-your-own)) | About 1100 bytes of flash and 105 of RAM for a small one on a screen of its own |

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
| The value `temperature` in `globals.xml` | `ui_set_temperature()` and `ui_get_temperature()` |
| The style `alert` in `globals.xml` | `ui_style_alert` |

A comment above each element in `ui.hpp` says what it is, and which values it
follows. Change those through their `ui_set_…()`.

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
        <series name="history" type="int16" length="120" />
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
        <u8g2gl_label name="status" x="0" y="0" width="128" height="14" font="u8g2_font_6x10_tr" text="Ready" />
        <u8g2gl_hline name="rule" x="0" y="15" width="128" />
        <u8g2gl_label name="reading" x="0" y="18" width="60" height="12" font="u8g2_font_6x10_tr" bind_text="temperature" bind_text_fmt="%d C" />
        <u8g2gl_label name="flame" x="70" y="18" width="58" height="12" font="u8g2_font_6x10_tr" text="Heating">
            <bind_flag_if_eq subject="heating" ref_value="false" flag="hidden" />
        </u8g2gl_label>
        <u8g2gl_progress_bar name="bar" x="0" y="34" width="128" height="10" bind_value="progress" />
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
the sketch.

**One at a time:** you can keep every recipe's code in the sketch, because they
all use different names. But take out the last recipe's **Try it** line before you
add the next one. Together they get in each other's way: one may leave you on
another screen, where you can't see what the next one does.

### Change the text of a label

**Check first that the label isn't bound.** If it has a `bind_text`, as `reading`
does, `set_text()` shows nothing and gives no error. Set the value it is bound to
instead: `ui_set_temperature(21);`.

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

### Read a value back

Your sketch need not keep its own copy of a value. Each one has a `ui_get_…()`
beside its `ui_set_…()`:

<!-- sample: samples/read_value.inc -->
```cpp
void one_degree_warmer() {
    ui_set_temperature(ui_get_temperature() + 1);
}
```

**Try it:** call `one_degree_warmer();` at the end of `setup()`. The reading goes
from 20 to 21.

- **It includes what the user did.** A slider or a switch bound to a value sets
  it, so this is how to find out what was chosen.
- **A string's is a pointer to the words as they are now.** Copy them if you need
  them after the value next changes.
- **An enum's is its own type,** such as `ui_mode_t`, so you can use it in a `switch`.
- **A series has none.** It holds many readings: call `.get(i)` on its
  `ui_subject_…` instead.
- **Your sketch is not told when a value changes.** Look at it in `loop()`, or
  give the control an [event](attributes.md#events) that calls your function.

### Move and resize an element

<!-- sample: samples/move.inc -->
```cpp
void make_room_for_icon() {
    ui_main_status.set_x(20);   // 20 pixels in from the left of the screen
    ui_main_status.set_width(108);  // and narrower, so it still ends at the right edge
}

void take_whole_width() {
    ui_main_status.set_coords(0, 0, 128, 14);  // x, y, width, height
}
```

**Try it:** call `make_room_for_icon();` at the end of `setup()`.

- `set_y()` and `set_height()` do the other two.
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
  other for an element, not both: `set_hidden()` lasts only until the value
  behind one of its conditions changes. For a reason of your own, add a second
  condition on a value you set. An element is hidden while any condition holds.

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

### Write a style in the sketch

A style doesn't have to be in the design. This is how to give an element another
font:

<!-- sample: samples/font_style.inc -->
```cpp
static constexpr u8g2gl_style kBold = u8g2gl_style().with_font(u8g2_font_6x13B_tr);

void embolden_status() {
    ui_main_status.apply_style(kBold);
}
```

**Try it:** call `embolden_status();` at the end of `setup()`.

`constexpr` keeps the style in flash. You can use any of
[U8G2's fonts](https://github.com/olikraus/u8g2/wiki/fntlistall), and each one you
use adds its own size to the flash. Text that is taller than the element is cut
off, so check that the font fits.

A style can set several things, one after another:

<!-- sample: samples/frame_style.inc -->
```cpp
static constexpr u8g2gl_style kFramed = u8g2gl_style()
    .with_align(U8G2GL_ALIGN_CENTER)
    .with_border(1);

void frame_status() {
    ui_main_status.apply_style(kFramed);
}
```

**Try it:** call `frame_status();` at the end of `setup()`.

**A border does not make room for itself.** It is drawn on the element's own
outermost pixels, and the text stays where it was:

- **Above and below,** make the element taller. `status` is 14 pixels high for a
  font that needs 9, so the frame stands clear of the letters. At 10 pixels high,
  it would touch them.
- **At the sides,** centre the text. The frame is drawn over the first column of
  text that starts at the left edge.

These are all the things a style can set. Use `with_…()` to build a constant, and
`set_…()` to change a variable:

| To build | To change | Takes |
|---|---|---|
| `with_font()` | `set_font()` | A font: `u8g2_font_6x13B_tr` |
| `with_invert()` | `set_invert()` | `true` or `false` |
| `with_border()` | `set_border()` | How wide the border is, in pixels: `0` for none. A button and a progress bar have one of 1 until a style says `0` |
| `with_radius()` | `set_radius()` | How round the corners are, in pixels |
| `with_padding()` | `set_padding()` | Space beside the text of a left or right aligned button, in pixels. A label ignores it |
| `with_align()` | `set_align()` | `U8G2GL_ALIGN_LEFT`, `U8G2GL_ALIGN_CENTER` or `U8G2GL_ALIGN_RIGHT` |
| `with_valign()` | `set_valign()` | `U8G2GL_VALIGN_TOP`, `U8G2GL_VALIGN_CENTER` or `U8G2GL_VALIGN_BOTTOM`. Labels and glyphs only |
| `with_draw_color()` | `set_draw_color()` | `U8G2GL_COLOR_1`, `U8G2GL_COLOR_0` or `U8G2GL_COLOR_XOR` |
| `with_font_mode()` | `set_font_mode()` | `U8G2GL_FONT_MODE_SOLID` or `U8G2GL_FONT_MODE_TRANSPARENT` |
| `with_bitmap_mode()` | `set_bitmap_mode()` | `U8G2GL_BITMAP_MODE_SOLID` or `U8G2GL_BITMAP_MODE_TRANSPARENT` |

[Common attributes](elements/common.md#styles) says what each one does.

### Work out a style while the sketch runs

When there are too many combinations to declare one by one, keep a style in a
variable and change it:

<!-- sample: samples/variable_style.inc -->
```cpp
static u8g2gl_style reading_style;  // static: the label keeps using it

void mark_reading(bool too_hot, bool from_sensor) {
    reading_style.set_invert(too_hot);
    reading_style.set_border(from_sensor ? 1 : 0);
    // Centred, the number stands clear of the border's left side.
    reading_style.set_align(from_sensor ? U8G2GL_ALIGN_CENTER : U8G2GL_ALIGN_LEFT);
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

### Do something when a screen opens

Name a function on the screen, in its file or in the designer with nothing
selected, under **Opening and closing**:

<!-- check: none (part of a screen file) -->
```xml
<screen name="details" on_open="start_reading" on_close="stop_reading">
```

Then write both in your sketch:

<!-- sample: samples/screen_functions.inc -->
```cpp
static bool reading = false;

void start_reading(u8g2gl_screen&) {
    ui_set_progress(0);  // in the first picture of the screen
    reading = true;      // loop() does the work
}

void stop_reading(u8g2gl_screen&) {
    reading = false;
}
```

- **Opening comes before the screen is first drawn,** so what you set is there from
  the start. Coming back to a screen opens it again.
- **Don't wait in one.** The display keeps its old picture until your function
  returns. Start the job here and [do it in `loop()`](#keep-drawing-during-a-long-job).
  For Wi-Fi, that is `WiFi.scanNetworks(true)`.
- **You need both functions as soon as the design names them,** or the sketch does
  not link.
- **To go to another screen instead,** call
  `u8g2gl_set_active_screen(&ui_screen_main);` in the opening function.

[Tutorial 5](../tutorials/05-ask-a-question.md) uses one to write a question.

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
    display.drawFrame(get_x(), get_y(), get_width(), get_height());
    const int32_t filled = (get_width() - 4) * level_ / 100;
    if (filled > 0) {
        display.drawBox(get_x() + 2, get_y() + 2, filled, get_height() - 4);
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

**Try it:** call `show_tank(75);` at the end of `setup()`. It leaves you on the
gauge screen, so take the line out again before you try a recipe that changes the
main one.

- **`render()` draws and nothing else.** It draws at the element's own place:
  use `get_x()`, `get_y()`, `get_width()` and `get_height()`. Anything outside that box is
  cut off. You may change the font or colour without putting them back.
- **Call `mark_dirty()` when what you draw changes.** Without it, the screen
  keeps the old picture until something else changes.
- **The designer runs this class,** so you see your own drawing on the canvas.
- For a widget made of ordinary elements plus a class, see
  [tutorial 4](../tutorials/04-layout-cpp-widget.md). For everything a widget can
  take, see [project files](project-files.md#widgets).

### Draw a graph of readings

A design can hold a list of readings, a [series](project-files.md#subjects-int-string-bool-time-enum-and-series),
and a widget class can draw it. The boiler's `history` is one: the last 120
temperatures. **For a line, bars or a trace, use the built-in
[chart](attributes.md#charts) instead:** it needs no C++. This is how to draw
something it does not. This graph takes four new files.

`src/u8g2gl/widgets/wd_graph/wd_graph.xml` says that it takes a series:

<!-- sample: src/u8g2gl/widgets/wd_graph/wd_graph.xml -->
<!-- check: widget -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_graph" extends="u8g2gl_obj">
    <api label="Graph" description="A line through the newest readings.">
        <prop name="highest" type="int" default="100" min="1" setter="set_highest" help="The reading at the top. The bottom is 0." />
        <bind name="bind_readings" type="series" setter="bind_readings" help="The readings to draw." />
    </api>
</widget>
```

`src/u8g2gl/widgets/wd_graph/wd_graph.hpp` is its class:

<!-- sample: src/u8g2gl/widgets/wd_graph/wd_graph.hpp -->
```cpp
#ifndef WD_GRAPH_HPP
#define WD_GRAPH_HPP

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_obj.h"

class wd_graph : public u8g2gl_obj {
public:
    void set_highest(int32_t highest);
    bool bind_readings(u8g2gl_series_base* readings);
    void render(U8G2& display) override;

private:
    static void on_readings(void* binding);

    u8g2gl_series_base* readings_ = nullptr;
    int32_t highest_ = 100;
};

#endif
```

`src/u8g2gl/widgets/wd_graph/wd_graph.cpp` watches the series and draws it:

<!-- sample: src/u8g2gl/widgets/wd_graph/wd_graph.cpp -->
```cpp
#include <U8g2lib.h>
#include "wd_graph.hpp"

void wd_graph::set_highest(int32_t highest) {
    highest_ = highest;
    mark_dirty();
}

bool wd_graph::bind_readings(u8g2gl_series_base* readings) {
    readings_ = readings;
    return add_value_binding(readings->changes(), U8G2GL_SUBJECT_INT, &wd_graph::on_readings);
}

void wd_graph::on_readings(void* binding) {
    if (u8g2gl_obj* graph = binding_object(binding)) {
        graph->mark_dirty();  // a reading arrived: draw again
    }
}

void wd_graph::render(U8G2& display) {
    if (readings_ == nullptr) return;
    display.setDrawColor(1);
    const int32_t count = readings_->get_count();
    const int32_t shown = count < get_width() ? count : get_width();
    const int32_t left = get_x() + get_width() - shown;  // the newest is at the right
    int32_t last_y = -1;                                 // no reading yet to draw from
    for (int32_t i = 0; i < shown; ++i) {
        int32_t reading = readings_->get(count - shown + i);
        if (reading == U8G2GL_NO_READING) {
            last_y = -1;  // a gap
            continue;
        }
        if (reading < 0) reading = 0;
        if (reading > highest_) reading = highest_;
        const int32_t y = get_y() + get_height() - 1 - reading * (get_height() - 1) / highest_;
        if (last_y < 0) {
            display.drawPixel(left + i, y);
        } else {
            display.drawLine(left + i - 1, last_y, left + i, y);
        }
        last_y = y;
    }
}
```

`src/u8g2gl/screens/screen_history.xml` puts one on a screen:

<!-- sample: src/u8g2gl/screens/screen_history.xml -->
<!-- check: screen -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<screen name="history">
    <view>
        <u8g2gl_label name="caption" x="0" y="0" width="128" height="10" font="u8g2_font_6x10_tr" text="Temperature" />
        <wd_graph name="graph" x="4" y="14" width="120" height="50" highest="80" bind_readings="history" />
    </view>
</screen>
```

Run `u8g2gl generate` again. In the sketch, add the class's header under the
line that includes `ui.hpp`:

<!-- sample: samples/graph_include.inc -->
```cpp
#include "src/u8g2gl/widgets/wd_graph/wd_graph.hpp"
```

and this above `setup()`:

<!-- sample: samples/graph.inc -->
```cpp
void record_temperature(int celsius) {
    ui_set_temperature(celsius);  // the number on the main screen
    ui_add_history(celsius);      // and one more point on the graph
}

void record_sensor_fault() {
    ui_add_history(U8G2GL_NO_READING);  // a gap in the line
}

void show_history() {
    for (int minute = 0; minute < 60; ++minute) {
        record_temperature(20 + minute);
    }
    u8g2gl_screen_load(&ui_screen_history);
}
```

**Try it:** call `show_history();` at the end of `setup()`. In your own sketch,
call `record_temperature()` once for each reading, from `loop()`.

- **A series holds a list, and a label shows one value.** To show the latest
  reading as a number too, keep an `<int>` beside the series and set both, as
  `record_temperature()` does.
- **Two graphs can share a series.** The readings are in RAM once.
- **In the designer,** open **Data** to give the series sample readings: type or
  paste them, or press **Fill…** and choose a wave. The canvas draws them with
  this class.

### Make a control the encoder can turn

A widget class can take part in [adjusting](attributes.md#adjusting-a-value): a
press starts it, next and previous then change its value instead of moving to
another element, and a press finishes. This one is a volume bar, and it takes
four new files.

`src/u8g2gl/widgets/wd_volume/wd_volume.xml` says that input changes its value:

<!-- sample: src/u8g2gl/widgets/wd_volume/wd_volume.xml -->
<!-- check: widget -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<widget name="wd_volume" extends="u8g2gl_obj">
    <api label="Volume" description="A bar that next and previous turn up and down.">
        <prop name="level" type="int" default="5" setter="set_level" help="How loud it starts, 0 to 10." />
        <event name="value_changed" help="A step changed the level." />
    </api>
</widget>
```

`src/u8g2gl/widgets/wd_volume/wd_volume.hpp` is its class:

<!-- sample: src/u8g2gl/widgets/wd_volume/wd_volume.hpp -->
```cpp
#ifndef WD_VOLUME_HPP
#define WD_VOLUME_HPP

#include "core/u8g2gl_obj.h"

class wd_volume : public u8g2gl_obj {
public:
    void set_level(int32_t level);          // 0 to 10
    int32_t get_level() const { return level_; }
    void render(U8G2& display) override;
    bool on_adjust_input(u8g2gl_adjust_t what) override;

private:
    int32_t level_ = 5;  // the default in the widget file
};

#endif
```

`src/u8g2gl/widgets/wd_volume/wd_volume.cpp` answers each step and draws it:

<!-- sample: src/u8g2gl/widgets/wd_volume/wd_volume.cpp -->
```cpp
#include <U8g2lib.h>
#include "wd_volume.hpp"

void wd_volume::set_level(int32_t level) {
    if (level < 0) level = 0;
    if (level > 10) level = 10;
    if (level == level_) return;
    level_ = level;
    mark_dirty();
}

bool wd_volume::on_adjust_input(u8g2gl_adjust_t what) {
    if (what == U8G2GL_ADJUST_START) return true;  // yes, it can be adjusted
    const int32_t before = level_;
    if (what == U8G2GL_ADJUST_UP) set_level(level_ + 1);
    if (what == U8G2GL_ADJUST_DOWN) set_level(level_ - 1);
    return level_ != before;  // true runs its value_changed events
}

void wd_volume::render(U8G2& display) {
    display.setDrawColor(1);
    display.drawFrame(get_x(), get_y(), get_width(), get_height());
    const int32_t filled = (get_width() - 4) * level_ / 10;
    if (filled > 0) {
        display.drawBox(get_x() + 2, get_y() + 2, filled, get_height() - 4);
    }
    if (is_focused() && !is_adjusting()) {  // selected, but next would leave it
        display.setDrawColor(2);
        display.drawBox(get_x(), get_y(), get_width(), get_height());
    }
}
```

`src/u8g2gl/screens/screen_sound.xml` puts one on a screen, in its focus ring:

<!-- sample: src/u8g2gl/screens/screen_sound.xml -->
<!-- check: screen -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<screen name="sound">
    <view>
        <wd_volume name="volume" x="0" y="0" width="128" height="14">
            <event_cb trigger="value_changed" callback="on_volume" />
        </wd_volume>
        <u8g2gl_button name="done" x="0" y="20" width="60" height="14" font="u8g2_font_6x10_tr" text="Done">
            <screen_back_event />
        </u8g2gl_button>

        <focus_ring>
            <focus name="volume" />
            <focus name="done" />
        </focus_ring>
    </view>
</screen>
```

Run `u8g2gl generate` again. In the sketch, add the class's header under the
line that includes `ui.hpp`:

<!-- sample: samples/volume_include.inc -->
```cpp
#include "src/u8g2gl/widgets/wd_volume/wd_volume.hpp"
```

and this above `setup()`:

<!-- sample: samples/volume.inc -->
```cpp
int volume = 5;

void on_volume(u8g2gl_obj&, u8g2gl_trigger_t) {
    volume = ui_sound_volume.get_level();
}
```

**Try it:** call `u8g2gl_screen_load(&ui_screen_sound);` at the end of
`setup()`, press, then turn. In the designer, **Preview input** does the same
without a board.

- **Answer `true` to `START` only.** That is the question; the rest are news.
  Ignore any kind you don't know, because a later version may add one.
- **Return whether the value changed.** At the end of the range nothing changes,
  so return `false`. The step is still used up: focus doesn't jump to the next
  element because someone turned too far.
- **Show the difference.** `is_adjusting()` is true while next and previous
  belong to this element. Here the bar stops being inverted.
- **To keep the old value until the press,** change only what you draw on `UP`
  and `DOWN`, write it on `FINISH`, and put the drawing back on `STOP`. `STOP`
  also comes when the element is hidden, or its screen is left.
- **For a control with only two states,** override `on_press_input()` instead:
  change the value and return `true`.

### What a widget class can use

These stay as they are until version 2.0:

- **The headers' places.** `#include "core/u8g2gl_obj.h"`,
  `"widgets/label/u8g2gl_label.h"` and the rest keep their folders and names.
  Two kinds are not for you and may change at any time: files ending in
  `_private.h`, and the `editor` folder.
- **Everything public** in those headers.
- **What `u8g2gl_obj` gives only to its own classes:**

| Name | What it is for |
|---|---|
| `x_`, `y_`, `w_`, `h_` | The element's place and size, the same as `get_x()` and the rest. Read them; to change one, call `set_x()` and the rest, which also redraw and move what is inside |
| `draws_inverted()`, `begin_inverted_box()` | Draw the focused look as the built-in elements do |
| `bound_text()` | The text a `bind_text` shows now |
| `add_value_binding()`, `binding_object()`, `binding_subject()`, `bound_value_subject()` | Write a `bind_` function of your own |
| `on_press_input()`, `on_adjust_input()` | Functions to override, to [change your value from a press or a turn](#make-a-control-the-encoder-can-turn) |
| `offer_child_event()` | Tell the widget this one is inside that something happened |
| `on_text_binding_changed()`, `on_size_changed()`, `on_font_changed()` | Functions to override, to throw away something you measured |

Leave `flags_` and `parent_index_` alone: `is_hidden()`, `set_hidden()` and the
rest are the way to them.

Write `override` after each function you override, so the compiler tells you if
its name is wrong. Don't start the name of a function of your own with `on_`: a
later version may add one of that name for you to override.

[Compatibility](compatibility.md) says what else stays the same.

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

A [spinner](attributes.md#showing-that-something-is-happening) turns while you do this.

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
| Set one style property on an element: `ui_main_status.set_font(…)` | An element keeps a style, not its parts. The line does not compile, and the error says what to do | [Apply a style](#write-a-style-in-the-sketch) that sets that one property |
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

Little enough that you can choose by what fits, not by size. Each row is the
boiler sketch as this page first sets it up, on an ESP32, with that one recipe's
code and its **Try it** line added and nothing else:

| Recipe | Its Try it line | Flash | RAM |
|---|---|---:|---:|
| [Fixed text](#change-the-text-of-a-label) | `show_ready();` | 52 | 0 |
| [Text you build](#change-the-text-of-a-label) | `show_minutes(5);` | 96 | 24 |
| [Move and resize](#move-and-resize-an-element) | `make_room_for_icon();` | 124 | 0 |
| [Hide and disable](#hide-or-disable-an-element) | `set_locked(true);` | 180 | 0 |
| [Alert style](#switch-to-an-alert-style-and-back) | `set_boiler_temperature(80);` | 348 | 0 |
| [Another font](#write-a-style-in-the-sketch) | `embolden_status();` | 1240 | 0 |
| [Centre and frame](#write-a-style-in-the-sketch) | `frame_status();` | 184 | 0 |
| [A style in a variable](#work-out-a-style-while-the-sketch-runs) | `mark_reading(false, true);` | 208 | 20 |
| [Change screen](#change-screen) | its `loop()` | 208 | 37 |
| [The gauge](#draw-something-of-your-own), on its own screen | `show_tank(75);` | 1072 | 105 |
| [The graph](#draw-a-graph-of-readings), on its own screen | `show_history();` | 1780 | 120 |
| [Long job](#keep-drawing-during-a-long-job) | `start_job();`, and its `loop()` | 264 | 4 |

- **The alert recipe sets a value as well as a style.** `ui_set_temperature()` is
  88 of its 348 bytes, because nothing in the sketch had set a value before.
- **Most of the font's 1240 bytes are the font.** Bigger fonts cost more.
- **A bound number costs 412 bytes of flash and 40 of RAM.** That is the sketch
  with `ui_set_temperature(21);` in `setup()`, compared with one where `reading`
  has `text="20 C"` in place of its two bindings, and there is no `temperature`
  value.
- **The graph's readings are not in its row.** The project has the `history` series
  from the start, and its 120 readings take 264 bytes of RAM.
- **An event costs 24 bytes of flash.** That is
  `<event_cb trigger="long_press" callback="on_held" />` on the `details` button,
  and an empty `on_held()` in the sketch. The first focus ring in a design costs
  much more, because it brings in the code for moving between elements and
  pressing them: about 1720 bytes of flash and 40 of RAM
  ([optional features](optional-features.md#focus-and-input)).
- **Two recipes together cost less than their sum,** because they share code.
- **The display's own buffer is far bigger than any of this:** 1024 bytes of RAM
  for a 128×64 display.

**How it was measured** (2026-12-25, runtime 0.29.10, U8G2 2.36.18): for the
**ESP32 Dev Module**, with the Arduino IDE's own command-line builder,
Espressif's ESP32 core 3.3.8, and `U8X8_PIN_NONE` for every pin. Flash is the
difference between the two sizes the build reports. RAM is the size of the
variables added, read from the finished program, because the reported total only
moves in steps of 16 bytes. Another board, or another version, will differ a
little.
