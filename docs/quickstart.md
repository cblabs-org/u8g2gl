# Quickstart

A screen for a 128×64 OLED, from an empty folder to the C++ your firmware
compiles, in about ten minutes. This is the short way through
[tutorial 1](tutorials/01-first-screen.md), with none of the why: read the
tutorial when you want to know what each step is for.

You need [Node](https://nodejs.org/) 22.12 or newer, a terminal and a browser. No
board is needed until the very end.

To look round first with nothing to install, open
[the designer in your browser](https://design.u8g2gl.com/?sample=smoke&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-1).
[Tutorial 1](tutorials/01-first-screen.md) can be followed there from start to
finish. To use it on a project of your own, see
[Work in your own folder](hosted-folder.md).

## 1. Install the CLI

```bash
npm install -g u8g2gl
```

```bash
u8g2gl --version
```

It prints the CLI's version, such as `1.3.0`. To update later, run the
first command again.

If npm answers `EACCES`, it isn't allowed to write to its global folder. Skip the
install, and type `npx u8g2gl` wherever this page says `u8g2gl`.

## 2. Start a project

Go to wherever you keep projects, and start one:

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

To build for a board at the end, you can start with a sketch instead:
`u8g2gl init smoke --arduino`, or `--platformio`. The same project is then in
`smoke/src/u8g2gl/`, and every command below finds it there.

## 3. Design the screen

```bash
u8g2gl design smoke
```

The designer opens in your browser:

1. **Choose the display.** On the canvas, press **Choose a display…**, type
   `ssd1306 128x64 noname hw_i2c` under **Search the setup name**, pick
   `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`, and press **Use this
   display**. Press **⌘⌥S** (Ctrl-Alt-S on Windows and Linux) to save. Then
   click `screen_main.xml` in the **Project** panel on the left, which brings the
   canvas back.
2. **Add a label.** Open **Add** in the side bar on the far left and
   drag **Label** onto the canvas, near its top left corner. In **Properties**
   on the right, set **width** to `108` and press Enter.
3. **Bind its text to a subject.** Near the bottom of **Properties**, under **bind_text**, press
   **Declare a subject…**, replace the suggested name with `greeting`,
   and press **Declare**. Save with **⌘⌥S**.
4. **Give it a sample value.** Open **Data** in the side bar, press
   **New…**, name the set `typical`, press **Create**, type
   `Hello, Fernbrook` in the `greeting` row and press Enter. Save with
   **⌘⌥S**.

![The canvas showing Hello, Fernbrook on a 128×64 panel](tutorials/img/smoke/07-sample-shown.png)

## 4. Generate the C++

In the designer, press **Generate**, at the top of the side bar. It saves your
edits and writes the C++ into `smoke/generated/`. The status bar says how many
files it wrote.

Or use the commands, which are also what to run in scripts and CI. Stop the designer with
Ctrl-C, or use another terminal. Then, from the folder that holds `smoke`:

```bash
u8g2gl validate smoke
```

```
Geometry checked against target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C, 128x64); 'generate --target' checks the target it builds.
Validation passed: 0 errors, 0 warnings.
```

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
…
```

A report of the memory it costs follows. Your firmware includes
`generated/ui.hpp`, calls `ui_init()` once and `ui_handler(display)` in its
loop, and sets the text with `ui_set_greeting("…")`.
[Run it on your board](tutorials/01-first-screen.md#run-it-on-your-board)
shows the rest, for the Arduino IDE and for PlatformIO.

## Next

- [Tutorial 1](tutorials/01-first-screen.md): the same screen, with what each
  step is for and what trips people up. Then
  [tutorial 2](tutorials/02-departures-board.md), a departures board with a
  widget of your own; [tutorial 3](tutorials/03-settings-menu.md), a menu of
  screens driven by buttons; [tutorial 4](tutorials/04-layout-cpp-widget.md),
  a widget with a C++ class of your own; and
  [tutorial 5](tutorials/05-ask-a-question.md), a question your sketch acts on.
- [Customise with C++](reference/customising-with-cpp.md): changing the screen from
  your sketch, with recipes to paste.
- [The CLI reference](reference/cli.md): every command and option.
- [The project files](reference/project-files.md) and
  [the label](reference/elements/u8g2gl_label.md) you just placed.
