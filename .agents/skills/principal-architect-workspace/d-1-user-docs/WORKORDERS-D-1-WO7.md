# WORKORDER D-1 WO7: walk two tutorials as a newcomer

**Project:** D-1 user documentation. **Approval:** the owner approved D-1's
decomposition, WO7 included; see `PROJECT.md`'s status log.

**Goal:** find what stops, slows or misleads a reader who has only the docs. The
walker reports. The PA fixes the docs afterwards; product gaps go to the owner.

## Rules for the walker

1. **Only the published pages.** Start at the repository's `README.md` and follow
   its links: `docs/quickstart.md`, `docs/tutorials/01-first-screen.md`,
   `docs/tutorials/03-settings-menu.md`, and the `docs/reference/` pages those link
   to. Don't read source code, tests, scenarios, `examples/`, `.agents/` or
   `docs/tutorials/README.md`, except `examples/` where a page tells the reader to.
2. **Do what the text says, literally,** in the order it says it, in the designer in
   a browser. If the text is unclear, note it before working out what was meant.
3. **No hand edits to project files** unless the tutorial asks for one.
4. **Compare what you see** with the text, the printed output and the pictures.
5. When stuck for more than a few tries, record it as a blocker, take the
   smallest way round and carry on.

## The walk

- Install as the quickstart says, in a new clone inside the walk folder.
- Tutorial 1 from plain `u8g2gl init`, then *Run it on your board* for the Arduino
  IDE, up to a successful compile.
- Tutorial 3 from `u8g2gl init settings --platformio`, then *Run it on your board*
  for PlatformIO, up to a successful build.
- No board is connected and nothing is flashed.

## Report

A Markdown file: per finding, the page and heading, what the text says, what
happened, what was expected, and a severity: **blocker** (couldn't go on),
**misleading** (wrong, or sent the walker the wrong way), **unclear** (worked it
out), **nit**. Say whether it is the docs or the product. Then what worked well,
the time each part took, and anything not walked.

## Boundary

The walker writes only in its walk folder and changes no repository file.
