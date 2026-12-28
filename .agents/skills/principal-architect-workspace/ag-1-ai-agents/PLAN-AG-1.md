# AG-1: U8G2GL for AI agents

**Status:** APPROVED by the owner 2026-12-28 (PROJECT.md).

**Owner's request:** "how easy is it for an agent to build screens in lopaka ?", then "Yes, plan it" to
"Plan making U8G2GL easy for AI agents to use?".

## Goal
A coding agent, given a description of a screen, builds a working U8G2GL project and checks its own work,
with only the published CLI and its documentation.

## What exists (checked 2026-12-28)
- Projects are plain XML; `validate --json` gives file, line, column, code, message, suggestions and a help link.
- `find`, `catalogue`, `display` and `generate` take `--json` too.
- The npm package already ships the editor Wasm. A scratch script ran it in plain Node and drew
  examples/02_DeparturesBoard, with its fonts and sample set, to a PNG in about 0.12 s. No browser or toolchain.
- Missing: a command that draws a screen; a way to query elements and fonts; a guide for agents.
  The reference is about 39,000 words, too long to read for each task.
- The code that turns a sample set into values and rows lives in `designer/src/samples/`, not core.

## PR 1: `u8g2gl render` (CLI)
- `u8g2gl render [dir] [--screen <name>] [--samples <set>] [--at <ms>] [--scale <n>] [--out <file.png>] [--json]`.
  Default: every screen, the declared values, scale 4, into a folder outside the project's sources.
- `--at` advances the clock, so scrolling can be checked at a chosen moment.
- `--json` adds each named element's rectangle, whether it was drawn, and any placeholder.
- It refuses what `generate` refuses. It never writes over a file it did not make.
- Elements drawn by the author's own C++ are placeholders, and the output says so. Drawing them needs the
  Emscripten toolchain; a later step, not this project.
- Sample-set reading moves from `designer/` to core, so the canvas and `render` cannot disagree.
- Tests: `render`'s pixels equal the designer canvas's for every example and fixture.

## PR 2: the guide, and finding elements and fonts
- `u8g2gl elements [name] --json`: elements, attributes, types and defaults, from the manifests.
- `u8g2gl fonts --json [--height <px>]`: the built-in fonts by size and character set.
- `docs/agents.md`: the working loop (find a display, init, write XML, validate, render, look, generate),
  the rules agents get wrong, and two worked examples. Target under 2,500 words. Its commands and XML are
  run by a test.
- The same text as a skill file in the package, and an `llms.txt` on u8g2gl.com that points to it.

## PR 3: the proof
- A fresh agent gets a description of the departures board, the installed package and the guide; nothing else.
  Three runs, plus a settings menu.
- Recorded for each: did it validate, generate and compile; did it look right; how many tries; where it got stuck.
- What it stumbles on is fixed in the guide or the messages, and the runs repeated. The runs cost model
  usage, so they are done by hand, not in CI.

## Not in this project
An MCP server (the CLI already does the job for coding agents; revisit if the proof shows a need), agents
driving the hosted designer, drawing project C++ widgets, animation output, importing Lopaka designs.

## Order and versions
Before the U8g2 "Show and tell" post, so right after B4 and ahead of B5. The owner, 2026-12-28: "I think we shoul dhave
this when we post to the u8g2 forums.  We need a differentiator, first thing someone will say is Lopaka does that, why
do we need yours.  It's a good question". One CLI PATCH per PR; no schema or runtime change.

## For the post
- A clip of an agent building a board from a description, then the same board running on the owner's display.
- A tested one-line answer to "why not Lopaka?". The departures board is rebuilt in Lopaka first, and what still has to
  be written by hand is counted. No comparison is published on documentation alone.

## Risks
- `render` and the canvas drift apart: one shared path, and the pixel comparison above.
- The guide goes stale: its examples are tested, and element facts come from the manifests.
