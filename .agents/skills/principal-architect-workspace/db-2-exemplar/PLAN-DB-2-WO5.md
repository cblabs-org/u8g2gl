# DB-2 WO5: the service list and the formation — interface review and plan

Owner rules applied: display-level interfaces (no data-source knowledge in a widget);
do as much as possible in U8G2GL, C++ only where the drawing really is code; built-ins win
over legacy pixel accidents.

## Interface review

| Widget | Props / data today | Verdict |
|---|---|---|
| `wd_service_list` | rows of string `cells` (ordinal, time, destination, platform, expected); per-instance `<column width align>`; `row_pitch`, dwell, duration | **Already display-level.** A row is a table row of formatted text; the widget does not know rail from bus. Keep. `INTERFACES.md` gains the cell contract per board (NR 5 cells, TfL/Bus 4). |
| `wd_train_formation` | coaches: `number`, `class_type` (standard/first), `wheelchair`, `bike`, `loading_pct` | **Already display-level.** Keep. Contract goes in `INTERFACES.md`. |

No interface change is proposed for either.

## The service list becomes layout + C++ (Q2a, as approved)

- **View:** a fixed pool of row slots, each a plain container holding one built-in label per
  column: 3 slots (two visible rows at the 13 px pitch, plus the one scrolling in) × 5 cells.
- **The class only:** fills the slots' labels from the rows, sets each cell label's x, width and
  `align` from the instance's `<column>`s (once, in `on_view_ready()`), and moves the slots'
  y to page and sweep back. No drawing code; `db_legacy_text` goes.
- **Clipping comes free:** the tree clips children to the list's box, so a scrolling row can no
  longer draw over the footer rule (quirk 4, fix).
- **Cost:** about 18 extra elements per list instance (6 instances on 5 screens). RAM only, a few
  KB on the ESP32. Repeaters (Q2b) stay a later project; this is what they would replace.

## The formation stays C++-only

The train (rounded body, the nose, coach dividers, loading gauges, icons) is drawn graphics
over a variable number of coaches: the "drawing really is code" rung until repeaters exist.
Clean-ups inside it:
- Quirk 11 (fix): the facility icons cycle every 1.5 s as intended.
- Quirk 12 (fix): one coach width for both the marquee decision and the drawing.
- Quirk 13 (keep): the nose's rise is the look.
- Gap 8: its marquee uses WO1's clip guard (`u8g2gl_clip_scope`) instead of setting and never
  restoring U8G2's clip window.

After WO5 nothing uses `db_legacy/` any more, so the folder (169 lines) is deleted.

## Quirk 43 (fix)

Gadec's list box (y 41–54) overlaps its clock box (y 53–63). Fixed by box sizes: the list at
13 px (y 41–53, one row at the 13 px pitch), the clock from y 54. No reproduction of the
blanking behaviour.

## U8G2GL addition (WO5a)

| | Addition | Kind |
|---|---|---|
| **A12** | Static children (`<element>`, e.g. `<column>`) on a layout + C++ widget: the validator accepts them as it now accepts `<data>` (A10); the generator emits the `add_column()` calls before `on_view_ready()`; the designer edits them as for a C++-only widget. A fixture and tests at every level. | Widens where an existing element is allowed, like A10. No schema bump. Runtime 0.25.0 (if the runtime is touched; else unchanged), CLI 0.39.0. |

## WO5b (departures-board)

- `wd_service_list` to layout + C++ as above; `wd_train_formation` cleaned up as above.
- Quirk 43 fixed by box sizes; quirks 4, 11, 12 fixed; quirk 13 kept.
- `db_legacy/` deleted.
- Parity by the owner's rule: intended differences recorded with probes where they are fixes
  (paging inside the box, icons cycling, the Gadec boxes), nothing unexplained.
- Measure: C++ lines before and after (list 325, formation 251, db_legacy 169: 745 today).
- Branch stacked on WO4b in `../departures-board-db2`.

## Decision for the owner

Approve WO5 with A12 as above (service list as layout + C++ with a fixed pool of row slots;
formation stays C++; no interface changes).
