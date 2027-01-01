# Board test: the chart

A trace, a line and an equalizer together, and a chart of 16383 readings, for the
ESP32-S3-Nano and its 256x64 SSD1322. The design in `ui/` opens in the designer, where
**Data** gives the series sample readings.

**Status:** compiled for the board. Not flashed.

## Wiring

The display only, as for [2.4's test](../../../phase-2-palette/2.4-checkbox-adjusting/board-test/README.md#wiring).
No controls. Open a serial monitor at 115200.

## What should happen

`expected.png` is the second screen, as the canvas draws it.

| | When | What should happen |
|---|---|---|
| 1 | Two seconds after power on | A chart of 16383 readings, with numbers at its left. One reading is 900: a single spike a little right of the middle. The monitor prints how long it took to draw |
| 2 | Five seconds later | Three charts. Top left, a heartbeat. Bottom left, temperatures growing from the right. Right, 16 bars |
| 3 | At any time | The heartbeat stands still, and each new reading overwrites the oldest, with a small gap moving ahead of it |
| 4 | Every 15 seconds | The heartbeat changes speed: 20, 50, 100 and 200 readings a second. **Is it pleasant to watch at each?** The monitor prints frames a second and the slowest frame |
| 5 | At any time | A mark above each bar stays at its peak, then falls back smoothly |
| 6 | About every 20 seconds | The temperatures' numbers change, by round steps. The line has a short gap every 12 seconds |

Write down the first frame of the long chart, the four lines about speed, and how the
trace looks. That may still change the design.

## Building it

Through the PlatformIO MCP, environment `nano`. The generated code is committed. To
make it again after changing the design: `u8g2gl generate ui`.
