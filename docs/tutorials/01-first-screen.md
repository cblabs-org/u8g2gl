# Tutorial 1: your first screen

In this tutorial you build one screen for a 128×64 OLED: a label whose text
your firmware sets at run time. Along the way you meet the ideas every U8G2GL
project is made of: a **target** and its display, an **element**, a
**subject** and a **binding**, a **sample set**, and the C++ that `generate`
writes for your firmware.

This is what you'll have at the end, drawn by the designer exactly as the
display will draw it:

![The finished screen: "Hello, Fernbrook" on a 128×64 panel](img/smoke/09-generate.png)

**Finished project:** [open it in your browser](https://design.u8g2gl.com/?sample=smoke&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-1),
with nothing to install, to try first or to compare with yours. It is also in
[`examples/01_FirstScreen`](../../examples/01_FirstScreen/) and, with the U8G2GL library installed, in the Arduino IDE
under **File › Examples › U8G2GL › 01_FirstScreen**.

**What you need:**

- a computer with a browser. That is all, if you
  [work in the browser](#in-your-browser-or-on-your-own-machine). To work on
  your own machine, also [Node](https://nodejs.org/) 22.12 or newer and a
  terminal;
- a little C++, and an Arduino-style board if you want to run it at the end.
  No board is needed until [Run it on your board](#run-it-on-your-board).

**How long:** about 30 minutes.

Every step here is a step the designer's own end-to-end test takes on every
change (`designer/e2e/scenarios/smoke.scenario.ts`), and every screenshot was
taken by that test. Under some steps, small pictures show the controls the
step uses, outlined; click one to see it full size. If you want the steps without the explanations, the
[quickstart](../quickstart.md) has them.

## In your browser, or on your own machine

You can follow this tutorial, and tutorials 2 and 3, either way. The designer is
the same, and so is every step in it.

- **In your browser:** nothing to install and no account. The project lives in
  the browser tab, and you download it as a zip when you're done. Start here if
  you want to see what U8G2GL is like.
- **On your own machine:** your project is files in a folder of yours. Choose
  this for work you want to keep. It needs the install below.

**In your browser, four things differ:**

- **Closing or reloading the tab loses the project,** unless you downloaded it.
  To stop and carry on later, press **Download .zip with generated code**, above
  the designer. When you come back, open **File** at the top left of the
  window, choose **Open a zip…**, and give it that file. The download
  needs a display chosen ([step 2](#2-choose-the-display)) and no errors in
  Problems.
- **Saving** (**⌘⌥S**) can't reach your computer from here, so it opens a box
  that offers the zip. Where a step says to save, press **Escape** to carry on,
  or **Enter** to download what you have so far. The status bar shows
  **● Not downloaded · Save** until you download.
- The status bar reads **editor Wasm: built-in renderer, all this project
  needs**. The canvas shows the same pixels.
- There is no terminal: skip the `u8g2gl` commands. The Problems panel checks
  the project, and the download generates the C++.

## Before you start: install the CLI

*Working in your browser? Skip to [step 1](#1-start-a-project).*

`u8g2gl` is one command-line tool: it starts projects, serves the designer,
checks projects and generates C++.

```bash
npm install -g u8g2gl
```

```bash
u8g2gl --version
```

It prints a version, such as `1.0.0`. If npm answers `EACCES` instead, it
isn't allowed to write to its global folder: skip the install, and type
`npx u8g2gl` wherever a step says `u8g2gl`.

That is everything for tutorials 1 to 3. The designer doesn't imitate the display:
it runs the real U8G2GL runtime, compiled to WebAssembly, and draws its
framebuffer. That is why the canvas is pixel-exact. The package carries that build
ready made, so there is nothing to compile until you write a widget in C++, in
[tutorial 4](04-layout-cpp-widget.md).

<!-- step: smoke/init -->
## 1. Start a project

![The designer on a new project: the canvas asks you to choose a display](img/smoke/01-init.png)

**What:** create an empty project and open it in the designer.

**How, in your browser:** open
[the designer on an empty project](https://design.u8g2gl.com/?sample=empty&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-1).
The project is called `my_project`, where the steps say `smoke`. Go on to
[step 2](#2-choose-the-display).

**How, on your own machine:** in a folder where you keep projects, run:

```bash
u8g2gl init smoke
```

```
Created U8G2GL project 'smoke' in smoke:
  created: u8g2gl.xml
  created: globals.xml
  created: screens/screen_main.xml

Target 'main' has no display yet: choose one in the designer's display picker.
Next: u8g2gl design smoke
```

Then do what it says next:

```bash
u8g2gl design smoke
```

`design` serves the designer on your own machine (`127.0.0.1` only) and opens
it in your browser. Leave it running while you work; Ctrl-C stops it.

**For a board, the folder can be a sketch from the start.** Run
`u8g2gl init smoke --arduino` for an Arduino IDE sketch, or
`u8g2gl init smoke --platformio` for a PlatformIO project. Each puts this same
U8G2GL project in `smoke/src/u8g2gl/`, where `u8g2gl design`, `validate` and
`generate` find it, whether you name the `smoke` folder or run them inside it with
no path. Every step below is the same. With plain `init`, the project moves into a
sketch at the end, in [Run it on your board](#run-it-on-your-board).

**Why:** a project is a folder of plain XML files, and the designer is an
editor for them, not a separate format:

- `u8g2gl.xml` names the project and its **targets**. A target is one build of
  your UI for one display. `init` made one called `main`.
- `globals.xml` holds what every screen shares: subjects, styles and fonts.
  `init` declared one font, `u8g2_font_6x10_tr`.
- `screens/screen_main.xml` is the one screen, empty.

Everything you do in the designer is an edit to those files, and you can make
the same edits in your own editor. [Project files](../reference/project-files.md)
describes each one.

**Gotchas:**

- The Problems panel already shows a warning, `U8G2GL_TARGET_NO_DISPLAY`. That
  is expected: until the target has a display, the canvas has no size to draw
  at, and `generate` refuses to run. The next step clears it.
- `design` keeps a `.u8g2gl-design.lock` file in the project while it runs.
  If you put the project in git, add that file to `.gitignore`.

<!-- step: smoke/choose-display -->
## 2. Choose the display

![The canvas at 3× after choosing the display: an empty 128×64 panel](img/smoke/02-choose-display.png)

**What:** give the target `main` its display, a common 128×64 SSD1306 OLED on
I²C, and save.

**How:**

1. On the canvas, press **Choose a display…**. The `u8g2gl.xml` form opens
   with its display picker.
2. Under **Search the setup name**, type `ssd1306 128x64 noname hw_i2c`.
3. Pick `U8G2_SSD1306_128X64_NONAME_F_HW_I2C` from the results, and press
   **Use this display** beneath them.
4. In the Project panel on the left, click `screen_main.xml`, so the canvas shows
   the screen `main`.
5. Save everything with **⌘⌥S** (Ctrl-Alt-S on Windows and Linux).
6. Set the canvas toolbar's **Zoom** to **3×**, so the panel is big enough to
   read.

<p>
<a href="img/smoke/choose-display.v1.png"><img src="img/smoke/choose-display.v1.png" width="240" alt="1. The Choose a display… button on the canvas, outlined"></a>
<a href="img/smoke/choose-display.v2.png"><img src="img/smoke/choose-display.v2.png" width="240" alt="2. The search field, with ssd1306 128x64 noname hw_i2c typed, outlined"></a>
<a href="img/smoke/choose-display.v3.png"><img src="img/smoke/choose-display.v3.png" width="240" alt="3. The U8G2_SSD1306_128X64_NONAME_F_HW_I2C result, outlined"></a>
<a href="img/smoke/choose-display.v6.png"><img src="img/smoke/choose-display.v6.png" width="240" alt="4. The canvas toolbar's Zoom, 3× chosen, outlined"></a>
</p>

**Why:** U8G2GL lays every screen out against the display's real size, and
the display name is U8G2's own constructor name. That name says the
controller (SSD1306), the size (128×64), the buffer mode (`F`, full frame) and
the bus (`HW_I2C`). The picker writes it into `u8g2gl.xml` as
`<display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />`. U8G2GL describes the
panel; which pins it is wired to is your firmware's business, as you'll see at
the end. The [`<display>` reference](../reference/project-files.md#display)
has the details, and `u8g2gl find` searches U8G2's catalogue from the
terminal ([CLI reference](../reference/cli.md#u8g2gl-find)).

**Gotchas:**

- **Your edits aren't saved until you save.** The designer never writes a file you
  didn't ask it to. A file with unsaved changes has a **●** after its name in
  the Project panel, and the status bar shows **● N unsaved · Save**.
  In your browser it shows **● Not downloaded · Save** instead.
- **The status bar may differ from the pictures.** It reads **editor Wasm:
  built-in renderer, all this project needs**: nothing here is drawn by C++ of
  your own, so there is nothing to compile. The pictures were taken with the
  toolchain of [tutorial 4](04-layout-cpp-widget.md) installed, where it reads
  **editor Wasm: current**.
- **Zoom** only changes the view. *fit* picks the largest whole factor that
  fits the canvas, which for a 128×64 panel beside the other panels is often
  only 1× or 2×. Whole factors only, so every display pixel stays the same
  size.

<!-- step: smoke/add-label -->
## 3. Add a label

![A label dropped on the canvas, selected, its width set to 108](img/smoke/03-add-label.png)

**What:** put a label on the screen, near the top left, and make it 108 pixels
wide.

**How:**

1. Open **Add** in the side bar, the column of buttons on the far left.
2. Drag **Label** (under *Text*) onto the canvas, about 10 pixels in from the
   top left corner. The designer selects it, names it `label_1`, and opens it
   in **Properties** on the right.
3. If it isn't selected, open **Project** in the side bar and click `label_1`
   under `screen_main.xml`.
4. In **Properties**, set **width** to `108` and press Enter.

<p>
<a href="img/smoke/add-label.v1.png"><img src="img/smoke/add-label.v1.png" width="240" alt="1. The Add button in the side bar, outlined"></a>
<a href="img/smoke/add-label.v2.png"><img src="img/smoke/add-label.v2.png" width="240" alt="2. The Label item in the Add panel, outlined"></a>
<a href="img/smoke/add-label.v4.png"><img src="img/smoke/add-label.v4.png" width="240" alt="3. label_1 in the Project panel, outlined"></a>
<a href="img/smoke/add-label.v5.png"><img src="img/smoke/add-label.v5.png" width="240" alt="4. The width field, 108 typed, outlined"></a>
</p>

The canvas shows the label's box, with a badge reading `10, 10, 108×10`: its
`x`, `y`, `width` and `height`. The XML editor opens beside the canvas with
the new line selected:

```xml
<u8g2gl_label name="label_1" x="10" y="10" width="108" height="10" font="u8g2_font_6x10_tr" />
```

**Why:** everything on a screen is an **element**, one XML tag, and
**Add** holds every element U8G2GL has. A label draws a line of text in a
font. Its properties are the tag's attributes: the panel is generated from
the element's manifest, so every field there is one the XML takes, with its
help on the ⓘ. [The label's reference page](../reference/elements/u8g2gl_label.md)
lists them all; [common attributes](../reference/elements/common.md) covers
what every element takes, such as `x`, `y`, `width` and `height`.

**Gotchas:**

- **The label is empty.** It has no `text` yet, so there is nothing to see
  inside its box. You'll give it text through a binding next, rather than
  typing it in.
- **Every label needs a font, and the font must be declared in
  `globals.xml`.** The dropped label took the project's font,
  `u8g2_font_6x10_tr`, which `init` declared. Choosing a font the project
  doesn't declare is a validation error.
- **Keep a label at least as tall as its font.** A dropped label starts at its
  font's height, 10 here. A label draws nothing outside its box, so if you
  make it shorter, or choose a bigger font, set **height** to match, or it
  cuts the tails off commas and letters like *g*, *p* and *y*.

<!-- step: smoke/declare-subject -->
## 4. Declare a subject from the binding

![The label's Properties: bind_text set to greeting, of type string](img/smoke/04-declare-subject.png)

**What:** make the label's text come from a value your firmware sets, a
string **subject** called `greeting`.

**How:**

1. With `label_1` selected, find **bind_text** near the bottom of
   **Properties** and press **Declare a subject…**.
2. In the form that opens beneath it, replace the suggested **Name** with
   `greeting`. Leave the **Type** as `string`, and leave **max_len** at `32`.
3. Press **Declare**. **bind_text** now reads `greeting · string`.
4. Save with **⌘⌥S**.

<p>
<a href="img/smoke/declare-subject.v1.png"><img src="img/smoke/declare-subject.v1.png" width="240" alt="1. bind_text's Declare a subject… button, outlined"></a>
<a href="img/smoke/declare-subject.v2.png"><img src="img/smoke/declare-subject.v2.png" width="240" alt="2. The subject name field, greeting typed, outlined"></a>
<a href="img/smoke/declare-subject.v3.png"><img src="img/smoke/declare-subject.v3.png" width="240" alt="3. The Declare button, outlined"></a>
</p>

The form wrote two edits, one in each file:

```xml
<!-- globals.xml -->
<subjects>
    <string name="greeting" />
</subjects>

<!-- screens/screen_main.xml -->
<u8g2gl_label name="label_1" … bind_text="greeting" />
```

**Why:** a **subject** is a value your firmware owns and the UI watches. A
**binding** connects an element's property to a subject: whenever the firmware
sets `greeting`, the screen is drawn again with the new text. Nothing is
polled, and nothing is sent to the display until a value changes. `generate` turns the subject into a C++ setter,
`ui_set_greeting()`. A label's `bind_text` takes a string subject as it is,
or an int subject through a `printf` format (`bind_text_fmt`). See
[Bindings](../reference/attributes.md#bindings) and
[subjects in `globals.xml`](../reference/project-files.md#subjects-int-string-bool-time-enum-and-series).

**Gotchas:**

- **A string subject costs RAM, sized by `max_len`.** The form shows it as you
  type: *33 bytes of RAM: max_len bytes and the terminator*. The buffer
  is allocated once at build time and never grows. A longer value is cut short
  at run time, never overflows.
- **Leaving `max_len` at 32 writes no `max_len` at all.** The subject then
  takes the runtime's default, `U8G2GL_MAX_STRING_LEN`, which your firmware's
  build may change, so `generate`'s memory report lists this string's storage
  as *unmeasured* and says *declare max_len to see the figure*. Type any other
  value to fix the size and see it counted.
- **"Save to rebuild."** Only if you have installed the toolchain: before you
  save, the canvas dims and says
  **The canvas's editor build is out of date for this scene: save to
  rebuild.** The build drawing the canvas was compiled for a project with no
  bindings, and this binding doesn't fit it. It is not an error, and Problems
  stays empty: save, and the canvas comes back once the rebuild finishes.

<!-- step: smoke/bind-text -->
## 5. Look at the bound label

![The canvas after saving: the bound label still draws nothing](img/smoke/05-bind-text.png)

**What:** look at the canvas now that the binding is saved and the build has
caught up.

**How:** nothing to do. The Problems panel says **No problems.**, and the canvas
shows an empty panel.

**Why:** the label is drawn from `greeting`, and `greeting` is empty: it has
no initial value in `globals.xml`, and the canvas isn't showing any sample
data yet (its **Data** dropdown reads *no sample set*). An empty string draws
nothing. On the device the label would be just as empty until the firmware
calls `ui_set_greeting()`. To design a screen you need text to look at, which
is what the next step gives you.

**Gotchas:**

- **An empty label is easy to lose.** You can still find it: select
  `label_1` in the Project panel, or look for its dashed box on the canvas. The
  **Outlines** button on the canvas toolbar turns the boxes on and off.

<!-- step: smoke/sample-set -->
## 6. Give the subject a sample value

![The Data panel: the set typical, with greeting set to Hello, Fernbrook](img/smoke/06-sample-set.png)

**What:** make a **sample set** called `typical` that gives `greeting` the
value `Hello, Fernbrook`.

**How:**

1. Open **Data** in the side bar.
2. Press **New…**, type `typical` as the set's name, and press **Create**.
   The new set is the active one.
3. In the **Values** table, in the `greeting` row, type `Hello, Fernbrook` in
   the **typical** column and press Enter.
4. Save with **⌘⌥S**.

<p>
<a href="img/smoke/sample-set.v1.png"><img src="img/smoke/sample-set.v1.png" width="240" alt="1. The Data button in the side bar, outlined"></a>
<a href="img/smoke/sample-set.v2.png"><img src="img/smoke/sample-set.v2.png" width="240" alt="2. The New… button, outlined"></a>
<a href="img/smoke/sample-set.v3.png"><img src="img/smoke/sample-set.v3.png" width="240" alt="3. The new set name field, typical typed, outlined"></a>
<a href="img/smoke/sample-set.v5.png"><img src="img/smoke/sample-set.v5.png" width="240" alt="4. greeting's typical value, Hello, Fernbrook typed, outlined"></a>
</p>

**Why:** a sample set is **design-time data**: values for your subjects that
the designer shows so you can judge the layout. It lives in
`samples/typical.json`:

```json
{
  "u8g2gl_samples": 1,
  "values": {
    "greeting": "Hello, Fernbrook"
  },
  "rows": {}
}
```

Layout on a small monochrome panel depends on how long the text is, so you
keep several sets (a typical one, the longest you must survive, an empty one)
and switch between them. See [Sample sets](../reference/project-files.md#sample-sets).

**Gotchas:**

- **A sample set never reaches the firmware.** `validate` and `generate`
  ignore `samples/`. Search the generated code and you won't find
  "Fernbrook" anywhere. Your firmware sets real values through the setters.
- **The sample value is not the initial value.** The table's **Initial value**
  column, labelled *compiled in*, reads *none* for `greeting`. An initial value
  is set in `globals.xml` (`<string name="greeting" value="…" />`) and is what
  the device shows from boot until the firmware sets something else.

<!-- step: smoke/sample-shown -->
## 7. See it on the canvas

![The canvas showing Hello, Fernbrook with the typical set](img/smoke/07-sample-shown.png)

**What:** go back to the project's files and look at the screen with its sample
value.

**How:**

1. Open **Project** in the side bar, so the canvas has its room back.
   (Pressing a view's button again closes its panel, which gives the canvas
   more room still.)
2. Click the dark area around the display, so nothing is selected and the
   label's handles are out of the way.

The canvas toolbar's **Data** dropdown reads **typical**, and the label shows
**Hello, Fernbrook**.

**Why:** the canvas draws the screen with the active sample set's values on
top of the initial values, through the same runtime code the firmware runs.
**Data** switches sets for this screen, and **⌥]** and **⌥[** (Alt+] and
Alt+[) cycle through them from anywhere in the designer.

**Gotchas:**

- **The set you chose is remembered by your browser, per screen.** It is a
  view choice, never written to the project, so a teammate opening the same
  project starts on the screen's first set.

<!-- step: smoke/validate -->
## 8. Check the project

![Problems: No problems. Status bar: editor Wasm current, 0 errors and 0 warnings](img/smoke/08-validate.png)

**What:** make sure the project has no problems before generating.

**How:** look at the Problems panel and the status bar: **No problems.**, and
**⛔ 0 ⚠ 0**. In your browser, that is the whole check.

On your own machine, check from the terminal too, which is what CI would run. Open
another terminal, and from the folder that holds `smoke`:

```bash
u8g2gl validate smoke
```

```
Geometry checked against target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C, 128x64); 'generate --target' checks the target it builds.
Validation passed: 0 errors, 0 warnings.
```

**Why:** the designer and the CLI run the same validator, so Problems and
`validate` agree. Every problem has a stable code (`U8G2GL_…`) that you can
search for, and `validate --json` prints them for scripts. See
[`u8g2gl validate`](../reference/cli.md#u8g2gl-validate).

**Gotchas:**

- **`validate` reads the files on disk.** Unsaved edits in the designer are not
  in them, so save first.

<!-- step: smoke/generate -->
## 9. Generate the C++

![The finished frame on the canvas, frozen at t = 0](img/smoke/09-generate.png)

**What:** write the C++ your firmware compiles.

**How, in your browser:** press **Generate**, at the top of the side bar, then
**Download .zip with generated code**. The blue button above the designer
downloads the same zip. The zip holds one folder, `my_project`: your project, and in
`generated/` the same C++ the command below writes. The report below is the
command's alone.

**How, on your own machine:** press **Generate**, at the top of the side
bar. It saves your edits first, and the status bar says how many files it
wrote.

<p>
<a href="img/smoke/generate.v2.png"><img src="img/smoke/generate.v2.png" width="240" alt="1. The Generate button at the top of the side bar, outlined"></a>
</p>

Or run the command, from the folder that holds `smoke`. It writes the same
files, prints the report, and is the one for scripts and CI:

```bash
u8g2gl generate smoke
```

```
Generated 8 firmware file(s) in smoke/generated for target 'main':
  created: u8g2gl_generated_config.h
  created: ui.hpp
  created: ui_subjects.cpp
  created: ui_styles.cpp
  created: ui_fonts.cpp
  created: ui_images.cpp
  created: ui.cpp
  created: ui_screen_main.cpp

u8g2gl 0.45.5 — target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C 128x64)

  FLASH
    …
  RAM (static)
    framebuffer (128x64)                  1024 bytes
    …
    string subject storage, no max_len (1) unmeasured
    …
  CAPACITY (generated — see u8g2gl_generated_config.h)
    objects, busiest screen         1 / 254   main
    bindings, busiest object              1   label_1
    bindings, total                       1
    styles                                0

  REALISATION (what each element became, and why)
    screen 'main': 1 object(s), 0 element(s) as draw calls
      label_1                 u8g2gl_label          object     class_backed, binding
    …
```

**Why:** `generate` validates first and writes nothing if there is any error.
Then it writes plain, readable C++ into `generated/`, and reports what it
costs: the RAM it can count exactly, and *unmeasured*, with the reason, for
anything it can't, never a guess. The capacity section is the static sizes
it counted from your project: one object, one binding. Nothing in U8G2GL
allocates memory at run time, so these sizes are the whole story. See
[`u8g2gl generate`](../reference/cli.md#u8g2gl-generate).

**Gotchas:**

- **The version line is the CLI's.** Yours prints the version you installed.
- **Regenerate after every change.** Saving doesn't do it for you: press
  **Generate** again or, in your browser, download again.
  `u8g2gl generate smoke --check` writes nothing and exits 1 if the committed
  files are stale, which is what to run in CI.

## What `generate` wrote

Eight files, all in `smoke/generated/`, each starting with
`// GENERATED by u8g2gl. Do not edit`:

| File | What it is for |
|---|---|
| `ui.hpp` | **The one header your firmware includes.** It declares everything below, and the display contract: `U8G2GL_TARGET_WIDTH`, `U8G2GL_TARGET_HEIGHT`, `U8G2GL_TARGET_ROTATION` and `ui_display_matches()`. |
| `ui.cpp` | `ui_init()`, the one call your firmware makes at boot. It hands the runtime a binding pool sized for this project, then sets up subjects and every screen, in that order. |
| `ui_subjects.cpp` | **The data side**: the storage for `greeting` and its setter, `void ui_set_greeting(const char* value)`. This is how your application talks to the UI: it sets subjects, and never reaches into a label. |
| `ui_screen_main.cpp` | The screen `main`: the `label_1` object, its position and look, and its binding to `greeting`. `ui.hpp` declares the screen as `ui_screen_main` and the label as `ui_main_label_1`, in case your code needs either. |
| `u8g2gl_generated_config.h` | **The capacities** counted from your project: objects on the busiest screen, bindings per object and in total, styles. It also checks, at compile time, that the runtime library you build against implements schema 1 and is at least the version this CLI was built beside. |
| `ui_styles.cpp` | **How each element looks**: here, one constant that gives the label its font. It stays in flash, so it uses no RAM. |
| `ui_fonts.cpp`, `ui_images.cpp` | Nothing to define here: the font is one of U8G2's own, and the project has no images. |

**Commit `generated/`, and never edit it.** The output is deterministic: an
unchanged project regenerates to exactly the same bytes, so a change to your
screens shows up in review as a change to readable C++. Anything you edit by
hand there is overwritten by the next `generate`. The files are committed
rather than built on the fly so that every build system, including the Arduino
IDE, which can't run a generator, sees the same code. See
[Generated files](../reference/project-files.md#generated-files).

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
[`examples/01_FirstScreen`](../../examples/01_FirstScreen/): in the Arduino IDE, open
**File › Examples › U8G2GL › 01_FirstScreen**; in PlatformIO, open the folder.
Set the pins to the ones you wired. The steps below build the same sketch from
your own project.

**Which boards:** U8G2GL is for 32-bit boards with room for a full framebuffer
in RAM: the ESP32 family, RP2040 and similar, STM32. The classic 8-bit AVR
boards (Uno, Nano, Mega), with 2 KB of RAM, are not supported and won't be:
a 128×64 framebuffer alone is 1 KB. See
[Supported hardware](../design_spec.md#21-supported-hardware) in the design
spec for why.

The Arduino IDE comes first, then PlatformIO. The UI is the same in both; only
the build around it differs.

**What has been checked:** the code in this section was compiled for an ESP32,
with the Arduino IDE's own command-line builder (Espressif's ESP32 core 3.3.8)
and with PlatformIO. It has not been run on a board.

### From your browser's download

You don't need the CLI for this. The finished example is a complete sketch with
the same project inside it, so put yours in its place:

1. Install the libraries and your board's support, as step 1 of
   [Arduino IDE](#arduino-ide) below shows.
2. Open **File › Examples › U8G2GL › 01_FirstScreen**, and keep a copy of your own
   with **File › Save As…**.
3. In that copy's folder, delete everything inside `src/u8g2gl`, and put in what
   is inside the zip's `my_project` folder.
4. Set the pins at the top of the sketch to the ones you wired, then **Verify**
   and **Upload**.

After a change in the designer, download again and repeat step 3. This works for
the display this tutorial chose: for another one, the sketch's display line has
to change too.

### Arduino IDE

**1. Install what the IDE needs, once.** The two libraries, as the note at the
start of [this section](#run-it-on-your-board) shows, and support for your board:
for an ESP32, open **Tools › Board › Boards Manager…** and install **esp32** by
Espressif Systems.

**2. Have the project in a sketch.** If you started with `init --arduino`, it
already is: go to step 3. If you started with plain `init`, stop the designer
with Ctrl-C, then make a sketch beside `smoke` and put your project in place of
its empty one:

```bash
u8g2gl init smoke_board --arduino
rm -r smoke_board/src/u8g2gl
cp -R smoke smoke_board/src/u8g2gl
```

From here on, `smoke_board` is the project to work in, and `smoke` a copy you
can delete.

**3. Generate, from inside the sketch folder:**

```bash
cd smoke_board
u8g2gl generate
```

**4. Open the `.ino` in the Arduino IDE.** `init` wrote it as a complete sketch
with one gap, the display:

```cpp
// No display chosen yet. Choose one in the designer, generate, then replace
// this line with the constructor 'u8g2gl display <setup> --snippet' prints.
// The build stops at FILL_IN_DISPLAY until you do.
FILL_IN_DISPLAY display(U8G2GL_TARGET_ROTATION);
```

This prints the code that fills it, for the display you chose:

```bash
u8g2gl display U8G2_SSD1306_128X64_NONAME_F_HW_I2C --snippet
```

The snippet is a whole sketch. You need only its three `#define DISPLAY_…`
lines and the constructor under them. Put them in place of the gap, and
replace each `FILL_IN_PIN` with a pin. `U8X8_PIN_NONE` leaves a pin to its
default: no reset pin, and the board's own I²C pins, which on most ESP32 boards
are GPIO 22 for the clock (SCL) and GPIO 21 for the data (SDA).

If your board prints its pins as `D6` and `D7`, write them that way, not as
numbers. On an Arduino Nano ESP32, or a board that follows its pinout, a plain
`10` is pin D10 in the Arduino IDE but GPIO 10, which is pin D7, in PlatformIO.
`D7` is the same pin in both.

**If the screen stays blank,** check the wiring, then the panel's I²C address. Most
SSD1306 panels answer at `0x3C`, which is what U8g2 uses; some are set to `0x3D`.
For one of those, add this line just before `display.begin();`:

```cpp
display.setI2CAddress(0x3D * 2);
```

**5. Set the text.** Add `ui_set_greeting("Hello, Fernbrook");` at the end of
`setup()`. The whole sketch is now:

<!-- board: sketch -->
```cpp
#include <Arduino.h>
#include <U8g2lib.h>
#if __has_include(<u8g2gl.h>)  // no, while the Arduino IDE is still finding the library
#include "src/u8g2gl/generated/u8g2gl_generated_config.h"  // this project's sizes, before the defaults
#endif
#include <u8g2gl.h>  // the U8G2GL runtime; before ui.hpp, so the Arduino IDE finds the library
#include "src/u8g2gl/generated/ui.hpp"  // generated by u8g2gl

#define DISPLAY_RESET U8X8_PIN_NONE
#define DISPLAY_CLOCK U8X8_PIN_NONE
#define DISPLAY_DATA  U8X8_PIN_NONE

U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2GL_TARGET_ROTATION, DISPLAY_RESET, DISPLAY_CLOCK, DISPLAY_DATA);

// The runtime asks for the time through this; on Arduino it is millis().
static uint32_t now_ms() {
    return millis();
}

void setup() {
    display.begin();
    if (!ui_display_matches(display)) {
        /* the panel or rotation differs from target 'main' */
    }
    u8g2gl_set_tick_cb(now_ms);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_main);
    ui_set_greeting("Hello, Fernbrook");
}

// ui_handler() draws the whole screen if anything changed, and returns the ms it can wait.
void loop() {
    ui_handler(display);
}
```

**6. Choose your board** under **Tools › Board** (**ESP32 Dev Module** is what
this was compiled for) and press **Verify**. Then connect the board, choose its
port under **Tools › Port**, and press **Upload**.

What each call does:

- **The constructor** is U8G2's own, for the display the target names, with
  the rotation from `ui.hpp`. Your board's wiring goes here.
- **`ui_display_matches()`** checks that the panel you constructed is the size
  and rotation the screens were laid out for. What to do when it isn't is your
  call: print a message, for example.
- **`u8g2gl_set_tick_cb()`** gives the runtime a clock, for anything that
  moves, such as a scrolling label.
- **`ui_init()`** sets up everything `generate` wrote. Call it once, before
  setting any subject.
- **`u8g2gl_set_active_screen()`** shows a screen. Nothing is drawn until one
  is active.
- **`ui_set_greeting()`** is the setter `generate` made for your subject. Call
  it whenever the value changes, from your firmware's loop; the new text shows
  on the next `ui_handler()`.
- **`ui_handler(display)`** runs the UI. When anything has changed it draws
  and sends the whole screen; otherwise it sends nothing. It returns how many milliseconds it can wait before it needs
  calling again, if your loop wants to sleep.

**Gotchas:**

- **After a change in the designer, generate again, then Verify**: press
  **Generate** in its side bar, or run `u8g2gl generate`. The IDE can't do it for
  you. Nothing in the `.ino` needs changing unless the
  display does.
- **`FILL_IN_DISPLAY` or `FILL_IN_PIN` in an error** means one is still in the
  sketch. They stop the build on purpose.

### PlatformIO

The same steps with `--platformio`.

If you started with `init --platformio`, only run `u8g2gl generate` in the
`smoke` folder. If you started with plain `init`, move the project across, with
the designer stopped:

```bash
u8g2gl init smoke_pio --platformio
rm -r smoke_pio/src/u8g2gl
cp -R smoke smoke_pio/src/u8g2gl
cd smoke_pio
u8g2gl generate
```

The starter is `src/main.cpp`. It is the same code as the `.ino` but for two
lines, the paths to the generated headers:

```cpp
#include "u8g2gl/generated/u8g2gl_generated_config.h"  // this project's sizes, before the defaults
#include "u8g2gl/generated/ui.hpp"  // generated by u8g2gl
```

Fill in its display and add `ui_set_greeting()` exactly as in steps 4 and 5
above. There are no libraries to install: `init` also wrote `platformio.ini`,
which names them.

```ini
[env:esp32dev]
platform = https://github.com/pioarduino/platform-espressif32/releases/download/55.03.313/platform-espressif32.zip
board = esp32dev
framework = arduino
lib_deps =
    https://github.com/cblabs-org/u8g2gl.git
```

- **`platform`** is pinned to one version. A bare `espressif32` means whichever
  version is on your machine, and different versions need different packages.
- **`lib_deps`** fetches U8G2GL from its repository, and U8g2 with it. The
  CLI adds `#` and the runtime release it was built with, such as
  `u8g2gl.git#runtime-v1.0.0`, so your firmware gets the runtime your
  generated code expects. When you update the CLI, change the tag to match.
  Without a `#`, as above, PlatformIO takes the newest code, released or not.
  To use one commit instead, write all 40 characters of it after the `#`, because
  GitHub refuses a short one.
- **No build flags.** PlatformIO compiles everything under `src/`, and the
  generated code carries its own capacities.

Build it, then connect the board and upload:

```bash
pio run
pio run --target upload
```

## What you learned

- A **project** is XML files: `u8g2gl.xml` for its targets, `globals.xml` for
  what screens share, one file per screen. The designer edits those files and
  nothing else, and only when you save.
- A **target** has a display, named by U8G2's constructor; the canvas and the
  layout use its size.
- An **element** is one tag; a **label** draws text in a declared font.
- A **subject** is a value your firmware sets through a generated setter; a
  **binding** redraws an element when it changes.
- A **sample set** is design-time data for the canvas, never compiled.
- **`generate`** writes deterministic C++ you commit and never edit, and
  reports what it costs.

## Next

[Tutorial 2](02-departures-board.md) builds a departures board for an
invented station: several labels, a clock, a widget of your own placed three
times, and a scrolling message. After it, [tutorial 3](03-settings-menu.md)
builds a menu of screens driven by buttons, and
[tutorial 4](04-layout-cpp-widget.md) a widget with a C++ class of your own.
The [reference](../reference/README.md) covers every command, file, element
and attribute.
