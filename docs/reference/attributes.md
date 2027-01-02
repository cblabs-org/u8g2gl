# Attributes, bindings and events

How the parts of a screen that are not one element's own properties work:
values and sigils, layout helpers, bindings, conditions, styles, the focus ring,
events, and the events a C++ class hears. Each element's own properties are on
its [element page](elements/README.md); the attributes every element shares are
tabulated in [common attributes](elements/common.md). For why each rule is as it
is, follow the links to the [design spec](../design_spec.md).

Every example on this page is run through `u8g2gl validate` by the reference
test (`scripts/gen-reference.test.mjs`) against a 128×64 display. An example
that shows a mistake says which diagnostic it gets. The examples share this
`globals.xml`:

<!-- check: globals -->
```xml
<globals>
    <consts>
        <int name="header_height" value="11" />
        <string name="app_name" value="Weather" />
    </consts>
    <subjects>
        <int name="level" value="40" />
        <int name="bar_width" value="40" />
        <bool name="online" value="true" />
        <string name="station" value="Ashby Road" max_len="24" />
        <enum name="weather" values="clear,cloud,rain" value="clear" />
        <series name="outside" type="int16" length="96" />
        <series name="bands" type="uint8" length="16" />
        <int name="wifi_strength" value="0" />
        <int name="battery_percent" value="-1" />
        <bool name="plugged_in" value="false" />
        <bool name="busy" value="true" />
        <int name="page" value="0" />
    </subjects>
    <styles>
        <style name="body" font="u8g2_font_6x10_tr" />
        <style name="selected" invert="true" />
    </styles>
    <fonts>
        <builtin name="u8g2_font_6x10_tr" />
        <builtin name="u8g2_font_4x6_tr" />
    </fonts>
</globals>
```

## Values and sigils

