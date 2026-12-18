# D-1: User documentation — reference, tutorials, README

Owner's request (2026-12-17): (1) a reference manual for the CLI and every XML
element; (2) tutorials built exactly on the designer's end-to-end scenarios, step
by step with screenshots, covering the why, how, what and gotchas of each step;
(3) a README with an engaging introduction and links to quick-starts, tutorials,
dev docs and contribution guidance. Plan first; nothing implemented until approved.

## What exists today

- **No README** at the repository root, and no CONTRIBUTING. The only user-facing
  text is `cli/README.md` (106 lines, the npm page).
- **No wiki**: it is disabled on `cblabs-org/u8g2gl` (public repository).
- `docs/` holds design documents written for the builders: `design_spec.md`
  (3,534 lines; the schema lives in §5–§13), `ui_spec.md`, `ui_flows.md`,
  `concept.md`, `testing.md`, `RELEASING.md`, decisions. Accurate, but not a
  manual: they explain decisions, not how to use the thing.
- **The XML vocabulary has machine-readable sources:** 16 built-in element
  manifests (`include/u8g2gl/manifests/*.xml`, every prop with type, default and
  help text) and the CLI's schema modules (`cli/src/core/schema/`: style
  properties, enum values, project, screen, widget-manifest vocabularies).
- **The CLI has 8 commands** (`init`, `design`, `validate`, `generate`, `find`,
  `catalogue`, `display`, `toolchain`), but `u8g2gl --help` lists only 4 of them.
  A reference written from `--help` would be wrong; this needs fixing first.
- **Four scenarios** (`designer/e2e/scenarios/`): smoke, departures board,
  settings menu, layout + C++ widget. Each builds a project from nothing through
  the UI with named helper steps, milestones and a committed final frame.

## Principles

1. **Docs that can't silently drift.** Wherever a fact has a machine source, the
   doc is generated from it or checked against it in CI, the same way goldens are.
2. **Tutorials are the scenarios.** Each tutorial step is anchored to a scenario
   step; a check fails if either side gains or loses a step. Screenshots are taken
   by the scenario run itself, so a UI change that breaks a tutorial breaks a test.
3. **Written for authors, not builders.** Reference pages say what a thing does
   and how to use it; the design spec stays the "why it is built this way" source
   and is linked, not copied.
4. **Invented content only** (MIT repository): the tutorials use the scenarios'
   invented boards, never departures-board material.

## Where it lives (Q1)

**Recommended: in the repository, under `docs/`, rendered by GitHub** (and
publishable as a GitHub Pages site later with no rewrite).

| Option | For | Against |
|---|---|---|
| **`docs/` in the repo** (recommended) | Versioned with the code; changed in the same PR as a feature; CI can check it; reviewed like code | Plain GitHub rendering, no search beyond GitHub's |
| GitHub wiki | Familiar "wiki" look | A separate git repo: not in PRs, not versioned with releases, CI can't check it, drifts first |
| Docs site (e.g. GitHub Pages + a static generator) | Search, navigation, nicer look | A build and a deploy to maintain; can be added later over `docs/` |

Layout:

```
README.md                      the front door
CONTRIBUTING.md                how to build, test, propose work
docs/
  index.md                     map of all documentation
  quickstart.md                10 minutes: install → init → design → generate
  reference/
    cli.md                     every command and option
    project-files.md           u8g2gl.xml, globals.xml, screens, widgets, sample sets
    elements/                  one page per built-in element (generated)
    attributes.md              common attributes, styles, bindings, conditions, events
  tutorials/
    01-first-screen.md         from the smoke scenario
    02-departures-board.md     from scenario A
    03-settings-menu.md        from scenario B
    04-layout-cpp-widget.md    from scenario C
    img/                       screenshots captured by the scenario runs
  (existing design docs stay where they are, linked from index.md as "Developer docs")
```

## Work orders

