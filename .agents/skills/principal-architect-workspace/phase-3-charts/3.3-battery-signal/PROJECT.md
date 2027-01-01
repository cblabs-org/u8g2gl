# 3.3: battery and signal

**Status: built, 2027-01-01. The board test is not yet run.**
**Roadmap:** project 3.3 of [phase 3](../PLAN.md). Needs 2.5's range and 3.1's "no reading"
value, both in `phase-3`.
**Branch:** `project/3.3-battery-signal`, one pull request into `phase-3`, merge commit, after
pull requests 289 and 290, which it is built on.
**Ships:** in CLI and runtime 1.3.0, schema 1.2.

## What someone will be able to do

Place the icons, bind each to a number, and do no arithmetic in the sketch. The signal is a
fan for Wi-Fi or four bars for a mobile network:

```xml
<u8g2gl_signal  x="94"  y="0" width="12" height="9" type="wifi" bind_value="wifi_strength"/>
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

- **U8g2's fonts do have such symbols, and the trial does not use them.** They can be placed
  today with a glyph element, which can also choose one from a table by a number.

| Font | What it has | Flash |
|---|---|---:|
| Siji | Wi-Fi at three strengths and with a cross; bars; batteries at many levels. One size, about 12 pixels | 10529 |
| Open Iconic "embedded" | One Wi-Fi symbol with no strengths, and an empty and a full battery. Sizes 8, 16, 32, 48, 64 | 244 at 8 pixels, 442 at 16 |
| battery19, battery24 | Standing batteries in steps, one size each | 185, 1143 |

  A font is linked whole, so Siji costs several times the code that draws these, and U8g2's source
  gives its copyright as GPLv2. Drawing them also allows any size, and a battery that fills evenly.
  The fan drawn here looks nearly the same as Siji's.

## Rulings

1. **The battery fills pixel by pixel** (decision 8). The levels that can be told apart are 8 at
   12 pixels wide, 12 at 16, 15 at 20 and 19 at 24. Any charge above 0 shows at least one
   column, and it looks full only at 100.
2. **Battery unknown** is any number below 0, so both -1 and the "no reading" value work. Above
   100 is full. A subject starts at 0 unless the design says otherwise, which shows an empty
   battery until the first reading: the page advises `-1` as the starting value.
3. **Low** is at or below `low_value`, 20 at first. 0 turns the mark off except when empty.
   Charging hides it.
4. **The signal has four steps,** as four bars or as a dot and three arcs. For bars: below `min_value` none are lit, at `min_value` one, at
   `max_value` four, in equal steps. With -90 to -50, two bars start at -76 and three at -63.
   A modem that reports 0 to 4 uses a range of 1 to 4. The fan's dot is always drawn, so its
   weakest step and anything below the range look the same. Unlit arcs are left out: drawn
   dotted, they were a smudge at 12 pixels.
5. **Unknown is a look of its own:** a cross, beside the fan's dot or above the bars.
6. **Each redraws only when its picture changes,** not at each reading. Neither blinks.
7. **Sizes:** best from 16x9 for the battery, 12x9 for the fan and 12x8 for the bars. At 12x7 the battery still
   works, but 10 and 20 look the same, as do 60 and 90 while charging.

## What it costs

Measured in compiled firmware on an ESP32, ESP32-C3 and RP2040, with the finished code.
Nothing for firmware that uses neither.

| | RAM | Flash | In the plan, from the trial |
|---|---:|---:|---|
| First battery | 48 | 1596 to 2618 | 48 to 56 RAM, 1376 to 2324 flash |
| `bind_charging` | 16 to 24 | 88 to 218 | 16 to 32 RAM, 72 to 188 flash |
| Each further battery | 48 | 52 to 104 | 44 to 92 flash |
| First signal, bars | 56 to 64 | 1176 to 2200 | 1004 to 1726 flash |
| First signal, Wi-Fi fan | 56 to 64 | 1472 to 2498 | 1124 to 1890 flash |
| Using both kinds | 0 | 484 to 686 more than bars alone | 376 to 460 more |
| Each further signal | 48 to 56 | 64 to 130 | 44 to 100 flash |
| A battery and a fan, with charging | 124 to 128 | 2884 to 4798 | |

**The finished code takes 13 to 16% more flash than the trial for a battery, 17 to 27% for bars
and 31 to 32% for the fan.** It adds what the trial left out: `padding`, a charge or range of any size,
and drawing each pixel once, so that `draw_color="xor"` comes out whole. RAM is as planned or
less. Alone, a battery takes 28 bytes and a signal 36; the rest is the binding and the place on
the screen.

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
voltage into a percentage; another number of bars or arcs; animation.

## Risks

- **Very small sizes are crowded.** Ruling 7 gives the sizes to recommend.
- **Conflicts with phase 2's remaining projects** in the generated files. They are regenerated,
  not merged by hand.
- **Attribute names are permanent** once released: decision 15.

## Decisions for the owner

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 8 | Steps that can be told apart | **The battery fills pixel by pixel; the signal has four steps** | Fixed steps for the battery, such as four blocks: easier to read when tiny, less exact |
| 17 | How Wi-Fi and mobile are told apart. **Permanent once released** | **One element with `type="wifi"` or `"bars"`,** which must be written, as the chart's is. Everything else about them is the same, and a design links only the kinds it uses | Two elements, `u8g2gl_wifi` and `u8g2gl_signal`. Easier to find in the palette, but two of everything to document |
| 18 | Drawn, or from U8g2's fonts | **Drawn.** Any size, far less flash than Siji, and no font licence to think about | Siji's symbols: 10529 bytes, one size, and three strengths |
| 12 | How a low battery looks | **A: an exclamation mark.** It cannot be mistaken for anything else | B: the icon turned over. Catches the eye more, but a low battery then looks nearly full. C: nothing but the short fill |
| 13 | What 0 means to the signal | **Unknown, when the whole range is below zero.** `WiFi.RSSI()` can then be bound as it is, and the icon is right before the first reading | 0 is a strong signal like any other, and the sketch must check the connection first. Simpler to explain, easy to get wrong |
| 14 | A strength that hovers between two bars | **Change only when it is a quarter of a step past the line,** 3 dB here. In a simulation with one reading a second and 2 dB of noise, changes fell from 536 an hour to 43. Costs 80 to 96 bytes of flash and no RAM | Follow each reading: simpler, but the icon flickers and each change sends the display |
| 15 | Names. **Permanent once released** | **`u8g2gl_battery`:** `value`, `bind_value`, `charging`, `bind_charging`, `low_value`, `orientation`. **`u8g2gl_signal`:** `type`, `value`, `bind_value`, `min_value` (-90), `max_value` (-50) | Other names. These match the slider, switch and chart |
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
| 2027-01-01 | The owner likes the bars and wants them kept, but for mobile signal, and asked for a Wi-Fi symbol and whether U8g2's own fonts are used. Wi-Fi fan added, fonts compared, decisions 17 and 18 added |
| 2027-01-01 | **Approved by the owner in the phase 3 session** ("Approve 3.3"), with decisions 8 and 12 to 18 as recommended |
| 2027-01-01 | Built. Two things the plan did not say: a framework manifest may name the size an element starts at (`start_size`), which the chart now uses too, and the progress bar's icon is a percent sign. The fan takes the most more flash than planned, 31 to 32% |
