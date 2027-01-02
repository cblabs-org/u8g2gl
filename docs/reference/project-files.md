# Project files

A U8G2GL project is a folder of XML files. This page lists each file, the
elements it may contain and every attribute they take. The elements you place
on a screen are in the [element reference](elements/README.md); what a screen's
attributes, bindings and events mean is in
[attributes, bindings and events](attributes.md). For why the files are shaped
as they are, see design spec [§4](../design_spec.md#4-project-structure) and
[§5](../design_spec.md#5-core-xml-files).

**Nothing you write is ignored.** In every file here, an attribute or an element
the CLI does not read is an error at its name, with the nearest spelling where
there is one (`U8G2GL_UNKNOWN_ATTRIBUTE`, `U8G2GL_MALFORMED_XML`). So is text
between tags: use an attribute, or a comment. Each word has one spelling, the one
on these pages.

Every XML example here is run through `u8g2gl validate` by the reference test
(`scripts/gen-reference.test.mjs`).

## The layout

```
my-project/
├── u8g2gl.xml                 the project: its displays, and where output goes
├── globals.xml                what every screen shares: subjects, styles, fonts, images, constants
├── screens/
│   ├── screen_home.xml        one file per screen, named screen_*.xml
│   └── screen_settings.xml
├── widgets/                   your own elements, one folder each
│   └── wd_meter/
│       ├── wd_meter.xml       its manifest
│       ├── wd_meter.hpp       its C++ class, when it has one
│       └── wd_meter.cpp
├── samples/                   design-time data, never compiled
│   └── typical.json
└── generated/                 what `u8g2gl generate` writes; never edit it
```

`u8g2gl init` writes the first three. In an Arduino sketch or a PlatformIO
project (`u8g2gl init --arduino` or `--platformio`) the same tree sits in the
sketch's `src/u8g2gl/`, where both builds compile it; see
[sketch layouts](cli.md#sketch-layouts---arduino-and---platformio). Only `u8g2gl.xml` is required, but a
project draws nothing without a screen. The CLI reads exactly these places and
says so when it passes over a file it does not read
(`U8G2GL_SCREEN_FILE_SKIPPED`, a warning): a screen file not named
`screen_*.xml`, a folder inside `screens/`, or another `.xml` at the root.

## `u8g2gl.xml`

The project: its name, the displays it can be built for, and where the
generated code goes ([§5.1](../design_spec.md#51-u8g2glxml)).

<!-- check: project -->
```xml
<u8g2gl schema="1.2" name="weather-station" version="1.0.0">
    <targets>
        <target name="main" ram_budget="8192">
            <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="180" />
        </target>
        <target name="wide">
            <display setup="U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI" />
        </target>
    </targets>
    <output dir="generated" />
</u8g2gl>
```

### `<u8g2gl>`

The root.

| Attribute | Required | Description |
|---|---|---|
| `schema` | yes | The XML vocabulary's version, `1.0`, `1.1` or `1.2`. New projects start on `1.2`. An older one can keep its number until you use something a later one added: `1.1` added elements such as the slider and the gauge, `draw_color` on a shape and `long_mode="wrap"`, and `1.2` added `<series>`, the chart, the battery and signal icons, the icon menu, page dots and the spinner. The [element pages](elements/README.md) say which need what, and the designer changes it for you. A later `u8g2gl` reads every 1.x version up to its own. One older than `1.0` is refused with a list of what to change, and a newer one until you update `u8g2gl` ([§15.4](../design_spec.md#154-schema-versioning)). |
| `name` | yes | The project's name, shown by the designer and in generated file headers. |
| `version` | yes | Your project's own version. Recorded, never interpreted. |

### `<targets>` and `<target>`

`<targets>` holds one or more `<target>`, each a display the project can be
built for. **The first target is the default:** `generate` builds it unless
`--target` names another, and the designer opens on it.

| Attribute | Required | Description |
|---|---|---|
| `name` | yes | Unique in the project: what `generate --target` and the designer's target switcher use. |
| `ram_budget` | no | RAM in bytes this target can spare for the UI. The budget report compares the project's static RAM with it; without it, the report gives figures and no verdict. |

### `<display>`

The display a target drives.

| Attribute | Required | Default | Description |
|---|---|---|---|
| `setup` | see below | — | The U8G2 **full-buffer** constructor, such as `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`. Width, height, controller and bus all come from it, never typed by hand. Find yours with [`u8g2gl find`](cli.md#u8g2gl-find). |
| `rotation` | no | `R0` | How the panel is mounted: `R0`…`R3`, or `0`, `90`, `180`, `270` degrees. `R1` and `R3` swap width and height. `MIRROR` and `MIRROR_VERTICAL` flip it without changing its size. |

**A target may have no display yet**: a new project starts that way, and the
designer's display picker chooses one. `validate` warns
(`U8G2GL_TARGET_NO_DISPLAY`), and `generate` refuses to build that target.

<!-- check: project expect=U8G2GL_TARGET_NO_DISPLAY -->
```xml
<u8g2gl schema="1.2" name="weather-station" version="1.0.0">
    <targets>
        <target name="main" />
    </targets>
</u8g2gl>
```

**Pins are your board's, not the project's** ([D-22]). U8G2GL never constructs
the display, so a pin attribute (`cs`, `dc`, `reset`, `address`) or a `<bus>`
is refused with `U8G2GL_REMOVED_ATTRIBUTE`. [`u8g2gl display <setup>
--snippet`](cli.md#u8g2gl-display) prints the board code that constructs the
display, with a placeholder for each pin.

<!-- check: project expect=U8G2GL_REMOVED_ATTRIBUTE -->
```xml
<u8g2gl schema="1.2" name="weather-station" version="1.0.0">
    <targets>
        <target name="main">
            <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" address="0x3C" />
        </target>
    </targets>
</u8g2gl>
```

### `<output>`

Optional. Where `generate` writes.

| Attribute | Default | Description |
|---|---|---|
| `dir` | `generated` | The output folder, inside the project. Generation never writes outside it, and removes stale generated files beneath it. The designer's editor build uses this name with `_editor` after it. |
| `prefix` | `ui_` | Fixed at `ui_`: every generated identifier and file starts with it, so the code reads against your XML. Any other value is refused. |

## `globals.xml`

What every screen shares ([§5.3](../design_spec.md#53-globalsxml)). Every
section is optional, and the file itself may be absent.

<!-- check: globals -->
```xml
<globals>
    <consts>
        <int name="header_height" value="11" />
        <string name="app_name" value="Weather" />
    </consts>
    <subjects>
        <int name="temperature" value="21" />
        <string name="station" value="Ashby Road" max_len="24" />
        <bool name="online" value="true" />
        <time name="now" />
        <enum name="weather" values="clear,cloud,rain" value="clear" />
        <series name="outside" type="int16" length="96" />
    </subjects>
    <styles>
        <style name="header" font="u8g2_font_6x10_tr" draw_color="1" />
        <style name="selected" invert="true" />
    </styles>
    <fonts>
        <builtin name="u8g2_font_6x10_tr" />
        <bdf name="small_10" src="fonts/small_10.bdf" range="0x20-0x7E" />
    </fonts>
    <images>
        <xbm name="wifi" src="assets/wifi.xbm" />
        <convert name="logo" src="assets/logo.png" width="16" height="16" mode="threshold" />
    </images>
</globals>
```

### `<consts>`: `<int>` and `<string>`

Named values resolved at build time and referred to as `#name`
([§7.2](../design_spec.md#72-build-time-layout-helpers)). Nothing of them
ships to the device.

| Attribute | Required | Description |
|---|---|---|
| `name` | yes | Unique in the project. `screen_width`, `screen_height`, `parent_width` and `parent_height` are built in and cannot be declared. |
| `value` | yes | What `#name` stands for wherever it is written. |

### `<subjects>`: `<int>`, `<string>`, `<bool>`, `<time>`, `<enum>` and `<series>`

The values your firmware sets at run time, which bound elements redraw from
([§8](../design_spec.md#8-data-binding--scalars)). Each is set from C++ through
`ui_set_<name>()`, and each costs RAM, which the budget counts.

| Element | Holds | `value` |
|---|---|---|
| `<int>` | A 32-bit signed integer | An integer |
| `<string>` | Text, in a buffer the framework owns | Text that fits `max_len` |
| `<bool>` | `true` or `false` | `true` or `false` |
| `<time>` | Unix seconds in local time, for a clock, which [applies no time zone](attributes.md#bindings). `U8G2GL_TIME_UNKNOWN` draws as `--:--` | Seconds |
| `<enum>` | One of a list of names, held as its index | One of `values`; the first when absent |
| `<series>` | A list of readings, whole numbers, for a graph. Needs `schema="1.2"` | None: it starts empty |

| Attribute | On | Required | Description |
|---|---|---|---|
| `name` | all | yes | Unique in the project. Bindings name it bare: `bind_text="station"`. |
| `value` | all but `<series>` | no | The value the firmware boots with, compiled in. |
| `max_len` | `<string>` | no | Bytes of text it holds, 1 to 65534, not counting the terminator; default 32. A letter such as `é`, or `°`, takes two. The framework allocates `max_len + 1` bytes. A starting `value` that does not fit is `U8G2GL_STRING_TOO_LONG`, an error, with or without a `max_len`; a longer one your firmware sets is cut short ([§8.2](../design_spec.md#82-string-subject-storage)). |
| `values` | `<enum>` | yes | Its values, comma-separated: at least two, each a C identifier, none twice. The first is 0; reordering them changes what each index means. |
| `type` | `<series>` | yes | How each reading is stored: `int8` (-127 to 127), `uint8` (0 to 255), `int16` (-32767 to 32767) or `int32`. The smallest that fits saves RAM. |
| `length` | `<series>` | yes | How many readings it holds, 2 to 16383. |

An enum subject is an int subject at run time, so it binds wherever an int one
does. The generator also declares a C++ enum of its values, so your firmware
writes `ui_set_weather(UI_WEATHER_RAIN)`.

A series keeps the newest readings, and is drawn by a
[chart](attributes.md#charts), or by a widget with a `<bind type="series">`
([how to write one](customising-with-cpp.md#draw-a-graph-of-readings)).
Your firmware has three functions for it:

```cpp
ui_add_outside(205);                  // one more; when full, the oldest drops off
ui_add_outside(U8G2GL_NO_READING);    // the sensor failed: a gap
ui_set_outside(readings, 96);         // replace them all, oldest first
ui_clear_outside();
```

- **Decimals:** store a smaller unit. 20.5 °C is 205 tenths.
- **RAM:** `length` readings of 1, 2 or 4 bytes, and 24 bytes. These 96
  temperatures take 216. Several elements can show one series without a second
  copy.
- **A reading that does not fit the type** is stored as the nearest that does.
- **Missing readings:** the lowest value of the type stands for one, so in an
  array of `int16` you pass to `ui_set_outside()`, -32768 is a gap. `uint8` has no
  value to spare and cannot hold one. Use `uint8` for sound levels, where every
  value is real.
- **From the loop only,** as with every `ui_` function: not from an interrupt or
  another task.

### `<styles>` and `<style>`

Named sets of the ten style properties, applied with `style="name"` or a
`<style name>` child ([§10](../design_spec.md#10-styling)). A screen may have a
`<styles>` of its own, for its own elements.

| Attribute | Description |
|---|---|
| `name` | Required. Unique in the project. |
| `font`, `draw_color`, `invert`, `padding`, `border`, `radius`, `align`, `valign`, `font_mode`, `bitmap_mode` | The style properties, each optional: see [common attributes](elements/common.md#styles) for their values. |

### `<fonts>`: `<builtin>` and `<bdf>`

The fonts styles and elements may use ([§14.1](../design_spec.md#141-fonts)).
An element names a font by its `name`.

| Element | Attribute | Required | Description |
|---|---|---|---|
| `<builtin>` | `name` | yes | One of U8G2's own fonts by its U8G2 name, such as `u8g2_font_6x10_tr`, linked with no compilation step. The default way to get a font. |
| `<bdf>` | `name` | yes | Your name for the font, unique in the project. |
| `<bdf>` | `src` | yes | The `.bdf` file, relative to the project, compiled by U8G2's `bdfconv`. A licence file beside it is noted in the generated header. |
| `<bdf>` | `range` | no | Which codepoints to compile: codepoints and `a-b` ranges, hex or decimal, comma-separated (`0x20-0x7F,0xE000-0xE01F`). Without it every glyph in the file is compiled, and the budget shows the cost. Static text that uses a character outside it is `U8G2GL_GLYPH_OUTSIDE_RANGE`, a warning. |

### `<images>`: `<xbm>` and `<convert>`

The bitmaps elements may draw ([§14.2](../design_spec.md#142-images)).

| Element | Attribute | Required | Default | Description |
|---|---|---|---|---|
| `<xbm>` | `name` | yes | — | Unique in the project; elements refer to it by this name. |
| `<xbm>` | `src` | yes | — | The `.xbm` file, relative to the project. |
| `<convert>` | `name` | yes | — | Unique in the project. |
| `<convert>` | `src` | yes | — | A PNG, relative to the project, converted to 1-bit at build time. |
| `<convert>` | `width`, `height` | yes | — | The PNG's size in pixels. A PNG of another size is refused, never resampled. |
| `<convert>` | `mode` | no | `threshold` | `threshold` draws every pixel darker than `threshold`, which suits icons; `dither` spreads the error, for photographs. |
| `<convert>` | `threshold` | no | `128` | For `threshold` mode: a pixel whose luminance is below this, 0 to 255, is drawn. |

## Screen files

One file per screen, `screens/screen_<name>.xml`
([§5.4](../design_spec.md#54-screen-files)). The file must be named
`screen_*.xml`; the screen's name, which events and generated functions use, is
its `name` attribute. A few names, such as `display` and `event`, are
[reserved](messages.md#invalid_name).

<!-- check: screen -->
```xml
<screen name="home">
    <styles>
        <style name="footer" font="u8g2_font_6x10_tr" />
    </styles>
    <view>
        <u8g2gl_label name="title" x="0" y="0" width="#screen_width" height="#header_height"
                      text="#app_name" align="center" style="header" />
        <u8g2gl_hline name="rule" x="0" y="#header_height" width="#screen_width" />
        <u8g2gl_label name="where" x="0" y="14" width="#screen_width" height="10"
                      bind_text="station" style="footer" />
    </view>
</screen>
```

| Element | Description |
|---|---|
| `<screen name>` | The root. `name` is required: lowercase letters, digits and `_`, starting with a letter, unique in the project. `on_open` and `on_close` are optional: functions of yours to call as it [opens and closes](attributes.md#events). |
| `<styles>` | Optional styles of this screen's own, as in `globals.xml`. |
| `<view>` | The screen's elements, drawn in document order. It takes no size: it is the display, sized by the active target. |
| `<focus_ring>` | Optional, inside `<view>`: the screen's focus stops, in order. See [the focus ring](attributes.md#focus-ring). |

Inside `<view>`, every element is one of the [built-in elements](elements/README.md)
or one of your [widgets](#widgets), with its own children: elements, and the
[conditions](attributes.md#conditions), [events](attributes.md#events) and
`<style>` children every element takes.

## Widgets

Your own elements, each in `widgets/<name>/<name>.xml`
([§6.4](../design_spec.md#64-composites--an-element-with-a-view),
[§6.5](../design_spec.md#65-custom-elements--an-element-with-c)). A widget is
used exactly as a built-in is, by its tag. Name it plainly or with `wd_`;
`u8g2gl_` and `ui_` are reserved. There are three kinds:

| Kind | Its manifest has | Built from | Use it when |
|---|---|---|---|
| **Layout** | a `<view>`, no `extends` | the `<view>` alone | A fixed arrangement of other elements, configured by its props |
| **C++** | `extends`, no `<view>` | its C++ class alone | The drawing is arithmetic, or the structure depends on run-time data |
| **Layout + C++** | a `<view>` and `extends` | the `<view>`, then its class over it | A designed layout with behaviour: the class moves, hides and changes the view's elements |

The designer's **New widget…** writes any of the three, and a C++ kind's class
as stubs that build. [Customise with C++](customising-with-cpp.md#draw-something-of-your-own)
has a complete C++ widget to paste.

### A layout widget

A `<view>` of other elements. A `$name` inside it is one of the widget's own
props, substituted where the widget is used; `#parent_width` and
`#parent_height` are the size it is given.

<!-- check: widget -->
```xml
<widget name="title_bar">
    <api label="Title bar" category="Layout" description="A title over a rule.">
        <prop name="title" type="string" default="Home" help="The text shown." />
        <prop name="font" type="font" default="u8g2_font_6x10_tr" />
    </api>
    <view>
        <u8g2gl_label name="title" x="0" y="0" width="#parent_width" height="#parent_height - 1"
                      font="$font" text="$title" />
        <u8g2gl_hline name="rule" x="0" y="#parent_height - 1" width="#parent_width" />
    </view>
</widget>
```

It takes a size where it is placed, like any rectangular element:

<!-- check: view -->
```xml
<title_bar name="bar" x="0" y="0" width="#screen_width" height="11" title="Settings" />
```

### A C++ widget

A class of your own, `widgets/wd_meter/wd_meter.hpp`, extending a built-in
element; its manifest declares what the XML may set. `extends` must name an
element with a manifest and a class: `u8g2gl_obj`, another class-backed
built-in, or another widget. A drawing element has no class to extend.
A widget extending `u8g2gl_label` derives from `u8g2gl_label`, or, if it may
scroll, wrap, or be turned or enlarged, from the class that can
([the label's classes](elements/u8g2gl_label.md#c-classes)).

<!-- check: widget -->
```xml
<widget name="wd_meter" extends="u8g2gl_obj">
    <api label="Meter" category="Indicators" icon="gauge"
         description="A needle over a scale, with labelled ticks.">
        <prop name="max" type="int" default="100" setter="set_max" help="The full-scale value." />
        <prop name="max_ticks" type="int" default="8" help="How many ticks fit. Sizes RAM." />
        <bind name="bind_level" type="int" setter="bind_level" />
        <element name="tick" access="add_tick" help="One labelled tick, left to right.">
            <arg name="at" type="int" help="Where it sits on the scale." />
            <arg name="label" type="string" max_len="4" help="Its label." />
        </element>
        <data name="readings" access="add_reading" capacity="max_ticks" help="Recent readings.">
            <field name="value" type="int" min="0" max="100" />
            <field name="note" type="string" max_len="8" />
        </data>
    </api>
</widget>
```

<!-- check: view -->
```xml
<wd_meter name="meter" x="0" y="0" width="64" height="32" max="50">
    <tick at="0" label="0" />
    <tick at="50" label="50" />
</wd_meter>
```

### A layout + C++ widget

Both: a `<view>`, and a class deriving from the base the generator writes,
`<name>_view`, which has a member for each named class-backed element of the
view. A `<bind prop>` makes the generator write the binding too: here
`bind_signal` calls the class's `set_signal()`.

<!-- check: widget -->
```xml
<widget name="wd_status" extends="u8g2gl_obj">
    <api label="Status" category="Indicators" description="A title and a signal glyph.">
        <prop name="signal" type="int" default="0" setter="set_signal" help="Signal strength, 0 to 4." />
        <bind name="bind_signal" type="int" prop="signal" />
    </api>
    <view>
        <u8g2gl_label name="title" x="0" y="0" width="60" height="10"
                      font="u8g2_font_6x10_tr" text="Home" />
        <u8g2gl_glyph name="bars" right="0" y="0" width="10" height="10"
                      font="u8g2_font_6x10_tr" glyph="35" />
    </view>
</widget>
```

<!-- check: view -->
```xml
<wd_status name="status" x="0" y="0" width="#screen_width" height="10" bind_signal="temperature" />
```

The class's header includes its base **by its path from the class's folder**,
and the generated code includes the header by its path from `<output dir>`.
No build puts `generated/` or a widget's folder on the include path, so the
Arduino IDE builds the project as PlatformIO and CMake do:

```cpp
// widgets/wd_status/wd_status.hpp
#include "../../generated/wd_status_view.hpp"

// generated/ui_screen_home.cpp, written by u8g2gl generate
#include "../widgets/wd_status/wd_status.hpp"
```

New widget… in the designer writes the include for you. A header whose
include does not reach `<output dir>/<name>_view.hpp` is
`U8G2GL_VIEW_BASE_INCLUDE`, an error that gives the line to write.

### The manifest

| Element | Attributes | Description |
|---|---|---|
| `<widget>` | `name` (required), `extends` | The root. `name` is the tag and the C++ class. `extends` names the class it derives from. |
| `<api>` | `label`, `category`, `description`, `icon`, `unused` | What the element accepts. The first four attributes are for the designer's **Add** panel only, never inherited and never in generated code: `label` up to 32 characters, `category` up to 24, `description` one line up to 120, and `icon` a [Lucide](https://lucide.dev) icon name. `unused` lists the properties the element takes but does nothing with, separated by commas: writing one is a warning, and the designer does not offer it. It is not inherited. |
| `<prop>` | `name`, `type`, `default`, `required`, `min`, `max`, `values`, `emit`, `setter`, `draw`, `fixed_width`, `exact_size`, `excludes`, `help` | One attribute the element takes. `type` is one of the [types](elements/common.md#types); `min` and `max` bound an `int`: declare them when your setter takes less than an `int32_t`. An `enum` lists `values`, and `emit` spells its C++ enumerator (`U8G2GL_ALIGN_{VALUE^^}`). `setter` names the class's method; `draw` instead names a free drawing function, for a drawing element of your own. With neither, a C++ widget's prop calls `set_<name>`, and a layout or layout + C++ widget's is a template parameter only, substituted for `$name`. `fixed_width="true"` on a `font` asks for a fixed-width one. `exact_size="true"` on an `image` says your class draws it over the whole box, so an instance must be the image's size. `excludes` names another prop that cannot be written beside this one. |
| `<bind>` | `name`, `type`, `setter`, `prop`, `fmt` | One binding: `type` is the subject type it takes; `series` needs `schema="1.2"` and a `setter`. `setter` names the class's bind method; `prop` instead has the generator write it, calling that prop's setter (layout + C++ only). A geometry binding must be called `bind_x`, `bind_y`, `bind_width` or `bind_height`. |
| `<element>` | `name`, `access`, `help` | A static child: configuration the widget takes as child elements (`<tick>`), passed to `access` once per child, in order, when it is built. Not an element: no name, no geometry. C++ kinds only. |
| `<arg>` | `name`, `type`, `values`, `emit`, `max_len`, `help` | One argument of a static child, in the method's order: `int`, `bool`, `string` or `enum`. Every one is required where the child is written. A `string`'s `max_len` is in bytes. |
| `<data>` | `name`, `access`, `capacity`, `help` | Rows the widget takes at run time, through `begin()`, `access` once per row, and `commit()`. `capacity` is a number or one of its int props. C++ kinds only ([§9](../design_spec.md#9-collection-data)). |
| `<field>` | `name`, `type`, `min`, `max`, `values`, `max_len`, `repeat`, `help` | One argument of a row, in the method's order. |
| `<view>` | — | A layout widget's elements. |

A widget inherits every prop and binding of the element it extends: `wd_meter`
above takes `x`, `font`, `hidden` and the rest from `u8g2gl_obj`. Static
children and `<data>` are not inherited. A widget that copies a built-in's
manifest into `widgets/` is refused: built-ins cannot be shadowed.

## Sample sets

Design-time values for the canvas and the designer's test runs: one JSON file
per set, `samples/<set>.json` ([ui_spec §11](../ui_spec.md#11-sample-data)). They
are **never compiled**, and `validate` and `generate` ignore them; `u8g2gl render
--samples` and the designer check them, and report a value or row that does not
suit. Such a row is left out; for a subject, the value declared in `globals.xml`
is drawn, so a text over its `max_len` is not the text in the picture.

This set is for the
`globals.xml` above, with the `wd_meter` above placed on the home screen as
`meter`:

```json
{
  "u8g2gl_samples": 1,
  "screens": ["screens/screen_home.xml"],
  "values": { "station": "Kingsbury Junction", "temperature": -3, "online": false, "weather": "rain",
              "outside": [201, 204, null, 215] },
  "rows": {
    "screens/screen_home.xml": {
      "meter": [ { "value": 40, "note": "steady" } ]
    }
  }
}
```

| Member | Description |
|---|---|
| `u8g2gl_samples` | The format version, `1`. Required. |
| `screens` | Optional: the screen files the set belongs to, project-relative. Without it, the set fits the screens its `rows` name; with neither, every screen. |
| `values` | By subject name: a string, a number (an int, or a time in seconds) or a boolean, by the subject's type. An enum subject takes one of its value names. A series takes an array of whole numbers, the oldest first, with `null` for a missing reading. A subject left out keeps its initial value. A time subject's value runs: it is the time at the frame the set is applied. |
| `rows` | By screen file, then element name: the rows of an element whose manifest declares one `<data>`, each an object keyed by its `<field>` names. A `repeat` field is an array of strings. |

A set's name is letters, digits, spaces, `_`, `.` and `-`, starting with a
letter or digit. Beside the sets, `samples/widget-previews.json` holds each
widget's saved preview frames; it is not a set.

## Generated files

`u8g2gl generate` writes into `<output dir>`, `generated/` by default: `ui.hpp`,
`ui.cpp`, one `.cpp` per screen, units for subjects, fonts, images and styles,
`u8g2gl_generated_config.h` with the capacities counted from your project, and a
`<name>_view.hpp` base for each layout + C++ widget
([§13.7](../design_spec.md#137-emitted-files-and-functions)). Commit it, so a
change shows in review, but never edit it: the next `generate` rewrites it, and
`generate --check` fails in CI when it is stale. See
[`u8g2gl generate`](cli.md#u8g2gl-generate). Your own code goes in your own files:
[Customise with C++](customising-with-cpp.md).

Each file's `fingerprint` line is worked out from the rest of the file. It is how
U8G2GL notices that you have edited one: the designer's **Generate** then asks
before it replaces the file, and `u8g2gl generate` replaces it with a warning.
Line endings don't count, so a checkout with CRLF is not an edit. Files generated
before CLI 0.47.45 have no fingerprint, so an edit to one of those is not noticed
until it has been generated again. The line is there to notice edits, not to
protect the file.
