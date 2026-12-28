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
