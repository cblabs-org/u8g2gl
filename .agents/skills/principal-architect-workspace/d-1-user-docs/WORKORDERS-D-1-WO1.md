---
name: d-1-wo1
description: Work Order 1 of D-1 — u8g2gl --help lists every command, and docs/reference/cli.md documents every command and option, kept in step by a test
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other work.

**Parent project:** `d-1-user-docs` ([PROJECT.md](PROJECT.md)). Read PROJECT.md first: the owner's
approval ("Approve all three") is the last row of its status log (rule 00). Then read
[PLAN-D-1.md](PLAN-D-1.md), especially "Principles" and WO1.

**Read first:** `cli/src/node/cli.ts` (the help text at ~line 160, `KNOWN_COMMANDS`, and every
`if (subcommand === ...)` dispatch from ~line 1170, with each command's own option parsing),
`cli/README.md`, design_spec §16–§18, and `docs/testing.md`.

# Where you work

- **Worktree:** `../U8G2GL-d1`, branch `u8g2gl-d1/wo1-cli-reference`, from main (`10d604bd`), no
  upstream. `extern/u8g2` is checked out. Its first commit is these PA records.
- **Boundary:** `cli/src/node/cli.ts` help text only (no behaviour change); a new test under
  `cli/test/`; the new `docs/reference/cli.md` (and `docs/reference/` itself); `cli/README.md`'s
  command list, pointing at the reference; `cli/package.json` and lockfile version; the ChangeLog.
  - **Not touched:** command behaviour, option parsing, the designer, runtime, schema, generator,
    validator. If documenting a command shows a behaviour bug, **stop and report** it; don't fix it.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- `npm ci` from the lockfile only, no other downloads. Scratch in your session scratchpad or
  `tmp/`. Load `u8g2gl-standards`. Run `node scripts/check-home-paths.mjs` before each commit.
  **Suites one at a time**, baseline first. Verify the branch with `git branch --show-current`
  before every commit. Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Another session works in `../U8G2GL-w1` and `../U8G2GL-w3`: never touch them.

# The change

1. **`u8g2gl --help`** lists all eight commands (`init`, `design`, `validate`, `generate`, `find`,
   `catalogue`, `display`, `toolchain`), each with its options, in the existing style. Today it
   lists four.
2. **`docs/reference/cli.md`**, written for authors, not builders: for every command, what it is
   for, its synopsis, every option with its default, exit codes, the `--json` output shape where it
   has one, and at least one real example whose output you have actually run and pasted (trim
   long output, never invent it). Include global options, environment variables the CLI reads, and
   how `design` and `toolchain` relate. Link design_spec sections for the "why"; don't copy them.
3. **A test** that keeps the three in step: every command in the dispatch appears in `--help` and
   as a heading in `docs/reference/cli.md`, and every option a command parses appears in both.
   Derive the lists from the code (export them if needed), not from a hand-kept copy. Show it
   failing before your help fix.
4. `cli/README.md`'s command section points at the reference instead of repeating it.

**Version:** the CLI's next unreleased PATCH (0.45.1; check `cli/package.json` on main has not
moved first), with a ChangeLog entry. Runtime and schema unchanged; no golden moves.

# Report

What changed, the test shown failing then passing, every suite's result, and any behaviour bugs
or undocumented options you found (reported, not fixed).
