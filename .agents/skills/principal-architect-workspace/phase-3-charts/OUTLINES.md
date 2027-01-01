# Phase 3: outlines of 3.2 to 3.6

Outlines only. Each is planned in detail when its turn comes, because the code will have
moved. Order, needs, costs and decisions are in the [phase plan](PLAN.md).

## 3.2 Chart

One element, `u8g2gl_chart`, bound to a series, drawn one of three ways:

| Kind | Draws | For |
|---|---|---|
| Line | History, oldest left, newest right | Temperature over a day |
| Bars | One bar for each reading, optional falling peak marks | An equalizer |
| Trace | New readings overwrite the old from left to right, with a small gap at the front | A pulse or a waveform |

- **Each kind is linked only if used**, chosen when the code is generated, as the
  scrolling label is.
- **Scale:** the range from 2.5, or automatic (decision 6).
- **Readings and pixels rarely match.** More readings than columns: each column draws from
  its lowest to its highest, so a spike is never lost. Fewer: the line joins them.
- **Missing readings** leave a gap in a line, and no bar.
- **Peak marks** need memory for each bar, and a timer in the element, only when on.
- **To find out first:** how fast a trace runs on a real board over I2C, and whether the
  trace needs the series to say where it last wrote.
- **Example:** a day of temperatures, and an equalizer.

## 3.3 Battery and signal

- **`u8g2gl_battery`:** bound to 0 to 100, lying or standing. A second binding, on or off,
  shows charging. Below a set level it looks low.
- **`u8g2gl_signal`:** four bars, using the range from 2.5, so a sketch can bind the
  strength Wi-Fi gives it (such as -90 to -50) with no arithmetic.
- **Unknown** is its own look, not empty: the same "no reading" value as 3.1, because
  a signal strength is a negative number and cannot use -1 for it.
- **Does not blink.** Blinking redraws the display twice a second for ever.
- **First step:** drawings at 12, 16 and 24 pixels for the owner (decision 8).

## 3.4 Icon menu and page dots

- **`u8g2gl_icon_menu`:** a row of icons with the chosen one in the middle and its caption
  below. Turned by the encoder or buttons as 2.6's list is, and chosen the same way.
- **`u8g2gl_page_dots`:** a number of dots with one filled, bound to a number. Works alone,
  for a sketch that changes screens.
- **Icons** are characters of an icon font or the project's images. Phase 4's icon picker
  (4.2) would make choosing them easier, but is not needed.
- **To find out first:** whether 2.6's way of writing options can hold an icon as well as a
  caption. If it cannot, tell the phase 2 session before 2.6 is built, not after.

## 3.5 Spinner

- **`u8g2gl_spinner`:** a turning arc or ring of dots, with a size and a speed.
- **It must stop costing anything when hidden.** Every element is given its turn each loop,
  hidden or not, so the spinner has to check for itself, containers included. Otherwise a
  hidden one redraws the display for ever.
- **It turns only while the sketch's loop runs.** During a long download the sketch must
  use the existing way of drawing in a blocked loop. The reference page says so plainly,
  since that is when people want a spinner.
- **Speed:** each step sends the display, an estimated 25 ms for 128x64 over I2C, so the default
  is about 8 steps a second.

## 3.6 Pop-up study

A report of a page or two, and nothing built. It answers:

1. What the runtime would need to draw a message or a yes/no question over a screen that
   keeps running, and what that costs in RAM.
2. Where the focus goes, how it comes back, and what a long press does.
3. What happens to a pop-up when the screen beneath changes.
4. How far today's parts go: a hidden container, shown by a condition, with its own
   buttons. The likely gap is focus, which has one ring for each screen.
5. How LVGL does it, and what the surveyed projects do.

It ends with one recommendation and its cost, for the owner to accept or drop.
