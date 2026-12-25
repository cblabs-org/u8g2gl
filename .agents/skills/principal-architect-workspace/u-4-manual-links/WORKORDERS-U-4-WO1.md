# U-4 WO1: the "Messages explained" page and its links in the CLI

**Parent:** U-4, [PROJECT.md](PROJECT.md) (the owner's approval is in its status log). **Branch:** `u8g2gl-u4/wo1-manual-links`.
**Version:** CLI 0.47.17, once. Runtime and schema unchanged.

## Tasks

1. **One list of problem codes.** `DIAGNOSTIC_CODES` has 77; about 30 more are literals (`U8G2GL_PREVIEW_*`, `_SAMPLE_*`,
   `_TEST_RUN_*`, `_EDITOR_BUILD`, `_EDITOR_COMPILE`, `_TOOLCHAIN`, `_WIDGET_PLATFORM_HEADER`, `_PROJECT_EXISTS`,
   `_INVALID_SKETCH_NAME`, `_USAGE`, `_USAGE_ERROR`). Bring them into named constants that a test can enumerate. Rename
   no code and change no message. C++ macros and environment variables (`U8G2GL_EDITOR`, `U8G2GL_COLOR_0`…) are not codes.
2. **`docs/reference/messages.md`, "Messages explained":** hand-written, grouped by topic, one entry per code. Heading:
   the code without `U8G2GL_` (`### OFF_PANEL`), so GitHub's anchor is `#off_panel`. Then the full code, error or
   warning, what it means, a common cause, the fix (with a short XML example where it helps), and a link to the full
   page. Read the rule in source for every entry: a wrong fix is worse than none. Plain words, no internal references.
   Say at the top that codes are stable and entries are never removed. Link it from `docs/reference/README.md`,
   `docs/README.md` and `cli.md`.
3. **The address:** one function in `cli/src/core` from a code to `https://u8g2gl.com/help#off_panel`, the base in one
   constant, nothing for an unknown code. The `Diagnostic` type does not change.
4. **Terminal:** `= more: <address>` as the problem's last line, in the style of the suggestion line. Once per code per
   run; not when the problem carries a suggestion; not for usage errors. Decide what the first-seen rule means after
   sorting, and test it.
5. **`--json`:** a `help` field on every diagnostic with an entry, at every place that prints diagnostics.
6. **The redirect:** `/help` on the landing site to
   `https://github.com/cblabs-org/u8g2gl/blob/main/docs/reference/messages.md`, type 302, in
   `scripts/hosting/generate-firebase-json.mjs`, with its test. The `#…` part is carried by the browser.
7. **Guards:** every code has an entry; every entry has a code; every relative link and anchor on the page resolves;
   the redirect's target is this file. Prove each fails on a planted fault (in memory or in the scratchpad).
8. Update `docs/reference/cli.md` (the terminal line, the `help` field, quoted output re-run and copied), design_spec
   §15.1, tests that pin output, ChangeLog, and a PROJECT.md row.
9. Write `entries.md` in the scratchpad folder you are given: for each code, the source file and line of each rule you
   read. The PA checks entries against it.

## Strict boundary

`cli/src`, `cli/test`, `cli/package.json` and its lock, `docs/reference/`, `docs/README.md`, `docs/design_spec.md` §15.1 only,
quoted CLI output in `docs/` and `examples/README.md`, `scripts/hosting/generate-firebase-json*.mjs`, a script test if a
guard belongs there, `ChangeLog`, this project's folder. The designer only where a moved constant's import forces it.
**Not** `src/`, `include/`, goldens, fixtures, `infra/`, `landing/`, workflows.

## Done when

CLI suite and lint, designer unit and typecheck, script tests, reference, examples, tutorial-anchor, home-path and header
checks pass; no golden moved; tree clean, commits on the branch, nothing pushed.
