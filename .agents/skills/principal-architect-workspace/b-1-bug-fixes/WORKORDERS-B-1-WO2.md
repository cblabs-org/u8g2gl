# B-1 WO2: docs, the input setting and small fixes

**Parent:** B-1, [PROJECT.md](PROJECT.md). **Branch:** `u8g2gl-b1/wo2-small-fixes`. **Versions:** runtime 0.29.9 and
CLI 0.47.20, once each (0.47.19 is WO1's, built at the same time). No schema change.

## Tasks

1. **The clock has no time zone (#180).** Say in `u8g2gl_clock.h` (`set_time()`, `bind_time()`), `u8g2gl_wall_clock.h`,
   the clock's manifest text (the reference page is generated from it) and design_spec's clock section that it shows the
   seconds it is given, so firmware passes local time. Give a short `localtime_r()` example in the reference, with the
   unknown-time case. No conversion in the runtime.
2. **`U8G2GL_UI_HAS_INPUT` (#181).** `u8g2gl_generated_config.h` always defines it, 1 when `ui_dispatch()` is emitted and
   0 when not, from the same condition. Document it where `ui_dispatch()` is, with when shared firmware should use it
   and when to call `u8g2gl_dispatch()` directly. It must not pull the input code in: prove with the link tests.
3. **PlatformIO pins (#182).** Where the docs show the `lib_deps` line, say to pin a release tag, or a commit by its full
   40 characters because GitHub refuses a short one. Do not claim a tag exists yet.
4. **`U8G2GL_DEBUG`** prints a message for a full binding pool and for the per-object cap, naming the setting to raise.
   Behave after it as the full-observers message does. No code, flash or RAM without the flag.
5. **Kill-switch zips (#173).** Add a lifecycle rule to `infra/bootstrap/kill_switch.tf` that deletes archived versions 30
   days after they are replaced, never a live one, and correct the comment above. Do not run Terraform against anything.
6. **Tool updates.** Clear the `npm audit` notices that have a real fix: Vitest in `cli`, `services/events` and
   `services/kill-switch`, Vite in `designer`, the in-range transitive ones, and the designer's `dompurify` override.
   `npm` may fetch these from the registry; nothing else. Do **not** take a "fix" that is a downgrade (`firebase-tools`,
   `functions-framework`, `monaco-editor`). Install scripts stay as they are. If a major update needs more than small
   edits to tests or config, leave that package as it was and report why. List what remains and whether it ships.

## Strict boundary

`src/` for tasks 1 and 4, the version files, `cli/src/core/generator/emit`, `cli/src/data` stamps through their scripts,
goldens and examples through their scripts, `test/`, `cli/test/generator`, `docs/` except `messages.md` and `cli.md`,
`infra/bootstrap/kill_switch.tf`, the four `package.json` files with their locks and test config, `ChangeLog`, this folder.
**Not** `cli/src/core/parser`, `cli/src/core/validator` or `cli/src/node`: WO1 is changing them.

## Done when

ctest, the full CLI suite, lint, designer typecheck and unit suite, both services' suites, the script tests, and the
reference, examples, anchors and home-path checks pass. The only golden changes are the floor and the new setting: show
it with a comparison. No RAM or flash change without `U8G2GL_DEBUG`. Tree clean, commits on the branch, nothing pushed.
Add a PROJECT.md row for what was built. Report anything found outside the boundary without fixing it.
