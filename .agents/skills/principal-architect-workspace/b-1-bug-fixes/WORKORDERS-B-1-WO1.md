# B-1 WO1: command-line fixes

**Parent:** B-1, [PROJECT.md](PROJECT.md). **Branch:** `u8g2gl-b1/wo1-cli-fixes`. **Version:** CLI 0.47.19, once.

## Tasks

Write a failing test before each fix.

1. **Repeated sections.** A second `<consts>`, `<subjects>`, `<styles>`, `<fonts>` or `<images>` in `globals.xml` is an
   error at the second one, saying where the first is and to merge them. Use a new code, `U8G2GL_DUPLICATE_SECTION`, with
   its entry in `docs/reference/messages.md`. Look for the same silent replacement in the other parsers (`u8g2gl.xml`'s
   `<targets>` and `<display>`, widget manifests, screens) and give each one you can reproduce the same error. Do not
   cascade: items of both sections stay known, so the only error is the repeat. Check the designer shows it and no
   designer edit creates a second section.
2. **Out-of-date build (#183).** Run from a source checkout, the CLI refuses to work when `dist` was built from another
   CLI version or runtime stamp than the checkout's, and says to run `npm run build` in `cli`. The build records what
   it was built from. `--help` and `--version` still work; `--version` warns on stderr. An installed package has no
   `cli/src` and is never checked. The check must be cheap (no hashing of the source tree) and must not write files.
   Cover: matching, old runtime stamp, old CLI version, installed package, and a `dist` with no record (built before this).
3. **The marker for an unknown attribute** sits under its name, on elements as on project elements. Look at the other
   reports in the same validators: a report about an attribute's name marks the name, one about its value marks the value.
   An unknown font in a `<style>` marks the font, not the `<style>` tag.
4. **An empty `globals.xml`** is reported as an empty screen file is. A project with no `globals.xml` stays valid.
5. **`docs/reference/cli.md`'s `--version` output** cannot go stale again: check it in the test that already reads the
   page if there is one, or show a placeholder.

## Strict boundary

`cli/src/core/parser`, `cli/src/core/validator`, `cli/src/core/schema` (codes only), `cli/src/core/project-fs`,
`cli/src/node` except `design/`, `cli/scripts`, `cli/test`, `cli/package.json` and its lock (version and scripts only),
`designer/test` and `designer/e2e` for task 1's check, `docs/reference/messages.md`, `docs/reference/cli.md`,
design_spec's paragraphs on these rules, `ChangeLog`, this folder.
**Not** the generator, `src/`, dependencies or any golden: if a golden moves, stop and report.

## Done when

The full CLI suite, lint, the designer typecheck and unit suite, the script tests, and the reference, examples, anchors
and home-path checks pass. Tree clean, commits on the branch, nothing pushed. Add a PROJECT.md row for what was built.
Report anything found outside the boundary without fixing it.
