# WORKORDER V-1 WO2a: a sample file must not change the selected screen (issue 214)

Parent: V-1 (`PROJECT.md`, whose status log records the owner's approval). Branch `u8g2gl-v1/wo2a-sample-click`.

The owner's report: clicking a sample file to edit it changes the selected screen. They expect the file to open in its own tab and the screen to stay as it was.

1. Reproduce it with a failing test first, on a project with several screens where the first is not selected. State the cause.
2. Fix the cause. Check the other files with no screen of their own (`globals.xml`, `u8g2gl.xml`, styles, C++ widget sources) and say which had the same fault; fix those that did. Opening a screen's or widget's own XML must go on selecting it. Canvas, tree, properties and sample-data choice must agree afterwards.
3. Do NOT change any version file or the `ChangeLog`: WO1 is taking CLI 0.47.39 in parallel, and the PA will set this one. Update `docs/ui_spec.md` if it says otherwise.

Boundary: `designer/` and `docs/ui_spec.md` only. No new dependencies. Do not push.

Done: designer typecheck, unit, static and served (`build:e2e`) suites pass for what you touched, and home paths are clean. Another worker runs suites on this machine, so use at most half the cores. Report the cause, the fix and any tutorial picture that would change.
