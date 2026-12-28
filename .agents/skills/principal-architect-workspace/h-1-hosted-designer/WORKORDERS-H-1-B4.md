# H-1 B4: Arduino, end to end

**Parent:** H-1 hosted designer, beta phase 1 (`PLAN-H-1-BETA-PHASE-1.md`, B4; H10 in `docs/hosting_design.md`).
**Approval:** `PROJECT.md` status log: phase 1's approval and the 2026-12-28 B4 entry. Verify it there.
**Branch:** `u8g2gl-h1/b4-arduino`, already checked out in this worktree. Commit here. **Never push.**
**Version:** CLI 0.47.32, one bump, with its ChangeLog line. Runtime unchanged.

## 1. One source for the starter files
`initFiles`, `isSketchName`, `layoutFiles`, `platformioIni` and their constants are pure but live in
`cli/src/node/init-command.ts`, which a browser cannot import. Move them to `cli/src/core/`. The CLI and the
designer then write the same bytes. `u8g2gl init`'s output does not change by one byte: prove it.

## 2. "New project in a folder…"
- In the Project menu, wherever "Open a folder…" is offered, behind the same account gate (`forFolder`), and on
  the open-folder page.
- A page asks **Arduino sketch** (first, chosen) or **PlatformIO**, then for the folder, with one line saying
  the browser's picker can make a new one. The folder is the sketch: `<folder>/<folder>.ino`.
- It writes exactly what `init --arduino` or `--platformio` writes, then opens the project as "Open a folder"
  does, and remembers the folder.
- **It never overwrites.** Everything is checked before anything is written, by `init`'s rules: a name the IDE
  refuses, a project already there (offer to open it instead), any file already there (name them). Create-only
  writes, so a file that appears meanwhile is safe. A failure part-way takes back only what this attempt made.
- A new project has no display, so its `.ino` holds a placeholder until the author fills it in. Find how the
  tutorials and the local designer take the author from choosing a display to a working `.ino`, and make sure
  the same help is reachable here. Do not rewrite the author's `.ino`. If there is no such help, report it.
- `platformio.ini` pins the runtime's release as a packed CLI does. Reuse the packing script's way of finding
  the tag; with none, it is unpinned, as from a checkout. Report what the hosted release build must supply.

## 3. The demo's Arduino sketch
- The **Generate** box offers two downloads: **Download Arduino sketch** (first, primary) and today's zip. The
  Project menu has both. The **Save** and **Keep** boxes and the blue button do not change: a sketch zip opened
  again leaves the author's own `.ino` out, so it is not the way to keep work.
- The zip holds one folder, named by the IDE's rule from the project's name: `<name>.ino` (the starter, with the
  chosen display's constructor and the first screen), `src/u8g2gl/` with the project and its generated code, and
  `README.md`.
- The README is short: install **U8g2** from the Library Manager; install the **U8G2GL** library ZIP, with the
  version this code needs and where to get it; set the pins (and that the IDE and PlatformIO read plain pin
  numbers differently on a Nano ESP32, only if that applies); open the `.ino`. No personal data.
- Errors in the project: as today's zip does. More than one target, or a start screen that is not `main`: the
  `.ino` must still be right.

## 4. CI compiles it (the owner's Q14 condition)
- A browser test in the static suite downloads the sketch from the built hosted designer and keeps the zip.
- A job in `.github/workflows/ci.yml` compiles **that** zip for the ESP32 with `arduino-cli`, against the library
  ZIP built from the same commit, reusing `scripts/compile-examples.mjs`, its pins, its warnings rule and the
  existing cache. Use at least two projects: one simple, one with a C++ widget. The widget one must compile too.
- Fill in the pins as a person would, by replacing the placeholder, and nothing else.
- Add the job to `ci-gate`'s `needs`, `env` and script in the same change. Every action stays pinned by SHA.
- Compile it here too: source `tmp/arduino-cli/env.sh` in the main checkout
  (`/Users/mcneillm/Documents/Projects/U8G2GL`), which has the core and U8g2. Download nothing.

## Strict Boundary Box
May change: `cli/`, `designer/`, `scripts/` (not `scripts/hosting/`), `.github/workflows/ci.yml` (item 4 only),
`ChangeLog`, `docs/ui_spec.md`, `docs/reference/`, `docs/hosting_design.md` (§4 and §20's H10 row), tests.
May not: `infra/`, `services/`, `landing/`, `docs/hosting/`, `src/`, `examples/`, tutorials, other workflows, the
project records. If something needs a file outside this box, stop and report it.

## Rules
- The first-visit limit (1,250,000 B brotli) is not raised; B3 left about 11 KB. The new page and the sketch
  code load on demand. Report the figure.
- The production host still shows no folders and no accounts. The demo's sketch download works there.
- Nothing new is sent anywhere, and usage events gain no field. House style: the `u8g2gl-standards` skill.
- No home-folder path or email address in any file. The repository is public.
- Never sign in to the real service. No `pio` in a shell. Ports: never 5321.
- Do not run the designer's unit suite and a Playwright suite at once: they share `test-results/`. Otherwise run
  independent checks together, at most about four heavy jobs.

## Tests
- Unit: CLI and designer write the same bytes for every layout; name rules; refusals; take-back after a failure.
- Browser: both layouts created and opened; each refusal; the account gate; the sketch zip's contents; the
  keyboard; 1024 px.
- Suites: CLI, designer unit, static in three engines, accounts emulator, online scenarios, the scripts' tests,
  `check-package`, `check-home-paths`.

## Report
What changed and why; every suite's result as printed; the first-visit size; pictures of the new page and the
Generate box in the scratchpad; the compile result with flash and RAM; anything not tested; any design choice
the owner should see.
