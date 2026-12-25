# WORKORDER U-2 WO1: the command line

**Project:** U-2. **Approval:** PROJECT.md's status log. **Branch:**
`u8g2gl-u2/wo1-cli`. **Version:** CLI 0.47.13, set once. No runtime bump.

## Do

1. **A named sketch folder is found.** `findProject()` with a path given: if it is a
   directory with no `u8g2gl.xml` but with `src/u8g2gl/u8g2gl.xml`, use that and say
   so in one line on stderr, naming the folder typed. The folder's own `u8g2gl.xml`
   wins. A file path, and anything else, is passed through unchanged, so the
   existing "not found" messages still name what was typed. `validate`, `generate`
   and `design` alike. `--json` output on stdout stays one object. `init`'s
   "Next:" line may use the shorter form if it is now true for every layout.
2. **`generate`'s report in plain words.** No `§`, `[D-n]`, `[Q-n]` or dated amendments
   in anything the CLI prints for an author, `--json` report strings included. Keep
   every fact. The classed-element note says what it means for the reader, and is
   left out when it affects nothing in the project. Also sweep the messages of
   `validate`, `design` and the other commands and **list** what you find there;
   change those only where it is a mechanical rewording with no test pinning intent.
   Comments inside generated files don't change.
3. **Tests**, each seen to fail before the fix: `findProject` for a plain project, a
   sketch, both, neither, a file, a trailing slash, through each command; and one
   that fails if a report prints a section sign or decision id.
4. **Docs:** `docs/reference/cli.md`, `--help`, and `docs/design_spec.md` where it
   describes the lookup. Remove the "run them inside `X` instead" notes from the
   quickstart and tutorials 1 to 4 (added by #164), and correct "run them from
   inside, with no path" where each tutorial starts: both forms now work. Update
   any reference page that quotes the report.
5. A `ChangeLog` line and a PROJECT.md row.

## Boundary

`cli/`, the docs named above, `ChangeLog`, this project's records. Not `designer/`,
`src/`, `wasm/`, `examples/` or any golden under `cli/test/**/expected*`: if one
moves, stop and report.

## Verify

CLI suite and lint, `gen-reference --check` and its test, tutorial anchors,
`examples.mjs --check`, home paths, and by hand through the built CLI: each command
on a plain, an `--arduino` and a `--platformio` folder, from outside and inside.
