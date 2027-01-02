# U8G2GL for coding agents

U8G2GL turns XML screens into C++ that draws them with U8g2 on a monochrome
display. This guide and the `u8g2gl` command are all you need to build a screen,
look at it, and put it in an Arduino or PlatformIO project.

Install it with `npm install -g u8g2gl` (Node 22.12 or newer), or write
`npx u8g2gl` wherever this guide says `u8g2gl`.

## When to use it

Use it for screens whose values change, for several screens with buttons or an
encoder, or for a layout that must be changed and checked without a board.

Do not use it for one picture that never changes: call U8g2 yourself.
For a plain menu on a board with only a few KB of RAM, use
[MUI](https://github.com/olikraus/u8g2/wiki/muiref), which comes with U8g2.

## Ask first

Find these out before you write anything, in one message. Leave out what the
request or the project already tells you: `platformio.ini` names the board.

- **The display:** its controller and size, such as SSD1306 128x64, and whether it
  is wired by I2C or SPI.
- **The board,** and whether they use the Arduino IDE or PlatformIO.
- **What works it:** buttons, an encoder, or nothing.
- **What each screen shows,** what matters most on it, and the longest each value
  can be.

If the user does not know, suggest an answer, and say later that you assumed it.

## The loop

1. **Find the display's U8g2 name.** `find` searches; `display` confirms one.
2. **Start a project** with `init --arduino` or `init --platformio`.
3. **Write the XML.** Look up what you are about to use:
   `u8g2gl elements u8g2gl_label`, `u8g2gl fonts --height 8-12`.
4. **Check it** with `validate --json`. Fix every error and run it again: some
   checks run only once the earlier ones pass. Every command takes `--json`: one
   object on stdout, with what went wrong in `diagnostics`. Exit status 1 means
   the project or the work failed, 2 that you wrote the command wrongly.
5. **Draw it** with `render`, and **look at the PNG**. `validate` cannot tell you
   that text is cut off or that two elements overlap. Put right what you see.
6. **Show the user the picture.** If you cannot show an image, give the file's
   path. Say what you assumed.
7. **Offer the designer, then stop and wait for the answer,** as the next section
   says. Do this once, for the first draft, before you generate anything.
8. **Generate the C++** with `generate`.
9. **Edit the sketch**: pins, your values, your buttons. Compile. PlatformIO
   fetches the libraries itself. The Arduino IDE needs U8g2 from its Library
   Manager and [U8G2GL from a ZIP](https://github.com/cblabs-org/u8g2gl/blob/main/docs/reference/arduino-library.md).

After any change to the XML, repeat from step 4. Offer the designer again only for
a new screen, or when the user asks.

## Let the user adjust it

The designer shows the same files on a canvas, where the user can drag, resize and
restyle what you drafted. Ask: "Would you like to adjust this yourself in the
designer, or shall I go on and generate the code?" If they would:

1. **Start `design <folder> --json` in the background.** It opens their browser and
   runs until you stop it. Give them the `url` it prints too.
2. **Tell them** to save when they are done, with Ctrl+S or ⌘S, and then to tell you.
3. **Leave the project's files alone until they do.** If you both change a file,
   one of you loses work.
4. **Read every XML file again.** What they saved is the design now. Keep it, and
   make your later changes to the files as they are, never from memory.
5. **Carry on from step 4 of the loop,** and stop the designer when they have
   finished with it.

The designer can be reached only from the machine you run on. If the user's browser
is on another, as in a cloud session, say so and work from pictures. While it runs
it keeps a key in `.u8g2gl-design.lock`: add that name to `.gitignore`.

If your sandbox stops it writing outside the project, its status bar reads "build
failed". The canvas is still right, except for widgets with a C++ class, and the
**Run** test does not work. For those, ask to run `design` outside the sandbox.

## Choose the elements

`u8g2gl elements u8g2gl_list` shows what one takes, with an example.

| To show or set | Use |
|---|---|
| Text or a number | `u8g2gl_label`. Also `long_mode="wrap"`, `scale="2"`, `rotation` |
| A level | `u8g2gl_progress_bar` or `u8g2gl_gauge`, with `min_value` and `max_value` |
| On or off | `u8g2gl_switch`, `u8g2gl_checkbox` |
| A number the user changes | `u8g2gl_slider` by eye, `u8g2gl_spinbox` exactly |
| One of several options | `u8g2gl_radio`, `u8g2gl_selector`, or `u8g2gl_list` for a long menu |
| An arrow, a star | `u8g2gl_polygon` |

## Look up the display

```sh
u8g2gl find "SSD1306 128x64 i2c"
u8g2gl display U8G2_SSD1306_128X64_NONAME_F_HW_I2C
```

Ask for the exact display if you were not told it. Choose a name with `_F_` in it.

## Example 1: a data screen with a repeated row

A cold store: three rooms, each with a temperature and an alarm, and a message.

```sh
u8g2gl init coldstore --arduino --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C
```

| File | Whose |
|---|---|
| `coldstore/coldstore.ino` | Yours. `init` wrote a complete starter |
| `coldstore/src/u8g2gl/u8g2gl.xml` | Yours: the display |
| `coldstore/src/u8g2gl/globals.xml` | Yours: values, fonts, styles |
| `coldstore/src/u8g2gl/screens/screen_<name>.xml` | Yours: one for each screen |
| `coldstore/src/u8g2gl/widgets/<name>/<name>.xml` | Yours: elements you make |
| `coldstore/src/u8g2gl/generated/` | **Never edit.** `generate` rewrites it |

With `--platformio` the sketch is `src/main.cpp`; the rest is the same. `init`
has written `u8g2gl.xml`:

<!-- file: coldstore/src/u8g2gl/u8g2gl.xml -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<u8g2gl schema="1.2" name="coldstore" version="0.1.0">
    <targets>
        <target name="main">
            <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />
        </target>
    </targets>
</u8g2gl>
```

Replace `globals.xml`. A **subject** is a value your sketch sets while it runs. Its
`value` is what the screen starts with, and what `render` draws.

<!-- file: coldstore/src/u8g2gl/globals.xml -->
```xml
<globals>
    <subjects>
        <string name="room_1" value="Dairy" max_len="10" />
        <int name="temp_1" value="4" />
        <bool name="alarm_1" value="false" />
        <string name="room_2" value="Vegetables" max_len="10" />
        <int name="temp_2" value="7" />
        <bool name="alarm_2" value="false" />
        <string name="room_3" value="Freezer" max_len="10" />
        <int name="temp_3" value="-18" />
        <bool name="alarm_3" value="true" />
        <string name="message" value="Freezer door open for 4 minutes" max_len="60" />
        <int name="rooms" value="3" />
    </subjects>
    <fonts>
        <builtin name="u8g2_font_6x10_tf" />
        <builtin name="u8g2_font_helvB08_tf" />
    </fonts>
    <styles>
        <style name="body" font="u8g2_font_6x10_tf" />
        <style name="title" font="u8g2_font_helvB08_tf" align="center" />
    </styles>
</globals>
```

The row is a **widget**: an element made of others. Inside it, `$name` is what
the screen passed in.

<!-- file: coldstore/src/u8g2gl/widgets/room_row/room_row.xml -->
```xml
<widget name="room_row">
    <api label="Room row" description="One cold room: its name, temperature and alarm.">
        <prop name="room" type="subject" required="true" help="Its name, a string." />
        <prop name="temp" type="subject" required="true" help="Whole degrees, an int." />
        <prop name="alarm" type="subject" required="true" help="Whether it needs attention, a bool." />
    </api>
    <view>
        <u8g2gl_label name="room" x="0" y="0" width="70" height="#parent_height" style="body" bind_text="$room" />
        <u8g2gl_label name="temp" right="14" y="0" width="36" height="#parent_height" style="body"
                      align="right" bind_text="$temp" bind_text_fmt="%d°C" />
        <u8g2gl_label name="alarm" right="0" y="0" width="8" height="#parent_height" style="body" text="!">
            <bind_flag_if_eq subject="$alarm" ref_value="false" flag="hidden" />
        </u8g2gl_label>
    </view>
</widget>
```

<!-- file: coldstore/src/u8g2gl/screens/screen_main.xml -->
```xml
<screen name="main">
    <view>
        <u8g2gl_label name="title" x="0" y="0" width="#screen_width" height="13" style="title" text="Cold store" />
        <u8g2gl_hline name="rule" x="0" y="14" width="#screen_width" />
        <room_row name="row_1" x="0" y="17" width="#screen_width" height="10" room="room_1" temp="temp_1" alarm="alarm_1" />
        <room_row name="row_2" x="0" y="28" width="#screen_width" height="10" room="room_2" temp="temp_2" alarm="alarm_2" />
        <room_row name="row_3" x="0" y="39" width="#screen_width" height="10" room="room_3" temp="temp_3" alarm="alarm_3">
            <bind_flag_if_lt subject="rooms" ref_value="3" flag="hidden" />
        </room_row>
        <u8g2gl_label name="message" x="0" bottom="0" width="#screen_width" height="10" style="body"
                      bind_text="message" long_mode="scroll_circular" />
    </view>
</screen>
```

A condition works on a widget as on any element: here the third row goes when
`rooms` is below 3.

A set of samples draws the same screen with other values. Use one to try the
longest text and the largest number:

<!-- file: coldstore/src/u8g2gl/samples/worst.json -->
```json
{ "u8g2gl_samples": 1, "values": { "room_1": "WWWWWWWWWW", "temp_1": -188, "alarm_1": true } }
```

```sh
u8g2gl validate coldstore --json
u8g2gl render coldstore --out pictures
u8g2gl render coldstore --samples worst --out pictures/worst
u8g2gl generate coldstore
```

In `coldstore.ino`, set each `FILL_IN_PIN` to the board's pin, or to `U8X8_PIN_NONE`
for a reset or I2C pin that is the board's default. Hardware SPI (`HW_SPI` in the
name) always uses the board's own SPI clock and data pins: wire the display to
those; the sketch does not ask for them. Then replace `loop()`.
`read_temperature()` stands for your own sensor code:

<!-- replace loop(): coldstore/coldstore.ino -->
```cpp
int read_temperature(int room) { return room == 3 ? -18 : 4; }

void loop() {
    ui_set_temp_1(read_temperature(1));
    ui_set_temp_2(read_temperature(2));
    ui_set_temp_3(read_temperature(3));
    ui_set_alarm_3(read_temperature(3) > -15);
    ui_handler(display);
}
```

`generate` made a `ui_set_<subject>()` for each subject. Setting the value it
already has does nothing, so call them as often as you like. Call `ui_handler()`
every time round `loop()`, and do not `delay()`: it draws, scrolls text and runs
the clock.

## Example 2: a menu that opens a second screen

A kitchen timer: choose what to cook, and a second screen counts down.

```sh
u8g2gl init kitchen --platformio --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C
```

<!-- file: kitchen/src/u8g2gl/globals.xml -->
```xml
<globals>
    <subjects>
        <string name="cooking" value="Eggs" max_len="12" />
        <string name="time_left" value="7:00" max_len="5" />
        <int name="percent" value="35" />
        <bool name="sound" value="true" />
        <time name="now" value="43200" />
    </subjects>
    <fonts>
        <builtin name="u8g2_font_6x12_tf" />
        <builtin name="u8g2_font_logisoso24_tn" />
    </fonts>
    <styles>
        <style name="item" font="u8g2_font_6x12_tf" align="left" padding="2" />
        <style name="on_item" font="u8g2_font_6x12_tf" align="right" font_mode="transparent" draw_color="xor" />
        <style name="selected" invert="true" />
    </styles>
</globals>
```

<!-- file: kitchen/src/u8g2gl/screens/screen_main.xml -->
```xml
<screen name="main">
    <view>
        <u8g2gl_label name="title" x="2" y="0" width="84" height="12" style="item" text="Kitchen timer" />
        <u8g2gl_clock name="time" right="2" y="0" width="30" height="12" style="item" bind_time="now" />
        <u8g2gl_button name="tea" x="0" y="15" width="#screen_width" height="14" style="item" border="0"
                       focus_style="selected" text="Tea">
            <event_cb callback="on_start" />
            <screen_load_event screen="running" />
        </u8g2gl_button>
        <u8g2gl_button name="eggs" x="0" y="30" width="#screen_width" height="14" style="item" border="0"
                       focus_style="selected" text="Eggs">
            <event_cb callback="on_start" />
            <screen_load_event screen="running" />
        </u8g2gl_button>
        <u8g2gl_label name="tea_time" right="2" y="16" width="40" height="12" style="on_item" text="4 min" />
        <u8g2gl_label name="eggs_time" right="2" y="31" width="40" height="12" style="on_item" text="7 min" />
        <u8g2gl_label name="sound_label" x="2" y="48" width="60" height="12" style="item" text="Sound" />
        <u8g2gl_switch name="sound_switch" right="2" y="49" width="20" height="10" bind_value="sound" />
        <focus_ring>
            <focus name="tea" />
            <focus name="eggs" />
            <focus name="sound_switch" />
        </focus_ring>
    </view>
</screen>
```

<!-- file: kitchen/src/u8g2gl/screens/screen_running.xml -->
```xml
<screen name="running">
    <view>
        <u8g2gl_label name="what" x="2" y="0" width="80" height="12" style="item" bind_text="cooking" />
        <u8g2gl_button name="stop" right="0" y="0" width="40" height="16" font="u8g2_font_6x12_tf" text="Stop" focus_style="selected">
            <screen_back_event />
        </u8g2gl_button>
        <u8g2gl_label name="clock" x="0" y="20" width="#screen_width" height="29" font="u8g2_font_logisoso24_tn"
                      align="center" bind_text="time_left" />
        <u8g2gl_progress_bar name="bar" x="4" y="54" width="#screen_width - 8" height="8" bind_value="percent" />
        <focus_ring>
            <focus name="stop" />
        </focus_ring>
    </view>
</screen>
```

```sh
u8g2gl validate kitchen --json
u8g2gl render kitchen --screen running --out running.png
u8g2gl render kitchen --focus eggs --out eggs.png
u8g2gl generate kitchen
```

U8G2GL does not read pins. Your sketch sends it events: `BUTTON_PREV`,
`BUTTON_NEXT` and `BUTTON_PRESS`, or `ENCODER_CCW`, `ENCODER_CW` and
`ENCODER_CLICK`. In `src/main.cpp`, add this above `setup()`:

<!-- above setup(): kitchen/src/main.cpp -->
```cpp
#include <time.h>

// Each button joins its pin to GND when pressed.
struct button { uint8_t pin; u8g2gl_event_t event; bool down; uint32_t changed; };
static button buttons[] = {
    {32, U8G2GL_EVENT_BUTTON_PREV, false, 0},
    {33, U8G2GL_EVENT_BUTTON_NEXT, false, 0},
    {25, U8G2GL_EVENT_BUTTON_PRESS, false, 0},
};
static uint32_t started = 0;
static uint32_t length_ms = 0;

// The XML names this callback, so it must exist. target says who called.
void on_start(u8g2gl_obj& target, u8g2gl_trigger_t) {
    const bool tea = &target == &ui_main_tea;
    ui_set_cooking(tea ? "Tea" : "Eggs");
    length_ms = (tea ? 4 : 7) * 60000UL;
    started = millis();
}

// Unix time is UTC; a clock element shows what it is given, so give it local time.
static void update_clock() {
    const time_t utc = time(nullptr);
    if (utc < 1700000000) {  // nothing has set the time yet
        ui_set_now(U8G2GL_TIME_UNKNOWN);  // shows --:--
        return;
    }
    struct tm local;
    localtime_r(&utc, &local);
    ui_set_now(local.tm_hour * 3600UL + local.tm_min * 60 + local.tm_sec);
}
```

this at the end of `setup()`:

<!-- end of setup(): kitchen/src/main.cpp -->
```cpp
    for (const button& b : buttons) pinMode(b.pin, INPUT_PULLUP);
```

and replace `loop()`:

<!-- replace loop(): kitchen/src/main.cpp -->
```cpp
void loop() {
    const uint32_t now = millis();
    for (button& b : buttons) {
        const bool down = digitalRead(b.pin) == LOW;
        if (down == b.down || now - b.changed < 30) continue;  // no change, or contact bounce
        b.down = down;
        b.changed = now;
        if (!down) continue;
        const bool running = u8g2gl_get_active_screen() == &ui_screen_running;
        if (running && b.event == U8G2GL_EVENT_BUTTON_PREV) {
            length_ms += 60000UL;  // up: a minute more
        } else if (running && b.event == U8G2GL_EVENT_BUTTON_NEXT) {
            if (length_ms > 60000UL) length_ms -= 60000UL;
        } else {
            ui_dispatch(b.event);
        }
    }
    update_clock();
    if (length_ms > 0) {
        const uint32_t gone = now - started < length_ms ? now - started : length_ms;
        const unsigned left = (length_ms - gone) / 1000;
        char text[6];
        snprintf(text, sizeof text, "%u:%02u", left / 60 % 100, left % 60);
        ui_set_time_left(text);
        ui_set_percent(gone / (length_ms / 100));
    }
    ui_handler(display);
}
```

- **Up and down move the highlight.** On a slider, number stepper, selector or list, a
  press starts changing its value, up and down change it, and a press finishes:
  `ui_dispatch()` does it all. To change anything else, do as the running screen does:
  ask which screen is active, and change the value yourself.
- **Events run in the order written, and stop at one that changes screen.** Put
  `<event_cb>` before `<screen_load_event>` or `<screen_back_event>`.
- **Going back** puts the highlight on the item it left from.
- **Set the time once** in your sketch, or the clock stays at `--:--`. On an ESP32
  with Wi-Fi: `configTzTime("GMT0BST,M3.5.0/1,M10.5.0", "pool.ntp.org")`, with your
  own time zone. The runtime's `u8g2gl_wall_clock` can replace `update_clock()`:
  it is a timer that calls a function of yours on each new second and sets the
  subject.

## What agents get wrong

**Only the picture shows these.** `validate` passes them all.

- **A font's name is not its height.** `helvB08_tf` is 13 pixels tall and
  `logisoso24_tn` is 29. Text in a shorter element loses its top or bottom.
  `u8g2gl fonts` gives the real height. A button needs 4 pixels
  more for its border, or `border="0"`.
- **A missing character is not drawn.** `_tr` fonts are ASCII only: no `°` or `é`.
  Use `_tf`. `_tn` fonts have only digits and `* + , - . / :`.
- **Text is cut off at the element's edge.** Allow for the longest value, not
  today's: 6 pixels a character in a `6x10` font. A cut letter can look like
  another one: `12B` cut short reads as `12E`. Or set `long_mode`: `dots` shortens
  the text; `scroll_circular` runs it round one way, which suits a message line;
  `scroll` slides it to its end and back; `wrap` carries on below. Text that fits a scrolling label is
  centred unless you set `align`.
- **Text over a highlighted button disappears into it.** Only the button inverts.
  Give what you draw over it `font_mode="transparent" draw_color="xor"`, as
  `on_item` does, and write it after the button. See it with
  `render --focus`.
- **Nothing is laid out for you.** There are no rows or columns.
  Every element needs a position and a size, and overlaps are not reported.
- **Rows you lay out yourself are fixed in number.** Write the most there can be, and
  hide the unused ones with a condition. Your sketch can fill a
  `u8g2gl_list` with `rows` instead.
- **An enum subject bound to text shows its number**, not its name. Use one label
  for each value with a condition, or a string.
- **A subject has no decimals.** For `21.5`, format it in your sketch and set a
  string subject. `bind_text_fmt` formats a whole number: write exactly one `%d`
  (or `%i %u %x %X`) in it, never `%f`, and `%%` for a percent sign.
- **A `<series>` holds a list of readings,** and a `<u8g2gl_chart>` draws it:
  `type="line"`, `"bar"` for an equalizer, or `"trace"` for one that overwrites
  itself. `type` is always written. With `scale="auto"` the chart fits its
  readings; otherwise write `min_value` and `max_value`.
- **For a status bar use `<u8g2gl_battery>` and `<u8g2gl_signal>`,** not glyphs
  or bitmaps. Bind the battery to a percentage, with -1 for not known. A signal is
  `type="wifi"` or `"bars"`, always written; bind `WiFi.RSSI()` as it is. Make a
  battery at least 16x9, a fan 12x9 and bars 12x8.
- **A menu of icons is `<u8g2gl_icon_menu>`,** alone in its focus ring, with as many
  images as captions, all one size: `options="Alarm|Sound" images="alarm|sound"`.
  `<u8g2gl_page_dots>` shows the open page, and `<u8g2gl_spinner>` that something is happening.
- **A clock is wider than its text.** Its digits sit in fixed columns with gaps
  between them, so allow about 10 pixels more than a label would need, and look.
- **A `<u8g2gl_clock>` shows a time of day** from a time subject, in seconds of
  local time. For a countdown, use a string, as above.

**`validate` reports these.**

- Every element needs a `name`: lower case, digits and `_`, no hyphens.
- Every label and button needs a `font`, its own or its style's, and every font must be
  declared in `globals.xml` under its full name.
- `bind_…` takes a subject's bare name, or `$name` inside a widget: no `#`, braces
  or arithmetic. Plain attributes can use arithmetic on constants:
  `#screen_width - 8`.
- `$name` works only inside a widget. `#name` is a constant.
- Shapes take their own attributes: a line has `x1 y1 x2 y2`, and shapes cannot be
  styled, focused or pressed. Look them up.
- To hide something, use a condition such as `<bind_flag_if_eq>`, as the row does.

**These fail later.**

- **Give every string subject a `max_len`,** in bytes: `°` and `é` take two. The
  device cuts longer text. Without one it holds 32 bytes, and a longer `value` is
  an error. The picture does not show a sample value that is too long: it is
  ignored and the declared value drawn. Read what `render` prints.
- An element's own attribute wins over its `style`.
- **A screen with no `<focus_ring>` ignores every button.** List each item in
  order. Every screen has its own, the second one included.
- Every `callback` in the XML must be a function in your sketch, or it does not link.
- To change screens from C++, call `u8g2gl_screen_load(&ui_screen_running)`, which
  remembers the way back, or `u8g2gl_screen_back()`.

## What a picture does not show

- **Focus.** On the device the first item in the ring is highlighted at once. A
  picture has none highlighted unless you add `--focus <name>`.
- **Your own C++.** A widget with a C++ class is an empty box, and `render` says so.
- **Movement.** `render --at 5000` draws the screen five seconds in, so use it to
  see text scroll.
- **Text cut short.** No message says so. Look, and try the longest values.

## Find out more

```sh
u8g2gl elements
u8g2gl elements subjects
u8g2gl elements widgets
u8g2gl elements samples
u8g2gl fonts --height 12 --charset full
u8g2gl render coldstore --at 5000 --out later
```

Most messages from `validate` end with the address of their explanation. The
manual is at <https://github.com/cblabs-org/u8g2gl/blob/main/docs/README.md>.
