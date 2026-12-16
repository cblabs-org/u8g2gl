# u8g2gl

Declarative UI for [U8G2](https://github.com/olikraus/u8g2) monochrome displays.

U8G2GL lets you describe an embedded display's screens in XML (layout, styles,
fonts, images and data bindings) and generates readable, heap-free C++ that
draws them with U8G2 on an ESP32, RP2040, STM32 or any other U8G2 target. This
package is its command-line tool: it validates a project, generates the C++,
and serves a designer in your browser where you edit the XML beside a live
pixel-exact canvas.

## Getting started

Start from an empty folder:

```sh
npx u8g2gl init my-display     # write a minimal project into my-display/
npx u8g2gl design my-display   # open it in the designer
```

`init` writes `u8g2gl.xml` (one target, `main`), `globals.xml` (one font) and
`screens/screen_main.xml` (an empty screen), and the project validates as it
stands. The designer's canvas then asks you to choose a display, with a
picker that walks controller, size and wiring, so you never need to know a
U8G2 constructor name. If you do know it, give it at once:
`npx u8g2gl init my-display --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C`.

## Commands

Run it with `npx`, from a project directory (one containing `u8g2gl.xml`), or
install it as a development dependency.

```sh
npx u8g2gl init [dir]          # start a new project
npx u8g2gl validate            # check the project against the schema
npx u8g2gl generate            # validate, then write the generated C++
npx u8g2gl design              # open the project in the designer
npx u8g2gl display <setup> --snippet   # the board code that constructs a display
```

- **`init [dir]`** writes a new project's three files into `dir` (the current
  folder by default, created if missing) and never overwrites one. The
  project is named after the folder unless `--name` gives a name; its target
  has no display until you choose one in the designer, or give `--display
  <setup>`. Until it has one, `validate` warns and `generate` refuses.
- **`validate [path]`** checks every file and reports each problem with its
  file, line and column, and a stable code. `--fix-names` names unnamed
  elements in place.
- **`generate [path]`** writes the generated sources into the project's output
  directory (`generated/` by default), and only files it owns. The output is
  deterministic, so it is meant to be committed: an unchanged project
  regenerates to an empty diff, and `generate --check` fails in CI when the
  committed code is stale. Every run reports the screen's memory cost.
- **`design [path]`** starts a local server (127.0.0.1 only, with a per-session
  token in its URL) and opens the designer in your browser. `--no-open`
  prints the URL instead. The designer renders the built-in elements at once.
  Lost the tab? Run it again. It reopens the running session.
  Its Explorer's context menu shows a widget's C++ read-only and opens files
  in your own editor: `--editor <command>` (or `U8G2GL_EDITOR`) names it,
  such as `code`; otherwise the application your system associates with
  the file is used.
- **`display <setup>`** prints one catalogued display: its controller, size,
  bus and wiring, the pins its constructor takes and its framebuffer. Pins
  and bus are configured by your firmware's board; U8G2GL describes the
  panel. `--snippet` prints the board-side code that constructs it instead,
  with a `FILL_IN_PIN` placeholder per pin and the generated rotation macro;
  `--rotation` and `--target` fill in its comments. The designer's target
  section shows the same text. `u8g2gl find` searches for a setup.

`u8g2gl --help` lists every command and option, including `--json` output.

## The toolchain for project widgets and Run

Drawing your project's own widgets in the designer, and the **Run** test (the
generated firmware run frame by frame against the canvas), compile C++ to
WebAssembly. That needs [Emscripten](https://emscripten.org/) at the exact
version the CLI pins, and U8G2GL installs its own. If the designer reports that
there is no toolchain, press its **Install toolchain…**, or run:

```sh
npx u8g2gl toolchain install
```

Either asks before downloading anything and states the size first: about 1.3 GB
installed, about 2 GB once in use. It installs into your user cache directory,
never into the project. An Emscripten you installed yourself is left alone and
not used, unless you ask for it with `--toolchain path` or
`U8G2GL_TOOLCHAIN=path`, and then only at the pinned version
(`u8g2gl toolchain status` shows which is used, and why).

## The runtime library comes from PlatformIO

The generated C++ calls the U8G2GL runtime library, which your firmware gets
through PlatformIO (the library's `library.json`), not from npm. This package
carries a copy of the runtime's sources only so the designer can compile them
to WebAssembly.

Keep the two in step: generated code requires a runtime at least as new as the
one this CLI shipped with, and fails to compile with a message saying so
otherwise.

## Licence

MIT. The package also redistributes U8G2's sources and fonts and the
designer's bundled libraries under their own licences: see
`THIRD-PARTY-NOTICES.md` and the `LICENSES/` directory.
