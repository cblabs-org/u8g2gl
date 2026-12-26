# Quickstart

A screen for a 128×64 OLED, from an empty folder to the C++ your firmware
compiles, in about ten minutes. This is the short way through
[tutorial 1](tutorials/01-first-screen.md), with none of the why: read the
tutorial when you want to know what each step is for.

You need Node 22.12 or newer, git, a terminal and a browser. No board is needed
until the very end.

To look round first with nothing to install, open
[the designer in your browser](https://design.u8g2gl.com/?sample=smoke&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-1).
[Tutorial 1](tutorials/01-first-screen.md) can be followed there from start to
finish.

## 1. Install the CLI

**U8G2GL is not on npm yet.** Until its first release, you build the CLI from
the repository. Once it is published, `npx u8g2gl` will stand in for the
`u8g2gl` command below, and this step will shrink to nothing.

Clone the repository with the U8G2 sources it builds against:

```bash
git clone https://github.com/cblabs-org/u8g2gl.git
```

```bash
cd u8g2gl
```

```bash
git submodule update --init --checkout extern/u8g2
```

Build the CLI:

```bash
(cd cli && npm ci && npm run build)
```

The designer draws with a WebAssembly build of the runtime, made with
U8G2GL's own copy of Emscripten. Install that copy. It asks first and gives
the size: about 1.3 GB installed.

```bash
node cli/dist/node/cli.js toolchain install
```

Build the designer's renderer, then the designer:

```bash
npm run build:wasm
```

```bash
(cd designer && npm ci && npm run build)
```

Make `u8g2gl` a command. It lasts for this terminal session: in any other
terminal, go to the clone and run this line again.

```bash
alias u8g2gl="node $PWD/cli/dist/node/cli.js"
```

```bash
u8g2gl --version
```

It prints the CLI's version, such as `0.45.5`.

## 2. Start a project

Go to wherever you keep projects, outside the clone, and start one:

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

The designer opens in your browser. Then:

1. **Choose the display.** On the canvas, press **Choose a display…**, type
   `ssd1306 128x64 noname hw_i2c` under **Search the setup name**, pick
   `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`, and press **Use this
   display**. Press **⌘⌥S** (Ctrl-Alt-S on Windows and Linux) to save. Then
   click `screen_main.xml` in the Explorer on the left, which brings the canvas
   back.
2. **Add a label.** Open the **Palette** in the activity bar on the left and
   drag **Label** onto the canvas, near its top left corner. In **Properties**
   on the right, set **width** to `108` and press Enter.
3. **Bind its text to a subject.** Under **bind_text**, press
   **Declare a subject…**, replace the suggested name with `greeting`,
   and press **Declare**. Save with **⌘⌥S**.
4. **Give it a sample value.** Open **Sample data** in the activity bar, press
   **New…**, name the set `typical`, press **Create**, type
   `Hello, Fernbrook` in the `greeting` row and press Enter. Save with
   **⌘⌥S**.

![The canvas showing Hello, Fernbrook on a 128×64 panel](tutorials/img/smoke/07-sample-shown.png)

## 4. Generate the C++

Stop the designer with Ctrl-C, or use another terminal (make the `u8g2gl` command
there [as before](#1-install-the-cli)). Then, from the folder that holds
`smoke`:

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
  screens driven by buttons; and [tutorial 4](tutorials/04-layout-cpp-widget.md),
  a widget with a C++ class of your own.
- [Customise with C++](reference/customising-with-cpp.md): changing the screen from
  your sketch, with recipes to paste.
- [The CLI reference](reference/cli.md): every command and option.
- [The project files](reference/project-files.md) and
  [the label](reference/elements/u8g2gl_label.md) you just placed.
