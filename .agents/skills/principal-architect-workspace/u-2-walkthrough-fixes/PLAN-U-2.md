# U-2: what the newcomer walk-through found in the product

**Status:** approved by the owner, both PRs, 2026-12-25 (see PROJECT.md). Source: D-1 WO7's
`WALKTHROUGH-WO7.md`, and GitHub issue #125.

## PR 1: the command line (WO1, CLI 0.47.13)

| # | Today | Change |
|---|---|---|
| 1 | `u8g2gl validate my-sketch` fails with "u8g2gl.xml not found" on an `init --arduino` or `--platformio` folder. With no path it looks in `src/u8g2gl/` | `findProject()` applies the same rule to a given folder: its own `u8g2gl.xml` first, then `src/u8g2gl/`, saying so in one line on stderr. A file path is untouched. If neither exists, the error names the path typed. Covers `validate`, `generate`, `design` |
| 2 | `generate`'s report cites `§13.5`, `[D-18]'s 2026-09-13 amendment`, `[D-14]` | Plain words, no section numbers or decision ids. The note on classed elements says what it means for the reader, or goes when it affects nothing in the project. Report only: comments in generated files stay, so no golden moves |

Tests: `findProject` for each layout and command; the report has no `§` or `[D-`.
Docs: `cli.md`; the "run them inside the folder" notes in the quickstart and
tutorials come out, since both forms then work.

## PR 2: the designer (WO2, CLI 0.47.14)

| # | Today | Change |
|---|---|---|
| 3 | A suggested name opens with the caret at its end, so typing appends | Name fields that open focused with a suggestion open with it selected: declare a subject, Rename. The table and form name fields select all when focused |
| 4 | Clicks on the dark area round the display do nothing (the gestures listen on the panel only) | A click there deselects and gives the canvas the keyboard, so Esc works. A drag there stays inert. Scrollbars, banners and the toolbar are not part of it |
| 5 | The event dropdown has no visible label | A visible label in the Input section; the accessible name matches it. The display search's hidden name is made to match its visible one too |
| 6 | **Use this display** sits below the fold and the form is wider than its pane at 1400x820 | The chosen display and its button stay in view while the results scroll, and the form fits its pane |
| 7 | Names show 3 to 5 characters in the Subjects table and the Explorer | The name column gets a usable minimum and the full name on hover; where the pane is too narrow, other columns give way first |
| 8 | Align shows `left` pressed when the style says `center` | With nothing written, the segmented control shows the style's value, dimmed as inherited. Same rule for toggles |
| 9 | #125: compile errors in Problems show absolute home-folder paths, a library error first | Paths relative to the project; errors in the author's files first |
| 10 | #125: the Properties panel ends up scrolled sideways after a column's align is set | The row fits; the panel never scrolls sideways |

Tests: a designer test per item, each seen to fail first; the four scenarios.
The tutorials' pictures that show these controls are retaken, and each changed
picture inspected. Tutorials' work-round text is removed where it no longer applies.

## Left alone

**A focused switch looks switched on.** Focus inverting every built-in is the
owner's decision (D-1 WO5c). The switch's handle is still on the correct side,
and a project can give it a `focus_style` with a border instead. Changing it
costs runtime code and RAM-free but visible behaviour. The tutorial explains it.

## Versions and risk

No runtime, schema or generated-code change. Two CLI patch versions. The larger
risk is item 4: the canvas's drag, marquee and drop tests must all still pass.
Item 7 may need a narrow-pane compromise; if so it comes back to the owner with a
picture.

## Order

WO1 and WO2 touch different code, so two workers run side by side, each in its
own worktree. PR 1 goes first; PR 2 takes main in before it opens. Both start from
main after #164.
