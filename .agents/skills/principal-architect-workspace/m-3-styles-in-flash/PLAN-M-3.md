# M-3: styles in flash, and a guide to customising with C++

Status: approved by the owner, 2026-12-25 (PROJECT.md). Closes #185. Two PRs, in order.

## Why

Every element keeps its own 20-byte copy of its style in RAM, though almost
none changes while the firmware runs. A prototype (outside the repository)
measured, against main at runtime 0.29.9:

| App | ESP32 RAM / flash | ESP32-C3 RAM / flash |
|---|---|---|
| Eight screens | -576 / -1,004 | -576 / -1,238 |
| Departures | -320 / -568 | not built |
| Settings | -280 / -372 | -272 / -258 |
| C++ list | -120 / +212 | not built |
| One label | -8 / +56 | -8 / +80 |

222 host frames were identical. There is also no page that says how firmware
changes a design from C++, what it cannot do, and what to do instead.

## PR 1: styles in flash (runtime 0.29.10, CLI 0.47.21)

**The model.** An element points to its **look**, a complete fixed style the
generator writes, and optionally to one **applied style** laid over it. The
focus style goes on top of both. A property the applied style leaves out comes
from the look, so an `alert` that only inverts keeps the font.

1. **Runtime.** `apply_style(style)` lays a style over the look; `clear_style()`
   removes it. One at a time: a second replaces the first. A label is 36 bytes,
   not 52; a scrolling label 52, not 68. The code that combines styles is linked
   only where a style is applied or a focus style is used.
2. **Fixed styles in C++.** `u8g2gl_style` can be built at compile time, in
   readable form (one named call per property), so a `const` style is in flash.
   A radius set this way must still link the rounded drawing, with a test.
3. **Variable styles.** A style that is not `const` works the same and costs 20
   bytes. After changing one, apply it again: that redraws and re-measures.
4. **Removed from elements:** `set_font`, `set_align`, `set_valign`,
   `set_draw_color`, `set_invert`, `set_padding`, `set_border`, `set_radius`,
   `set_font_mode`, `set_bitmap_mode`. Calling one is a compile error that says
   to apply a style. No shim (pre-1.0, no external users).
5. **Generator.** Resolves each element's named styles, own attributes and
   `style_*` overrides into one look, and shares equal ones. Named styles stay
   `ui_style_<name>`, now `const`. XML and schema: unchanged.
6. **Designer preview.** Its bridge sets style properties through the removed
   calls. It gives each object a variable style of its own instead. Not
   prototyped: the main technical risk. Done first.
7. **Existing bug, fixed here:** a label whose font changes after it is drawn
   keeps the old text measurement, so it is cut off or placed wrongly
   (reproduced on 0.29.9). A change of look, applied or focus style re-measures.
8. **#185's other half:** element constructors move out of the headers so their
   start values are not stored in flash as well. Kept only if it measures
   smaller on the eight-screen app.
9. The C++ list example, tutorial 4, design_spec, ChangeLog, generated pages.

**Accepted when:** all suites pass; every existing screen's pixels are
unchanged; preview parity tests pass; no footprint app uses more RAM on ESP32,
ESP32-C3 or RP2040, and the flash change is reported for each; an unused style
and its font are absent from the firmware, held by a test; the eight-screen UI
joins the footprint apps.

**If the preview cannot be done without per-element setters in firmware**, stop
and come back to the owner.

## PR 2: "Customise with C++" (docs; no version bump unless a fix is needed)

A new page, `docs/reference/customising-with-cpp.md`, linked from the docs
index, README, quickstart, tutorials 2 to 4, `attributes.md` and
`project-files.md`.

1. **Which way to use:** bind a value; call a named element; apply a style;
   handle an event; write a widget class. When each fits, and its RAM.
2. **Reaching an element:** the names in `ui.hpp`, which header to include, and
   why an unnamed element or a plain shape has none.
3. **Recipes, each complete:** change text safely; move and resize; hide and
   disable; switch to an alert style and back; a style worked out while running;
   change screen; draw something of your own in a widget; redraw during a long
   job.
4. **What you can't do, and what to do instead** (below).
5. **What each way costs** in RAM and flash.

| Limitation | Workaround |
|---|---|
| C++ cannot set one style property on an element | Apply a `const` style, or a variable one |
| Only one applied style at a time | Declare one style that holds both |
| The design cannot switch style by a value | Apply it from C++, or overlay two elements that hide in turn |
| A binding wins: `set_text()` on bound text does nothing, and a bound position returns when its value changes | Change the bound value, or don't bind it |
| `set_text()` keeps a pointer, not a copy | Keep the text alive, or bind it, which copies |
| Unnamed elements cannot be reached | Name them |
| Plain shapes have no object to call | Use a widget class that draws them |
| Elements cannot be added to a screen while running | Place them hidden, or write a widget class |
| A plain label cannot scroll | Set `scroll` in the design |
| The designer does not run your sketch's C++ | Use sample data, or put the code in a widget class, which it does run |
| Generated files are overwritten | Keep your code outside `generated/` |
| Not safe from another task or an interrupt | Set a flag, and act on it in `loop()` |

Each row is checked against the source, and each behaviour claim gets a test, so
the page cannot drift. A row found wrong is corrected, not shipped. Every code
sample on the page is compiled in CI against the real runtime.

**Accepted when:** samples compile; links and codes check; someone who has not
seen the work follows three recipes from the page alone.

## Not included

- Binding records in flash (up to about 800 bytes on eight screens): larger, and
  worth its own decision after this lands.
- Positions in flash, and any new "variable" setting in the XML.
- A style binding in the design (a schema addition, the owner's decision).

## Order and versions

PR 1, then PR 2, then the board run and the beta. The API break is taken as a
PATCH, as M-2's were; a MINOR is the owner's call.
