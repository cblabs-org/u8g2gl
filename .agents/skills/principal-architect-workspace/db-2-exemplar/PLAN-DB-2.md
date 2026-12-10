# DB-2: the departures board as U8G2GL's exemplar

**Status:** APPROVED by the owner 2026-12-10 ("Approve as recommended"): Q1a, Q2a and Q3a. See [PROJECT.md](PROJECT.md).

**Base:**
- U8G2GL `main` once E-8 (#76) has merged: runtime 0.19.x, CLI 0.33.x, schema 0.7 (unreleased).
- The replica: departures-board `u8g2gl-db1/wo7-gaps-cleanup` @ `564c8e0`.

## Why

The owner, 2026-12-10, on the 43 legacy quirks: "in general we should try and do most of it in
u8g2gl, and then it's ok to move into custom code in the widgets - ultimately I think this is a
good test and exemplar of the power of the library". They asked whether it should be part of the
next phase. This plan makes it the next phase. It is also E-8's deferred Q4a, the port of the
replica's widgets to layout + C++.

## Where things stand

DB-1 replicated the departures board, matching it pixel for pixel. Its target was "match the
firmware, quirks included", so:
- **Every widget is C++.** There are nine widgets with about 2,000 lines of C++. All of them were
  ported line for line from the legacy widgets, through a shared port of the legacy `drawText()`.
- **No widget has a `<view>`,** because layout + C++ widgets did not exist until E-8.
- **The 43 quirks are matched on purpose,** and each one is listed with a recommendation
  (REPLICATION.md §4).

## What DB-2 changes

**The target moves from "match the legacy firmware" to "the board as intended, built the U8G2GL
way".** Each widget then moves down this ladder as far as it can:
1. **Layout only:** built-ins and XML (label, box, line, xbm, glyph, progress bar, clock).
2. **Layout + C++:** a `<view>` holds the elements, and a small class moves, hides and feeds them.
3. **C++ only:** only where the drawing really is code.

When a widget needs C++ only because a built-in lacks a feature, **the feature goes into U8G2GL**
(owner's principle). The widget then uses it. The parity harness stays as the instrument. A fixed
quirk becomes a named, intended difference, backed by a probe, as DB-1 did for the reference's own
differences.

**Licence:** departures-board content (CC BY-NC-SA) never goes into U8G2GL (MIT). Library features
are built and tested in U8G2GL with U8G2GL's own fixtures. The replica only consumes them.

## The widgets, first assessment

| Widget | Today, and why it was C++ | DB-2 target |
|---|---|---|
| `wd_text` | Top-aligned text and the board's clipping | **Layout:** `u8g2gl_label`, with top alignment if it lacks it (library) |
| `wd_progress_bar` | `u8g2gl_progress_bar` always frames its box (gap 15) | **Layout:** an unframed option on the built-in (library) |
| `wd_clock` | Digit columns, two fonts, four placement differences | **Layout + C++**, or layout if `u8g2gl_clock` gains what is generic (decided per difference, as quirks 16–22 settle) |
| `wd_weather` | A condition-to-icon table | **Layout + C++:** a glyph in the view, the table in the class |
| `wd_wifi_status` | A timed state machine | **Layout + C++:** glyphs in the view, the state machine in the class |
| `wd_location_filters` | The name/filters split depends on the name's measured width | **Layout + C++:** two labels, the second scrolling with the built-in label's time-based marquee (fixes quirk 7); the class places them |
| `wd_message_pool` | A carousel over pools; a marquee measured at run time | **Layout + C++:** a scrolling label in the view (fixes quirks 7 and 9); the carousel in the class |
| `wd_train_formation` | Variable coach count, a mode machine, pixel arithmetic | **Layout + C++** where the frame and labels can be a view; the coaches stay code |
| `wd_service_list` | A variable row count, paging, row scroll, reset sweep | **Layout + C++** now (Q2) |

The measure of success is reported at the end: C++ lines before and after, widget by widget, at
parity except for the quirks the owner chose to fix.

## The quirks

REPLICATION.md §4 gives each quirk a recommendation. Q1 is whether to adopt that column.
- **"fix":** 4, 7, 9, 11, 12, 21, 22, 23, 25, 27, 28, 30, 32, 33, 36, 37, 43.
- **"keep":** 2, 6, 13, 17, 20, 26, 31, 35, 39, 42. These are the board's look.
- **"doesn't matter":** whatever the simplest U8G2GL build gives.

Some quirks are in the legacy **board** code, not the widgets: 27, 30, 32, 33, 36 and 37. The
replica has no board code; its sample sets play the application's part. So those are fixed in the
samples, which compose what a corrected application would show. In a real migration they become
application code (REPLICATION.md §7).

## The decisions

**Q1. The quirks.**
- **Q1a (recommended): adopt REPLICATION.md §4's recommendations,** as listed above.
- **Q1b: the owner picks quirk by quirk.**

**Q2. The service list, and repeaters (design_spec Q-8).** A `<view>` is static, so it can't say
"N rows". Repeaters would let the list's rows be designed, but they add schema surface.
- **Q2a (recommended): the service list becomes layout + C++ now,** with its row as a view the
  class repeats. Repeaters stay a separate, later project. DB-2 then gives repeaters a real case
  to design against, which §1.5 asks for.
- **Q2b: design repeaters inside DB-2.** This is larger, and it adds schema in this phase.

**Q3. Library additions are additive schema within 0.7, which is unreleased.** Expected so far:
an unframed progress bar (gap 15), label top alignment (if it is missing), and a clip read/restore
API (gap 8, runtime only). Whatever else the ports turn up is listed before it is built.
- **Q3a (recommended): the PA lists each addition in the work order it belongs to,** and the owner
  approves the list before that work order starts.
- **Q3b: the owner approves each attribute as it comes up.**

## Work orders (one branch each, stacked)

| WO | Repo | What |
|---|---|---|
| **WO1: the library additions** | U8G2GL | The approved additions, with U8G2GL's own fixtures, designer coverage (owner principle: every schema capability in the UI), docs and versions. Its own PR. |
| **WO2: the simple widgets** | departures-board | `wd_text`, `wd_progress_bar` and `wd_clock` to layouts or built-ins; their quirks per Q1; the parity entries for fixed quirks, with probes. |
| **WO3: the status widgets** | departures-board | `wd_weather` and `wd_wifi_status` to layout + C++. |
| **WO4: the scrolling widgets** | departures-board | `wd_location_filters` and `wd_message_pool` onto the built-in marquee. |
| **WO5: the list and the formation** | departures-board | `wd_service_list` (Q2) and `wd_train_formation` to layout + C++; quirk 43. |
| **WO6: the samples and the report** | departures-board | The board-code quirks in the samples; REPLICATION.md rewritten as the exemplar: the ladder, each widget's before and after, the C++ line counts, and the parity table. |

WO2–WO6 depend on WO1 merging. Any gap found on the way is reported, not worked around.

## Not in DB-2

- Repeaters (Q2b).
- The real application code.
- Foundation (R10).
- Hardware.
- The owner-class gaps 5, 7, 14 and 16 (assets outside the project, a sample set filling more
  than one `<data>`, bound geometry offsets): these stay listed.

