# WORKORDER V-1 WO2d: the command line

Parent: V-1 (`PROJECT.md`: the breaking changes approved, "Approve as listed"). Findings 8 and 9 of `REVIEW-WO2.md`. Branch `u8g2gl-v1/wo2d-command-line`, on top of WO2c and WO2f. CLI **0.47.46** (0.47.45 is WO2g's, which merges first). No runtime or schema change.

## Goal
What a script or a coding agent reads from `u8g2gl` can grow through 1.x without breaking it, and the npm package promises the command and nothing else. No external users yet, so clean breaks: no old shapes kept.

## Build
1. **Finding 8.** The package publishes `bin` only: no `main`, `types` or `exports` of the CLI's internals. Prove it on a packed install: the command works, and `import 'u8g2gl'` fails plainly. Look at what is packed that only an importer would use (`.d.ts`, source maps) and leave it out if nothing needs it; report the size before and after.
2. **Finding 9, shapes.** Every `--json` output is one object: `find`, `fonts`, `catalogue` and any other that prints a bare array today. Problems are always `diagnostics`, in every command's failure too (`design` and `toolchain path` print `error` today). A field with nothing to say is left out, not empty: the two capacity rows WO2c left with `macro: ""` included. Either document `offendingText` or drop it.
3. **Finding 9, exits.** 0 done, 1 the project or the work failed, 2 the command was used wrongly: an unknown command, option or value, a missing argument. One usage code: `U8G2GL_USAGE`.
4. **One test over every command** that holds the rules: with `--json`, one object and nothing else on stdout, on success and on failure; `diagnostics` of one shape; exits as above. A command added later must be covered without anyone remembering.
5. **Documentation:** `docs/reference/cli.md` (each command's shape), messages, the agent guide, `docs/reference/compatibility.md` (what a script may rely on: fields and codes stay, new ones may appear), the spec, CI and scripts that read the output, ChangeLog.

## Boundary
`cli/`, the designer only where it reads these outputs, docs, tests, scripts. Not `src/`, the generator's output, the schema, `infra/`, or the hosting and release workflows: if one reads a shape you change, stop and report it. Don't push, tag or publish.

## Done
CLI suite and lint, designer typecheck and unit, `scripts/` tests, `scripts/check-package.mjs`, home paths. Report each command's shape before and after, everything in the repository that read the old ones, and what you could not test.
