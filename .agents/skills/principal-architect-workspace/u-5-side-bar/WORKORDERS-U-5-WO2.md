---
name: u-5-wo2
description: Work Order 2 of U-5 — Generate in the local designer, writing what `u8g2gl generate` writes
complexity: architect
---

**Parent project:** `u-5-side-bar`; approval in [PROJECT.md](PROJECT.md). Role, limits and reporting
as WO1. **Starts after WO1 merges**, on branch `u8g2gl-u5/wo2-local-generate`. CLI 0.47.28.

# The change
- A JSON route on the design server, behind its existing token and Host checks, that runs the CLI's own
  `generate` for the open target and writes through its own write plan. No second implementation.
- Like the folder's Generate, it refuses to replace a file with no GENERATED marker and names it.
- The Project menu's **Generate** in the local designer: saves first, stops on a conflict before any
  write, says what was created, updated, unchanged and deleted, and shows a refusal in Output.
- One at a time, and never while a test run is reading the same output.
- `ui_spec.md`, the CLI reference and the tutorials' generate step mention it; the command stays the
  documented way for CI.

# Tests
Byte for byte with `u8g2gl generate`; refused with a missing or wrong token; unmarked file kept;
conflict; an invalid project writes nothing; the watcher doesn't loop on generated files.

# Read first
`.agents/rules/`; [PLAN-U-5.md](PLAN-U-5.md); WO1's Completion Report;
`cli/src/core/generator/write-plan.ts`; `cli/src/node/write-generated.ts`; the `generate` command in
`cli/src/node/cli.ts`; `cli/src/node/design/{design-server,project-watcher,build-queue}.ts` and
`design/test-run/register-test-run.ts` (the pattern for a route); the folder's Generate in
`designer/src/static/folder-session.ts` and `designer/src/ui/{folder-bar,project-menu}`.
Load the `u8g2gl-standards` skill.

# Boundary
`cli/src/node/**`, `cli/src/core/generator/write-plan.ts` only if the refusal needs sharing,
`cli/test/**`, `designer/**`, `docs/ui_spec.md`, `docs/reference/cli.md`, `docs/tutorials/**`,
`docs/quickstart.md`, `cli/package.json` + lock, `ChangeLog` (**0.47.28**). Generated output and the
`generate` command's own behaviour do not change. Ports 5450-5459, never 5321.

# Points to settle in the code, not by guessing
- The design server is a local program that writes files on a web page's request. The route takes no
  path from the page: the project and output directory are the ones the server was started with.
- The page saves first through the existing write route, so its conflict checks apply; the server
  then generates from disk, exactly as the command does.
- The status and the watcher: generated files must not reload documents or start a build loop.
- Tests must not depend on font widths: CI runs on Linux, whose fonts are wider than a Mac's.

# Completion Report (2026-12-28)

Branch `u8g2gl-u5/wo2-local-generate`, not pushed. CLI 0.47.28. No new dependency, usage event or
sign-in code, and nothing outside the boundary changed.

**Built.** The design server has a `generate` job (`POST /api/build/generate`, polled at
`GET /api/build/<id>`). It runs the build the command runs, moved out of `cli.ts` into
`build-generated.ts` so both call it, and the command's own writer. The local Project menu has
**Generate**, or **Save and generate** with unsaved edits. The save, the counts and the Output lines
are the folder's, moved to `designer/src/project/generate.ts`, which both use.

**Safeguards.** Each was removed and a test seen to fail.

| Where | Removed in turn |
|---|---|
| Server (16) | token; Host check; body refused; unmarked file kept; errors refuse; widget rules counted; output located, real path followed, `.git`/`node_modules` refused as written, once resolved, in any case, at any depth; symlinked file; watcher ignores `generated/`; one at a time; unchanged not rewritten |
| Page (6) | conflict looked for; failed save stops it; stops before asking; one at a time; no body sent; the static host has none |

**By hand,** the built CLI and production designer on a scratch copy of example 2, port 5450: an edit
made in the page was saved, 8 files were created, and `diff -r` against `u8g2gl generate` on a copy
found no difference. A `ui.hpp` with no marker was kept and named.

**Checks.**

| Check | Result |
|---|---|
| Type-check; CLI lint | clean |
| CLI suite | 4,659 passed (30 new) |
| Designer unit suite | 602 passed (5 new) |
| Static suite | Chromium 147; Firefox 47 and WebKit 47 (their `@cross-browser` part) |
| Served suite, whole | Chromium 279, Firefox 8, WebKit 8; 6 of the 295 are new |
| Production build, editing test | 3 passed |
| Scenarios | 5 served, 3 online |
| `generate --check`, `--json`, `--target-kind editor`, `validate --json` on 20 projects, before and after the extraction | same but for the version number |
| Anchors, UI-only (and self-test), examples, reference, home paths, host seam, runtime headers, with-toolchain, test hooks and routes in the builds | clean |

**First visit** (Brotli): 1,233,686 B after WO1, 1,234,322 B now; limit 1,250,000.

**Changed expectations** in existing tests: the local menu is *Save all* and *Generate*
(`side-bar.spec`, `project-menu.test`), and the hosts' capability lists have `generate`
(`designer-host.test`).

**Decisions.**

- *A job on the build queue, not a route of its own.* The queue runs one job at a time, so Generate
  never runs beside another, an editor build or a test run. It is behind the same token and Host check.
- *The output directory is read from `u8g2gl.xml` on disk at each run*, as the command reads it. **This
  is not the letter of "the ones the server was started with":** the page can save `u8g2gl.xml`, so it
  can change the directory. So the server refuses one outside the project, symlinks followed, or in
  `.git` or `node_modules`. The command itself does not have these limits, or the unmarked-file refusal.
- *The request carries nothing;* any body is refused, not ignored.
- *The first target,* the command's default and the folder's, not the one the designer shows. The
  message names it.
- *Output comes to the front every time:* the local designer has no bar for the outcome.
- *If the server is lost midway,* the message says it stopped and does not claim nothing was written.
- *No tutorial picture was retaken:* none shows the local Menu open, or anything else that changed.

**For the owner or a later work order.**

- The refusal's rule and words are now in `write-plan.ts`, but the folder's copy in
  `cli/src/core/project-fs/directory-project-file-system.ts` is outside the boundary. A test holds the
  two messages equal; the folder should call the shared one.
- Files generated into a directory not called `generated/` raise watcher events once. They reload no
  document and start no build (tested).

**Not verified.** Windows and Linux; real Safari; a screen reader; the tutorial pictures were not
regenerated to prove them unchanged.
