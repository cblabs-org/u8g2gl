# WORKORDER V-1 WO2c: screen behaviour and the C++ names

Parent: V-1 (`PROJECT.md`: decomposition approved, and the breaking changes "Approve as listed"). Findings 2, 10, 13, 14 and 15 of `REVIEW-WO2.md`, with file and line. Branch `u8g2gl-v1/wo2c-behaviour-cpp`, on top of WO2b.

## Goal
What a screen shows, and what C++ authors call, is what we are willing to keep until 2.0. No external users yet, so clean breaks: no aliases, no deprecated names.

## Build
1. **Finding 2: several conditions on one flag.** The flag holds if **any** of them holds, the same for objects and drawn shapes. A literal `hidden="true"` or `disabled="true"` with conditions: decide with the same rule (it holds always, so a condition beside it does nothing: say so with WO2b's inert warning). Settle and document what a call to `set_hidden()` from C++ means on an object with conditions. No extra RAM per object or binding.
2. **Finding 10: one word for an outline.** `border`, a width in pixels, 0 for none, on every element, style and `style_border`. `border_width` on the button and `frame` on the progress bar go, and WO2b's table of retired words names the replacement; `border="true"` gets a message saying `border="1"`. The style's byte stays one byte. **How they combine:** the element's own attribute, then the named style, then the element's default (button 1, progress bar 1, others 0). A style is a whole look, so in C++ `set_style()` with border 0 means none. If the generator cannot express that without RAM, stop and report. The button should lose its own width field if the style can hold it. Say what a border wider than the box, or than half of it, draws; check rounded corners at widths above 1.
3. **Finding 13.** `set_width`, `get_width`, `set_height`, `get_height`. Progress `set_value(int32_t)` clamps before storing one byte. `ui_handler_run_in_period()` returns the time left when it skips. Remove `U8G2GL_MAX_STYLES`, `U8G2GL_MAX_OBJECTS_PER_SCREEN`, the two-argument `U8G2GL_REQUIRE_RUNTIME_VERSION` and the "Removed: one style property" stubs. Look once more for other public names that disagree with each other; report them, don't change them.
4. **Finding 14, documentation:** the header layout is fixed until 2.0, except `*_private.h` and `src/editor/`. List the protected fields a custom widget may use.
5. **Finding 15.** A reference page, `docs/reference/compatibility.md`, with the policy in the finding, in plain words and short, linked from the reference index and the C++ guide. Beside it a test: a frozen copy of generated code, compiled and linked against the current runtime in the native tests, with a script or one documented command that refreshes it. WO3 freezes 1.0.0's. Check that new virtual functions, and tables filled by position, are covered by the rule and by the test.

The designer follows: panel fields, canvas parity, editor registry and thunks. Update the manifests, reference (generated pages too), spec, guides, agent guide, tutorials, examples, fixtures and goldens. Pictures only where pixels or words change: list each, with why.

## Versions
Runtime 0.29.11 in its three files, CLI 0.47.43 with its lock and stamp (`03-versioning.md`). ChangeLog entries for both.

## Strict boundary
No schema number, no `--json` shapes or exit codes (WO2d), no `infra/`, hosting or release workflows, no `.agents/rules/` (say what `03-versioning.md` needs instead). If a new CI job is truly needed, add it to `ci-gate`'s needs, env and script. Don't push, tag, flash or download. **RAM must not rise** on any footprint scenario; report flash and RAM before and after. Never change anything in another checkout: for the owner's departures and foundation projects, read them and list the edits they will need.

If a rule here turns out wrong or costs RAM, stop on that point and report it.

## Done
Native tests, CLI suite and lint, designer typecheck and unit, the parity and Wasm tests if the toolchain is here, the examples compiled with the local `arduino-cli` for an ESP32, `scripts/` tests, home paths. Never run the CLI suite beside the designer's unit suite. Leave the whole served and static suites to the PA; run the specs you touch. One commit per finding. Report what each became, what you decided, and what you could not test.
