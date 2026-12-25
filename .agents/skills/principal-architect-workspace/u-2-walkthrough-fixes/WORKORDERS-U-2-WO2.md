# WORKORDER U-2 WO2: the designer

**Project:** U-2. **Approval:** PROJECT.md's status log. **Branch:**
`u8g2gl-u2/wo2-designer`. **Version:** CLI 0.47.14, set once (WO1 takes 0.47.13).
No runtime bump.

## Do

PLAN-U-2's items 3 to 10, by number. Notes:

- **3, suggested names:** select the text on open for every form that opens focused
  with a suggestion (declare a subject, Rename); for name fields showing a stored
  suggestion (styles, consts, enums, props, data, static children, callbacks),
  select all when focus arrives by click or Tab, without breaking a second click to
  place the caret. One shared helper, not a copy per field.
- **4, clicks round the display:** the dark area of `.canvas-stage` only. A plain
  press and release there clears the selection and focuses the canvas, so Esc and
  the arrow keys then work as after a click on the display. A drag starting there
  does nothing. Scrollbars, banners, the no-display and missing-view notes, the
  gallery and the input preview are unaffected.
- **5, labels:** a visible label on the event dropdown, and accessible names that
  contain the visible text, here and on the display search. Update the test helpers
  that use the old names.
- **6, choosing a display:** at 1400x820 with the default panes, the chosen display,
  its facts and **Use this display** are visible without scrolling, and nothing
  overflows sideways.
- **7, names:** at the same size, `button_1`, `button_2`, `button_3` and
  `auto_brightness` can be told apart in the Explorer and the Subjects and Sample
  data tables. If that needs a compromise worth the owner's view, stop on that item
  and report with a picture.
- **8, inherited values:** the segmented control and the toggle show the style's value
  when nothing is written, visibly dimmed, and a click still writes.
- **9, Problems paths (#125.1):** compile errors show project-relative paths; a path
  outside the project shows without the home folder. Errors in the author's files
  come first, otherwise compiler order. Clicking a row still opens the right place.
- **10, sideways scroll (#125.2):** reproduce first, then fix the row's width.

**Tests:** one per item, each seen to fail before its fix. No retries, no longer
blanket timeouts, waits as `docs/testing.md` says.

**Tutorials:** after the code is done, regenerate the shots, look at every image that
changed, and restore any that changed for no reason. Update the text only where it
names a control or describes a work-round this changes (deselecting, names that are
appended to, scrolling to the button). WO1 is editing the same files' `validate` and
`generate` passages: don't touch those. Anchors and steps keep their ids.

A `ChangeLog` line and a PROJECT.md row.

## Boundary

`designer/`, the code in `cli/src/node/design/` that shapes compile errors if item 9
needs it, the docs above and `docs/ui_spec.md` where it describes these, `ChangeLog`,
`cli/package.json`'s version and lock, this project's records. Not `src/`, `wasm/`,
the generator, `examples/` or any golden: if one moves, stop and report.

## Verify

Designer unit, e2e (three browsers), production e2e, scenarios, static build tests;
CLI suite and lint; tutorial anchors; home paths. Then drive each item in a real
browser once.
