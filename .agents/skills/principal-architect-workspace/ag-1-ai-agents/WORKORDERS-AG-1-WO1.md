# AG-1 WO1: `u8g2gl render`

**Parent:** AG-1 (`PLAN-AG-1.md`, PR 1).
**Approval:** `PROJECT.md` status log, 2026-12-28, "Approve, start now". Verify it there.
**Branch:** `u8g2gl-ag1/wo1-render`, already checked out in this worktree, stacked on H-1 B4 (#228). Commit here. **Never push.**
**Version:** CLI 0.47.33, one bump, with its ChangeLog line. Runtime and schema unchanged.

## Why
A coding agent can write a project and validate it, but cannot see it. This command draws it, from the published
package alone: no browser, no Emscripten.

## 1. The command
`u8g2gl render [dir] [--screen <name>] [--samples <set>] [--at <ms>] [--scale <n>] [--out <path>] [--json]`
- Finds the project as `validate` and `generate` do, sketches included. `--target` if those commands have it.
- Default: every screen, the subjects' declared values and no rows, time 0, scale 4, one PNG per screen in
  `u8g2gl-render/` under the current directory. `--out` names a folder, or one `.png` when one screen is drawn.
- `--samples <set>` draws with `samples/<set>.json`: its values and its collection rows. An unknown set or screen is
  an error that lists the ones there are, with the nearest suggested, as other refusals do.
- `--at <ms>` steps the runtime's clock from 0 in fixed steps, never the wall clock, so output is deterministic.
  Choose the step so that scrolling, blinking and clocks are where a device would have them; say how in the docs.
- `--scale` is a whole number with a sensible maximum. Nearest neighbour. Use the designer's lit and unlit colours.
- It refuses what `generate` refuses, with the same diagnostics. A target with no display says how to choose one.
- It overwrites only PNGs it made (mark them, for example with a `tEXt` chunk), and refuses any other file. Same
  symlink care as the generated-output writer: never write outside the chosen folder through a link.
- Exit codes as the other commands'.

## 2. What it reports
- Text: each file written, its screen and size, then warnings.
- `--json` ([D-16], design_spec §15.3): per screen, the file, display size, the time drawn, and every element with its
  name, tag, rectangle in display pixels, and whether it was drawn (hidden, or drawn as a placeholder). Rectangles come
  from the same placement the designer's canvas uses, never a second calculation.
- Elements whose drawing is the project's own C++ are placeholders. Say so plainly, naming them, and that the
  designer with its toolchain draws them. Do not build with Emscripten here.
- A label whose text is cut short is worth knowing to an agent. If the placement or renderer already gives it
  cheaply, report it; otherwise leave it out and say so in the report.

## 3. One path with the designer
- The scene comes from core's `describeScenes`, as in `designer/src/pipeline/live-pipeline.ts`. Where the designer
  holds pure logic `render` needs (reading a sample set into values and rows, the module wrapper, font and image
  injection, the frame's pixels), move it to `cli/src/core/` or `cli/src/node/` and have the designer import it. Do
  not copy it. The designer's behaviour does not change.
- Fonts: the packaged U8G2 source is already decoded by `cli/src/node/design/builtin-fonts.ts`. A project's `<bdf>`
  fonts and images are injected too.
- Load the Wasm from the packaged designer (`designer/framework-wasm/`), or the build tree in a checkout. If it is
  missing, say what to do.
- PNG writing: `node:zlib`, no new dependency.

## 4. Tests
- **Pixels equal the designer's canvas** for every shipped example and fixture project, every screen, with and without
  each sample set, at time 0, and at one later time with scrolling. Compare with the canvas's own frame, not with a
  stored picture of `render`'s output.
- Each refusal; determinism (two runs, same bytes); a sketch project; a BDF font and an image; overwriting its own
  file and refusing another's; symlinks; `--json` against its documented shape.
- The packed CLI renders in an empty folder with no network: extend `scripts/check-package.mjs`.
- Prove at least one comparison fails when the renderer is given the wrong data.

## 5. Docs
`docs/reference/cli.md` (command, JSON shape, `--at`), design_spec §15.3's table, `--help`, `cli/README.md`'s list.
Plain words, no internal references in anything a user reads. The agent guide is WO2: do not start it.

## Strict Boundary Box
May change: `cli/`, `designer/src/` and its tests (moves for §3 only), `scripts/check-package.mjs`, `docs/reference/`,
`docs/design_spec.md` (§15 only), `ChangeLog`.
May not: `src/`, `wasm/`, `examples/`, tutorials, `landing/`, `infra/`, `services/`, `docs/hosting/`, `.github/`, the
project records. If something needs a file outside this box, stop and report it.

## Rules
- House style: the `u8g2gl-standards` skill. No home-folder path or email address in any file. The repository is public.
- The hosted designer's first visit stays within 1,250,000 B of brotli (now 1,239,266). Report the figure.
- No downloads. Ports: never 5321. No `pio` in a shell. Stop only programs you started.
- Do not run the designer's unit suite and a Playwright suite at once, nor rebuild `cli` while the scripts' tests run.
  Otherwise run independent checks together, at most about four heavy jobs.

## Suites
CLI; designer unit, typecheck; static in three engines; accounts emulator; online scenarios; the scripts' tests;
`check-package`; `check-home-paths`; the local designer's Chromium suites that touch samples and the canvas.

## Report
What changed and why; every suite's result as printed; how long a render takes; pictures of two examples in the
scratchpad; the first-visit size; what moved out of the designer; anything not tested; any choice the owner should see.
