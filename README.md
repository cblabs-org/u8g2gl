<div align="center">

<a href="https://u8g2gl.com"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo/u8g2gl-wordmark-dark.svg"><img src="docs/brand/logo/u8g2gl-wordmark-light.svg" alt="U8G2GL" width="300"></picture></a>

### Design the screen. Ship the C++.

**[u8g2gl.com](https://u8g2gl.com)** · [Quickstart](docs/quickstart.md) · [Tutorials](#learn) · [Examples](examples/README.md) · [Reference](docs/reference/README.md)

<img src="docs/brand/screens/readme-board.png" alt="A departures board on a 256 by 64 display: Fernbrook Junction at 07:42, three trains with their platforms and status, and the message Platform 3 is closed this morning" width="832">

Built on **[U8g2](https://github.com/olikraus/u8g2)** by **[Oli Kraus](https://github.com/olikraus)**

</div>

U8G2GL is a visual designer for monochrome displays. Lay out your screens in the
browser, pixel for pixel, and generate readable, heap-free C++ that draws them
with U8g2 on an ESP32, RP2040, STM32 or another board U8g2 supports.

- **The canvas is the runtime.** The designer runs the same library your firmware
  does, compiled to WebAssembly.
- **Screens are XML files** in your project, easy to read, compare and review.
  Edit the XML or drag on the canvas, and the two stay in step.
- **Your firmware sets values, and the screen follows.** Bind a label to a value,
  then call `ui_set_greeting("Hello, Fernbrook")`.
- **Arduino IDE or PlatformIO.** `u8g2gl init` can start you with a sketch for
  either, and the generated code needs no build flags.
- **Every display in U8g2's catalogue** is there to pick from, searchable by
  controller and size.

<div align="center">

<a href="https://design.u8g2gl.com/?sample=charts&amp;utm_source=github&amp;utm_medium=readme&amp;utm_campaign=try-it-now&amp;utm_content=gallery-charts"><img src="docs/brand/screens/readme-charts.png" alt="Three charts: a heartbeat trace, the temperature outside as a curve between 0 and 20 degrees C, and music as bars of falling height" width="832"></a>

<a href="https://design.u8g2gl.com/?sample=gauges&amp;utm_source=github&amp;utm_medium=readme&amp;utm_campaign=try-it-now&amp;utm_content=gallery-gauges"><img src="docs/brand/screens/readme-gauges.png" alt="A dashboard of four gauges: a speed dial reading 88, an outside temperature of 18 degrees C, fuel at 65 percent and 1800 metres to the next stop" width="410"></a>
<a href="https://design.u8g2gl.com/?sample=icons&amp;utm_source=github&amp;utm_medium=readme&amp;utm_campaign=try-it-now&amp;utm_content=gallery-icons"><img src="docs/brand/screens/readme-icons.png" alt="A menu of icons in a row: a heartbeat, a light bulb selected and named Light, and a thermometer, over four dots" width="410"></a>
<a href="https://design.u8g2gl.com/?sample=sliders&amp;utm_source=github&amp;utm_medium=readme&amp;utm_campaign=try-it-now&amp;utm_content=gallery-sliders"><img src="docs/brand/screens/readme-sliders.png" alt="Settings for volume, at 6, heating, selected at 21.5 degrees C, and balance, at zero, beside an upright slider for the screen" width="410"></a>
<a href="https://design.u8g2gl.com/?sample=alarm&amp;utm_source=github&amp;utm_medium=readme&amp;utm_campaign=try-it-now&amp;utm_content=gallery-alarm"><img src="docs/brand/screens/readme-alarm.png" alt="An alarm set for 07:30, its hour selected, with Alarm on ticked, Weekends too not ticked, and a Save button" width="410"></a>

Charts, gauges, an icon menu, sliders and an alarm clock, exactly as they look on the display. **Select one to open it in the designer.**

</div>

## Get started

You need [Node](https://nodejs.org/) 22.12 or newer. Install U8G2GL, start a
project and open it in the designer:

```bash
npm install -g u8g2gl
u8g2gl init my-display
u8g2gl design my-display
```

If you can't install globally, skip the first line and put `npx` in front of `u8g2gl`.

What you make with 1.0 keeps working until 2.0:
[what stays the same](docs/reference/compatibility.md). The **[quickstart](docs/quickstart.md)** takes you from there to C++ for your
first screen.

## Learn

**[Try it in your browser](https://design.u8g2gl.com/?sample=departures&utm_source=github&utm_medium=readme&utm_campaign=try-it-now)**, with
nothing to install and no account. Tutorials 1 to 3 can be followed there, or on
your own machine.

| Tutorial | You build |
|---|---|
| [1. Your first screen](docs/tutorials/01-first-screen.md) | One label, bound to a value your firmware sets. **Start here** |
| [2. A departures board](docs/tutorials/02-departures-board.md) | A clock, a scrolling message and a widget of your own |
| [3. A settings menu](docs/tutorials/03-settings-menu.md) | Screens, buttons and a focus ring |
| [4. A layout + C++ widget](docs/tutorials/04-layout-cpp-widget.md) | A list your own C++ class fills |
| [5. Ask a question](docs/tutorials/05-ask-a-question.md) | A question on a screen of its own, and your sketch acting on a yes |

Each one's finished project is in [`examples/`](examples/README.md), ready to open
in the Arduino IDE or PlatformIO. Four more there show sliders, menus, an alarm clock
and gauges.

## Find your way around

**I want to use U8G2GL**

| | |
|---|---|
| [Quickstart](docs/quickstart.md) | The short way to a first screen |
| [Elements](docs/reference/elements/README.md) | Every label, control, gauge, clock and shape, and what each can do |
| [Project files](docs/reference/project-files.md) | What goes in each XML file |
| [Bindings, styles and events](docs/reference/attributes.md) | Making a screen live |
| [Customise with C++](docs/reference/customising-with-cpp.md) | Changing the screen from your sketch, with recipes |
| [Command line](docs/reference/cli.md) | Every `u8g2gl` command |
| [Guide for coding agents](docs/agents.md) | What an AI agent follows to design your screens. [`u8g2gl skill install`](docs/reference/cli.md#u8g2gl-skill) sends yours to it |
| [Arduino library](docs/reference/arduino-library.md) | Using the runtime from the Arduino IDE |
| [All the documentation](docs/README.md) | Everything written down, by what you want to do |

**I want to work on U8G2GL**

Start with **[Contributing](CONTRIBUTING.md)**: setting up, testing, and what a pull
request needs.

| Folder | What is in it |
|---|---|
| [`src/`](src) | The runtime: the C++ library your firmware links |
| [`cli/`](cli/README.md) | The `u8g2gl` command: checks a project, generates the C++, serves the designer |
| [`designer/`](designer) | The designer, a browser application |
| [`wasm/`](wasm) | The runtime's WebAssembly build, which draws the designer's canvas |
| [`test/`](test) | The runtime's tests. [Testing](docs/testing.md) covers every kind, and how to run them |
| [`examples/`](examples/README.md) | Each tutorial's finished project, and four more |
| [`docs/`](docs/README.md) | Everything written down. Start with the [concept](docs/concept.md) for why, and the [design spec](docs/design_spec.md) for how |
| [`docs/brand/`](docs/brand/brand-guidelines.md) | How U8G2GL looks and sounds |
| [`landing/`](landing), [`infra/`](infra/README.md), [`services/`](services) | The website, and what hosts it |
| [`extern/u8g2`](https://github.com/olikraus/u8g2) | U8g2 itself, as a git submodule |

Found a bug, or have an idea? [Open an issue](https://github.com/cblabs-org/u8g2gl/issues).

## Thank you, Oli Kraus

Every pixel U8G2GL draws goes through
**[U8g2](https://github.com/olikraus/u8g2)**, the monochrome graphics library that
[Oli Kraus](https://github.com/olikraus) has published since 2015. The drivers for
all those displays, and the drawing underneath your screens, are his work and that
of U8g2's contributors. U8G2GL adds the layer on top. Without U8g2 there would be
nothing to add it to.

If U8G2GL is useful to you, please
[give U8g2 a star](https://github.com/olikraus/u8g2) as well.

U8G2GL is a separate project and is not affiliated with U8g2.

## Licence

[MIT](LICENSE). U8g2 and the other components have
[licences of their own](THIRD-PARTY-NOTICES.md), and U8g2's fonts have separate
terms for each group. Forks may use the U8G2GL name, but
[not the CB Labs name or logo](docs/brand/logo/README.md).

---

<a href="https://github.com/cblabs-org"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo/cblabs-dark.svg"><img src="docs/brand/logo/cblabs.svg" alt="Made by CB Labs" height="40"></picture></a>
