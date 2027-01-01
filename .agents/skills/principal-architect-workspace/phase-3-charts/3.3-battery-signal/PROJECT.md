# 3.3: battery and signal

**Status: drafted for the owner's review, 2027-01-01. Nothing is built.**
**Roadmap:** project 3.3 of [phase 3](../PLAN.md). Needs 2.5's range and 3.1's "no reading"
value, both in `phase-3`.
**Branch:** `project/3.3-battery-signal`, one pull request into `phase-3`, merge commit, after
pull requests 289 and 290, which it is built on.
**Ships:** in CLI and runtime 1.3.0, schema 1.2.

## What someone will be able to do

Place two icons, bind each to a number, and do no arithmetic in the sketch:

```xml
<u8g2gl_signal  x="94"  y="0" width="12" height="8" bind_value="wifi_strength"/>
<u8g2gl_battery x="111" y="0" width="16" height="9" bind_value="battery_percent"
                bind_charging="plugged_in"/>
```

```cpp
wifi_strength.set(WiFi.RSSI());
battery_percent.set(percent);     // -1 when it cannot be read
plugged_in.set(digitalRead(USB_PIN));
```

![Every look, drawn by the trial](looks.png)

Drawn with the real U8g2 by a throwaway program. At 24x14 the charging bolt looks more like
a plus sign: WO1 draws a better one for large sizes.

## Where we start from

- Nobody can draw these today without a bitmap for each level. The progress bar fills a box,
  but has no charging, low or unknown look.
- The range (`min_value`, `max_value`), the `orientation` choice, and on/off and number
  bindings all exist. No new kind of attribute or binding is needed.
- **`WiFi.RSSI()` gives 0 when Wi-Fi is not connected,** in both Arduino's and Espressif's
  ESP32 packages. On a scale of -90 to -50, 0 is the strongest signal there is. Without care,
  the icon would show four bars exactly when there is no connection: decision 13.

## Rulings

1. **The battery fills pixel by pixel** (decision 8). The levels that can be told apart are 8 at
   12 pixels wide, 12 at 16, 15 at 20 and 19 at 24. Any charge above 0 shows at least one
   column, and it looks full only at 100.
2. **Battery unknown** is any number below 0, so both -1 and the "no reading" value work. Above
   100 is full. A subject starts at 0 unless the design says otherwise, which shows an empty
   battery until the first reading: the page advises `-1` as the starting value.
3. **Low** is at or below `low_value`, 20 at first. 0 turns the mark off except when empty.
   Charging hides it.
4. **The signal has four bars.** Below `min_value` none are lit, at `min_value` one, at
   `max_value` four, in equal steps. With -90 to -50, two bars start at -76 and three at -63.
   A modem that reports 0 to 4 uses a range of 1 to 4.
5. **No bars and unknown look different:** a cross is added when the strength is not known.
6. **Each redraws only when its picture changes,** not at each reading. Neither blinks.
7. **Sizes:** best from 16x9 for the battery and 12x8 for the signal. At 12x7 the battery still
   works, but 10 and 20 look the same, as do 60 and 90 while charging.

## What it costs

Measured in compiled firmware on an ESP32, ESP32-C3 and RP2040, with the trial's code. The
final code will differ a little. Nothing for firmware that uses neither.

| | RAM | Flash | Phase plan's estimate |
|---|---:|---:|---|
| First battery | 48 to 56 | 1376 to 2324 | 32 to 36 RAM, 500 to 700 flash |
| `bind_charging` | 16 to 32 | 72 to 188 | none |
| Each further battery | 48 to 64 | 44 to 92 | none |
| First signal | 56 to 64 | 1004 to 1726 | 32 to 36 RAM, 500 to 700 flash |
| Each further signal | 48 to 56 | 44 to 100 | none |
| Both, with charging | 128 | 2284 to 3844 | none |

**The flash estimate was wrong by a factor of two to three.** It compared these with the
switch's own code and left out the parts an element brings with it. The RAM estimate was for
the element alone, which is right: 32 bytes for a battery and 36 for a signal. The rest is its
binding and its place on the screen.

Of the battery's flash, standing upright is 168 to 232. Of the signal's, the margin in
decision 14 is 80 to 96.

## Work orders

One worker at a time. Each ends with its own tests passing.

### WO1: both elements in the runtime

`src/widgets/battery/` and `src/widgets/signal/`, C++11, no heap. A better large bolt.

**Done when** tests cover each look at each size in `looks.png`, both orientations, the edges
(-1, 0, 1, low, 99, 100, 101; either side of each bar; "no reading"; the largest range), and that
a reading which does not change the picture causes no redraw.

### WO2: schema, generator, canvas and designer

The two manifests, goldens, palette entries under Indicators with their own icons (the progress
bar uses a battery icon today, so it gets another), and full property panels.

**Done when** everything can be set in the designer, the canvas matches the runtime pixel for
pixel, and a project that uses neither generates exactly what it did before, apart from
version numbers.

### WO3: documents, example, sizes and board test

Reference pages, including `WiFi.RSSI()` and how to get a percentage; a tested example; the
measured costs; a board test; then the full suites once and the pull request.

## Boundary

**In:** the above. **Out:** the percentage as text (bind a label to the same subject); turning a
voltage into a percentage; another number of bars; a fan-shaped Wi-Fi symbol; animation.

## Risks

- **Very small sizes are crowded.** Ruling 7 gives the sizes to recommend.
- **Conflicts with phase 2's remaining projects** in the generated files. They are regenerated,
  not merged by hand.
- **Attribute names are permanent** once released: decision 15.

## Decisions for the owner

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 8 | Steps that can be told apart | **The battery fills pixel by pixel; the signal has four bars** | Fixed steps for the battery, such as four blocks: easier to read when tiny, less exact |
| 12 | How a low battery looks | **A: an exclamation mark.** It cannot be mistaken for anything else | B: the icon turned over. Catches the eye more, but a low battery then looks nearly full. C: nothing but the short fill |
| 13 | What 0 means to the signal | **Unknown, when the whole range is below zero.** `WiFi.RSSI()` can then be bound as it is, and the icon is right before the first reading | 0 is a strong signal like any other, and the sketch must check the connection first. Simpler to explain, easy to get wrong |
| 14 | A strength that hovers between two bars | **Change only when it is a quarter of a step past the line,** 3 dB here. In a simulation with one reading a second and 2 dB of noise, changes fell from 536 an hour to 43. Costs 80 to 96 bytes of flash and no RAM | Follow each reading: simpler, but the icon flickers and each change sends the display |
| 15 | Names. **Permanent once released** | **`u8g2gl_battery`:** `value`, `bind_value`, `charging`, `bind_charging`, `low_value`, `orientation`. **`u8g2gl_signal`:** `value`, `bind_value`, `min_value` (-90), `max_value` (-50) | Other names. These match the slider, switch and chart |
| 16 | When to try it on the board | **With 3.4 and 3.5, in one sitting.** Nothing here depends on speed | On its own at the end of 3.3 |

## What was checked, and what was not

**Tried,** in throwaway programs outside the repository: every picture, the counts in ruling 1,
the bar edges in ruling 4, and the costs, linked into firmware for three boards. **Simulated:**
decision 14, with made-up noise, averaged over 60 strengths from -85 to -55. Real Wi-Fi may be
steadier or rougher. **Read in the source:** what `WiFi.RSSI()` gives when not connected.
**Not done:** nothing was run on a board.

## Status log

| Date | Event |
|---|---|
| 2027-01-01 | Drafted for the owner's review |