An attribute's value is a literal unless a sigil says otherwise
([§8.3](../design_spec.md#83-sigils)):

| Written | Means | Where it is valid |
|---|---|---|
| `12`, `Departures` | A literal | Anywhere |
| `#name` | A constant from `<consts>`, or a built-in constant | Any attribute value |
| `$name` | One of the enclosing widget's own props | Inside a widget's `<view>` |
| bare `name` | A subject from `<subjects>` | Only in `bind_*` attributes and a condition's `subject` |

A bare subject name is unambiguous because those attributes accept nothing
else: `bind_text="#app_name"` is `U8G2GL_UNKNOWN_SUBJECT`, not a constant.

A `$name` anywhere outside a widget's `<view>`, in a screen or in
`globals.xml`, has nothing to stand for: there is no prop to substitute, so it
would reach the generated code as the literal text. It is
`U8G2GL_UNSUBSTITUTED_PROP`, an error, whatever the attribute. A `$` not
followed by a letter or `_` is plain text, so `text="Price $5"` is fine.

<!-- check: view expect=U8G2GL_UNSUBSTITUTED_PROP -->
```xml
<u8g2gl_label name="greeting" x="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="$title" />
```

**Built-in constants.** `#screen_width` and `#screen_height` are the active
target's display, after rotation. `#parent_width` and `#parent_height` are the
containing element's size; at screen level they equal the screen's. None of the
four may be declared as a constant of your own.

**Arithmetic.** An `int` attribute takes integer arithmetic over literals and
constants: `+ - * /` and parentheses, evaluated as integers at build time.
Nothing of it reaches the device; the generated code holds the result
([§7.2](../design_spec.md#72-build-time-layout-helpers)).

<!-- check: view -->
```xml
<u8g2gl_label name="title" x="0" y="0" width="#screen_width" height="#header_height"
              font="u8g2_font_6x10_tr" text="#app_name" align="center" />
<u8g2gl_label name="body" x="4" y="#header_height + 2" width="#screen_width - 8" height="10"
              font="u8g2_font_6x10_tr" text="Mostly dry" />
```

## Layout

Positions are pixels, and the top-left pixel of the display is `0,0`. An
element's `x` and `y` are relative to its container (the screen, or the element
it sits inside), resolved to absolute positions at build time
([§7.1](../design_spec.md#71-pixel-positioning-is-primary)). A rectangular
element covers `x` to `x + width - 1`.

### Anchors and centring

**Each axis independently picks the edge it measures from.** Horizontally, an
element is placed from its container's left edge (`x`), its right edge
(`right`), or its middle (`hcenter`). Vertically, separately, from the top
(`y`), the bottom (`bottom`) or the middle (`vcenter`). Nothing is being mixed
when an element writes `right` and `y`: that says "measure across from the
right, and down from the top", which is the top-right corner.

| Axis | Near edge | Far edge | Centre |
|---|---|---|---|
| Horizontal | `x`: from the left edge to the element's left edge | `right`: from the right edge to the element's right edge | `hcenter="true"` |
| Vertical | `y`: from the top edge to the element's top edge | `bottom`: from the bottom edge to the element's bottom edge | `vcenter="true"` |

Pick one per axis. They apply to a rectangular element, one whose manifest
declares `x`, `y`, `width` and `height`
([§7.2](../design_spec.md#72-build-time-layout-helpers)).

**Why the far edge exists:** one screen file serves several display sizes
([§7.3](../design_spec.md#73-multi-target-portability)). A clock 30 pixels wide
with `right="0" y="0"` sits in the top-right corner of every display, because
the build works out its `x` for each target:

| Target display | Width | `x` the build resolves |
|---|---|---|
| SSD1322 256×64 | 256 | `256 - 0 - 30` = **226** |
| SSD1306 128×64 | 128 | `128 - 0 - 30` = **98** |

Written as `x="98"`, the same clock would sit in the middle of the 256-wide
display. The numbers are what `generate` emits for each target
(`set_coords(226, 0, 30, 10)` and `set_coords(98, 0, 30, 10)`); nothing of the
anchor reaches the device.

<!-- check: view -->
```xml
<u8g2gl_label name="clock" right="0" y="0" width="30" height="10"
              font="u8g2_font_6x10_tr" text="12:00" />
<u8g2gl_label name="banner" hcenter="true" vcenter="true" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Centred" />
```

The banner is centred on both axes: `x` is `(container width - 60) / 2` and `y`
is `(container height - 10) / 2`. An odd remainder rounds down, identically on
the canvas and the device.

**Two of three.** On each axis, the position, the size and the far edge are
tied together: `x + width + right` is the container's width. Give any two and
the build works out the third, so `x="4" right="4"` with no `width` stretches
the element to fill the container less 4 pixels each side. Centring needs the
size, since it places the element by it.

**Gotchas.** All three of `x`, `width` and `right` is `U8G2GL_OVERCONSTRAINED`:

<!-- check: view expect=U8G2GL_OVERCONSTRAINED -->
```xml
<u8g2gl_label name="clock" x="0" right="0" y="0" width="30" height="10"
              font="u8g2_font_6x10_tr" />
```

An anchor on an element that is not a rectangle (a line, pixel, circle,
ellipse, triangle or polygon) is `U8G2GL_INAPPLICABLE_ANCHOR`, and an element whose position cannot be worked
out is `U8G2GL_UNRESOLVED_GEOMETRY`, never a silent zero. Here `<u8g2gl_hline>` has no `right`, so
its `x` cannot be found:

<!-- check: view expect=U8G2GL_INAPPLICABLE_ANCHOR,U8G2GL_UNRESOLVED_GEOMETRY -->
```xml
<u8g2gl_hline name="rule" right="0" y="11" width="40" />
```

### Bounds

Bounds are checked against the target being built, so a screen that fits one
display and overflows another is caught for the one it overflows. A top-level
element running past the display's right or bottom edge is
`U8G2GL_OFF_PANEL`, a **warning**: it keeps its size and only its on-panel part
draws. Before the display's origin, a negative size, or past a container's edge
is `U8G2GL_OUT_OF_BOUNDS`, an error.

<!-- check: view expect=U8G2GL_OFF_PANEL -->
```xml
<u8g2gl_label name="wide" x="100" y="0" width="60" height="10" font="u8g2_font_6x10_tr" />
```

A drawing element that is not a rectangle is checked by what it draws: a line
by the box round its ends, a quarter circle by the quarter it draws.

### Containers

Any class-backed element can hold others: its children are drawn after it,
clipped to its box unless it sets `overflow="visible"`, and placed relative to
it. `#parent_width` and `#parent_height` inside it are its size.

<!-- check: view -->
```xml
<u8g2gl_obj name="card" x="8" y="14" width="112" height="36" border="1" radius="3">
    <u8g2gl_label name="where" x="4" y="4" width="#parent_width - 8" height="10"
                  font="u8g2_font_6x10_tr" bind_text="station" />
    <u8g2gl_label name="when" right="4" bottom="4" width="40" height="10"
                  font="u8g2_font_6x10_tr" text="10:15" align="right" />
</u8g2gl_obj>
```

### Borders

`border` is the width in pixels of a frame on an element's box, and `0` is none.
A button and a progress bar have a border of 1 unless you say otherwise. Every
other element has none, and a switch cannot have one.

- **What wins:** the element's own `border`, then its `style_border`, then its
  styles, then that default. A style with `border="0"` takes a button's border
  away; a style that does not mention `border` leaves it.
- **Corners** take the `radius`, except on a progress bar, whose border is
  square like its fill.
- **It is drawn inside the box, over the element's content**, which does not
  move to make room. Only a button's text and a progress bar's fill are placed
  inside it.
- **Half the box or more fills it.** A 10-pixel-high element with `border="5"` is
  solid.

Stacking helpers (`<row>`, `<col>`) are not part of schema 1; the spec
records them as deferred
([§7.2](../design_spec.md#72-build-time-layout-helpers)).

**Per-target overrides are designed but not in schema 1.** §7.3 sketches a
`<target_override target="compact" height="18" />` child, for a layout that
cannot scale between very different displays (256×64 against 128×32). It is
not implemented: whether an override per attribute is enough, or a screen
needs whole alternative views per target, is open question Q-1, which waits
until two real targets exist to test it against
([§7.3](../design_spec.md#73-multi-target-portability)). Until then, use
anchors, centring and `#screen_width` / `#screen_height`, which already let
one screen file serve several sizes.

### Colour

`draw_color` says what a shape does to the pixels it covers. All the drawing
elements take it: box, line, horizontal and vertical line, circle, ellipse, arc,
triangle, polygon and pixel.

| Value | The shape |
|---|---|
| `1` | lights them |
| `0` | clears them |
| `xor` | inverts them: lit goes dark, and dark lights |

Without it, a shape draws in the colour your sketch last set, which is 1 unless
you change it. The colour is put back afterwards, so one shape's never reaches the
next. Elements are drawn in the order they are written, so put the shape after
what it clears or inverts:

<!-- check: view -->
```xml
<u8g2gl_box name="bar" x="0" y="0" width="40" height="16" />
<u8g2gl_box name="slot" x="4" y="4" width="12" height="8" draw_color="0" />
<u8g2gl_circle name="ring" x="40" y="8" radius="6" filled="true" draw_color="xor" />
```

It needs `schema="1.1"`, which the designer writes for you. It cannot be bound.
Labels, buttons and the other objects take `draw_color` from a [style](#styles)
instead. Inverting a curve costs
[a little flash](optional-features.md#inverted-curves).

### Shapes of your own

A `<u8g2gl_polygon>` is any shape with straight sides: an arrow, a star, a house.
`points` lists its corners in order, each as `x,y`, and the last joins the first.

<!-- check: view -->
```xml
<u8g2gl_polygon name="arrow" x="8" y="4" points="0,0 20,10 0,20 6,10" />
<u8g2gl_polygon name="house" x="40" y="4" points="12,0 24,10 20,10 20,22 4,22 4,10 0,10" filled="false" />
```

- **The corners are measured from the shape's own `x` and `y`**, so those two move
  the whole shape. They can be calculated or [bound](#bindings); the corners are
  fixed when you build.
- **Corners are whole pixels**, and can be negative. There can be 3 to 64 of them.
- **A dent or a hole between crossing sides is left empty.** Where a shape crosses
  itself, a part enclosed twice isn't filled.
- **In the designer** you can [draw it on the canvas](designer-keys.md#drawing-a-polygon)
  or type the corners in the property panel.

It needs `schema="1.1"`. A corner takes 4 bytes of flash, and the shape takes no RAM.

### Shadows

`shadow` on a `<u8g2gl_button>` is the thickness of a drop shadow, in pixels. It
lies along the right and bottom edges **inside** the button's box, a pixel clear of
the button, so the button itself is drawn that much smaller. It follows `radius`.

<!-- check: view -->
```xml
<u8g2gl_button name="ok" x="4" y="4" width="48" height="20" font="u8g2_font_6x10_tr"
               text="OK" radius="3" shadow="2" />
```

It needs `schema="1.1"` too, and
[only buttons with one pay for it](optional-features.md#button-shadows).

### Text on several lines

`long_mode="wrap"` on a `<u8g2gl_label>` fills the label's width and carries on below.

<!-- check: view -->
```xml
<u8g2gl_label name="notice" x="0" y="0" width="128" height="40" font="u8g2_font_6x10_tr"
              text="The heating is on until ten.&#10;Press to stop." long_mode="wrap"
              valign="top" line_spacing="1" />
```

- **A line ends at a space.** A word wider than the label is cut between two letters,
  with no hyphen.
- **A line break in the text starts a new line.** Write it `&#10;` in XML, or press
  Shift+Enter in the designer. In C++ it is `\n`.
- **Only whole lines are drawn**, as many as fit the height, or `max_lines` if that is
  fewer. Where text is left over, the last line ends in dots, and the
  `overflow_changed` event says so.
- **`align` places each line, and `valign` all of them together.**
- **`line_spacing` adds pixels between lines**, or takes them away when it is below 0.

These need `schema="1.1"`. They do not work with `rotation` or `scale`, and a label
that wraps cannot be made to scroll.
[Only text that uses them pays for them](optional-features.md#text-on-several-lines).

### Turned and double-size text

`rotation` on a `<u8g2gl_label>` or a `<u8g2gl_glyph>` turns it clockwise, by 90, 180
or 270 degrees. `scale="2"` draws it at twice its font's size, each pixel as four, so
one large number needs no second font. They work together, and with every other
attribute.

<!-- check: view -->
```xml
<u8g2gl_label name="side" x="0" y="0" width="12" height="64" font="u8g2_font_6x10_tr"
              text="Kitchen" rotation="270" align="center" />
<u8g2gl_label name="temperature" x="16" y="0" width="80" height="24" font="u8g2_font_6x10_tr"
              text="21.5" scale="2" />
```

- **`width` and `height` are the box as you see it on the screen**, and do not turn.
  The label above is 12 wide and 64 high, so it has 64 pixels for its text.
- **`align` and `valign` follow the text.** `align="left"` is where the text starts:
  the top of the box at 90 degrees, and the bottom at 270.
- **So does `long_mode`.** Text too long for the box is cut short, or scrolls, along
  the way it reads.

Both need `schema="1.1"`, and cannot be bound.
[Only text that uses them pays for them](optional-features.md#turned-and-double-size-text).

## Bindings

A binding attribute names a subject, bare, and the element redraws from it
whenever the firmware sets it ([§8.4](../design_spec.md#84-binding-forms)).
Which bindings an element takes, and which subject types each accepts, is on its
element page. A binding wins over your sketch: see
[what you can't do from C++](customising-with-cpp.md#what-you-cant-do-and-what-to-do-instead).

**Value bindings.** `bind_text` shows a string subject as it is, or an int
subject through `bind_text_fmt`, a `printf` format checked against the subject
at build time: exactly one `%d`, `%i`, `%u`, `%x` or `%X`, with flags, width and
precision if you like, and `%%` for a percent sign. In the designer, its field
appears under `bind_text` once that names an int. Without a format an int is shown as a plain number, which also
spares the firmware `snprintf()`, about 1.3 KB of flash on RP2040. `bind_value` drives a progress bar, a gauge
or a control, such as a switch or slider; `bind_index` a glyph, and `bind_time` a clock.

<!-- check: view -->
```xml
<u8g2gl_label name="where" x="0" y="0" width="80" height="10"
              font="u8g2_font_6x10_tr" bind_text="station" long_mode="scroll" />
<u8g2gl_label name="level_text" x="0" y="12" width="40" height="10"
              font="u8g2_font_6x10_tr" bind_text="level" bind_text_fmt="%d%%" />
<u8g2gl_progress_bar name="level_bar" x="44" y="12" width="80" height="10"
                     bind_value="level" />
```

A format that does not fit the subject is `U8G2GL_FORMAT_MISMATCH`, and a
string subject takes no format at all:

<!-- check: view expect=U8G2GL_FORMAT_MISMATCH -->
```xml
<u8g2gl_label name="level_text" x="0" y="0" width="40" height="10"
              font="u8g2_font_6x10_tr" bind_text="level" bind_text_fmt="%s" />
```

**A clock shows the seconds it is given.** It applies no time zone or daylight
saving, so set its time subject to local time, not UTC. It shows only the time
of day, so the seconds since local midnight are enough. With a subject declared
as `<time name="now" />`:

```cpp
#include <time.h>

void update_clock() {
    const time_t utc = time(nullptr);
    if (utc < 1700000000) {                // not set yet, by the network or a clock chip
        ui_set_now(U8G2GL_TIME_UNKNOWN);   // the clock shows --:--
        return;
    }
    struct tm local;
    localtime_r(&utc, &local);             // in the zone set with setenv("TZ", ...) and tzset()
    ui_set_now(local.tm_hour * 3600 + local.tm_min * 60 + local.tm_sec);
}
```

Call it once a second, or let a `u8g2gl_wall_clock` keep the subject current and
do the same conversion in its time function, which returns `false` while the
time is unknown ([tutorial 2](../tutorials/02-departures-board.md#run-it-on-your-board)).

**Geometry bindings.** `bind_x`, `bind_y`, `bind_width` and `bind_height` drive
an element's position or size from an int subject ([D-20]). A bound position is
relative to the container, like a literal one. This is the whole of run-time
layout: there is no layout pass. A drawing element stays a draw call when its
geometry is bound; the subject is read as it draws.

<!-- check: view -->
```xml
<u8g2gl_box name="meter" x="4" y="20" height="6" bind_width="level" />
```

A container whose own **size** is bound may not have anchored children, because
they would need placing again each time it changed
(`U8G2GL_BOUND_GEOMETRY_ANCHORED_CHILD`). A bound **position** is fine: its
children follow it.

<!-- check: view expect=U8G2GL_BOUND_GEOMETRY_ANCHORED_CHILD,U8G2GL_UNRESOLVED_GEOMETRY -->
```xml
<u8g2gl_obj name="panel" x="0" y="0" height="20" bind_width="bar_width">
    <u8g2gl_label name="tag" right="0" y="0" width="20" height="10"
                  font="u8g2_font_6x10_tr" />
</u8g2gl_obj>
```

**Enum subjects** bind wherever an int subject does: the subject holds its
value's index, `clear` 0, `cloud` 1 and so on
([§8.1](../design_spec.md#81-subject-types)).

## Conditions

A condition is a child that sets one of its parent's flags while a subject
compares true, and clears it otherwise ([§8.4](../design_spec.md#84-binding-forms)).
The four directives and their subject types are tabulated in
[common attributes](elements/common.md#conditions).

- `flag="hidden"` stops the element, and everything inside it, drawing. On a
  drawing element it compiles to a guard around the draw call.
- `flag="disabled"` takes the element out of the focus ring's stops. A drawing
  element has no object to disable, so it takes only `hidden`.
- An int subject compares four ways (`eq`, `not_eq`, `gt`, `lt`), a bool
  subject only for equality, and a string or time subject not at all.
- For an enum subject, `ref_value` may name a value; the generator compares
  its index.
- **Several conditions on one flag: the flag is set while any of them holds.**
  An element with two conditions on `hidden` is hidden when either is true, and
  shown when neither is. Their order does not matter.
- `hidden="true"` and `disabled="true"` always hold, so a condition beside one
  on the same flag does nothing, which is the warning
  [`U8G2GL_INERT_ATTRIBUTE`](messages.md#inert_attribute).
- What C++ sets with `set_hidden()` or `set_disabled()` lasts until the subject
  of one of the element's conditions on that flag next changes. Then the
  conditions decide again.

<!-- check: view -->
```xml
<u8g2gl_label name="offline" x="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Offline">
    <bind_flag_if_eq subject="online" ref_value="true" flag="hidden" />
</u8g2gl_label>
<u8g2gl_hline name="rain_rule" x="0" y="12" width="#screen_width">
    <bind_flag_if_not_eq subject="weather" ref_value="rain" flag="hidden" />
</u8g2gl_hline>
<u8g2gl_label name="high" x="0" y="14" width="60" height="10"
              font="u8g2_font_6x10_tr" text="High">
    <bind_flag_if_lt subject="level" ref_value="80" flag="hidden" />
</u8g2gl_label>
```

A comparison the subject's type does not take is `U8G2GL_TYPE_MISMATCH`, and an
enum value the subject lacks is `U8G2GL_INVALID_ENUM_VALUE`:

<!-- check: view expect=U8G2GL_TYPE_MISMATCH,U8G2GL_INVALID_ENUM_VALUE -->
```xml
<u8g2gl_label name="a" x="0" y="0" width="40" height="10" font="u8g2_font_6x10_tr">
    <bind_flag_if_gt subject="online" ref_value="0" flag="hidden" />
</u8g2gl_label>
<u8g2gl_label name="b" x="0" y="12" width="40" height="10" font="u8g2_font_6x10_tr">
    <bind_flag_if_eq subject="weather" ref_value="snow" flag="hidden" />
</u8g2gl_label>
```

## Styles

A style is a named set of the ten style properties
([§10](../design_spec.md#10-styling), listed in
[common attributes](elements/common.md#styles)). Declare styles in
`globals.xml`, or in a screen's own `<styles>` for that screen alone. Apply them
three ways:

- `style="name"` on the element;
- `<style name="..."/>` children, after `style`, in order, a later one winning;
- `style_<property>` inline, for one property: `style_invert="true"`.

The element's own attributes win over all three, then its `style_` overrides,
then its named styles: an attribute on the element is the more specific
statement. Only a class-backed element takes a style; a drawing element has no
object to apply one to (`U8G2GL_UNKNOWN_ATTRIBUTE`). `style_` takes only the ten
style properties: `style_text` is refused, and you write `text`.

<!-- check: view -->
```xml
<u8g2gl_label name="heading" x="0" y="0" width="80" height="10" text="Heading"
              style="body" style_invert="true" />
<u8g2gl_label name="note" x="0" y="12" width="80" height="10" text="Note">
    <style name="body" />
</u8g2gl_label>
```

**Styles are constants.** Each named style becomes `ui_style_<name>` in the
generated code, and an element's own combination is worked out when you
generate. All of it stays in flash and uses no RAM. A style that nothing uses is
left out of the firmware, and so is a font that only it names, so a style may be
declared for C++ alone:

```cpp
ui_main_status.apply_style(ui_style_alert);   // over the element's own look
ui_main_status.clear_style();                 // back to it
```

An element has one applied style at a time, and only the properties that style
sets change. While the element has focus, its `focus_style` goes over it. There
is no call that sets one property of an element, such as its font: declare a
style with that property and apply it. In C++ you can declare one too, constant
or variable:

```cpp
static constexpr u8g2gl_style kLoud = u8g2gl_style().with_invert(true);
```

After changing a variable style, apply it again, so the element is measured and
drawn again. [Customise with C++](customising-with-cpp.md#switch-to-an-alert-style-and-back)
has recipes for both.

**`radius`** has one bound wherever it comes from: `2 × radius` may not exceed
the smaller of the element's width and height (`U8G2GL_OUT_OF_BOUNDS`, naming
whether the value came from the attribute, `style_radius` or a style). For
`border`, see [Borders](#borders).

`focus_style` names a style shown only while the element has focus, below the
element's own properties as any style is. See [the focus ring](#focus-ring).

Each element draws with only some of the style properties; its
[element page](elements/README.md) lists the rest. Writing one of those on the
element is `U8G2GL_INERT_ATTRIBUTE`, a warning, because a later minor version may
give it an effect. A named style may set it: only elements that use it take it.

<!-- check: view expect=U8G2GL_INERT_ATTRIBUTE -->
```xml
<u8g2gl_label name="caption" x="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Caption" padding="2" />
```

## Focus ring

A screen that takes input declares an explicit, ordered focus ring
([§12.2](../design_spec.md#122-focus-ring)). Its stops are exactly the
`<focus name>` entries written, in their order, and
**a screen with no `<focus_ring>` ignores input**.

| | |
|---|---|
| `<focus_ring wrap>` | Inside `<view>` (or directly under `<screen>`). `wrap="false"` stops at either end; absent, it wraps. |
| `<focus name>` | One stop: the `name` of an element written in this screen. Being a stop makes the element an object, so it must be class-backed. |

On activation, focus goes to the first visible, enabled stop. Moving skips a
stop that is hidden (by itself or an ancestor) or disabled. A focused element
with no `focus_style` draws inverted, whatever it is. A `focus_style` decides
the focused look alone: one that sets `invert` (as `selected` does) inverts the
element's whole box, plus whatever else it sets; one that does not (only a
`border`, or only a `font`) shows that style and is not inverted. A disabled
element never draws inverted.

<!-- check: view -->
```xml
<u8g2gl_button name="btn_wifi" x="0" y="0" width="128" height="12"
               font="u8g2_font_6x10_tr" text="Wi-Fi" focus_style="selected">
    <event_cb trigger="press" callback="on_wifi" />
</u8g2gl_button>
<u8g2gl_button name="btn_back" x="0" y="14" width="128" height="12"
               font="u8g2_font_6x10_tr" text="Back" focus_style="selected">
    <screen_back_event trigger="press" />
</u8g2gl_button>
<focus_ring wrap="true">
    <focus name="btn_wifi" />
    <focus name="btn_back" />
</focus_ring>
```

**Gotchas.** A stop with no events whose value input does not change
(every built-in control but the button has one) is
`U8G2GL_INERT_FOCUS_STOP`, a warning: focus stops on it and a press does
nothing, which is right only for a highlight-only stop. A stop listed twice is
`U8G2GL_DUPLICATE_FOCUS_ENTRY`, an error.

<!-- check: view expect=U8G2GL_INERT_FOCUS_STOP,U8G2GL_DUPLICATE_FOCUS_ENTRY -->
```xml
<u8g2gl_label name="caption" x="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Caption" />
<focus_ring>
    <focus name="caption" />
    <focus name="caption" />
</focus_ring>
```

Only a ring member is ever focused, so a `focus_style` anywhere else can never
apply: on an element no ring lists (every element inside a widget's `<view>`
among them), or on a drawing element, which has no object to focus. Either is
`U8G2GL_INERT_FOCUS_STYLE`, a warning at the attribute:

<!-- check: view expect=U8G2GL_INERT_FOCUS_STYLE -->
```xml
<u8g2gl_label name="hint" x="0" y="0" width="60" height="10"
              font="u8g2_font_6x10_tr" text="Hint" focus_style="selected" />
```

**Input comes from your firmware.** U8G2GL owns no GPIO, interrupt or debounce:
the application reads its buttons or encoder and calls `ui_dispatch()`, which
the generator writes for a project with a ring or an event
([§12.1](../design_spec.md#121-boundary)).

| Event (`U8G2GL_EVENT_…`) | Does |
|---|---|
| `ENCODER_CW`, `BUTTON_NEXT` | Move focus forward, or [adjust a value](#adjusting-a-value) up |
| `ENCODER_CCW`, `BUTTON_PREV` | Move focus back, or adjust a value down |
| `ENCODER_CLICK`, `BUTTON_PRESS` | Fire the focused element's `press` |
| `ENCODER_LONG_CLICK`, `BUTTON_LONG_PRESS` | Fire its `long_press` |

The application times long presses; the framework never times input.

**Firmware shared between UIs** tests `U8G2GL_UI_HAS_INPUT` first. A project with
no ring and no events has no `ui_dispatch()`, so a call to it would not compile.
The generated `u8g2gl_generated_config.h`, which `ui.hpp` includes, always
defines the setting: 1 when `ui_dispatch()` exists, 0 when it does not.

```cpp
#include "ui.hpp"

void on_button_next() {
#if U8G2GL_UI_HAS_INPUT
    ui_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
#endif
}
```

Call the runtime's `u8g2gl_dispatch()` directly only when your own C++ takes
input that the design does not declare, such as a focus ring written by hand. It
does the same and is always there, but calling it links the input code even when
the UI has no input ([what that costs](optional-features.md#focus-and-input)).

## Showing a value in a range

A [gauge](elements/u8g2gl_gauge.md) and a
[progress bar](elements/u8g2gl_progress_bar.md) show how far a number is between
a lowest and a highest. Write both as your sketch counts them, so it does no
arithmetic:

<!-- check: view -->
```xml
<u8g2gl_gauge name="outside" x="0" y="0" width="40" height="40"
              min_value="-20" max_value="50" value="18" />
<u8g2gl_gauge name="tank" x="44" y="0" width="40" height="40" gauge_style="arc" value="60" />
<u8g2gl_progress_bar name="distance" x="0" y="48" width="84" height="10"
                     max_value="5000" value="1200" />
```

- **The range** is `min_value` to `max_value`, whole numbers, 0 to 100 when left
  out. A value outside it shows at the nearest end.
- **A gauge has three styles**, chosen with `gauge_style`: a tapered `needle`, a
  thin `line`, which suits a dial under about 30 pixels, and an `arc` that fills.
- **The dial** starts at `start_angle` and turns clockwise to `end_angle`, in
  degrees, where 0 is 3 o'clock. Half a circle over the top is 180 to 360. In the
  designer, drag the round handles at its two ends.
- **Sizes of 0 follow the gauge's own**, so it still looks right when you resize
  it. Write one only to change it.
- **A gauge has no numbers.** Put a label beside it, or inside an arc.
- **Your sketch changes the value**, by a bound subject or `set_value()`. The
  style, angles and ticks are kept in flash and stay as designed. To change
  between two looks, put two gauges in one place and hide one with a
  [condition](#conditions).
- **A bar with a range gives back a percentage** from `get_value()`, as a bar
  without one does.

## Adjusting a value

Next and previous usually move between the elements of the ring. A control with
a range, such as a volume, needs them for its own value. It takes them over
between two presses ([§12.5](../design_spec.md#125-adjusting)):

| Event | Usually | While adjusting |
|---|---|---|
| Next, or the encoder clockwise | The next element | The value goes up a step |
| Previous, or the encoder anticlockwise | The previous element | The value goes down a step |
| Press | Starts adjusting, if the element can | Finishes, then runs the `press` events |
| Long press | Runs the `long_press` events | Stops, and runs nothing |

**The application does nothing for this.** It passes the same events to
`ui_dispatch()`, and the runtime decides what each one does.

- **At either end of the range** a step does nothing. Focus never moves because
  someone turned too far.
- **The press that starts it runs no `press` event.** The one that finishes does.
- **It stops by itself** when the element is hidden or disabled, or another
  screen is shown. Whatever was already written stays.
- **An element alone in its ring** is adjusted from the start, because there is
  nowhere else to go. A long press there still runs its `long_press` events, so
  a screen with one control can have a way out.

**The built-in elements that are adjusted** are the
[slider](elements/u8g2gl_slider.md), the
[number stepper](elements/u8g2gl_spinbox.md), and the
[selector and the list](#choosing-from-options). Each step of a slider or a
stepper writes the bound subject at once, so a volume is heard while it is
turned. A switch, a checkbox and a radio button need one press, so they change at
once. A widget with a class of its own
can be adjusted too:
[make a control the encoder can turn](customising-with-cpp.md#make-a-control-the-encoder-can-turn).

**A range** is `min_value`, `max_value` and `step`, whole numbers, 0, 100 and 1
when left out. For tenths of a degree, count in tenths: 215 with
`decimals="1"` on a number stepper is shown as 21.5.

<!-- check: view -->
```xml
<u8g2gl_slider name="volume" x="0" y="0" width="80" height="8" max_value="10" />
<u8g2gl_spinbox name="heat" x="0" y="12" width="64" height="12" font="u8g2_font_6x10_tr"
                min_value="50" max_value="300" step="5" decimals="1" format="%d C" value="215" />
<focus_ring>
    <focus name="volume" />
    <focus name="heat" />
</focus_ring>
```

In the designer, **Preview input** shows `adjusting:` and the element's name
while it is.

## Choosing from options

Four controls choose one of several things. All of them write the bound subject,
and `value_changed` fires when the choice is a new one:

| Control | Shows | Good for |
|---|---|---|
| [Radio buttons](elements/u8g2gl_radio.md) | Every choice, with a dot in the chosen one | Two to four choices, with room for them |
| [Selector](elements/u8g2gl_selector.md) | The chosen one, between two arrows | A line in a settings screen |
| [List](elements/u8g2gl_list.md) | Rows that scroll | A menu, or choices your sketch finds |
| [Icon menu](elements/u8g2gl_icon_menu.md) | Icons that move, the current one in the middle | A menu of a few things, [chosen by picture](#a-menu-of-icons) |

**The value is a position**, counted from 0: with `options="Off|Low|High"`, 1 is
`Low`. A radio button's `value` is any number you like, and each in a group has
its own. **Radio buttons on the same subject are a group**; there is nothing else
to declare.

**An enum subject** goes well with all four. A radio button's `value` can be one
of its names. A selector, a list or an icon menu bound to one shows its names when you leave
`options` out. Here `weather` has the values `clear`, `cloud` and `rain`:

<!-- check: view -->
```xml
<u8g2gl_radio name="is_clear" x="0" y="0" width="80" height="12" font="u8g2_font_6x10_tr"
              text="Clear" value="clear" bind_value="weather" />
<u8g2gl_selector name="sky" x="0" y="14" width="80" height="12" font="u8g2_font_6x10_tr"
                 cycle="true" bind_value="weather" />
```

**A selector, a list and an icon menu choose on the press that finishes.** Until then next and
previous only move the highlight, so nothing happens to a device on the way past.
A long press puts the highlight back. At the ends it stops, or goes round with
`cycle="true"`.

**Options** have a bar between them. Write `\|` for a bar in one. The designer
shows them as a list to edit, so you never type either.

**A menu** is a list alone in its ring: next and previous scroll it from the
start, and each press runs its `press` events, on the row already chosen too.

<!-- check: view -->
```xml
<u8g2gl_list name="menu" x="0" y="0" width="128" height="64" font="u8g2_font_6x10_tr"
             options="Clock|Sound|About">
    <event_cb trigger="press" callback="on_menu" />
</u8g2gl_list>
<focus_ring>
    <focus name="menu" />
</focus_ring>
```

Your sketch opens a screen for the chosen row. A `<screen_back_event>` on that
screen comes back to the menu, with the same row highlighted:

```cpp
void on_menu(u8g2gl_obj&, u8g2gl_trigger_t) {
    u8g2gl_screen* const screens[] = {&ui_screen_clock, &ui_screen_sound, &ui_screen_about};
    u8g2gl_screen_load(screens[ui_home_menu.get_value()]);
}
```

**A list your sketch fills** has `rows`, the most it can hold, instead of
`options`. Each row takes `max_len` + 1 bytes of RAM, rounded up to a multiple of
4, and the budget report lists them.

<!-- check: view -->
```xml
<u8g2gl_list name="networks" x="0" y="0" width="128" height="64" font="u8g2_font_6x10_tr"
             rows="10" max_len="32" />
```

Fill it with the object the generator names after the screen and the list. Do it
again to change it:

```cpp
ui_wifi_networks_items.begin();
for (int i = 0; i < found; ++i) {
    ui_wifi_networks_items.add_row(WiFi.SSID(i).c_str());  // false when it is full
}
ui_wifi_networks_items.commit();
```

If there are fewer rows than before, a highlight past the end moves to the last
one. The value stays as it was until someone chooses.

### A menu of icons

An [icon menu](elements/u8g2gl_icon_menu.md) is a list whose rows are icons: the
current one stays in the middle with its caption under it, and the others move. It
opens screens just as the list above does.

<!-- check: none (needs a project with three 32x32 images) -->
```xml
<u8g2gl_icon_menu name="menu" x="0" y="0" width="128" height="64" font="u8g2_font_6x10_tf"
                  options="Alarm|Sound|Setup" images="alarm|sound|setup" dots="true">
    <event_cb trigger="press" callback="on_menu" />
</u8g2gl_icon_menu>
```

**Icons are images or characters,** one for each option, in the same order.

- `images` names images declared in `globals.xml`, all the same size. A 32x32 one
  takes 128 bytes of flash.
- `glyphs` and `icon_font` take them from an icon font, which is quick to try:
  `glyphs="DBA" icon_font="u8g2_font_open_iconic_embedded_4x_t"`. The whole font is in
  your firmware: that one takes 906 bytes, and U8g2's largest at that size 11,460.

In the designer you choose each icon by its picture, either way.

**`dots="true"`** shows how many icons there are, in a row along the bottom, when they
don't all fit. While every icon can be seen wherever the menu is turned to, no dots are
drawn.

**They jump, or slide.** `animate_duration_ms="150"` slides. Your sketch waits while
each step is drawn and sent, an estimated 25 ms for 128x64 over I²C, so leave it
at 0 if something else has to run often.

**What fits:** 32-pixel icons, a 6x10 caption and `dots` on 128x64, or 16-pixel icons and
a 5x8 caption on 128x32.

**Page dots** on their own are [`<u8g2gl_page_dots>`](elements/u8g2gl_page_dots.md): one
dot for each of `count` pages, with the one its subject says filled. They take no input.
For pages in one screen, hide each with a [condition](#conditions) on the same subject.

<!-- check: view -->
```xml
<u8g2gl_page_dots name="pages" x="44" y="58" width="40" height="5" count="3" bind_value="page" />
```

Bytes added to a program that already has a focus ring and the subject:

| | RAM | ESP32 flash | ESP32-C3 flash | RP2040 flash |
|---|---:|---:|---:|---:|
| First icon menu, from an icon font | 88 to 96 | 3972 | 4450 | 2764 |
| From images instead | 0 | 164 | 124 | 156 |
| Its `dots` | 0 | 652 | 664 | 432 |
| `animate_duration_ms` | 0 | 24 | 38 | 16 |
| Each further icon menu | 80 to 88 | 124 | 144 | 84 |
| First page dots, on their own | 48 | 1592 | 1870 | 1048 |

Icons and fonts are extra. Of the RAM, 68 bytes are the menu, or 28 the dots, and the
rest is the binding. For comparison, a first list takes 1960 to
3352 bytes of flash. Measured on 2027-01-01 with runtime and CLI 1.3.0.

## Charts

A [`<u8g2gl_chart>`](elements/u8g2gl_chart.md) draws a
[series](project-files.md#subjects-int-string-bool-time-enum-and-series), the list
of readings your sketch adds to. `type` says how:

| `type` | Draws | Good for |
|---|---|---|
| `line` | The newest reading at the right, the oldest at the left | A day of temperatures |
| `bar` | One bar for each place in the series, standing on zero | An equalizer, rain for each day |
| `trace` | A line that stays still, where each new reading overwrites the oldest, with a small gap ahead of it | A heartbeat, a sensor read many times a second |

This one shows a day of temperatures, a reading every 15 minutes, above an
equalizer with 16 bands. `outside` counts in tenths of a degree, so 205 is 20.5:

<!-- check: view -->
```xml
<u8g2gl_chart name="day" x="0" y="0" width="128" height="40" type="line" scale="auto"
              show_range="true" decimals="1" font="u8g2_font_4x6_tr" bind_series="outside" />
<u8g2gl_chart name="music" x="0" y="42" width="128" height="22" type="bar" max_value="255"
              peaks="true" bind_series="bands" />
```

```cpp
ui_add_outside(205);         // every 15 minutes
ui_set_bands(levels, 16);    // many times a second, from a uint8_t levels[16]
```

**A line takes a series of any length.** When it has more readings than the chart
has columns, several share one, which is drawn from the lowest to the highest, so
a single spike still shows. With fewer, they are joined. A missing reading,
`U8G2GL_NO_READING`, leaves a gap. Bars need a pixel each, so keep their series
shorter than the chart is wide.

**The scale** is `min_value` to `max_value`, 0 to 100 when left out. A reading off
the scale is drawn at its edge. With `scale="auto"` the chart finds the nearest round
numbers that hold every reading, steps of 1, 2 or 5 times a power of ten, so it
changes only now and then. `smallest_range` stops small changes in a steady
reading from filling the chart. Write it in the series's own units: 20 is two
degrees here.

**`show_range`** writes the top and bottom of the scale at the left, which takes
about 18 columns with a 4x6 font. **`grid_lines`** adds dotted lines across.

**Two lines on one chart:** put two charts in the same place, with the same fixed
scale, each on its own series.

**A trace is as smooth as the display is fast.** Every new reading sends the whole
display again, so add several readings at a time if yours come faster than that.

### What a chart costs

Bytes added to a program that already has the series:

| | RAM | ESP32 flash | ESP32-C3 flash | RP2040 flash |
|---|---:|---:|---:|---:|
| First chart, `line` or `trace` | 64 to 72 | 2384 | 2914 | 1852 |
| First chart, `bar` | 64 to 72 | 1712 | 2122 | 1236 |
| `bar` beside a `line` or `trace` | 0 | 344 | 474 | 288 |
| `scale="auto"` | 0 | 332 | 436 | 300 |
| `show_range="true"`, without its font | 0 | 805 | 857 | 517 |
| `peaks="true"` | 8, and 1 for each bar | 944 | 1092 | 708 |
| Each further chart | 64 to 80 | 60 | 146 | 84 |

Each part is in your firmware only if some chart uses it. Of the RAM, 48 bytes are the
chart (56 with peak marks) and the rest is its binding. The [series](optional-features.md#series)
adds its own. Measured on 2027-01-01 as
[the optional features were](optional-features.md#what-each-one-costs), with runtime
and CLI 1.3.0.

## Battery and signal

The icons of a status bar. Bind each to a number and do no arithmetic for it:

<!-- check: view -->
```xml
<u8g2gl_signal name="wifi" x="93" y="0" width="12" height="9" type="wifi" bind_value="wifi_strength" />
<u8g2gl_battery name="battery" x="111" y="0" width="16" height="9"
                bind_value="battery_percent" bind_charging="plugged_in" />
```

```cpp
ui_set_wifi_strength(WiFi.RSSI());
ui_set_battery_percent(percent);              // -1 when you cannot tell
ui_set_plugged_in(digitalRead(USB_PIN));
```

**A [`<u8g2gl_signal>`](elements/u8g2gl_signal.md)** has four steps. `type="wifi"` is a
dot with up to three arcs, and `type="bars"` is four bars, for a mobile network.
`min_value` lights the first step and `max_value` all four. The defaults, -90 and
-50, suit Wi-Fi. For a modem that reports 0 to 4 bars write `min_value="1"
max_value="4"`; for one that reports 0 to 31, `min_value="2" max_value="20"` is a
start.

**A cross means not known.** `WiFi.RSSI()` gives 0 while there is no connection, so
when the whole range is below zero, 0 and above show the cross. For any range,
`U8G2GL_NO_READING` does.

**A bound signal does not flicker.** It changes step only when the strength is a
quarter of a step past the line. `set_value()` from C++ shows exactly what it is
given, so bind it if your readings wander.

**A [`<u8g2gl_battery>`](elements/u8g2gl_battery.md)** fills pixel by pixel from 0 to
100. At `low_value` and below, 20 unless you say otherwise, it shows an exclamation
mark; while charging, a bolt; below 0, a question mark. Start its subject at `-1`, or
it looks empty until the first reading. `orientation="vertical"` stands it up.

**The percentage is yours to work out,** because it depends on the battery. For one
lithium cell this is rough, but a start:

```cpp
int percent = constrain(map(millivolts, 3300, 4200, 0, 100), 0, 100);
```

**Sizes:** from 16x9 for a battery, 12x9 for `wifi` and 12x8 for `bars`. Smaller ones
work, but some levels look the same.

### What they cost

Bytes added to a program that already has the subjects:

| | RAM | ESP32 flash | ESP32-C3 flash | RP2040 flash |
|---|---:|---:|---:|---:|
| First battery | 48 | 2276 | 2618 | 1596 |
| `bind_charging` | 16 to 24 | 212 | 218 | 88 |
| Each further battery | 48 | 52 | 104 | 60 |
| First signal, `wifi` | 56 to 64 | 2008 | 2498 | 1472 |
| First signal, `bars` | 56 to 64 | 1692 | 2200 | 1176 |
| `wifi` beside `bars` | 0 | 516 | 558 | 416 |
| Each further signal | 48 to 56 | 64 to 72 | 128 to 130 | 68 |

Each kind of signal is in your firmware only if some element uses it. Measured on
2027-01-01 with runtime and CLI 1.3.0.

## Showing that something is happening

A [`<u8g2gl_spinner>`](elements/u8g2gl_spinner.md) turns when there is no percentage to
show. Hide it with a [condition](#conditions) until it is wanted:

<!-- check: view -->
```xml
<u8g2gl_spinner name="waiting" x="56" y="24" width="16" height="16" type="dots">
    <bind_flag_if_eq subject="busy" ref_value="false" flag="hidden" />
</u8g2gl_spinner>
```

```cpp
ui_set_busy(true);   // it appears and turns
ui_set_busy(false);  // it goes
```

**It turns only while your sketch calls `ui_handler()`.** During one long call, such as a
download that doesn't return until it is done, it stands still. Do the job in parts and
[keep drawing between them](customising-with-cpp.md#keep-drawing-during-a-long-job).

**Two looks.** `type="dots"` is a ring of eight dots, the largest leading. `type="arc"` is
three quarters of a ring. Either fills the shorter side of its box. Make it at least 9
pixels; below 8 it draws nothing.

**Each step sends the whole display.** A turn is eight steps, so at the default
`turn_duration_ms` of 1000 that is 8 frames a second. Steps come from the clock: a slow
loop skips some, and the spinner doesn't slow down. It costs no frames while it is hidden,
inside something hidden, or outside its container.

Bytes added to a program that has a label and a button:

| | RAM | ESP32 flash | ESP32-C3 flash | RP2040 flash |
|---|---:|---:|---:|---:|
| First spinner, `dots` | 32 | 1008 | 1242 | 748 |
| First spinner, `arc` | 32 | 980 | 1126 | 668 |
| Each further one | 32 | 80 | 100 | 60 |
| The other kind as well | 32 | 416 | 456 | 280 |

Each kind is in your firmware only if some element uses it. Measured on 2027-01-02 with
runtime and CLI 1.3.0.

## Events

An event is a child of a class-backed element that does something on a trigger
([§12.3](../design_spec.md#123-actions)). Their attributes are tabulated in
[common attributes](elements/common.md#events).

| Trigger | Fires when |
|---|---|
| `press` (the default) | A press reaches the element while it has focus |
| `long_press` | A long press reaches it while it has focus |
| `value_changed` | **Input** changes the element's value: every built-in control but the button does, and a [widget that says so](#adjusting-a-value). Never a binding, and never the application's own `ui_set_…()` |

| Element | Does |
|---|---|
| `<screen_load_event screen="name">` | Remembers this screen and its focus, then shows `name`, a screen in the project (`U8G2GL_UNKNOWN_SCREEN` otherwise) |
| `<screen_back_event>` | Shows the remembered screen again, with its focus; does nothing when there is none |
| `<event_cb callback="name">` | Calls your C++ function |

**A press, in order:** the focused element's own response first (a switch
or a checkbox toggles, a radio button is chosen, and each writes its bound subject, so every other binding of it updates),
then its `press` events, then its `value_changed` events if the press changed
its value, so a `press` callback already sees the new value. Events run in
document order and stop as soon as one changes the screen.

**The screen stack** holds `U8G2GL_SCREEN_STACK_DEPTH` screens (4 unless you
set it at compile time); a load onto a full stack forgets the oldest.

**Callbacks.** `ui.hpp` declares each callback, and your application defines it:

```cpp
void on_wifi(u8g2gl_obj& target, u8g2gl_trigger_t trigger);
```

One function may serve several elements and triggers; the arguments say which.
A missing definition is a link error naming it. The name is a C identifier, not
a C++ keyword, and not starting `u8g2gl_` (`U8G2GL_INVALID_CALLBACK`).

**A screen's own functions.** `on_open` and `on_close` on `<screen>` name
functions your application defines, which `ui.hpp` declares as
`void start_scan(u8g2gl_screen& screen);`. In the designer they are **When it
opens** and **When it closes**, shown with nothing selected. Schema 1.2.

- `on_open` runs each time the screen becomes the one shown, before it is first
  drawn: the first screen from `setup()`, a load, and coming back.
- `on_close` runs as another screen is about to replace it. No screen is active
  while it runs.
- Neither may wait: the old picture stays until it returns.
- Loading the screen already shown calls neither.
- A change of screen inside `on_open` takes effect, as in a redirect. Use
  `u8g2gl_set_active_screen()` for it, since `u8g2gl_screen_load()` remembers the
  screen it leaves. In `on_close`, the change already under way wins.
- One function may serve several screens, and both moments. It cannot also be an
  `<event_cb>`'s, which takes other arguments (`U8G2GL_INVALID_CALLBACK`).

Two screens: `settings` goes back, and `home` opens `settings` on a press and
calls `on_reset` on a long press.

<!-- check: screen -->
```xml
<screen name="settings">
    <view>
        <u8g2gl_button name="btn_back" x="0" y="0" width="128" height="12"
                       font="u8g2_font_6x10_tr" text="Back">
            <screen_back_event />
        </u8g2gl_button>
        <focus_ring>
            <focus name="btn_back" />
        </focus_ring>
    </view>
</screen>
```

<!-- check: screen -->
```xml
<screen name="home">
    <view>
        <u8g2gl_button name="btn_settings" x="0" y="0" width="128" height="12"
                       font="u8g2_font_6x10_tr" text="Settings">
            <screen_load_event trigger="press" screen="settings" />
            <event_cb trigger="long_press" callback="on_reset" />
        </u8g2gl_button>
        <focus_ring>
            <focus name="btn_settings" />
        </focus_ring>
    </view>
</screen>
```

**Gotchas.** `press` or `long_press` on an element no ring lists can never fire
(`U8G2GL_PRESS_UNREACHABLE`, a warning), and nor can `value_changed` on an
element whose value input never changes (`U8G2GL_VALUE_CHANGED_UNREACHABLE`, a warning). A
`screen` names the screen's `name`, not its file: `screen_settings` is
`U8G2GL_UNKNOWN_SCREEN`.

<!-- check: view expect=U8G2GL_PRESS_UNREACHABLE,U8G2GL_VALUE_CHANGED_UNREACHABLE,U8G2GL_UNKNOWN_SCREEN -->
```xml
<u8g2gl_label name="status" x="0" y="0" width="60" height="10" font="u8g2_font_6x10_tr">
    <event_cb trigger="value_changed" callback="on_status" />
</u8g2gl_label>
<u8g2gl_button name="lonely" x="0" y="12" width="60" height="12"
               font="u8g2_font_6x10_tr" text="Go">
    <screen_load_event screen="screen_settings" />
</u8g2gl_button>
```

## Child events

A C++ class can hear what happens to the elements inside it, through one hook
every element has ([design spec](../design_spec.md#child-events-for-c-extensions)):

```cpp
virtual bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event);
```

An event on an element is offered to its parent, then the parent's parent, until
a hook returns `true`. The element itself is never offered its own event. These
are C++ only; none has an XML trigger beyond the three above.

Which events each element fires is declared in its manifest, one `<event>`
per event, and listed in the generated
[child events table](elements/common.md#child-events) and on each element's
page. An element fires its own events and those of every element it extends,
so every class-backed element fires `u8g2gl_obj`'s `press`, `long_press`,
`focus_gained` and `focus_lost`.

A widget with a C++ class of its own declares the events its class offers
the same way, as a `<event name help>` in its `<api>`: one of the runtime's
`u8g2gl_trigger_t` values, named without its `U8G2GL_TRIGGER_` prefix. The
declaration documents the widget for its users and the designer; it generates
nothing. A name the runtime does not have is `U8G2GL_INVALID_ENUM_VALUE`, and a
layout-only widget, which has no class to fire one, is refused an `<event>`.

<!-- check: widget -->
```xml
<widget name="wd_fader" extends="u8g2gl_obj">
    <api label="Fader" category="Indicators" description="A box that fades between two levels.">
        <prop name="level" type="int" default="0" setter="set_level" help="The level it fades to." />
        <event name="animation_done" help="A fade reached its level." />
    </api>
</widget>
```

A widget's own C++ is covered in [project files](project-files.md#widgets).
