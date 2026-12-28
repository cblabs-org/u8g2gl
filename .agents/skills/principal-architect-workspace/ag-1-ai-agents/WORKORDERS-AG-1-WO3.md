# AG-1 WO3: the proof

**Parent:** AG-1 (`PLAN-AG-1.md`, PR 3). **Approval:** `PROJECT.md`, 2026-12-28, "Approve, start now" (all three PRs).
**Run by the PA.** Branch `u8g2gl-ag1/wo3-proof`, stacked on WO2 (#230).

## Method
- The CLI is packed and installed outside the repository. Each agent starts with no context, in an empty folder, with
  the command and the description below, and is told not to read the repository, the web or another run.
- Three agents get the departures board, one the settings menu. No agent is told what others got wrong.
- The PA, not the agent, judges: `validate` and `generate` again, compile for an ESP32, look at every picture, and
  check the description point by point.

## Descriptions
**Departures.** A 256x64 SSD1322 (4-wire hardware SPI, NHD variant) on an ESP32, Arduino. Station name top left, time
top right, a rule under them; the next three trains, each with time, destination, platform and expected time or
status; a message along the bottom that scrolls when it is too long. Long destinations are shortened with dots. When
there are fewer than three trains the spare rows are blank.

**Settings.** A 128x64 SH1106 I2C on an ESP32, Arduino, three buttons (up, down, select). A main menu with Brightness,
Units and About; Brightness opens a screen with a bar and a percentage; Units switches between C and F on the menu
itself; About shows the name and version. Every second screen has a way back.

## Fixing
What trips agents up is fixed in the guide, `--help` or a message, in this PR, and the same run repeated with a new
agent. A fault in the CLI's behaviour is reported to the owner, and fixed here only if small. CLI 0.47.35 if shipped
files change.

## Round 1 (2026-12-28), judged by the PA
All four met their description. ESP32, `--warnings all`, flash / RAM in bytes:

| Run | Validate | Compiles | Flash / RAM | Time | Renders |
|---|---|---|---|---|---|
| Departures 1 | clean | yes | 349,544 / 28,204 | 2 min 25 s | 16 |
| Departures 2 | clean | yes | 336,868 / 28,204 | 2 min 41 s | 28 |
| Departures 3 | clean | yes | 335,376 / 28,244 | 2 min 18 s | 26 |
| Settings | clean | yes | 348,952 / 25,988 | 4 min 17 s | 9 |

No board. Every agent wrote its own row widget for the departures board unprompted.

## Fixes for the worker (CLI 0.47.35, one bump, on this branch)
Boundary: as WO2, plus `src/widgets/*/*.xml` help text only (no C++, no schema change) and the docs generated from it.
The guide stays under 2,500 words, and does not use the two test subjects as examples.
1. **`scroll` slides to the end and back; `scroll_circular` is the one-way ticker** (2 of 3 board agents chose wrongly).
   Say so in `long_mode`'s help, and recommend `scroll_circular` for a message line in the guide. Say too that
   text that fits is centred in a scrolling label, after checking that in the source.
2. **`max_len` is bytes** (`max_len + 1` are allocated), but the manual, `elements` and the sample check say characters.
   Settle it from the runtime, say bytes everywhere, and make the sample check count UTF-8 bytes.
3. **A sample value over `max_len` is ignored and the declared value drawn**, unsaid, so the picture looks like a passed
   test (3 of 3). The warning must say so. The guide's sentence on over-long text must cover both cases.
4. **`elements widgets` and `elements samples`** do not exist and every board agent looked. Add both, from the manual's
   own text: prop types, `<data>`, a layout widget example; the sample file's values, enum names and rows.
5. **The clock:** the guide needs the few lines of sketch that keep a time subject running, and what the wall clock is.
6. **Conditions on a widget used in a screen** work, and no example shows it. Show it.
7. **Highlighted buttons:** elements drawn over a focused button do not invert with it, and no picture shows it (the
   worst fault found). Give the fix (`font_mode="transparent" draw_color="xor"`, once checked) and how to look: set
   `invert="true"` on the button for one render.
8. **Text width:** a clipped `12B` read as `12E`. Say in the guide that a cut letter can look like another one.
9. **`invert`'s help** says "light on dark"; on these displays it is the reverse.
10. **Answer from the source, briefly:** whether `event_cb` runs before a screen event on the same button; whether focus
    returns to the same item after going back; how C++ asks which screen is active; buttons that change a value.
11. **SPI:** the guide should say that hardware SPI uses the board's own clock and data pins.

**Investigate and report; do not build:** `render --focus <name>`; a command giving a text's width in a font; one
listing a font's icons with their codes. For each: what exists already, roughly how big, any risk.

**Amendment (2026-12-28, by the PA, on the worker's question).** Also in the boundary: the `invert` help in
`src/core/u8g2gl_obj.xml` and its generated docs (fix 9); and in `designer/src`, only the `max_len` wording and counting
in the subject forms, the sample grid and pasting, with their tests, using one byte count from `cli/src/core` (fix 2).

## Round 2 (2026-12-28), new agents, the corrected guide (0.47.35)

| Run | Tool errors met | Validate | Compiles | Flash / RAM | Time | Renders |
|---|---|---|---|---|---|---|
| Departures | none (one shell slip) | clean | yes | 339,748 / 28,236 | 2 min 31 s | 18 |
| Settings | none | clean | yes | 344,040 / 25,876 | 2 min 2 s | 7 |

Neither repeated a round 1 fault. The settings agent used the guide's highlight and changing-a-value patterns as
written, in half the time of round 1's. New: the help named the wrong C++ variable (`ui_obj_`), and a clock is wider
than the same text in a label. Both fixed in the text. Still wanted by both: a drawn focus, a text's width in a font,
a chart of an icon font. The worker found all three possible without changing the runtime; they are for the owner.