| WO | What | Kind |
|---|---|---|
| **WO1** | **CLI reference** (`docs/reference/cli.md`): all 8 commands, every option, exit codes, `--json` shapes, examples. First fix `--help` so it lists all 8 (a CLI patch bump), and add a test that every dispatched command and option appears in both `--help` and the reference. | Product fix + docs |
| **WO2** | **Element and file-format reference.** A generator (`scripts/gen-reference.mjs`) writes one page per built-in element from its manifest (props, types, defaults, enum values, help) plus the common `u8g2gl_obj` attributes and style properties from the schema modules; CI fails if the committed pages are stale. Hand-written alongside: `project-files.md` (each file's elements and attributes, sample-set format) and `attributes.md` (sigils, binding forms, conditions, events, focus ring, layout helpers), each fact cross-checked against design_spec §5–§13. Gaps found while writing (help text missing in a manifest, an undocumented attribute) are listed and put to you. | Generator + docs |
| **WO3** | **Tutorial capture.** A tutorial mode for the scenario run (`U8G2GL_TUTORIAL_SHOTS=1`): each anchored step saves a screenshot of the designer at a fixed size and theme into `docs/tutorials/img/<tutorial>/`. Normal runs and CI take none. A check pairs each tutorial step anchor with a scenario step, both ways. Images are optimised and sized so the four tutorials stay a few MB in all. | Test harness |
| **WO4** | **Tutorial 1, first screen** (smoke): install, `init`, choosing a display, a label, a subject, a sample set, `generate`, and what the generated code is for. Plus `docs/quickstart.md`, a 10-minute version of the same. | Docs |
| **WO5** | **Tutorials 2–4** (departures board, settings menu, layout + C++ widget). Each step: **what** you do (with its screenshot), **how** (the exact clicks and values), **why** (the concept it teaches, linked to the reference), and **gotchas** taken from what the scenarios actually hit — e.g. save to rebuild, enums are declared in globals.xml, a string subject's 64-character editor cap, Esc not clearing a selection from a panel field, a fitting scrolling label being centred. Each ends with the finished frame and the C++ the firmware gets. | Docs |
| **WO6** | **README, CONTRIBUTING and the docs index.** README: what U8G2GL is in one line, a hero image (a scenario's final frame or a designer screenshot), why it exists, a 4-command quick start, feature highlights, links to quickstart / tutorials / reference / developer docs / contributing / licence, status and versions (CLI, runtime, schema). CONTRIBUTING: building, the test layers (from `docs/testing.md`), how work is proposed and reviewed, standards. | Docs |
| **WO7** | **Walk-through and records.** Per `docs/testing.md`: someone follows tutorial 1 and one other from an empty folder using only the docs, and the findings are fixed. CI wired for the reference and tutorial checks. | Verification |

Order: WO1 → WO2 → WO3 → WO4 → WO5 → WO6 → WO7, as you asked (reference, then
tutorials, then README). WO1 and WO3 are independent and could run side by side.

**Versions:** WO1's `--help` fix is a CLI patch bump; nothing else changes
product code. No runtime or schema change. A product gap a doc exposes goes to
you before it is fixed, as in S-1.

## Decisions for the owner

- **Q1, where:** `docs/` in the repository (recommended), or the GitHub wiki, or a
  docs site now.
- **Q2, the element reference:** generated from the manifests and schema with a CI
  staleness check (recommended), or written by hand.
- **Q3, screenshots:** captured by the scenario runs in a tutorial mode
  (recommended), or taken by hand.
- **Q4, the `--help` gap:** fix it in WO1, a CLI patch release (recommended), or
  document around it.

## Owner-only items noticed

- The repository's GitHub description reads "Layout Designer Designer and
  high-level XML Graphics Library for u8G2 screens" — a repeated word, and "u8G2"
  rather than "U8G2". Changing it is a repository setting; a suggested line will
  come with WO6.

## Addendum (2026-12-18): Arduino users

Owner: "can we make the tutorials work for arduino users too - since much of his
userbase seems to be arduino based?"

**Where Arduino stands today (checked in the source):**
- The designer and CLI are the same for everyone (Node, `npx u8g2gl`). The
  design half of every tutorial already works for an Arduino user.
- The firmware half does not. design_spec §16 and Q-18 deferred an Arduino IDE
  library "until the first Arduino IDE user": there is no `library.properties`,
  and Arduino's library format compiles only `src/` while the public headers are
  in `include/u8g2gl/`.
- A second, harder gap: the generated capacities (`u8g2gl_generated_config.h`)
  must reach the runtime library's own compilation. PlatformIO and CMake do that
  with a `-D` build flag; the Arduino IDE has no per-sketch build flags, and it
  compiles libraries without the sketch folder on the include path.
- Hardware: Arduino-core boards in D-1's range (ESP32 family, RP2040, STM32) are
  fine. Classic 8-bit AVR (Uno, Nano, Mega) is out of scope by design (2 KB RAM);
  the docs must say so up front.

**Proposal: a product project A-1 (Arduino IDE support), run before D-1's
tutorial work orders**, so the tutorials can be written for both from the start:

| WO | What |
|---|---|
| A1 | Settle how capacities reach the library without build flags (e.g. the generator writes storage the sketch owns, or a sketch-side config header the library finds by a documented rule). A design decision for the owner, with options, before code. |
| A2 | A flattened Arduino release artefact (`library.properties`, everything under `src/`), built by a script from the working layout (Q-18's recommendation), installable with Sketch > Include Library > Add .ZIP Library. Library Manager listing stays out of scope (03-versioning). |
| A3 | `u8g2gl init --arduino` / a target option that lays out `generated/` inside the sketch folder the way the IDE expects, plus a starter `.ino`. |
| A4 | CI: compile a scenario's generated project with `arduino-cli` for an ESP32 board, so the Arduino path is tested like everything else. (Needs your OK to download arduino-cli and the ESP32 core in CI.) |

**What changes in D-1:**
- Every tutorial's last section, "Run it on your board", has two tracks:
  Arduino IDE and PlatformIO. The designer steps are shared.
- The quickstart and README lead with whichever the owner prefers (Q5).
- The reference gets an "Using U8G2GL from the Arduino IDE" page.
- WO1–WO3 (reference, capture harness) don't depend on A-1 and can start now.
