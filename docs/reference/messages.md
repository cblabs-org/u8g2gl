# Messages explained

Every problem U8G2GL reports has a code, such as `U8G2GL_OFF_PANEL`. This page
says what each one means, what usually causes it and how to put it right.

- **On the command line,** a problem ends with a link to its entry here, the
  first time its code comes up in a run. A problem that already suggests a fix
  (`= did you mean …`) has no link.
- **With `--json`,** every diagnostic carries its `code` and, as `help`, the
  link.
- **In the designer,** each row of the Problems panel has a **Learn more** link.
- **To find an entry,** search this page for the code without `U8G2GL_`: the
  entry for `U8G2GL_OFF_PANEL` is headed `OFF_PANEL`.

**Codes are stable.** A code is never renamed and never reused for something
else, and an entry is never removed from this page, so a link in an old build
log keeps working. The wording of a message may change.

An **error** stops `generate`: nothing is written until it is fixed. A
**warning** does not. A few problems are a warning while you are designing
(`validate` and the designer) and an error when you build (`generate`); their
entries say so.

- [Files and the project](#files-and-the-project)
- [Displays and targets](#displays-and-targets)
- [Names](#names)
- [Things that are not declared](#things-that-are-not-declared)
- [Values](#values)
- [Position and size](#position-and-size)
- [Elements](#elements)
- [Focus and events](#focus-and-events)
- [Fonts and images](#fonts-and-images)
- [Writing a widget](#writing-a-widget)
- [Commands](#commands)
- [Builds and test runs in the designer](#builds-and-test-runs-in-the-designer)
- [Sample sets](#sample-sets)
- [Saved widget frames](#saved-widget-frames)

The XML examples are run through `u8g2gl validate` against a 128×64 display,
with this `globals.xml`:

<!-- check: globals -->
```xml
<globals>
    <consts>
        <int name="gap" value="4" />
    </consts>
    <subjects>
        <int name="level" value="40" />
        <bool name="online" value="true" />
        <string name="station" value="Ashby Road" max_len="24" />
        <enum name="weather" values="clear,cloud,rain" value="clear" />
    </subjects>
    <styles>
        <style name="body" font="u8g2_font_6x10_tr" />
        <style name="selected" invert="true" />
    </styles>
    <fonts>
        <builtin name="u8g2_font_6x10_tr" />
        <builtin name="u8g2_font_5x7_mf" />
    </fonts>
    <images>
        <xbm name="wifi" src="assets/wifi.xbm" />
    </images>
</globals>
```

## Files and the project

### MALFORMED_XML

`U8G2GL_MALFORMED_XML`, an error.

The file is not well-formed XML, or it holds an element or text that does not
belong there. That element is then not read, or the whole file is not.

**Common cause:** an attribute value without quotes (`x=4`), a tag that is
never closed or is closed by another name, or an element in the wrong section,
such as a `<string>` inside `<fonts>`, or a word between two tags. Text is always
written as an attribute: `<u8g2gl_label text="Hello" />`. A file whose outermost element is not
the one its place calls for is reported too: `u8g2gl.xml` holds `<u8g2gl>`,
`globals.xml` `<globals>`, a screen file `<screen>` and a manifest `<widget>`.

**Fix:** correct the place the message points at. One broken tag can cause
several messages, so fix the first and run the command again.

More: [project files](project-files.md).

### DUPLICATE_SECTION

`U8G2GL_DUPLICATE_SECTION`, an error.

A section that a file holds once is written again. The message is at the second
one and says which line the first is on. Things in both are still known, so
nothing that uses them is reported as missing.

**Common cause:** a block pasted in from another project or an example, such as
a second `<subjects>` in `globals.xml`. The rule holds for each section of
`globals.xml`, for `<display>` and `<output>` in `u8g2gl.xml`, for a screen's
`<styles>`, `<view>` and `<focus_ring>`, and for a widget's `<api>`, `<view>`
and `<focus_ring>`.

**Fix:** move what the second one holds into the first, and delete the second.

<!-- check: none (a fragment of globals.xml) -->
```xml
<subjects>
    <int name="level" value="40" />
    <bool name="online" value="true" />
</subjects>
```

More: [project files](project-files.md).

### MISSING_FILE

`U8G2GL_MISSING_FILE`, an error.

A file or folder that was named cannot be read.

**Common cause:** a font's or an image's `src` is misspelt, or was written
relative to `globals.xml`'s neighbours rather than to the project folder. Only
`generate` and the designer read these files, so `validate` can pass first.
The same code covers a path given to a command that does not exist, a folder with
no `u8g2gl.xml`, and `generate` run on a single file rather than a project.

**Fix:** write `src` as the path from the folder that holds `u8g2gl.xml`, with
the file inside that folder: `src="assets/wifi.xbm"`. For a command, give the
project folder.

More: [images](project-files.md#images-xbm-and-convert) and
[fonts](project-files.md#fonts-builtin-and-bdf).

### SCREEN_FILE_SKIPPED

`U8G2GL_SCREEN_FILE_SKIPPED`, a warning.

An `.xml` file in the project was not read, so nothing in it reaches your
firmware.

**Common cause:** a screen file whose name does not start with `screen_`, a
folder inside `screens/` (which is not searched), or an `.xml` file beside
`u8g2gl.xml` that is not `globals.xml`.

**Fix:** rename a screen to `screens/screen_<name>.xml`; the message gives the
path. If the file is not a screen, move it out of `screens/` and the project's
top folder, or leave it and ignore the warning.

More: [the layout](project-files.md#the-layout).

### UNKNOWN_SCHEMA_VERSION

`U8G2GL_UNKNOWN_SCHEMA_VERSION`, an error.

`schema` in `u8g2gl.xml` is not a version this `u8g2gl` knows. The message says
whether it is newer than the one you are running.

**Common cause:** a project made with a newer `u8g2gl` than yours, or a typing
mistake.

**Fix:** if it is newer, update `u8g2gl`. Otherwise write `schema="1.0"`.

More: [`<u8g2gl>`](project-files.md#u8g2gl).

### DEPRECATED_SCHEMA_VERSION

`U8G2GL_DEPRECATED_SCHEMA_VERSION`, an error.

The project declares a schema from before `1.0`.

**Common cause:** a project written with a version of `u8g2gl` before 1.0.

**Fix:** write `schema="1.0"`. That is all a project needs if it uses none of
these. Change each one it does use:

- a subject's `default` is now `value`;
- `setup` and `rotation` go on the target's `<display>`, `ram_budget` on the
  `<target>`, and every `<target>` inside `<targets>`;
- a condition's `value` is now `ref_value`, and for a bool subject it is `true`
  or `false`, not `1` or `0`;
- a focus ring's `<entry>` is now `<focus>`, and the `<focus_ring>` goes inside
  `<view>`;
- `maxLen`, `ramBudget`, `drawColor`, `fontMode` and `bitmapMode` are now
  `max_len`, `ram_budget`, `draw_color`, `font_mode` and `bitmap_mode`;
- `animated` is gone from manifests: delete it;
- `border` is a width in pixels, 0 for none: `border="true"` is now `border="1"`,
  and a button's `border_width` and a progress bar's `frame` are now `border`;
- a `<view>` takes no `width` or `height`;
- an image element is the size of its image, and its width and height cannot be
  bound;
- `bind_text_fmt` takes exactly one of `%d`, `%i`, `%u`, `%x` and `%X`, and needs
  a `bind_text`;
- a glyph has `glyph` or `glyphs`, not both;
- a number must be one the runtime can hold: `padding`, for one, is never
  negative;
- a string subject with no `max_len` holds 32 bytes, and its value must fit;
- a screen may not have a name U8G2GL's own functions start with, such as
  `display`, `event` or `handler`;
- any attribute, element or text U8G2GL does not read is an error, where it was
  ignored.

From `0.4`, `0.5` or `0.6`, this too:

- `cs`, `dc`, `reset`, `address` and `<bus>` are gone: your firmware's board sets
  the wiring.

From `0.3`, that and these:

- `<component>` is now `<widget>` with a `<view>`, and `components/` is now
  `widgets/`;
- `truncate` is now `long_mode="clip"`;
- `<u8g2gl_scrolling_label>` is now
  `<u8g2gl_label long_mode="scroll_circular">`;
- a manifest's `setter=` that named a U8G2 call is now `draw=`, naming one of
  the runtime's drawing functions.

More: [`<u8g2gl>`](project-files.md#u8g2gl) and
[widgets](project-files.md#widgets).

### NEWER_SCHEMA_REQUIRED

`U8G2GL_NEWER_SCHEMA_REQUIRED`, an error.

The project uses an element or an attribute that its declared schema version does
not have. Schema `1.1` added the checkbox, slider, number stepper, radio button,
selector, list, gauge and polygon, `draw_color` on shapes, `shadow` on a button,
`rotation`, `scale` and `long_mode="wrap"` on text, and a range for the progress bar.
Schema `1.2` added `<series>`, `<bind type="series">` for a widget that takes one,
the chart, battery, signal, icon menu, page dots and spinner.

**Common cause:** XML typed by hand or copied from a newer project. The designer
changes the number itself when you add such an element or set such an attribute.

**Fix:** write the version the message names on the `<u8g2gl>` line of
`u8g2gl.xml`.

More: [`<u8g2gl>`](project-files.md#u8g2gl).

### OUTPUT_DIR_OUTSIDE_PROJECT

`U8G2GL_OUTPUT_DIR_OUTSIDE_PROJECT`, an error.

`<output dir>` does not name a folder inside the project. `generate` deletes
old generated files from its output folder, so it only ever writes inside the
project, and never to the project folder itself.

**Common cause:** a path that climbs out (`../src`), an absolute path, a
backslash, or an empty `dir` or `.`.

**Fix:** name a folder inside the project, with forward slashes. To write
somewhere else for one run, use `generate --out`.

<!-- check: none (a fragment of u8g2gl.xml) -->
```xml
<output dir="generated" />
```

More: [`<output>`](project-files.md#output).

### REMOVED_ATTRIBUTE

`U8G2GL_REMOVED_ATTRIBUTE`, an error.

`u8g2gl.xml` says how the display is wired: a `cs`, `dc`, `reset` or `address`
attribute, or a `<bus>` element. Pins belong to your board's code, and these
never had any effect.

**Common cause:** a project written for schema 0.6 or earlier.

**Fix:** delete the attribute or the `<bus>`, and put the pins in your firmware,
where the display is constructed. `u8g2gl display <setup> --snippet` prints that
code with a place for each pin.

More: [`<display>`](project-files.md#display) and
[`u8g2gl display`](cli.md#u8g2gl-display).

## Displays and targets

### UNKNOWN_DISPLAY

`U8G2GL_UNKNOWN_DISPLAY`, an error.

The display's `setup` is not one U8G2 has.

**Common cause:** a typing mistake, or a chip's name (`SSD1306`) in place of
U8G2's full constructor name. `u8g2gl display`, `find --compare` and
`init --display` also give this code for a
[page-buffer constructor](#page_mode_display), and name the one to use.

**Fix:** search for your display with `u8g2gl find`, such as
`u8g2gl find ssd1306 128x64`, and copy the whole name:
`setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C"`. The designer's display picker
does the same.

More: [`u8g2gl find`](cli.md#u8g2gl-find).

### PAGE_MODE_DISPLAY

`U8G2GL_PAGE_MODE_DISPLAY`, an error.

The `setup` is one of U8G2's page-buffer constructors (`_1_` or `_2_` in its
name), which hold only a strip of the picture. U8G2GL needs the whole picture in
memory.

**Common cause:** a constructor copied from a U8G2 example that saves memory
this way.

**Fix:** use the same display's `_F_` constructor:
`U8G2_SSD1306_128X64_NONAME_F_HW_I2C`, not
`U8G2_SSD1306_128X64_NONAME_1_HW_I2C`.

More: [`<display>`](project-files.md#display).

### TARGET_NO_DISPLAY

`U8G2GL_TARGET_NO_DISPLAY`, a warning from `validate` and in the designer, an
error from `generate`.

A target has no display yet, so nothing can be checked against its size or built
for it.

**Common cause:** a new project, which starts this way.

**Fix:** choose a display in the designer's display picker, or write one:

<!-- check: project -->
```xml
<u8g2gl schema="1.2" name="weather-station" version="1.0.0">
    <targets>
        <target name="main">
            <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />
        </target>
    </targets>
</u8g2gl>
```

More: [`<display>`](project-files.md#display).

### UNKNOWN_TARGET

`U8G2GL_UNKNOWN_TARGET`, an error.

`generate --target` names a target that `u8g2gl.xml` does not declare.

**Common cause:** a typing mistake, or a display's name in place of the
target's.

**Fix:** use one of the names the message lists. They are the `name`s of the
project's `<target>` elements. Without `--target`, the first is built.

More: [`<targets>` and `<target>`](project-files.md#targets-and-target).

## Names

### MISSING_NAME

`U8G2GL_MISSING_NAME`, an error; in the designer, and with
`validate --fix-names`, a warning.

An element has no `name`. Names become identifiers in the generated C++, so
U8G2GL does not make one up while it builds.

**Common cause:** an element written by hand without one.

**Fix:** add a `name`, or run `u8g2gl validate --fix-names`, which writes a name
into the file for every element that lacks one.

<!-- check: view -->
```xml
<u8g2gl_hline name="rule" x="0" y="11" width="128" />
```

More: [`u8g2gl validate`](cli.md#u8g2gl-validate).

### INVALID_NAME

`U8G2GL_INVALID_NAME`, an error.

A name cannot be used in the generated C++.

**Common cause:** a capital, a space or a hyphen (`Rule-1`), a leading digit, two
underscores together, a C++ keyword such as `default`, or a start that is
reserved, such as `ui_` or `u8g2gl_`. A constant may not take a built-in one's
name (`screen_width`), and an enum subject's values must be C identifiers, so
`on-time` is refused.

An element inside a widget takes the widget's name in front of its own, and the
joined name is checked too.

**Fix:** use lowercase letters, digits and single underscores, starting with a
letter: `rule_1`, `on_time`.

**Reserved for screens.** A screen may not be called `dispatch`, `display`,
`event`, `font`, `get`, `handler`, `image`, `init`, `screen`, `set`, `style`,
`styles`, `subject` or `subjects`. An element's handle is
`ui_<screen>_<element>`, and U8G2GL keeps those starts for its own functions, so
that a new one never meets a name of yours. `display_page` is fine.

More: [identity and layout](elements/common.md#identity-and-layout).

### DUPLICATE_NAME

`U8G2GL_DUPLICATE_NAME`, an error.

Two things of the same kind share a name, so a reference could mean either.

**Common cause:** an element copied and pasted within a screen. The rule holds
for the elements of one screen or one widget's `<view>`, and for the project's
subjects, constants, styles, fonts, images and screens. In a manifest it holds
for its props, fields and the rest.

**Fix:** rename one of them, and anything that refers to it. Two screens may
each have an element of the same name.

More: [project files](project-files.md).

### NAME_COLLISION

`U8G2GL_NAME_COLLISION`, an error.

Two different things would get the same name in the generated C++, though their
names in the XML differ.

**Common cause:** an element inside a widget is generated under the widget's
name and its own, joined by `_`. So the element `b` of a widget named `a` is
`a_b`, the same as an element you named `a_b` yourself. Enum subjects can meet
the same way: value `g` of subject `e_f`, and value `f_g` of subject `e`.

**Fix:** rename one of the two things the message names. U8G2GL never renames
one for you.

More: [widgets](project-files.md#widgets).

### GENERATED_NAME_COLLISION

`U8G2GL_GENERATED_NAME_COLLISION`, an error.

The same trouble as [`NAME_COLLISION`](#name_collision), with a name U8G2GL
builds from several parts: a screen's name and an element's, or an element's and
its `<data>`'s.

**Common cause:** a list named `d` whose widget declares `<data name="rows">`,
beside another element named `d_rows`: both become `ui_main_d_rows` on the screen
`main`. Screens can meet too: element `c` of screen `a_b`, and element `b_c` of
screen `a`. A callback may also take a generated name.

**Fix:** rename one of the elements or screens the message names, or the
callback.

More: [generated files](project-files.md#generated-files).

## Things that are not declared

### UNKNOWN_FONT

`U8G2GL_UNKNOWN_FONT`, an error.

A font is used that `globals.xml` does not declare, or a `<builtin>` names a font
U8G2 does not have.

**Common cause:** one of U8G2's own fonts used without declaring it. Those need a
line in `<fonts>` too.

**Fix:** declare the font, or correct the name.

<!-- check: none (a fragment of globals.xml) -->
```xml
<fonts>
    <builtin name="u8g2_font_6x10_tr" />
</fonts>
```

More: [fonts](project-files.md#fonts-builtin-and-bdf).

### UNKNOWN_IMAGE

`U8G2GL_UNKNOWN_IMAGE`, an error.

An element names an image that `globals.xml` does not declare.

**Common cause:** a file's name (`wifi.xbm`) written on the element in place of
the image's name.

**Fix:** declare the file under `<images>`, and use its `name` on the element:

<!-- check: view -->
```xml
<u8g2gl_xbm name="signal" x="0" y="0" width="8" height="8" src="wifi" />
```

More: [images](project-files.md#images-xbm-and-convert).

### UNKNOWN_SUBJECT

`U8G2GL_UNKNOWN_SUBJECT`, an error.

A `bind_*` attribute or a condition names a subject that `globals.xml` does not
declare.

**Common cause:** a typing mistake, or a sigil: a subject is written bare, so
`bind_text="#station"` is wrong and `bind_text="station"` is right.

**Fix:** correct the name, or declare the subject under `<subjects>`. If the
message names a widget's prop, correct the value where the widget is placed.

<!-- check: view -->
```xml
<u8g2gl_label name="where" x="0" y="0" width="80" height="10"
              font="u8g2_font_6x10_tr" bind_text="station" />
```

More: [subjects](project-files.md#subjects-int-string-bool-time-enum-and-series) and
[bindings](attributes.md#bindings).

### UNKNOWN_STYLE

`U8G2GL_UNKNOWN_STYLE`, an error.

A `style`, a `focus_style` or a `<style name>` child names a style that is not
declared where the element can see it.

**Common cause:** a typing mistake, or a style declared in one screen's own
`<styles>` and used in another screen or inside a widget.

**Fix:** correct the name, or declare the style in `globals.xml`, where every
screen and widget can use it.

More: [styles](attributes.md#styles).

### UNKNOWN_CONSTANT

`U8G2GL_UNKNOWN_CONSTANT`, an error.

A position or size uses a `#name` that is not a constant.

**Common cause:** a typing mistake, or a constant not declared yet. The built-in
ones are `#screen_width`, `#screen_height`, `#parent_width` and
`#parent_height`.

**Fix:** correct the name, or declare it in `globals.xml`.

<!-- check: none (a fragment of globals.xml) -->
```xml
<consts>
    <int name="gap" value="4" />
</consts>
```

More: [values and sigils](attributes.md#values-and-sigils).

### UNKNOWN_SCREEN

`U8G2GL_UNKNOWN_SCREEN`, an error.

A `<screen_load_event>` loads a screen the project does not have, or names none.
`u8g2gl render` reports it too, for a `--screen` the project does not have.

**Common cause:** the file's name in place of the screen's. The file
`screen_settings.xml` holds `<screen name="settings">`, and the event wants
`settings`.

**Fix:** write the screen's `name`: `<screen_load_event screen="settings" />`.

More: [events](attributes.md#events).

### UNKNOWN_COMPONENT

`U8G2GL_UNKNOWN_COMPONENT`, an error.

A tag is not a built-in element and not one of your widgets.

**Common cause:** a typing mistake, a widget whose manifest is not at
`widgets/<name>/<name>.xml`, or a child that the element it is in does not take.

**Fix:** correct the tag, or add the widget. A built-in element's tag starts with
`u8g2gl_`: `<u8g2gl_label>`, not `<label>`.

More: [built-in elements](elements/README.md) and
[widgets](project-files.md#widgets).

### UNKNOWN_WIDGET

`U8G2GL_UNKNOWN_WIDGET`, an error.

Something that should be an element is not there. This is one of three things: a
tag starting `u8g2gl_` that no built-in element has, a `<focus name>` that names
no element of its screen, or a manifest's `extends` that names no element.

**Common cause:** a typing mistake, or an element that was renamed while the
focus ring kept its old name.

**Fix:** correct the tag or the name. A focus ring names elements by their
`name`, not their tag, and only elements written in that same screen. To extend
a C++ class of your own, give that class a manifest first.

More: [built-in elements](elements/README.md) and
[focus ring](attributes.md#focus-ring).

### UNKNOWN_ATTRIBUTE

`U8G2GL_UNKNOWN_ATTRIBUTE`, an error.

That tag does not take that attribute. It is reported in every file: a widget's
manifest and `globals.xml` as well as the screens.

**Common cause:** a typing mistake, an attribute from another element, or a
spelling an earlier version read, for which the message gives the one to write.
Three others are worth knowing:

- a line, box or other drawing element has no object to give a style to, so it
  takes no `style`;
- `style_` in front of an attribute works only for the ten style properties, so
  write `text`, not `style_text`;
- `<output prefix>` may only be `ui_`.

**Fix:** correct the spelling, or remove the attribute. Each element's page lists
what it takes.

**A project made by `u8g2gl init` before 1.0** wrote the display on the target:

<!-- check: none (what an earlier version wrote) -->
```xml
<target name="main" setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R2" />
```

It goes on a `<display>` inside the target now. The message gives the line to
write, with your own values. In the designer, open `u8g2gl.xml` and press **Move
it to `<display>`**, or choose any display.

<!-- check: project -->
```xml
<u8g2gl schema="1.2" name="weather-station" version="1.0.0">
    <targets>
        <target name="main">
            <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" rotation="R2" />
        </target>
    </targets>
</u8g2gl>
```

More: [built-in elements](elements/README.md) and
[common attributes](elements/common.md).

### UNKNOWN_PROP

`U8G2GL_UNKNOWN_PROP`, an error.

A widget uses a prop that its own `<api>` does not declare: as `$name` in its
`<view>`, or in a `<bind prop>`.

**Common cause:** a typing mistake, or a prop renamed in one place only.

**Fix:** declare the prop, or use a declared one's name.

<!-- check: widget -->
```xml
<widget name="wd_title">
    <api>
        <prop name="title" type="string" default="Home" />
    </api>
    <view>
        <u8g2gl_label name="text" x="0" y="0" width="60" height="10"
                      font="u8g2_font_6x10_tr" text="$title" />
    </view>
</widget>
```

More: [a layout widget](project-files.md#a-layout-widget).

## Values

### MISSING_REQUIRED

`U8G2GL_MISSING_REQUIRED`, an error.

Something that must be written is not there.

**Common cause:** an element with no `width` or `height`, or a label with no
`font`. Also: a screen or a widget without its `<view>`, a declaration without
its `name`, an enum subject with fewer than two `values`, or a `bind_text_fmt`
with no `bind_text` to format.

**Fix:** add what the message names. A size can also come from a binding, or
from both edges: `x="4" right="4"` needs no `width`. A `font` can come from a
style.

<!-- check: view -->
```xml
<u8g2gl_label name="title" x="4" right="4" y="0" height="10" style="body" text="Hello" />
```

More: [anchors and centring](attributes.md#anchors-and-centring).

### TYPE_MISMATCH

`U8G2GL_TYPE_MISMATCH`, an error.

A value, or the subject it is bound to, is of the wrong type.

**Common cause:** a string subject bound where an int is needed, a decimal or a
word where a whole number is needed, or a condition the subject's type does not
have: a bool subject takes only `eq` and `not_eq`. A series is a list, so a label
or a condition cannot use it: declare an `<int>` for the latest reading as well. `border="true"` is one: a border
is a width in pixels, so write `border="1"`. An `<xbm>` whose file is not an XBM
image is reported here too.

**Fix:** use a value or a subject of the type the message asks for. Export the
image again as XBM, or declare a PNG as a `<convert>`.

<!-- check: view -->
```xml
<u8g2gl_label name="offline" x="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Offline">
    <bind_flag_if_eq subject="online" ref_value="true" flag="hidden" />
</u8g2gl_label>
```

More: [types](elements/common.md#types) and
[conditions](attributes.md#conditions).

### INVALID_ENUM_VALUE

`U8G2GL_INVALID_ENUM_VALUE`, an error.

The value is not one of those allowed there.

**Common cause:** a near miss, such as `align="middle"` for `align="center"`, or
`flag="visible"`: a condition sets only `hidden` or `disabled`. An enum
subject's `value`, and a condition's `ref_value` for one, must be among its own
`values`. A series's `type` is one of `int8`, `uint8`, `int16` and `int32`.

**Fix:** use one of the values the message lists.

More: [common attributes](elements/common.md).

### STRING_TOO_LONG

`U8G2GL_STRING_TOO_LONG`, an error.

A string is longer than the room set aside for it by `max_len`.

**Common cause:** a string subject whose starting `value` does not fit. Without
a `max_len` it holds 32 bytes. It is counted in bytes, and an accented letter or
a symbol takes two or more.

**Fix:** raise `max_len`, which costs one byte of RAM per byte, or shorten the
text. For text in a widget's child element, the limit is in the widget's
manifest.

<!-- check: none (a fragment of globals.xml) -->
```xml
<string name="station" value="Kingsbury Junction" max_len="24" />
```

More: [subjects](project-files.md#subjects-int-string-bool-time-enum-and-series).

### FORMAT_MISMATCH

`U8G2GL_FORMAT_MISMATCH`, an error.

`bind_text_fmt` does not suit the subject it formats, or a number stepper's
`format` is not one it can write.

**Common cause:** `%s` or `%f` with an int subject, a percent sign written `%`
rather than `%%`, two conversions where there is one value, or any format at all
with a string subject, which is always shown as it is. In a stepper's `format`,
anything but one `%d`: it takes `+`, `0` and a width, but no precision, `-` or
`%x`. For a decimal point, use `decimals`.

**Fix:** use exactly one `%d`, `%i`, `%u`, `%x` or `%X` for an int subject. It may
have flags, a width and a precision, as `%03d` has. Remove `bind_text_fmt` for a
string one.

<!-- check: view -->
```xml
<u8g2gl_label name="battery" x="0" y="0" width="40" height="10"
              font="u8g2_font_6x10_tr" bind_text="level" bind_text_fmt="%d%%" />
```

More: [bindings](attributes.md#bindings).

### UNSUBSTITUTED_PROP

`U8G2GL_UNSUBSTITUTED_PROP`, an error.

A `$name` has nothing to stand for, so it would appear on the display as it is
written.

**Common cause:** `$name` in a screen or in `globals.xml`. It means a widget's own
prop, so it works only inside that widget's `<view>`. In a widget, a text prop
in the middle of other text (`text="Temp $unit"`) is not supported, and an int
prop in a sum needs a value.

**Fix:** in a screen, write the text itself, or `#name` for a constant. In a
widget, make the prop the whole value (`text="$label"`), and give an int prop a
`default`.

More: [values and sigils](attributes.md#values-and-sigils).

## Position and size

### OFF_PANEL

`U8G2GL_OFF_PANEL`, a warning.

Part of an element is past the display's right or bottom edge. It keeps its size,
and only the part on the display is drawn.

**Common cause:** a screen laid out for a larger display, or an `x` and a `width`
that add up to more than the display is wide.

**Fix:** move the element or make it smaller. Measuring from the right edge keeps
it on displays of every size. If it is meant to run off the edge, leave it.

<!-- check: view -->
```xml
<u8g2gl_label name="clock" right="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="12:00" />
```

More: [bounds](attributes.md#bounds).

### OUT_OF_BOUNDS

`U8G2GL_OUT_OF_BOUNDS`, an error.

An element is where it cannot be, or a number is outside its limits.

**Common cause:** a position before the left or top edge (`x="-8"`), a negative
size, or an element that runs past the edge of the element it is inside. Also: a
`radius` more than half the element's shorter side, an arc's angle outside 0 to
360, or a value outside the range its page gives: a progress bar's `value` is 0 to
100, `padding` is never negative, and a string subject's `max_len` is 1 to 65534.
On a slider or a number stepper, a `min_value` that is not below its `max_value`,
or a starting `value` outside them. On a selector or a list, a starting `value`
past the last option, and on a radio button one past its enum subject's names.

**Fix:** bring it inside the limits the message gives. A child can be sized by
its container:

<!-- check: view -->
```xml
<u8g2gl_obj name="card" x="8" y="14" width="112" height="36" border="1" radius="3">
    <u8g2gl_label name="where" x="4" y="4" width="#parent_width - 8" height="10"
                  font="u8g2_font_6x10_tr" bind_text="station" />
</u8g2gl_obj>
```

More: [bounds](attributes.md#bounds) and
[containers](attributes.md#containers).

### OVERCONSTRAINED

`U8G2GL_OVERCONSTRAINED`, an error.

An element is placed twice over, and the two could disagree. In a manifest, two
settings contradict each other.

**Common cause:** all three of `x`, `width` and `right`, or of `y`, `height` and
`bottom`. Or a glyph's `glyph` and `glyphs`. Or `hcenter` with `x` or `right`, or `vcenter` with `y` or `bottom`. In
a manifest: a prop both `required` and with a `default`, one with both `setter`
and `draw`, a `<bind>` with both `prop` and `setter`, or a `min` above its `max`.

**Fix:** remove one of those the message names. Each direction needs two of the
three, or centring and a size:

<!-- check: view -->
```xml
<u8g2gl_label name="banner" hcenter="true" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Centred" />
```

More: [anchors and centring](attributes.md#anchors-and-centring).

### UNRESOLVED_GEOMETRY

`U8G2GL_UNRESOLVED_GEOMETRY`, an error.

A position, a size or another whole number cannot be worked out.

**Common cause:** a `width` with neither `x` nor `right`, or a `height` with
neither `y` nor `bottom`. Or a value that depends on a size nobody knows:
`#parent_width`, or `right`, inside an element whose own width is bound or not
written.

**Fix:** give each direction a position. If the message names the container, give
the container a fixed size.

<!-- check: view -->
```xml
<u8g2gl_label name="title" x="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Hello" />
```

More: [anchors and centring](attributes.md#anchors-and-centring).

### INAPPLICABLE_ANCHOR

`U8G2GL_INAPPLICABLE_ANCHOR`, an error.

`right`, `bottom`, `hcenter` or `vcenter` is on an element that has no box to
place: a line, a pixel, a circle, an ellipse, a triangle or a
polygon.

**Common cause:** centring a circle, or a rule placed from the right.

**Fix:** place it by its own coordinates. They can be worked out from the
display's size:

<!-- check: view -->
```xml
<u8g2gl_circle name="dial" x="#screen_width / 2" y="#screen_height / 2" radius="20" />
```

More: [anchors and centring](attributes.md#anchors-and-centring).

### BOUND_GEOMETRY_ANCHORED_CHILD

`U8G2GL_BOUND_GEOMETRY_ANCHORED_CHILD`, an error.

An element's size changes while the firmware runs, and an element inside it is
placed by that size. Positions are worked out once, when you build, so the child
could not follow.

**Common cause:** `right`, `bottom`, `hcenter` or `vcenter` on a child of an
element with `bind_width` or `bind_height`.

**Fix:** place the child with `x` and `y`. A container whose position is bound,
rather than its size, may have children placed any way.

<!-- check: view -->
```xml
<u8g2gl_obj name="panel" x="0" y="0" height="20" bind_width="level">
    <u8g2gl_label name="tag" x="2" y="2" width="20" height="10"
                  font="u8g2_font_6x10_tr" text="On" />
</u8g2gl_obj>
```

More: [bindings](attributes.md#bindings).

### BOUND_POSITION_HAS_CHILDREN

`U8G2GL_BOUND_POSITION_HAS_CHILDREN`, an error, no longer reported.

An element whose position is bound had other elements inside it.

**Common cause:** `u8g2gl` older than 0.41.0, which did not allow this. Later
versions do: the children move with their container.

**Fix:** update `u8g2gl`. Nothing in the project needs to change.

More: [bindings](attributes.md#bindings).

### COORDINATE_OUT_OF_RANGE

`U8G2GL_COORDINATE_OUT_OF_RANGE`, an error.

A position or a size is a number the runtime cannot hold: below -32768 or above
32767.

**Common cause:** extra digits, or a sum that multiplies where it should add.

**Fix:** correct the number. No display is anywhere near that large.

More: [layout](attributes.md#layout).

### MALFORMED_EXPRESSION

`U8G2GL_MALFORMED_EXPRESSION`, an error.

A position or a size is not a whole number, nor a sum that can be read.

**Common cause:** a unit or a decimal (`4px`, `1.5`), a sum that stops early
(`#gap +`), a bracket that is not closed, or a constant without its `#`.

**Fix:** use whole numbers, `#constants`, `+ - * /` and round brackets.

<!-- check: view -->
```xml
<u8g2gl_label name="title" x="#gap" y="0" width="#screen_width - 2 * #gap" height="10"
              font="u8g2_font_6x10_tr" text="Hello" />
```

More: [values and sigils](attributes.md#values-and-sigils).

### NON_INTEGER_CONSTANT

`U8G2GL_NON_INTEGER_CONSTANT`, an error.

A position or a size uses a constant that is not a whole number.

**Common cause:** a `<string>` constant used in a sum, or an `<int>` constant with
a value such as `4.5` or `#gap`. A constant's value must be a plain number, not a
sum.

**Fix:** declare it as an `<int>` with a whole number, or use another constant.

More: [constants](project-files.md#consts-int-and-string).

### INTEGER_OVERFLOW

`U8G2GL_INTEGER_OVERFLOW`, an error.

A number, or a step in working out a sum, is too large for 32 bits: below
-2147483648 or above 2147483647.

**Common cause:** extra digits in a constant, or two large numbers multiplied.

**Fix:** correct the number. If the answer would fit but a step on the way does
not, divide before you multiply.

More: [values and sigils](attributes.md#values-and-sigils).

### DIVISION_BY_ZERO

`U8G2GL_DIVISION_BY_ZERO`, an error.

A position or a size divides by zero.

**Common cause:** a constant with the value 0 after a `/`, or two that cancel out
(`8 / (#a - #b)`).

**Fix:** change the constant or the sum. Division drops the remainder, so `1 / 2`
is 0, and dividing by that fails too.

More: [values and sigils](attributes.md#values-and-sigils).

## Elements

### DRAWING_ELEMENT_NEEDS_OBJECT

`U8G2GL_DRAWING_ELEMENT_NEEDS_OBJECT`, a warning from `validate` and in the
designer, an error from `generate`.

A line, box, circle or other drawing element is only ever drawn. It cannot hold
other elements, take focus or have events, and here it is asked to.

**Common cause:** a `<u8g2gl_box>` used as a container.

**Fix:** use `<u8g2gl_obj>`, which can do all three and can have a border. Or take
the children, the event or the focus stop away.

<!-- check: view -->
```xml
<u8g2gl_obj name="card" x="0" y="0" width="80" height="20" border="1">
    <u8g2gl_label name="title" x="4" y="4" width="60" height="10"
                  font="u8g2_font_6x10_tr" text="Hello" />
</u8g2gl_obj>
```

More: [containers](attributes.md#containers) and
[`<u8g2gl_obj>`](elements/u8g2gl_obj.md).

### INAPPLICABLE_FLAG

`U8G2GL_INAPPLICABLE_FLAG`, an error.

A condition sets `disabled` on a line, box or other drawing element, which cannot
be disabled.

**Common cause:** a condition copied from a button.

**Fix:** use `flag="hidden"`, the one flag a drawing element has.

<!-- check: view -->
```xml
<u8g2gl_hline name="rule" x="0" y="11" width="128">
    <bind_flag_if_eq subject="online" ref_value="false" flag="hidden" />
</u8g2gl_hline>
```

More: [conditions](attributes.md#conditions).

### TOO_MANY_OBJECTS

`U8G2GL_TOO_MANY_OBJECTS`, an error.

A screen has more than 254 objects, the most one screen can hold. Labels,
buttons, images and your widgets are objects. Lines, boxes and circles are not.

**Common cause:** a widget with many elements, placed many times.

**Fix:** split the screen into two, or replace labels that only make up a pattern
with drawing elements. For a long list, write a widget that takes `<data>` and
draws its own rows.

More: [widgets](project-files.md#widgets).

### NOT_YET_SUPPORTED

`U8G2GL_NOT_YET_SUPPORTED`, a warning from `validate` and in the designer, an
error from `generate`.

The project uses something U8G2GL understands but cannot build yet.

**Common cause:** a `<focus_ring>` inside a widget's `<view>`, the only such case
today.

**Fix:** put the ring in the screen, and list the widgets there by name:

<!-- check: none (part of a screen) -->
```xml
<focus_ring>
    <focus name="first_row" />
    <focus name="second_row" />
</focus_ring>
```

More: [focus ring](attributes.md#focus-ring).

## Focus and events

### INERT_FOCUS_STOP

`U8G2GL_INERT_FOCUS_STOP`, a warning.

The focus ring stops on an element, but pressing it does nothing.

**Common cause:** a button that has no event yet, or a label in the ring.

**Fix:** give the element an event, or take it out of the ring. If the stop is
only there to highlight the element, leave it.

<!-- check: view -->
```xml
<u8g2gl_button name="wifi" x="0" y="0" width="128" height="12"
               font="u8g2_font_6x10_tr" text="Wi-Fi">
    <event_cb callback="on_wifi" />
</u8g2gl_button>
<focus_ring>
    <focus name="wifi" />
</focus_ring>
```

More: [focus ring](attributes.md#focus-ring).

### DUPLICATE_FOCUS_ENTRY

`U8G2GL_DUPLICATE_FOCUS_ENTRY`, an error.

A focus ring lists the same element twice.

**Common cause:** a `<focus>` line copied and not changed.

**Fix:** remove the second one, or give it the name you meant.

More: [focus ring](attributes.md#focus-ring).

### PRESS_UNREACHABLE

`U8G2GL_PRESS_UNREACHABLE`, a warning.

An element has a `press` or `long_press` event that can never happen. A press
goes to the element that has focus, and no focus ring lists this one.

**Common cause:** a button with an event, on a screen with no `<focus_ring>` or
missing from it.

**Fix:** list the element in its screen's ring, as in the example under
[`INERT_FOCUS_STOP`](#inert_focus_stop). For a button inside a widget, put the
event on the widget where it is placed, and list the widget in the ring.

More: [focus ring](attributes.md#focus-ring).

### VALUE_CHANGED_UNREACHABLE

`U8G2GL_VALUE_CHANGED_UNREACHABLE`, a warning.

A `value_changed` event is on an element whose value a press never changes, so it
can never happen. Every built-in control's but
a button's does, and so does a widget's whose class changes it and whose file declares the event. A binding, or your firmware setting a
subject, does not count.

**Common cause:** `value_changed` on a progress bar or a label, to hear when its
subject changes.

**Fix:** use `trigger="press"`, or put the event on one of those. When
your firmware sets the subject, it already knows the value has changed. For a
widget of your own whose class returns `true` from `on_press_input()` or
`on_adjust_input()`, add `<event name="value_changed" />` to its `<api>`.

<!-- check: view -->
```xml
<u8g2gl_switch name="sound" x="0" y="0" width="24" height="12">
    <event_cb trigger="value_changed" callback="on_sound" />
</u8g2gl_switch>
<focus_ring>
    <focus name="sound" />
</focus_ring>
```

More: [events](attributes.md#events).

### INERT_FOCUS_STYLE

`U8G2GL_INERT_FOCUS_STYLE`, a warning.

A `focus_style` can never show, because the element never has focus.

**Common cause:** the element is not in its screen's focus ring, or it is inside
a widget's `<view>`, where only the widget as a whole can have focus.

**Fix:** list the element in the ring, or remove `focus_style`. For an element
inside a widget, put `focus_style` on the widget where it is placed.

More: [focus ring](attributes.md#focus-ring).

### INERT_ATTRIBUTE

`U8G2GL_INERT_ATTRIBUTE`, a warning.

An attribute, or a condition, does nothing on the element it is written on.

**Common cause:** every element with a box takes the same style properties, but
each uses only those its drawing needs. `padding` moves a button's text and
nothing else, and a switch has no text for `font` or `align`. A label's
scrolling attributes are used only when its `long_mode` is `scroll` or
`scroll_circular`. A condition does nothing beside `hidden="true"` or
`disabled="true"` for the same flag, because the flag is then always set.

**Fix:** remove the attribute. A later minor version may give it an effect,
which would then change your screen. A named style may set a property some of
its elements do not use: that is not reported. For a condition, remove
whichever of the two you do not want: usually the `hidden="true"`.

More: each element's page in the [element reference](elements/README.md) lists
what it does not use.

### UNKNOWN_TRIGGER

`U8G2GL_UNKNOWN_TRIGGER`, an error.

An event's `trigger` is not one there is.

**Common cause:** a name from another library, such as `click` or `clicked`.

**Fix:** use `press`, `long_press` or `value_changed`. Without a `trigger`, an
event happens on a press.

More: [events](attributes.md#events).

### INVALID_CALLBACK

`U8G2GL_INVALID_CALLBACK`, an error.

A `callback`, or a screen's `on_open` or `on_close`, cannot be the name of a C++
function, or one name is used for both kinds.

**Common cause:** a hyphen or a space (`on-press`), brackets after the name
(`on_press()`), a C++ keyword, a start of `u8g2gl_`, or an empty name.

**Fix:** use letters, digits and `_`, not starting with a digit:
`callback="on_press"`. Your firmware defines the function under that name. An
event's function and a screen's take different arguments, so give them
different names.

More: [events](attributes.md#events).

## Fonts and images

### MALFORMED_BDF_RANGE

`U8G2GL_MALFORMED_BDF_RANGE`, an error.

A `<bdf>` font's `range`, the characters to keep, cannot be read.

**Common cause:** a sign that only U8G2's own `bdfconv` tool reads (`32-126,~64`,
where `~` leaves a character out), the characters themselves (`A-Z`), a range that
runs backwards, or a comma too many.

**Fix:** write character numbers, in decimal or as `0x…`, up to `0xFFFF`. Join
ranges with `-` and separate items with commas:

<!-- check: none (a fragment of globals.xml) -->
```xml
<bdf name="small" src="fonts/small.bdf" range="0x20-0x7E,0xB0" />
```

More: [fonts](project-files.md#fonts-builtin-and-bdf).

### BDF_COMPILE_FAILED

`U8G2GL_BDF_COMPILE_FAILED`, an error, from `generate` and in the designer.

A `<bdf>` font could not be turned into one U8G2 can draw. The message says why.

**Common cause:** a `range` that holds none of the font's characters, or a file
that is not a BDF font (a renamed TTF, say).

**Fix:** correct the `range`, or leave it out to keep every character. If the file
is at fault, export it again as BDF from a font editor.

More: [fonts](project-files.md#fonts-builtin-and-bdf).

### GLYPH_OUTSIDE_RANGE

`U8G2GL_GLYPH_OUTSIDE_RANGE`, a warning.

Some text uses a character that its font leaves out, so nothing is drawn there.

**Common cause:** a `<bdf>` font whose `range` is only digits, used for words, or
an accented letter or a degree sign outside `0x20-0x7E`.

**Fix:** add the characters to the font's `range` (the message gives their
numbers), or use another font. Only text written in the XML is checked, so allow
for what your firmware will set as well.

More: [fonts](project-files.md#fonts-builtin-and-bdf).

### PROPORTIONAL_FONT

`U8G2GL_PROPORTIONAL_FONT`, a warning.

An element that lines its text up in columns has a font whose letters differ in
width, so the columns will not line up.

**Common cause:** an ordinary font on a `<u8g2gl_log>`.

**Fix:** use one of U8G2's fixed-width fonts, such as `u8g2_font_5x7_tf`. The name
often does not say, so look one up: the designer's font list has a **Width**
filter, and `u8g2gl fonts --height 7-10` has a **Fixed width** column.

<!-- check: view -->
```xml
<u8g2gl_log name="events" x="0" y="0" width="128" height="64"
            columns="25" rows="8" font="u8g2_font_5x7_mf" />
```

More: [`<u8g2gl_log>`](elements/u8g2gl_log.md).

### NUMBER_TOO_WIDE

`U8G2GL_NUMBER_TOO_WIDE`, a warning.

A number stepper is too narrow for the widest number in its range, so the number
will be cut off or run into its arrows.

**Common cause:** a `width` chosen for the number it starts at, with a negative
`min_value` or a longer `max_value`.

**Fix:** make it as wide as the message says, use a narrower font, or shorten the
range or the text in `format`. The size is measured with the font's narrowest
character, so with a proportional font leave a little more. A `<bdf>` font is not
measured.

<!-- check: view -->
```xml
<u8g2gl_spinbox name="offset" x="0" y="0" width="56" height="12" font="u8g2_font_6x10_tr"
                min_value="-1000" max_value="1000" />
```

More: [adjusting a value](attributes.md#adjusting-a-value).

### OPTION_TOO_WIDE

`U8G2GL_OPTION_TOO_WIDE`, a warning.

A selector is too narrow for its widest option, so the option will be cut off or
run into the arrows beside it.

**Common cause:** a longer option added later, or a selector that shows the names
of an enum subject's values.

**Fix:** make it as wide as the message says, shorten the option, or use a
narrower font. To show shorter words than an enum's names, write `options` with
one for each value. The size is measured with the font's narrowest character, so
with a proportional font leave a little more. A `<bdf>` font is not measured.

<!-- check: view -->
```xml
<u8g2gl_selector name="speed" x="0" y="0" width="62" height="12" font="u8g2_font_6x10_tr"
                 options="Automatic|Low|High" />
```

More: [choosing from options](attributes.md#choosing-from-options).

### SERIES_TOO_LONG

`U8G2GL_SERIES_TOO_LONG`, a warning.

A bar chart has more bars than it is pixels wide, so some of them cover others.
Each place in the series is one bar.

**Common cause:** `type="bar"` on a series that is long enough for a line.

**Fix:** make the chart wider, give it a shorter series, or use `type="line"`,
where many readings can share a column and none is lost.

<!-- check: view -->
```xml
<u8g2gl_chart name="music" x="0" y="0" width="128" height="30" type="bar" />
```

More: [`<u8g2gl_chart>`](elements/u8g2gl_chart.md).

### CHOICE_OPTIONS

`U8G2GL_CHOICE_OPTIONS`, an error, or a warning when it only does less than you
meant.

The options of a selector, a list or an icon menu do not work:

- **There are none** (a warning), so there is nothing to choose from.
- **There are `options` and `rows`.** A list has rows you write or rows your
  sketch adds, not both.
- **Their number is not the enum subject's.** More options than it has values is
  an error; with fewer, the last values cannot be chosen, a warning.
- **One is longer than 63 bytes**, so its end would not be drawn.
- **`rows` on a widget that extends the list.** Only `<u8g2gl_list>` itself can
  hold rows.
- **An icon menu has no icons** (a warning), or not one for each option.

**Common cause:** a selector just added and not filled in, or a value added to an
enum subject and not to the options.

**Fix:** write `options`, with a bar between them and one for each value of an
enum subject, in its order. Leave them out to show the enum's own names. For a
list your sketch fills, write `rows` alone.

<!-- check: view -->
```xml
<u8g2gl_selector name="mode" x="0" y="0" width="60" height="12" font="u8g2_font_6x10_tr"
                 options="Off|Low|High" />
```

More: [choosing from options](attributes.md#choosing-from-options).

### CHOICE_UNBOUND

`U8G2GL_CHOICE_UNBOUND`, a warning.

A radio button has no `bind_value`, so it never gets its dot and nothing hears a
press on it.

**Common cause:** a radio button just added, or a group made without a subject to
hold the choice.

**Fix:** bind each of the choices to the same int or enum subject, and give each
its own `value`.

<!-- check: view -->
```xml
<u8g2gl_radio name="clear" x="0" y="0" width="60" height="12" font="u8g2_font_6x10_tr"
              text="Clear" value="clear" bind_value="weather" />
```

More: [choosing from options](attributes.md#choosing-from-options).

### IMAGE_CONVERT_FAILED

`U8G2GL_IMAGE_CONVERT_FAILED`, an error, from `generate` and in the designer.

A `<convert>` image could not be read, or is not the size it is declared to be.

**Common cause:** `width` and `height` that differ from the PNG's own. Images are
never resized for you. Other causes: a JPEG renamed to `.png`, a damaged file, or
a PNG saved as interlaced.

**Fix:** write the PNG's real size, or resize the file. Save it again as a PNG
that is not interlaced if the message says that.

<!-- check: none (a fragment of globals.xml) -->
```xml
<convert name="logo" src="assets/logo.png" width="16" height="16" />
```

More: [images](project-files.md#images-xbm-and-convert).

### IMAGE_SIZE_MISMATCH

`U8G2GL_IMAGE_SIZE_MISMATCH`, an error.

An image element is not the size of its image, or its `width` or `height` is
bound to a subject. An image is drawn at its own size, never cropped or scaled,
and any other size would draw it garbled.

Or the `images` of an icon menu are not all one size. The message names two that
differ.

**Common cause:** a `width` and `height` left over from another image, or an
image file that was replaced by one of another size.

**Fix:** give the element the size the message names. In the designer, choose the
image again in `src`: it sets both. For an icon menu, use images of one size.

<!-- check: none (needs a project with a 16x16 image) -->
```xml
<u8g2gl_xbm name="mark" x="0" y="0" width="16" height="16" src="logo" />
```

More: [`<u8g2gl_xbm>`](elements/u8g2gl_xbm.md).

### MISSING_COMPILED_FONT

`U8G2GL_MISSING_COMPILED_FONT`, an error.

A `<bdf>` font reached the generator without having been compiled. Your project is
not at fault: this is a mistake in U8G2GL, or in a program that uses U8G2GL's
code.

**Common cause:** a program that calls the generator without compiling the
project's fonts first.

**Fix:** if `u8g2gl` or the designer shows this, please
[report it](https://github.com/cblabs-org/u8g2gl/issues). In a program of your
own, pass the result of `compileProjectAssets()` to `generate()`.

More: [fonts](project-files.md#fonts-builtin-and-bdf).

### MISSING_COMPILED_IMAGE

`U8G2GL_MISSING_COMPILED_IMAGE`, an error.

An image reached the generator without having been read. As with
[`MISSING_COMPILED_FONT`](#missing_compiled_font), your project is not at fault.

**Common cause:** a program that calls the generator without reading the project's
images first.

**Fix:** if `u8g2gl` or the designer shows this, please
[report it](https://github.com/cblabs-org/u8g2gl/issues). In a program of your
own, pass the result of `compileProjectAssets()` to `generate()`.

More: [images](project-files.md#images-xbm-and-convert).

## Writing a widget

### CIRCULAR_REFERENCE

`U8G2GL_CIRCULAR_REFERENCE`, an error.

A widget contains itself, or extends itself, by way of others.

**Common cause:** `wd_a`'s `<view>` holds a `<wd_b>`, and `wd_b`'s holds a
`<wd_a>`.

**Fix:** break the circle the message spells out. Move the part both need into a
third widget.

More: [widgets](project-files.md#widgets).

### SHADOWED_FRAMEWORK_MANIFEST

`U8G2GL_SHADOWED_FRAMEWORK_MANIFEST`, an error.

A manifest in `widgets/` has the name of a built-in element.

**Common cause:** a built-in's manifest copied into the project, to change it or
because an editor seemed to need it.

**Fix:** delete the copy. To make your own version, give it another name and
extend the built-in one: `<widget name="wd_label" extends="u8g2gl_label">`.

More: [widgets](project-files.md#widgets).

### EXTENDS_DRAWING_ELEMENT

`U8G2GL_EXTENDS_DRAWING_ELEMENT`, an error.

A manifest's `extends` names a line, box or other drawing element, which has no
C++ class to extend.

**Common cause:** `extends="u8g2gl_box"`, for a widget that looks like a box.

**Fix:** write `extends="u8g2gl_obj"` and draw the box in your class.

More: [a C++ widget](project-files.md#a-c-widget).

### DRAWING_ELEMENT_EXTENDS

`U8G2GL_DRAWING_ELEMENT_EXTENDS`, an error.

A manifest whose props all have `draw`, which makes it a drawing element, also has
`extends`. A drawing element has no class, so it can extend nothing.

**Common cause:** `extends` left over from a C++ widget's manifest.

**Fix:** remove `extends`. Or, if the widget has a class, use `setter` in place of
`draw`.

More: [the manifest](project-files.md#the-manifest).

### MIXED_EMISSION_TARGETS

`U8G2GL_MIXED_EMISSION_TARGETS`, an error.

Some of a manifest's props have `setter` and others have `draw`. An element is
either a class, whose props are set by its methods, or a drawing function, whose
props are its arguments.

**Common cause:** props copied from two different manifests.

**Fix:** use `setter` for every prop of a widget with a class, and `draw` for
every prop of a drawing element.

More: [the manifest](project-files.md#the-manifest).

### BINDING_ALIAS

`U8G2GL_BINDING_ALIAS`, an error.

A `<bind>` gives a second name to a binding the widget already has.

**Common cause:** a widget that extends the label and declares
`<bind name="bind_words" setter="bind_text">`, though it already has `bind_text`
from the label.

**Fix:** give the `<bind>` the name in the message. Or delete it, since a widget
has every binding of the element it extends.

More: [the manifest](project-files.md#the-manifest).

### INAPPLICABLE_BIND_PROP

`U8G2GL_INAPPLICABLE_BIND_PROP`, an error.

A `<bind>` has `prop`, which asks U8G2GL to write the binding's code. It can do
that only for a widget with both a `<view>` and a C++ class.

**Common cause:** `prop` on a widget that is only a C++ class.

**Fix:** write `setter`, naming a method of your class that binds the subject. Or
give the widget a `<view>`.

<!-- check: widget -->
```xml
<widget name="wd_dial" extends="u8g2gl_obj">
    <api>
        <prop name="angle" type="int" default="0" setter="set_angle" />
        <bind name="bind_angle" type="int" setter="bind_angle" />
    </api>
</widget>
```

More: [a C++ widget](project-files.md#a-c-widget) and
[a layout + C++ widget](project-files.md#a-layout--c-widget).

### INVALID_DATA_DECLARATION

`U8G2GL_INVALID_DATA_DECLARATION`, an error.

A `<data>`, `<element>`, `<event>` or `<buffer>` in a manifest breaks one of its
rules. The message says which.

**Common cause:**

- it is in a widget with no C++ class, which has no method to call;
- `access` is not a C++ method's name (`add-row`);
- a `capacity`, `repeat` or `max_len` is neither a number nor one of the widget's
  int props;
- a field has a limit its type does not take, such as `min` on a string, or an
  enum field or argument has no `values`.

**Fix:** correct what the message names. A list of up to eight rows:

<!-- check: widget -->
```xml
<widget name="wd_list" extends="u8g2gl_obj">
    <api>
        <data name="rows" access="add_row" capacity="8">
            <field name="title" type="string" max_len="16" />
            <field name="count" type="int" min="0" max="99" />
        </data>
    </api>
</widget>
```

More: [the manifest](project-files.md#the-manifest).

### UNSIZED_DATA

`U8G2GL_UNSIZED_DATA`, a warning from `validate` and in the designer, an error
from `generate`.

The memory for a widget's rows, or for its `<buffer>`, cannot be worked out. It is
set aside when you build, so every size must be known then.

**Common cause:** a `<data>` with no `capacity`, or a string `<field>` with no
`max_len`. Or a size taken from a prop that this widget was not given, or was
given a negative number for.

**Fix:** add `capacity` and `max_len`, as in the example under
[`INVALID_DATA_DECLARATION`](#invalid_data_declaration). If a prop sets the size,
give it a `default`, or a value where the widget is placed.

More: [the manifest](project-files.md#the-manifest).

### VIEW_BASE_INCLUDE

`U8G2GL_VIEW_BASE_INCLUDE`, an error.

The header of a layout + C++ widget does not include the base class that U8G2GL
generates for it, or includes it by a path that does not lead there.

**Common cause:** `#include "wd_status_view.hpp"` without the folders, or a change
to `<output dir>`.

**Fix:** use the line the message gives. It is the path from the widget's own
folder: `#include "../../generated/wd_status_view.hpp"`.

More: [a layout + C++ widget](project-files.md#a-layout--c-widget).

### WIDGET_ASSET_SYMBOL

`U8G2GL_WIDGET_ASSET_SYMBOL`, an error.

A widget's C++ names a generated font or image, such as `ui_font_small` or
`ui_image_wifi`. Those exist only in one project's firmware, so the widget could
not be built in the designer or used in another project.

**Common cause:** a name copied from the generated code.

**Fix:** let the project give the widget its font or image, through a prop of
`type="font"` or `type="image"`. For a font the widget always uses, name one of
U8G2's own (`u8g2_font_…`) in the C++.

More: [the manifest](project-files.md#the-manifest).

### INVALID_PALETTE_METADATA

`U8G2GL_INVALID_PALETTE_METADATA`, an error.

A `label`, `category` or `description` on `<api>` is empty, too long, or on more
than one line.

**Common cause:** a description that has grown. The limits are 32 characters for
`label`, 24 for `category` and 120 for `description`.

**Fix:** shorten it to one line within the limit, or remove the attribute.

More: [the manifest](project-files.md#the-manifest).

### INVALID_ICON

`U8G2GL_INVALID_ICON`, an error.

An `icon` on `<api>` is not one of the icons the designer has.

**Common cause:** a capital (`Gauge`), or a name from another set of icons.

**Fix:** use the name of a [Lucide](https://lucide.dev/icons) icon, in lowercase
with hyphens: `icon="gauge"`, `icon="chart-line"`.

More: [the manifest](project-files.md#the-manifest).

## Commands

### USAGE

`U8G2GL_USAGE`, an error.

A command was not written as `u8g2gl` expects, so it did nothing. Only `--json`
output shows this code; without it, the message is printed on its own. The exit
status is 2, which no other problem gives.

**Common cause:** a misspelt option or command, or an option without its value.

**Fix:** check the command against `u8g2gl --help`.

More: [CLI reference](cli.md).

### COMMAND_FAILED

`U8G2GL_COMMAND_FAILED`, an error.

Something outside the project stopped the command. The message is usually the
system's own.

**Common cause:** `design --port` names a port another program is using
(`EADDRINUSE`), or the command may not write to a folder (`EACCES`).

**Fix:** choose another port, or leave out `--port`; or write to a folder that is
yours. If the message makes no sense, it may be a fault in U8G2GL:
[report it](https://github.com/cblabs-org/u8g2gl/issues).

More: [CLI reference](cli.md).

### BROKEN_INSTALL

`U8G2GL_BROKEN_INSTALL`, an error.

This copy of `u8g2gl` is not complete, or was built from older source than the
source beside it. Your project is not at fault.

**Common cause:** an install that was interrupted, or a source checkout that was
updated and not built again.

**Fix:** install it again with `npm install -g u8g2gl`. In a checkout, run
the build the message names.

More: [CLI reference](cli.md#global-options).

### NO_TOOLCHAIN

`U8G2GL_NO_TOOLCHAIN`, an error, from `u8g2gl toolchain`.

There is no Emscripten of the kind you asked for, at the version U8G2GL needs, or
`toolchain install` did not install it. Only the designer uses it, to compile
your own C++ widgets and the Run test.

**Common cause:** it was never installed, or `install` was run with no terminal
to ask on and without `--yes`.

**Fix:** run `u8g2gl toolchain install --yes`. It takes about 1.3 GB of disk space.

More: [`u8g2gl toolchain`](cli.md#u8g2gl-toolchain).

### PROJECT_EXISTS

`U8G2GL_PROJECT_EXISTS`, an error, from `u8g2gl init`.

`init` would have to replace something that is already there, and it never does.
Nothing was written.

**Common cause:** `init` run twice in one folder, or in a folder that has one of
the files it writes.

**Fix:** if the folder already holds a project, open it with `u8g2gl design`.
Otherwise choose another folder, or move the file the message names.

More: [`u8g2gl init`](cli.md#u8g2gl-init).

### UNKNOWN_SAMPLE_SET

`U8G2GL_UNKNOWN_SAMPLE_SET`, an error, from `u8g2gl render --samples`.

The project has no sample set of that name. Nothing was drawn.

**Common cause:** a misspelt name, or the file's path in place of the set's name.

**Fix:** use one of the names the message lists. The set `night` is the file
`samples/night.json`. With no sets, leave out `--samples` to draw the values
`globals.xml` declares, or make a set in the designer.

More: [`u8g2gl render`](cli.md#u8g2gl-render).

### CANNOT_FOCUS

`U8G2GL_CANNOT_FOCUS`, an error, from `u8g2gl render --focus`.

The element cannot have the focus, on the device or in a picture. Nothing was
drawn. The message says which of the causes below it is.

**Common cause:** a misspelt name, or an element that its screen's
`<focus_ring>` does not list. A shape, and an element inside a widget, can never
be listed. An element that is hidden or disabled with the values being drawn is
passed over, as on the device.

**Fix:** use a name the message lists, or add a `<focus>` for the element to its
screen's `<focus_ring>`. For a hidden or disabled one, draw with values that show
it: `--samples`, or the values in `globals.xml`.

More: [`u8g2gl render`](cli.md#u8g2gl-render).

### RENDER_FILE_IN_THE_WAY

`U8G2GL_RENDER_FILE_IN_THE_WAY`, an error, from `u8g2gl render`.

`render` would have to replace something it did not make, or write through a
link, and it never does. Nothing was written. The same code says that the folder
or an image could not be written.

**Common cause:** `--out` names a picture of your own, or a folder that holds
one with a screen's name.

**Fix:** move the file the message names, or choose another folder with `--out`.
An image `render` made and another program saved again counts as yours.

More: [`u8g2gl render`](cli.md#u8g2gl-render).

### EDITED_FILE_REPLACED

`U8G2GL_EDITED_FILE_REPLACED`, a warning, from `u8g2gl generate`.

A file U8G2GL generated had been edited since, and `generate` replaced or
deleted it, so the edit is gone. With `--check` nothing was written: the message
says what `generate` would do. In the designer, **Generate** asks first.

**Common cause:** code of your own typed into a file under `generated/`, or a
formatter run over it.

**Fix:** to get the edit back, use your editor's undo or `git`. Keep code of your
own in your own files, and leave `generated/` out of any formatter.

More: [generated files](project-files.md#generated-files),
[Customise with C++](customising-with-cpp.md).

### SKILL_FILE_IN_THE_WAY

`U8G2GL_SKILL_FILE_IN_THE_WAY`, an error, from `u8g2gl skill install`.

There is already a skill in that folder, and it is not one U8G2GL wrote and
nobody has touched since. Nothing was written, for any agent.

**Common cause:** you or your agent edited the installed skill, or a later
version of `u8g2gl` installed it.

**Fix:** copy what you want to keep out of the file, then run the command again
with `--force`. If the message says the skill is from a later version, update
`u8g2gl` with `npm install -g u8g2gl@latest`.

More: [`u8g2gl skill`](cli.md#u8g2gl-skill).

### INVALID_SKETCH_NAME

`U8G2GL_INVALID_SKETCH_NAME`, an error, from `u8g2gl init --arduino`.

The Arduino IDE would not open the folder as a sketch. A sketch is named after
its folder, and the IDE allows only certain names.

**Common cause:** a space in the folder's name.

**Fix:** use letters, digits, `_`, `-` and `.`, not starting with `-` or `.`, and
at most 63 characters: `u8g2gl init weather_station --arduino`.

More: [sketch layouts](cli.md#sketch-layouts---arduino-and---platformio).

## Builds and test runs in the designer

### EDITOR_BUILD

`U8G2GL_EDITOR_BUILD`, an error or a warning, in the designer.

The designer could not build your widgets' C++ to draw them on the canvas. Each
line the build reported about a file is listed under this code, and the message is
the build's own.

**Common cause:** a mistake in a widget's `.hpp` or `.cpp`. Other problems that
stop a build, such as [`WIDGET_PLATFORM_HEADER`](#widget_platform_header), are
listed here too.

**Fix:** start with the first line that names one of your own files; later ones
often follow from it. Save the file and build again.

More: [`u8g2gl design`](cli.md#u8g2gl-design).

### EDITOR_COMPILE

`U8G2GL_EDITOR_COMPILE`, an error or a warning.

The C++ compiler reported a problem while building for the designer. The Problems
panel shows it as [`EDITOR_BUILD`](#editor_build).

**Common cause:** a mistake in a widget's C++, or a method that the manifest names
and the class does not have.

**Fix:** correct the C++ at the line given. If the line is in generated code,
compare the widget's class with its manifest: the methods in `setter` and
`access`, and their arguments.

More: [a C++ widget](project-files.md#a-c-widget).

### WIDGET_PLATFORM_HEADER

`U8G2GL_WIDGET_PLATFORM_HEADER`, an error, when the designer builds.

A widget's C++ includes a header for one kind of board: `Arduino.h`, FreeRTOS or
ESP-IDF. The designer runs widgets in the browser, where those do not exist.

**Common cause:** `#include <Arduino.h>` for `millis()` or `Serial`.

**Fix:** keep to U8G2's and U8G2GL's headers in a widget. Do the board's work in
your firmware, and pass the result to the widget through a subject or a method.

More: [a C++ widget](project-files.md#a-c-widget).

### TEST_RUN_BUILD

`U8G2GL_TEST_RUN_BUILD`, an error or a warning, in the designer.

A test run could not build the project. It is [`EDITOR_BUILD`](#editor_build) for
a test run, which builds the same code your firmware gets.

**Common cause:** as for `EDITOR_BUILD`: most often a mistake in a widget's C++.

**Fix:** correct the first line that names one of your own files, and run the test
again.

More: [`u8g2gl design`](cli.md#u8g2gl-design).

### TEST_RUN_SCREEN

`U8G2GL_TEST_RUN_SCREEN`, an error, in the designer.

A test run was asked for a screen that the project, as built, does not have.

**Common cause:** the screen was renamed or removed after it was opened.

**Fix:** open a screen the project has, and start the test run again.

More: [screen files](project-files.md#screen-files).

### TEST_RUN_FRAME

`U8G2GL_TEST_RUN_FRAME`, an error, in the designer.

A widget's preview frame is larger than the display. A test run draws on the
display of the project's first target, so the frame would be cut off.

**Common cause:** a frame made for a second, larger target.

**Fix:** make the frame no larger than the size the message gives, or put the
larger target first in `u8g2gl.xml`.

More: [`<targets>` and `<target>`](project-files.md#targets-and-target).

### TEST_RUN_SAMPLES

`U8G2GL_TEST_RUN_SAMPLES`, an error, in the designer.

A test run could not use a sample set. The message names the set and what is wrong.

**Common cause:** a subject, screen or element that has been renamed or removed
since the set was written, or a value of the wrong type.

**Fix:** correct the set. The Problems panel lists what is wrong with each one.

More: [sample sets](project-files.md#sample-sets).

## Sample sets

A sample set is a file in `samples/` that gives the designer values to draw with.
Your firmware never uses it, and `validate` and `generate` do not read it, so none
of these stops a build. A problem that is a warning leaves out only the value or
the row at fault.

### SAMPLE_JSON

`U8G2GL_SAMPLE_JSON`, an error.

The file is not valid JSON, so none of the set is used.

**Common cause:** a comma after the last item, a missing comma or quote, single
quotes, or a comment.

**Fix:** correct the place the message points at.

More: [sample sets](project-files.md#sample-sets).

### SAMPLE_VERSION

`U8G2GL_SAMPLE_VERSION`, an error.

The set does not say which version of the format it uses, or names one this
designer does not read. None of the set is used.

**Common cause:** a file written by hand without its first line.

**Fix:** start the file with `"u8g2gl_samples": 1`, a number and not in quotes.

More: [sample sets](project-files.md#sample-sets).

### SAMPLE_SHAPE

`U8G2GL_SAMPLE_SHAPE`, a warning; an error when the file is not a JSON object at
all.

Part of the set is not laid out as the format says, or is not part of the format.

**Common cause:** a misspelt `values`, `rows` or `screens`, one row written without
the `[ ]` round it, or `screens` that is not a list of file names. The rows of a
saved widget frame are checked in the same way.

**Fix:** follow this layout:

```json
{
  "u8g2gl_samples": 1,
  "screens": ["screens/screen_home.xml"],
  "values": { "station": "Ashby Road" },
  "rows": {
    "screens/screen_home.xml": {
      "list": [{ "title": "First", "count": 3 }]
    }
  }
}
```

More: [sample sets](project-files.md#sample-sets).

### SAMPLE_UNKNOWN_SUBJECT

`U8G2GL_SAMPLE_UNKNOWN_SUBJECT`, a warning.

`values` names a subject that `globals.xml` does not declare.

**Common cause:** the subject was renamed or removed.

**Fix:** correct the name, or delete the value.

More: [subjects](project-files.md#subjects-int-string-bool-time-enum-and-series).

### SAMPLE_UNKNOWN_SCREEN

`U8G2GL_SAMPLE_UNKNOWN_SCREEN`, a warning.

`screens` or `rows` names a screen file the project does not have.

**Common cause:** the screen's name (`home`) in place of its file, or a file that
was renamed.

**Fix:** write the file's path from the project folder:
`"screens/screen_home.xml"`.

More: [sample sets](project-files.md#sample-sets).

### SAMPLE_SCREEN_NOT_LISTED

`U8G2GL_SAMPLE_SCREEN_NOT_LISTED`, a warning.

The set has rows for a screen that its own `screens` list leaves out, so the
designer does not offer it as one of that screen's sets.

**Common cause:** rows added for another screen, and the list not changed.

**Fix:** add the file to `screens`, or delete its rows. If you delete `screens`,
the set belongs to every screen it has rows for.

More: [sample sets](project-files.md#sample-sets).

### SAMPLE_UNKNOWN_ELEMENT

`U8G2GL_SAMPLE_UNKNOWN_ELEMENT`, a warning.

`rows` names an element that the screen does not have.

**Common cause:** the element was renamed, or the widget's tag was written in
place of the element's `name`.

**Fix:** use the element's `name`, or delete the rows.

More: [sample sets](project-files.md#sample-sets).

### SAMPLE_NO_DATA

`U8G2GL_SAMPLE_NO_DATA`, a warning.

The set gives rows to an element that takes none.

**Common cause:** the element's manifest declares no `<data>`, as with a label. Or
it declares more than one, which a sample set cannot fill.

**Fix:** delete the rows. To give a label a sample value, set the subject it is
bound to, under `values`.

More: [the manifest](project-files.md#the-manifest).

### SAMPLE_UNKNOWN_FIELD

`U8G2GL_SAMPLE_UNKNOWN_FIELD`, a warning.

A row has a field that the widget's `<data>` does not declare. The row is left
out.

**Common cause:** a typing mistake, or a field renamed in the manifest.

**Fix:** use the names of the manifest's `<field>` elements.

More: [the manifest](project-files.md#the-manifest).

### SAMPLE_VALUE

`U8G2GL_SAMPLE_VALUE`, a warning.

A value does not suit its subject or field, or a row has a field missing. That
row is left out; for a subject, the value declared in `globals.xml` is drawn, so
the picture does not show the one you gave.

**Common cause:** a number in quotes, an enum's number in place of its name, a
value outside the field's `min` and `max`, or text longer than
its `max_len` (32 for a string subject without one), which counts bytes: `é` and
`°` take two each.

**Fix:** match the type: `"level": 40`, `"online": true`, `"weather": "rain"`.
Give every field of a row a value; only a field that repeats may be left out.

More: [sample sets](project-files.md#sample-sets).

### SAMPLE_CAPACITY

`U8G2GL_SAMPLE_CAPACITY`, a warning.

The set has more rows than the widget has room for. The rest are left out, as they
would be on the device.

**Common cause:** a long sample list, or a `capacity` that is too small.

**Fix:** delete the extra rows, or raise the widget's `capacity`, which costs RAM
on the device.

More: [the manifest](project-files.md#the-manifest).

## Saved widget frames

The designer keeps the frames you save while previewing a widget in
`samples/widget-previews.json`. Like a sample set, the file is never compiled. A
saved frame's rows are checked as a sample set's are, so they can also have the
problems [above](#sample-sets).

### PREVIEW_JSON

`U8G2GL_PREVIEW_JSON`, an error.

The file is not valid JSON, so no saved frame is shown.

**Common cause:** an edit by hand that left out a comma or a quote, or the marks
Git leaves in a file after a merge conflict.

**Fix:** correct the place the message points at.

More: [sample sets](project-files.md#sample-sets).

### PREVIEW_VERSION

`U8G2GL_PREVIEW_VERSION`, an error.

The file does not say which version of the format it uses, or names one this
designer does not read. No saved frame is shown.

**Common cause:** a first line lost in an edit by hand, or a file saved by a newer
designer.

**Fix:** start the file with `"u8g2gl_widget_previews": 1`, or update `u8g2gl`.

More: [sample sets](project-files.md#sample-sets).

### PREVIEW_SHAPE

`U8G2GL_PREVIEW_SHAPE`, a warning; an error when the file is not a JSON object at
all.

Part of the file is not laid out as the format says, or is not part of the format.

**Common cause:** an edit by hand.

**Fix:** follow this layout, or delete the frame and save it again in the
designer:

```json
{
  "u8g2gl_widget_previews": 1,
  "widgets": {
    "wd_dial": [
      { "name": "Half", "width": 40, "height": 40, "props": { "angle": 180 } }
    ]
  }
}
```

More: [sample sets](project-files.md#sample-sets).

### PREVIEW_UNKNOWN_WIDGET

`U8G2GL_PREVIEW_UNKNOWN_WIDGET`, a warning.

There are saved frames for a widget the project does not have.

**Common cause:** the widget was renamed or removed.

**Fix:** change the name in the file to the widget's new one, or delete its
frames.

More: [widgets](project-files.md#widgets).

### PREVIEW_UNKNOWN_PROP

`U8G2GL_PREVIEW_UNKNOWN_PROP`, a warning.

A saved frame sets a prop that the widget does not declare. The frame is drawn
without it.

**Common cause:** the prop was renamed or removed, or belongs to the element the
widget extends. A frame takes only the props in the widget's own manifest.

**Fix:** correct the name, or delete the value.

More: [the manifest](project-files.md#the-manifest).

### PREVIEW_VALUE

`U8G2GL_PREVIEW_VALUE`, a warning.

A saved frame gives a prop a value of the wrong type. The frame is drawn with the
prop's default.

**Common cause:** a prop whose type or `values` changed after the frame was saved.

**Fix:** choose the value again in the designer. In the file, an int is a number
or the `"#name"` of an int constant, a bool is `true` or `false`, and the rest are
text. A subject prop takes the name of a declared subject.

More: [types](elements/common.md#types).

### PREVIEW_ROWS_COLLECTION

`U8G2GL_PREVIEW_ROWS_COLLECTION`, a warning.

A saved frame has rows for something that takes none. The rows are left out.

**Common cause:** an element inside the widget was renamed, or its manifest now
declares no `<data>`, or more than one.

**Fix:** use one of the names the message lists (`.` is the widget itself), or
delete the rows.

More: [the manifest](project-files.md#the-manifest).

### PREVIEW_REQUIRED

`U8G2GL_PREVIEW_REQUIRED`, an error.

A saved frame gives no value for a prop that the widget must have. The frame is
listed, but is not drawn or tested.

**Common cause:** a prop marked `required` in the manifest after the frame was
saved.

**Fix:** choose the frame in the designer and give the prop a value. Or give the
prop a `default` in the manifest, in place of `required`.

More: [the manifest](project-files.md#the-manifest).

### PREVIEW_SIZE

`U8G2GL_PREVIEW_SIZE`, a warning.

A saved frame's `width` or `height` is missing, not a whole number, less than 1, or
larger than the largest display the project has. The frame is left out.

**Common cause:** the project was moved to a smaller display after the frame was
saved.

**Fix:** correct the size in the file. The message gives the largest allowed.

More: [`<targets>` and `<target>`](project-files.md#targets-and-target).

### PREVIEW_NAME

`U8G2GL_PREVIEW_NAME`, a warning.

A saved frame has no usable name, or the same name as an earlier frame of the same
widget. The frame is left out.

**Common cause:** a frame copied within the file, or a name with a space at one
end.

**Fix:** give each of a widget's frames a different name, from 1 to 64 characters.

More: [sample sets](project-files.md#sample-sets).
