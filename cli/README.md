# u8g2gl

Declarative UI for [U8G2](https://github.com/olikraus/u8g2) monochrome displays.

U8G2GL lets you describe an embedded display's screens in XML (layout, styles,
fonts, images and data bindings) and generates readable, heap-free C++ that
draws them with U8G2 on an ESP32, RP2040, STM32 or any other U8G2 target. This
package is its command-line tool: it validates a project, generates the C++,
and serves a designer in your browser where you edit the XML beside a live
pixel-exact canvas.

## Getting started

U8G2GL needs Node 22.12 or newer. Install it, start a project
and open it in the designer:

```sh
npm install -g u8g2gl
u8g2gl init my-display     # write a minimal project into my-display/
u8g2gl design my-display   # open it in the designer
```

If you can't install globally, skip the first line and put `npx` in front of `u8g2gl`.

`init` writes `u8g2gl.xml` (one target, `main`), `globals.xml` (one font) and
`screens/screen_main.xml` (an empty screen), and the project validates as it
stands. The designer's canvas then asks you to choose a display, with a
picker that walks controller, size and wiring, so you never need to know a
U8G2 constructor name. If you do know it, give it at once:
`u8g2gl init my-display --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C`.

## Commands

Run `u8g2gl` from a project directory (one containing `u8g2gl.xml`). To keep everyone on
one version, install it in the project as a development dependency and run `npx u8g2gl`.

| Command | What it is for |
|---|---|
| `init [dir]` | Start a new project |
| `design [path]` | Open the project in the designer, in your browser |
| `validate [path]` | Check the project and report every problem |
| `generate [path]` | Validate, then write the generated C++ |
| `render [path]` | Draw a project's screens to PNG files |
| `elements [name]` | What a screen can hold, and what each element takes |
| `fonts` | U8G2's built-in fonts, by height and character set |
| `find <query>` | Search U8G2's displays by name or by constraint |
| `catalogue` | Summarise every display U8G2 supports |
| `display <setup>` | One display's record, or the board code that constructs it |
| `toolchain status\|path\|install` | The Emscripten the designer builds with |
| `skill install` | Teach Claude Code, Antigravity or another coding agent to use U8G2GL |
| `agent-guide` | The guide that agent then follows |

Every command and option, its exit status, its `--json` output and examples
are in the [CLI reference](https://u8g2gl.com/docs/reference/cli.md).
`u8g2gl --help` prints a summary.

A coding agent can design the screens for you: run `u8g2gl skill install` in your
project, then ask it for a screen. It follows the
[guide for coding agents](https://u8g2gl.com/docs/agents.md),
which `u8g2gl agent-guide` prints.

## The toolchain for project widgets and Run

Drawing your project's own widgets in the designer, and the **Run** test (the
generated firmware run frame by frame against the canvas), compile C++ to
WebAssembly. That needs [Emscripten](https://emscripten.org/) at the exact
version the CLI pins, and U8G2GL installs its own. If the designer reports that
there is no toolchain, press its **Install toolchain…**, or run:

```sh
u8g2gl toolchain install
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
