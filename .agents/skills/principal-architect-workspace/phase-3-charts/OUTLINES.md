# Phase 3: outlines of 3.2 to 3.6

Outlines only. Each is planned in detail when its turn comes, because the code will have
moved. Order, needs, costs and decisions are in the [phase plan](PLAN.md).

## 3.2 Chart

Planned in detail: [3.2-chart/PROJECT.md](3.2-chart/PROJECT.md).

## 3.3 Battery and signal

Planned in detail: [3.3](3.3-battery-signal/PROJECT.md).

## 3.4 Icon menu and page dots

Planned in detail: [3.4](3.4-icon-menu/PROJECT.md).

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

Reported: [3.6](3.6-popup-study/REPORT.md).
