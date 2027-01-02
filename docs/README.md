# U8G2GL documentation

Where to find things, by what you want to do. New here? Start with the
[quickstart](quickstart.md).

## Use U8G2GL

| | |
|---|---|
| [Quickstart](quickstart.md) | From an empty folder to C++ for your first screen |
| [Work in your own folder](hosted-folder.md) | The designer in your browser, saving into a folder on your computer, with nothing to install |
| [Tutorial 1: your first screen](tutorials/01-first-screen.md) | One label your firmware sets, with the why of each step |
| [Tutorial 2: a departures board](tutorials/02-departures-board.md) | A clock, a scrolling message and a widget of your own |
| [Tutorial 3: a settings menu](tutorials/03-settings-menu.md) | Several screens, worked with buttons |
| [Tutorial 4: a layout + C++ widget](tutorials/04-layout-cpp-widget.md) | A list your own C++ class fills |
| [Tutorial 5: ask a question and act on the answer](tutorials/05-ask-a-question.md) | A question on a screen of its own, and your sketch acting on a yes |
| [Guide for coding agents](agents.md) | What an AI agent follows to design your screens. [`u8g2gl skill install`](reference/cli.md#u8g2gl-skill) sends yours to it |
| [Examples](../examples/README.md) | Each tutorial's finished project, and four more with controls and gauges, for the Arduino IDE and PlatformIO |

## Look something up

| | |
|---|---|
| [Command line](reference/cli.md) | Every `u8g2gl` command and option |
| [Editing on the canvas](reference/designer-keys.md) | The designer's undo, clipboard and selection commands, with their keys |
| [Messages explained](reference/messages.md) | What each error and warning means, and how to fix it |
| [Elements](reference/elements/README.md) | Every label, control, gauge, clock and shape |
| [Project files](reference/project-files.md) | What goes in each XML file |
| [Attributes, bindings and events](reference/attributes.md) | Placing things, making them live, styles and focus |
| [Customise with C++](reference/customising-with-cpp.md) | Changing an element from your sketch, with recipes, and what you can't do |
| [Arduino library](reference/arduino-library.md) | Installing the runtime in the Arduino IDE, and which boards it supports |
| [Compatibility](reference/compatibility.md) | What stays the same from version 1.0 until 2.0, and what may change |
| [Optional features](reference/optional-features.md) | What each optional part costs in flash and RAM, and what brings it in |

## Work on U8G2GL

| | |
|---|---|
| [Contributing](../CONTRIBUTING.md) | Setting up, testing and opening a pull request |
| [Testing](testing.md) | Every kind of test, what it proves and how to run it |
| [Writing the tutorials](tutorials/README.md) | How the tutorials, their pictures and the examples are kept true |
| [Release strategy](release_strategy.md) | Branches, version numbers, channels, and where each release goes |
| [Releasing](RELEASING.md) | Tagging and publishing a release |
| [Brand guidelines](brand/brand-guidelines.md) | How U8G2GL looks and sounds, and the [tutorial page template](brand/tutorial-template.md) |

## Understand the design

| | |
|---|---|
| [Concept](concept.md) | Why U8G2GL exists, and what it is and isn't for |
| [Design spec](design_spec.md) | How it all works: the XML, the generator, the runtime. Long, and the authority |
| [Designer: specification](ui_spec.md) and [user flows](ui_flows.md) | What the designer is, and what happens as you use it |
| [Hosted designer: design](hosting_design.md), [runbook](hosting/runbook.md) and [kill-switch drill](hosting/kill-switch-drill.md) | Running the designer as a website |

**Decisions**, each with its reasons:

- [D-18: one vocabulary of elements](decisions/d18-unified-element-model.md)
- [D-19: text overflow is a property of the label](decisions/d19-label-long-mode.md)
- [D-20: geometry can be bound](decisions/d20-bindable-geometry.md)
- [D-21: capacities are generated](decisions/d21-generated-capacities.md)
- [D-22: the board owns the wiring](decisions/d22-board-owns-the-wiring.md)
- [D-23: the runtime's source layout](decisions/d23-source-layout.md)
- [U-1: how the designer identifies an element](decisions/u1-element-identity.md)

**Early work**, kept for the record. Where it disagrees with the design spec, the
spec is right:

- [Implementation plan](implementation_plan.md)
- [LVGL Pro gap analysis](research/lvgl_pro_gap_analysis.md)
- [U8g2 drawing primitives](research/u8g2_primitives_audit.md)
- [Widget design assessment](research/widget_design_assessment.md)
- [Landing page plan](brand/landing-page-plan.md)
