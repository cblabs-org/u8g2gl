# Tutorial 4: a layout + C++ widget

In this tutorial you build a greenhouse panel, Larkspur, on a 128×64 OLED: a
title, and a list of zones with their temperatures that your firmware fills at
run time. The list shows three zones at a time and turns to the next three on
its own. The list is a **layout + C++ widget**: you lay out its look in the
designer, and write a small C++ class of your own that decides what it shows.
Along the way you meet a widget's **`<data>` rows**, a **static child**, the
generated **view base class**, a **child event**, sample **rows**, and the
canvas's **Layout only** switch.

This is the panel at the end, with a sample set's five zones:

![The finished panel: Larkspur over Zones and three zones with their temperatures](img/hybrid/10-generate.png)

**Finished project:** [`examples/04_LayoutCppWidget`](../../examples/04_LayoutCppWidget/), to compare with
yours or to try first. With the U8G2GL library installed, the Arduino IDE has
it under **File › Examples › U8G2GL › 04_LayoutCppWidget**.

**What you need:**

- the `u8g2gl` command, installed as [tutorial 1](01-first-screen.md#before-you-start-install-the-cli)
  shows. This one can't be done in the online designer, which has no compiler for
  the C++ class you write;
- tutorial 1 done; [tutorial 2](02-departures-board.md)'s layout widget helps;
- C++ you're comfortable reading: you write a class of about 170 lines,
  given in full below;
- your own code editor. The designer never edits C++.

**How long:** about an hour.

Every step here is a step the designer's own end-to-end test takes on every
change (`designer/e2e/scenarios/hybrid.scenario.ts`), and every screenshot was
taken by that test. Under some steps, small pictures show the controls the
step uses, outlined; click one to see it full size.

## Start the project

Open the designer on a new project. In a folder where you keep projects, run:

```bash
u8g2gl init hybrid
u8g2gl design hybrid
```

`design` serves the designer on your own machine and opens it in your
browser. Leave it running while you work.

**For a board, the folder can be a sketch from the start.** Run
`u8g2gl init hybrid --arduino` for an Arduino IDE sketch, or
`u8g2gl init hybrid --platformio` for a PlatformIO project. Each puts this same
U8G2GL project in `hybrid/src/u8g2gl/`, where `u8g2gl design`, `validate` and
`generate` find it, whether you name the `hybrid` folder or run them inside it with
no path. Every step below is the same. With plain `init`, the project moves into a
sketch at the end, in [Run it on your board](#run-it-on-your-board).

**This tutorial needs a compiler.** A layout + C++ widget's class is compiled into
the designer's renderer, on your own machine, with U8G2GL's own copy of
[Emscripten](https://emscripten.org/). Install it once, now. It asks first and
gives the size: about 1.3 GB installed. The download needs git and Python.

```bash
u8g2gl toolchain install
```

<!-- step: hybrid/display -->
## 1. Choose the display

![The canvas at 3×: an empty 128×64 panel](img/hybrid/01-display.png)

**What:** give the project's target a 128×64 SSD1306 OLED on I²C.

**How:**

1. On the canvas, press **Choose a display…**, search for `ssd1306 128x64`,
   pick `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`, and press
   **Use this display**. Adding `noname hw_i2c` to the search shortens the list.
2. Click `screen_main.xml` in the Project panel, save with **⌘⌥S** (Ctrl-Alt-S on
   Windows and Linux), and set **Zoom** to **3×**.

<p>
<a href="img/hybrid/display.v2.png"><img src="img/hybrid/display.v2.png" width="240" alt="1. The display search with ssd1306 128x64 typed, outlined"></a>
<a href="img/hybrid/display.v3.png"><img src="img/hybrid/display.v3.png" width="240" alt="2. The U8G2_SSD1306_128X64_NONAME_F_HW_I2C result, outlined"></a>
<a href="img/hybrid/display.v6.png"><img src="img/hybrid/display.v6.png" width="240" alt="3. The canvas toolbar's Zoom, 3× chosen, outlined"></a>
</p>

**Why:** the same panel as tutorials 1 and 3; tutorial 1's
[step 2](01-first-screen.md#2-choose-the-display) explains each part.

<!-- step: hybrid/new-widget -->
## 2. Make a layout + C++ widget

![The new widget wd_zone_list in widget context: a placeholder frame, and its two source files](img/hybrid/02-new-widget.png)

**What:** a widget called `wd_zone_list` of the kind **Layout + C++**.

**How:** in the Project panel, press **New widget…**, choose **Layout + C++**,
type `wd_zone_list`, and press **Create**.

<p>
<a href="img/hybrid/new-widget.v1.png"><img src="img/hybrid/new-widget.v1.png" width="240" alt="1. The New widget… button in the Project panel, outlined"></a>
<a href="img/hybrid/new-widget.v2.png"><img src="img/hybrid/new-widget.v2.png" width="240" alt="2. The Layout + C++ kind, chosen, outlined"></a>
<a href="img/hybrid/new-widget.v3.png"><img src="img/hybrid/new-widget.v3.png" width="240" alt="3. The widget name field, wd_zone_list typed, outlined"></a>
</p>

**Why:** a layout + C++ widget has both halves:

- a `<view>` of elements you lay out here, as in tutorial 2;
- a C++ class, `wd_zone_list` in `widgets/wd_zone_list/wd_zone_list.hpp` and
  `.cpp`, that can move, hide and rewrite those elements at run time.

**New widget…** wrote all three files, the class as a stub that builds as it
is. The Project panel lists the two source files under **Source**, and
**Properties** offers each with **View source** and **Open in editor**.
See [A layout + C++ widget](../reference/project-files.md#a-layout--c-widget).

**Gotchas:**

- **The designer never edits C++.** **View source** shows a file read-only;
  **Open in editor** hands it to your own editor. The designer watches the
  files and rebuilds when you save them there.
- **New widget… saves as it creates**, so there is nothing to save here.

<!-- step: hybrid/view -->
## 3. Lay out the view

![The widget's view: Zones over three rows of zone and --](img/hybrid/03-view.png)

**What:** in the widget's view, a header label and three row slots, each a
name label and a temperature label.

**How:** in widget context, drag a **Label** in, select it, and set its
**x**, **y**, **width**, **height** (10 for all) and **text**:

| Label | x | y | width | text |
|---|---|---|---|---|
| `label_1` | `0` | `0` | `128` | `Zones` |
| `label_2`, `label_3` | `0`, `88` | `12` | `80`, `40` | `zone`, `--` |
| `label_4`, `label_5` | `0`, `88` | `23` | `80`, `40` | `zone`, `--` |
| `label_6`, `label_7` | `0`, `88` | `34` | `80`, `40` | `zone`, `--` |

Give `label_1` **long_mode** `scroll_circular`, **initial_delay_ms** `500` and
**static_dwell_ms** `1500`. Add the labels in this order, so they get these
names. Save with **⌘⌥S**.

<p>
<a href="img/hybrid/view.v4.png"><img src="img/hybrid/view.v4.png" width="240" alt="1. The view's first label in the Project panel, above the Source group, outlined"></a>
<a href="img/hybrid/view.v9.png"><img src="img/hybrid/view.v9.png" width="240" alt="2. The header's text field, Zones typed, outlined"></a>
<a href="img/hybrid/view.v16.png"><img src="img/hybrid/view.v16.png" width="240" alt="3. A name slot's text field, zone typed, outlined"></a>
<a href="img/hybrid/view.v23.png"><img src="img/hybrid/view.v23.png" width="240" alt="4. A temperature slot's text field, -- typed, outlined"></a>
</p>

**Why:** the view is what the widget looks like with no class running: the
`zone` and `--` texts are placeholders the class replaces. Each named element
becomes a member of the class's generated base, so the class reaches
`label_2` as `label_2`, with no lookup by name.

The header's settings are the list's timer. Text that fits doesn't scroll, but
a `scroll_circular` label whose text fits still finishes a cycle every
`static_dwell_ms`, and it says so with the event `scroll_cycle`. The class
uses that to turn the page.

**Gotchas:**

- **The names matter here.** The class you write in step 5 uses `label_1` to
  `label_7`. The designer numbers new elements and never renames them, so add
  them in the order above, or change the class to match.
- **"Zones" is centred and still.** A `scroll_circular` label whose text fits
  doesn't move.

<!-- step: hybrid/api -->
## 4. Declare the data and the static child

![The widget's api: the data zones with fields name and temp, and the static child column with width and align](img/hybrid/04-api.png)

**What:** declare what the widget takes from outside:

- **`<data name="zones">`**: rows the firmware hands it at run time, each a
  `name` (up to 16 characters) and a `temp` (up to 8), at most 6 rows;
- **`<element name="column">`**: a **static child** each placed list writes
  in XML, a `width` and an `align`, one per column.

**How:** with nothing selected in widget context (click the dark
area around the display), **Properties** shows the widget's api.

1. Under **Data**, press **Add data…**. Name it `zones`, leave its access
   `add_zone`, leave its capacity *a new int prop* and set the prop's default
   to `6`. Press **Add**.
2. Press **Add field** and name the field `name`, type `string`, **max_len**
   `16`. Again for `temp`, `string`, `8`.
3. Under **Static children**, press **Add static child…**, name it `column`,
   and press **Add**.
4. Press **Add arg**: `width`, type `int`. Again: `align`, type `enum`,
   **values** `left,center,right`, **emit** `U8G2GL_ALIGN_{VALUE^^}`.

<p>
<a href="img/hybrid/api.v1.png"><img src="img/hybrid/api.v1.png" width="240" alt="1. The Add data… button, outlined"></a>
<a href="img/hybrid/api.v3.png"><img src="img/hybrid/api.v3.png" width="240" alt="2. The Add data form with capacity 6, its Add button outlined"></a>
<a href="img/hybrid/api.v11.png"><img src="img/hybrid/api.v11.png" width="240" alt="3. The Add static child… button, outlined"></a>
<a href="img/hybrid/api.v21.png"><img src="img/hybrid/api.v21.png" width="240" alt="4. The align arg's emit field, outlined"></a>
</p>

Then save with **⌘⌥S**. The widget's `<api>` now reads:

```xml
<api>
    <prop name="max_zones" type="int" default="6" />
    <element name="column" access="add_column">
        <arg name="width" type="int" />
        <arg name="align" type="enum" values="left,center,right" emit="U8G2GL_ALIGN_{VALUE^^}" />
    </element>
    <data name="zones" access="add_zone" capacity="max_zones">
        <field name="name" type="string" max_len="16" />
        <field name="temp" type="string" max_len="8" />
    </data>
</api>
```

**Why:**

- **`<data>`** is for values that change at run time and come in rows. The
  firmware calls `begin()`, then `add_zone()` once per row, then `commit()`.
  The rows' storage is sized at build time from `capacity` and each field's
  `max_len`; nothing is allocated at run time.
- **A static child** is configuration fixed in the screen's XML, here the
  columns. Generated init calls `add_column()` once per `<column>`, in order.
- **emit** says how an enum value is written in C++: `{VALUE^^}` is the value
  in capitals, so `right` becomes `U8G2GL_ALIGN_RIGHT`.

See [The manifest](../reference/project-files.md#the-manifest).

**Gotchas:**

- **After the save, Problems fills with errors.** The editor build compiles
  the generated code against your class, which is still the stub: its errors
  name the methods the class doesn't have yet, such as `add_zone` and
  `add_column`. That's expected; the next step writes them.

<!-- step: hybrid/class -->
## 5. Write the class in your editor

![The widget after the class is written: Problems empty, the header alone on the canvas](img/hybrid/05-class.png)

**What:** write `wd_zone_list.hpp` and `wd_zone_list.cpp` in your own editor.

**How:** in **Properties**, press **Open in editor** beside each file, or
open them from `widgets/wd_zone_list/` yourself. Replace each with the code
below and save. The designer sees the change on disk and rebuilds; Problems
empties.

`wd_zone_list.hpp`:

```cpp
// wd_zone_list.hpp: the class of <wd_zone_list>, Larkspur's greenhouse zones.
// Its <view> is a header and three row slots of a name and a temperature. The
// class shows the zones it is given, three at a time, laid out in the
// instance's columns, and turns to the next three each time the header's
// dwell ends.
#ifndef WD_ZONE_LIST_HPP
#define WD_ZONE_LIST_HPP

#include <cstddef>
#include <cstdint>

#include "binding/u8g2gl_rows.h"
#include "../../generated/wd_zone_list_view.hpp"

class wd_zone_list : public wd_zone_list_view {
public:
    /** Rows of the view: three slots. */
    static constexpr size_t kSlots = 3;
    /** Columns of a slot: the name, then the temperature. */
    static constexpr size_t kColumns = 2;

    // --- Its zones (<data name="zones">): begin(), add_zone() per zone, commit() ---
    void begin();
    bool add_zone(const char* name, const char* temp);
    void commit();
    void attach_rows(uint8_t data_index, const u8g2gl_rows& rows) override;

    // --- Its columns (<column>): one call per column, left to right ---
    bool add_column(int32_t width, u8g2gl_align_t align);

    void on_view_ready() override;

    /** Turns the page when the header's dwell ends. */
    bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) override;

    /** The first zone shown. */
    size_t first_shown() const { return first_; }

private:
    struct column {
        int16_t width;
        u8g2gl_align_t align;
    };

    u8g2gl_label* slot(size_t row, size_t col) const;
    void lay_out();
    void show();

    u8g2gl_rows rows_{};
    size_t staged_ = 0;
    size_t count_ = 0;
    size_t first_ = 0;
    column columns_[kColumns] = {};
    size_t column_count_ = 0;
    bool ready_ = false;
};

#endif  // WD_ZONE_LIST_HPP
```

`wd_zone_list.cpp`:

```cpp
// wd_zone_list.cpp: how <wd_zone_list> lays out and pages its zones.
#include "wd_zone_list.hpp"

/** A zone row's fields, as <data name="zones"> declares them. */
static constexpr uint8_t kName = 0;
static constexpr uint8_t kTemp = 1;

/** One style per alignment, in the enum's order: constants, so they stay in flash. */
static constexpr u8g2gl_style kAligned[] = {
    u8g2gl_style().with_align(U8G2GL_ALIGN_LEFT),
    u8g2gl_style().with_align(U8G2GL_ALIGN_CENTER),
    u8g2gl_style().with_align(U8G2GL_ALIGN_RIGHT),
};

void wd_zone_list::begin() {
    staged_ = 0;
}

bool wd_zone_list::add_zone(const char* name, const char* temp) {
    if (staged_ >= rows_.capacity()) {
        return false;
    }
    rows_.set_string(staged_, kName, name != nullptr ? name : "");
    rows_.set_string(staged_, kTemp, temp != nullptr ? temp : "");
    ++staged_;
    return true;
}

void wd_zone_list::commit() {
    count_ = staged_;
    first_ = 0;
    show();
}

void wd_zone_list::attach_rows(uint8_t data_index, const u8g2gl_rows& rows) {
    if (data_index != 0) {
        return;
    }
    rows_ = rows;
    staged_ = 0;
    count_ = 0;
    first_ = 0;
}

bool wd_zone_list::add_column(int32_t width, u8g2gl_align_t align) {
    if (column_count_ >= kColumns) {
        return false;
    }
    columns_[column_count_++] = {static_cast<int16_t>(width < 0 ? 0 : width), align};
    return true;
}

// Init's last call: every slot is configured, so the columns and the zones
// can be applied.
void wd_zone_list::on_view_ready() {
    ready_ = true;
    lay_out();
    show();
}

// The header's dwell has ended: the next three zones, or the first again.
bool wd_zone_list::on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) {
    if (source != label_1 || event != U8G2GL_TRIGGER_SCROLL_CYCLE) {
        return false;
    }
    if (count_ > kSlots) {
        first_ += kSlots;
        if (first_ >= count_) {
            first_ = 0;
        }
        show();
    }
    return true;
}

u8g2gl_label* wd_zone_list::slot(size_t row, size_t col) const {
    u8g2gl_label* const slots[kSlots][kColumns] = {
        {label_2, label_3},
        {label_4, label_5},
        {label_6, label_7},
    };
    return row < kSlots && col < kColumns ? slots[row][col] : nullptr;
}

// Each slot's labels side by side in the instance's columns, from the
// widget's left edge; with no columns, the view's own layout stands.
void wd_zone_list::lay_out() {
    for (size_t row = 0; row < kSlots; ++row) {
        int16_t x = get_x();
        for (size_t col = 0; col < column_count_; ++col) {
            u8g2gl_label* label = slot(row, col);
            if (label == nullptr) {
                continue;
            }
            label->set_x(x);
            label->set_width(columns_[col].width);
            label->apply_style(kAligned[columns_[col].align]);
            x = static_cast<int16_t>(x + columns_[col].width);
        }
    }
}

// The zones from first_ in the slots; a slot past the last zone is hidden.
void wd_zone_list::show() {
    if (!ready_) {
        return;
    }
    for (size_t row = 0; row < kSlots; ++row) {
        const size_t zone = first_ + row;
        const bool shown = zone < count_;
        for (size_t col = 0; col < kColumns; ++col) {
            u8g2gl_label* label = slot(row, col);
            if (label == nullptr) {
                continue;
            }
            label->set_hidden(!shown);
            if (shown) {
                label->set_text(rows_.get_string(zone, col == 0 ? kName : kTemp));
                label->refresh_text();  // the row is rewritten in place
            }
        }
    }
}
```

**Why:** the class derives from **`wd_zone_list_view`**, which `generate`
writes from the view: one member per named element, `label_1` to `label_7`. The
header includes it by its path from the widget's folder, as the stub did, so no
build needs an include path. The rest is the class's own:

- **`begin()`, `add_zone()`, `commit()`** are the data's calls. `attach_rows()`
  hands the class the rows' storage before any is added.
- **`add_column()`** takes each `<column>`.
- **`on_view_ready()`** runs once every element is configured: the first
  point at which the class may lay them out.
- **`on_child_event()`** hears events from the elements inside it. When the
  header finishes a cycle (`U8G2GL_TRIGGER_SCROLL_CYCLE`), the class shows
  the next three zones.

See [Child events](../reference/attributes.md#child-events).

**Gotchas:**

- **Only the header shows in widget context.** The class hides every slot
  past the last row, and here there are no rows: they come from the screen's
  sample set in step 7.
- **Why the header's timer, not a button?** An element inside a widget's
  `<view>` can't join a screen's focus ring, so no press can reach it; and an
  element on the screen isn't the widget's child, so its events never reach
  the class. An event the view's own element fires on its own, like
  `scroll_cycle`, does.

<!-- step: hybrid/place -->
## 6. Place the list on the screen

![main: the title Larkspur and the list zone_list_1 with two columns](img/hybrid/06-place.png)

**What:** on `main`, a title and the list, with two columns: 84 pixels
left-aligned for the name, and 44 right-aligned for the temperature.

**How:**

1. Click `screen_main.xml`. Drag a **Label** to the top left: **x** `0`,
   **y** `0`, **width** `128`, **height** `10`, **text** `Larkspur`.
2. From the Add panel's *Project* group, drag **wd_zone_list** to y 12. Select
   it (`zone_list_1`).
3. In its **`<column>` children** table, press **Add &lt;column&gt;**, and set
   **width** `84` and **align** `left`. Again: `44` and `right`.
4. Save with **⌘⌥S**.

<p>
<a href="img/hybrid/place.v13.png"><img src="img/hybrid/place.v13.png" width="240" alt="1. The wd_zone_list item in the Add panel's Project group, outlined"></a>
<a href="img/hybrid/place.v16.png"><img src="img/hybrid/place.v16.png" width="240" alt="2. The Add &lt;column&gt; button, outlined"></a>
<a href="img/hybrid/place.v17.png"><img src="img/hybrid/place.v17.png" width="240" alt="3. The first column's width, 84 typed, outlined"></a>
<a href="img/hybrid/place.v21.png"><img src="img/hybrid/place.v21.png" width="240" alt="4. The second column's align, right pressed, outlined"></a>
</p>

The screen now reads:

```xml
<wd_zone_list name="zone_list_1" x="0" y="12" width="128" height="44">
    <column width="84" align="left" />
    <column width="44" align="right" />
</wd_zone_list>
```

**Why:** the columns are the instance's, not the widget's. Another screen
could place the same list with other widths, and the class lays its slots out
from whatever it's given.

<!-- step: hybrid/sample-rows -->
## 7. Sample rows

![The Data panel: the set spring, zone_list_1's five rows](img/hybrid/07-sample-rows.png)

**What:** a sample set `spring` with five zones in `zone_list_1`'s rows.

**How:**

1. Open **Data** in the side bar, press **New…**, name it `spring` and press
   **Create**.
2. Under the set's rows, open `zone_list_1`. For each zone, press **+ Row**,
   then type its **name** and **temp**, each followed by Enter:
   `Seedlings` `21.5C`, `Tomatoes` `24.0C`, `Orchids` `19.5C`, `Herbs`
   `22.0C`, `Ferns` `18.0C`.
3. Save with **⌘⌥S**.

<p>
<a href="img/hybrid/sample-rows.v5.png"><img src="img/hybrid/sample-rows.v5.png" width="240" alt="1. The + Row button for zone_list_1, outlined"></a>
<a href="img/hybrid/sample-rows.v6.png"><img src="img/hybrid/sample-rows.v6.png" width="240" alt="2. The first row's name, Seedlings typed, outlined"></a>
<a href="img/hybrid/sample-rows.v7.png"><img src="img/hybrid/sample-rows.v7.png" width="240" alt="3. The first row's temp, 21.5C typed, outlined"></a>
</p>

**Why:** rows are sample data like values: they stand in for what the
firmware will add, so the canvas shows the class at work. Five rows is more
than three slots, so the list has a second page. Each cell shows how many
bytes it holds against its `max_len`, such as *9 / 16*.

**Gotchas:**

- **A row is the instance's.** Rows are kept per screen and per instance, so
  two lists on one screen each have their own.

<!-- step: hybrid/with-class -->
## 8. The class at work

![The canvas: Larkspur, Zones, and Seedlings, Tomatoes and Orchids in two columns](img/hybrid/08-with-class.png)

**What:** look at the screen with the class running.

**How:** open **Project** in the side bar, click `screen_main.xml`, click the dark
area around the display, then make sure the canvas is **❚❚ frozen**.

**Why:** the canvas runs your class, compiled into the editor build: it took
the two columns, laid each slot out in them, and filled the first three slots
from the rows. Press **▶ live** and wait a couple of seconds: when the header
finishes a cycle, the class turns to Herbs and Ferns, and hides the third
slot.

<!-- step: hybrid/layout-only -->
## 9. Layout only

![Layout only: the view as designed, zone and -- in each slot](img/hybrid/09-layout-only.png)

**What:** see the view without the class.

**How:** press **Layout only** on the canvas toolbar. Press it again to turn
it off.

**Why:** with **Layout only** on, a layout + C++ widget is drawn as its
`<view>` alone, as if it had no class. That's what to design the view
against, and how to tell a layout problem from a class one.

<!-- step: hybrid/generate -->
## 10. Check and generate

![The finished panel, frozen at t = 0 with spring's rows](img/hybrid/10-generate.png)

**What:** check the project and write its C++.

**How:** with **Layout only** off, press **Generate** in the side bar, or run
these from the folder that holds `hybrid`. They also print the report:

```bash
u8g2gl validate hybrid
u8g2gl generate hybrid
```

`generate` writes nine files this time: the usual eight and
`wd_zone_list_view.hpp`, the class's base. Its report counts **9 objects**
on `main` and no bindings.

**Why:** your class's own files stay in `widgets/wd_zone_list/`, where your
firmware's build compiles them beside `generated/`.

**Gotchas:**

- **The base is rewritten on every generate.** Rename or remove an element of
  the view and the C++ build fails where the class uses it, rather than
  failing at run time.

## The C++ your firmware gets

`ui.hpp` gives the list's rows a facade on the placed instance:

```cpp
ui_main_zone_list_1_zones.begin();
ui_main_zone_list_1_zones.add_row("Seedlings", "21.5C");   // false past capacity()
ui_main_zone_list_1_zones.add_row("Tomatoes", "24.0C");
// …
ui_main_zone_list_1_zones.commit();
```

- `add_row()` takes the fields in their declared order, and calls your
  class's `add_zone()`. `capacity()` is 6, from `max_zones`.
- This class shows the new rows only at `commit()`, so a half-written batch is
  never drawn.
- `ui_main_zone_list_1` is the instance itself, a `wd_zone_list&`, for
  anything else your class offers, such as `first_shown()`.
- Your firmware's build compiles `widgets/wd_zone_list/wd_zone_list.cpp` beside
  `generated/`. The two include each other by relative paths, so there is no
  include path to set.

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
[`examples/04_LayoutCppWidget`](../../examples/04_LayoutCppWidget/): in the Arduino IDE, open
**File › Examples › U8G2GL › 04_LayoutCppWidget**; in PlatformIO, open the folder.
Set the pins to the ones you wired. The steps below build the same sketch from
your own project.

[Tutorial 1](01-first-screen.md#run-it-on-your-board) shows how to install the
libraries, what the starter sketch holds and what each of its calls does. This
section shows only what is new here. The code was compiled for an ESP32, in
both builds below. It has not been run on a board.

### Arduino IDE

If you started with plain `init`, move the project into a sketch, with the
designer stopped (Ctrl-C):

```bash
u8g2gl init hybrid_board --arduino
rm -r hybrid_board/src/u8g2gl
cp -R hybrid hybrid_board/src/u8g2gl
cd hybrid_board
u8g2gl generate
```

If you started with `init --arduino`, only run `u8g2gl generate` in the sketch
folder.

Your class moves with the project: it is in
`src/u8g2gl/widgets/wd_zone_list/`, and the IDE compiles everything under
`src/`. There is nothing to add for it.

Open the `.ino` and make two changes.

**1. The display.** This is tutorial 1's panel, so the lines are the same. Put
them in place of the `FILL_IN_DISPLAY` line and the comment over it:

<!-- board: display -->
```cpp
#define DISPLAY_RESET U8X8_PIN_NONE
#define DISPLAY_CLOCK U8X8_PIN_NONE
#define DISPLAY_DATA  U8X8_PIN_NONE

U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2GL_TARGET_ROTATION, DISPLAY_RESET, DISPLAY_CLOCK, DISPLAY_DATA);
```

**2. The rows.** At the end of `setup()`, fill the list:

<!-- board: end-of-setup -->
```cpp
    ui_main_zone_list_1_zones.begin();
    ui_main_zone_list_1_zones.add_row("Seedlings", "21.5C");
    ui_main_zone_list_1_zones.add_row("Tomatoes", "24.0C");
    ui_main_zone_list_1_zones.add_row("Orchids", "19.5C");
    ui_main_zone_list_1_zones.add_row("Herbs", "22.0C");
    ui_main_zone_list_1_zones.add_row("Ferns", "18.0C");
    ui_main_zone_list_1_zones.commit();
```

When the readings change, send the whole list again: `begin()`, every row,
`commit()`. `loop()` stays as it is: `ui_handler()` runs the header's timer, and
your class turns the page. Press **Verify**, then **Upload**.

**Gotchas:**

- **A new batch starts at the first page.** `commit()` in this class sets
  `first_` to 0, so sending rows more often than the page turns would keep the
  list on its first three zones.

### PlatformIO

The same, with `--platformio` in place of `--arduino`.

If you started with `init --platformio`, only run `u8g2gl generate` in the
`hybrid` folder. If you started with plain `init`, move the project across, with
the designer stopped:

```bash
u8g2gl init hybrid_pio --platformio
rm -r hybrid_pio/src/u8g2gl
cp -R hybrid hybrid_pio/src/u8g2gl
cd hybrid_pio
u8g2gl generate
```

Make the same two changes in `src/main.cpp`. PlatformIO also compiles
everything under `src/`, your class included. Then build with `pio run`, and upload with
`pio run --target upload`.

## What you learned

- A **layout + C++ widget** is a `<view>` you lay out and a class you write.
  The class derives from the generated `<name>_view` and reaches each element
  as a member.
- **`<data>`** declares rows the firmware supplies at run time, through
  `begin()`, one call per row and `commit()`, in storage sized at build time.
- A **static child** is per-instance configuration written in XML and handed
  to the class at init.
- **`on_child_event()`** lets the class hear its elements' events.
- **Sample rows** stand in for the firmware's rows on the canvas, and
  **Layout only** shows the view without the class.

## Next

[Tutorial 5](05-ask-a-question.md) asks the user a question, and acts on the answer
in your sketch.

The [reference](../reference/README.md) covers every command, file, element
and attribute, and [project files](../reference/project-files.md#widgets)
describes the C++-only kind of widget, which draws everything itself.
[Customise with C++](../reference/customising-with-cpp.md) has a small one to paste, and other recipes.
