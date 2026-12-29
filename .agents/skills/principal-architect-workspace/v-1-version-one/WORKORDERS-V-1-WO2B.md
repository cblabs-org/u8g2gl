# WORKORDER V-1 WO2b: project files say nothing we do not understand

Parent: V-1 (`PROJECT.md`: decomposition approved, and the breaking changes "Approve as listed"). Findings, with file and line: `REVIEW-WO2.md`. Branch `u8g2gl-v1/wo2b-strict-files`.

## Goal
After 1.0, refusing something that used to pass breaks a project. So every file the CLI reads is checked now, and what it does not understand is an error naming the place and, where there is one, the likely word.

## Build
1. **Finding 1.** One shared known-attributes check for every tag of every file: globals, screens, views, focus rings, events, conditions, styles, samples where they apply, and widget manifests. Reuse the existing unknown-attribute problem and its suggestion. Unknown child elements too: today some are ignored under `<screen>` and `<widget>`. Add a test that walks the whole vocabulary, so a tag added later without the check fails it. Remove `animated`.
2. **Finding 3.** An image's box must match the image; bound width or height on an image is refused. The designer must still let an author place and swap an image without passing through a state it cannot explain.
3. **Finding 4.** `min`/`max` in the manifests for every number a setter cannot hold, a limit on `max_len`, no negative `padding`. The clock's written `time` reaches as far as a time subject does. Do not widen anything stored: RAM matters most here.
4. **Finding 5.** `bind_text_fmt` takes exactly one of `%d %i %u %x %X` with flags, width and precision, plus `%%`; and needs a `bind_text`. Check that string and time subjects, if they may have a format, are covered too.
5. **Finding 6.** One spelling each, as the reference documents it. Only the current schema is accepted; an older one gets a message listing what to change. Leave the schema number itself at 0.7: WO3 moves it.
6. **Finding 7.** Reserve the listed screen names, and close the `ui_handler_run_in_period` gap.
7. **Finding 12.** A warning for an attribute that has no effect on that element; `glyph` with `glyphs` is an error. No false warnings on the examples or tutorials.
8. **Finding 16.** Starting and sample text against the default length as well, in bytes.
9. **Finding 11, documentation only:** why box and triangle start filled and circle and ellipse do not.

The designer shares the parser and validator: its panels must never write what is now refused, and must show the new problems where they belong. Every new problem code needs its entry in the messages reference, which the website's help uses. Update the reference, spec, agent guide, examples, fixtures and tutorials that relied on anything now refused.

## Strict boundary
No change to the runtime's C++ (`src/**/*.h`, `*.cpp`; manifests are fine), the schema number, `--json` shapes, exit codes, `infra/`, hosting or release workflows, the terms. Generated output must not change except where an input had to; say which goldens moved and why. **Do not touch version files or the `ChangeLog`** (WO1 is taking 0.47.39): put the ChangeLog text in your report. Do not push.

If a finding turns out wrong, or a rule would refuse something reasonable, stop on that point and report it.

## Done
CLI suite and lint; designer typecheck, unit, static and served suites; the reference and tutorial checks in `scripts/`; the three examples and the agent guide's projects validate with no new warning; home paths clean. Never run the CLI suite beside the designer's unit suite. Commit one finding at a time. Report what each finding became, what you decided, and what you could not test.
