# DB-2 WO6: containers that carry their contents, the label's measured width, and the exemplar write-up

## The owner's point

"Things in a container should be placed relative to the container."

**Today:** in the XML they already are. A child's `x`/`y` is written relative to its container,
and the generator resolves it to an absolute screen position at build time ([D-7]). At run time
every object stores only its absolute position, and `u8g2gl_obj.h` says the parent "affects
clipping and visibility only, never position". So when C++ moves a container, its contents stay
where they were: WO5b's service list moves each row slot *and* its 5 labels one by one, which is
most of why that class grew (276 → 331 lines).

## A13 (U8G2GL, WO6a): moving a container moves its contents

- Moving an object (`set_x`, `set_y`, `set_coords`) moves every descendant by the same amount, so
  children keep the place they were given relative to it. Resizing does not move children.
- Positions stay stored absolute, so drawing code (`get_x()`/`get_y()` in every built-in and
  widget) is unchanged, and no object grows.
- Descendants are found through the screen's tree (its `parents[]` table): the current tree
  scope where one is open (tick, render, input, events), otherwise the active screen. A move
  must carry its contents wherever it happens, including a bound container geometry
  (`bind_x`), the application calling a setter, and init; each is tested.
- design_spec §6.5 ("Run-time geometry"), §7 and `u8g2gl_obj.h`'s contract are rewritten: child
  positions are relative to their container in the XML and stay so when the container moves.
- A behaviour change: runtime 0.25.0, CLI 0.40.0 (the floor moves every golden). Schema unchanged.

**Considered and not recommended:** storing positions relative to the parent and computing
absolute positions when drawing. It matches the XML exactly, but it changes what `get_x()` means
for every drawing widget (a silent break in user code), or costs a parent pointer or a cached
absolute position in every object. A13 gives the same behaviour for authors at neither cost.

## A14 (U8G2GL, WO6a): the label measures text as it draws it

The label's `dots`, alignment and marquee measure with U8G2's `getUTF8Width()`, which counts a
glyph's left bearing at both ends. Text whose first glyph has a left bearing measures up to 2 px
wider than it draws, so a 16 px TfL column shows "..." where "1..." fits. Fix: measure by the
glyphs' advance widths, matching what is drawn; tests in real U8G2 pixels. Any golden or
expected entry this moves is listed.

## WO6b (departures-board)

1. **The service list on A13:** the class moves a slot only. Report the C++ lines saved.
2. **The board-code quirks in the samples** (the data layer's behaviour, written as sample sets
   and recorded in `INTERFACES.md`): 25 (SWR's no-data label alone), 27 (TfL/Bus credit line each
   cycle), 30 ("1 min"), 33 (the restart line on the panel), 36 (the build serial), 37 (the
   firmware update board's defined state), per REPLICATION.md's recommendations.
3. **REPLICATION.md rewritten as the exemplar:** the ladder (layout only → layout + C++ → C++
   only), each widget before and after, the U8G2GL features DB-2 added (A1–A14) and why, the C++
   line counts, the interface contracts, the parity table and the remaining expected entries by
   cause. The stale §3 text (db_legacy, `pool`) goes.
4. Parity by the owner's rule, nothing unexplained; `validate` with only the known warnings.

## Decision for the owner

Approve WO6 with A13 (a container's move carries its contents) and A14 (the label measures text
as drawn).
