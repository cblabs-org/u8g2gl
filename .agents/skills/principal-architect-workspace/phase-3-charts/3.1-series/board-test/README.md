# Board test: series

Two series drawn by three graphs, for the ESP32-S3-Nano and its 256x64 SSD1322. The
design in `ui/` opens in the designer, where **Data** gives the series sample readings.

**Status:** run on 2027-01-01 on an Arduino Nano ESP32, built and flashed with Arduino's own
package (2.0.18, C++11). One reading, bound to two graphs: **1.5 µs**. Slowest frame: 12.4 ms,
and **13.6 ms** with the wide graph nearly full. Steps 2 to 5 were not each reported on.

## Wiring

The display only, as for [2.4's test](../../../phase-2-palette/2.4-checkbox-adjusting/board-test/README.md#wiring).
No controls. Open a serial monitor at 115200.

## What should happen

| | When | What should happen |
|---|---|---|
| 1 | Two seconds after power on | The monitor prints the time one reading takes. The graphs are empty |
| 2 | Next | A wave grows from the right of the wide graph, ten readings a second, and noise in the small graph on the left |
| 3 | Every 5 seconds | The wave has a gap half a second wide. The number at the top keeps changing |
| 4 | After 26 seconds | The wide graph is full. Its left end drops off as the right end grows, with no jump or tear |
| 5 | At any time | The small graph on the right is the right half of the wide one, gaps included |
| 6 | Every 5 seconds | The monitor prints the slowest frame |

Write down the two times: one reading, and the slowest frame once the graphs are full.

## Building it

Through the PlatformIO MCP, environment `nano`, or with Arduino's own package for the Nano
ESP32: `../../arduino-sketch.sh 3.1-series`, which also prints the command to flash it. That one
replaces the sketch only, and the board stays an Arduino. The generated code is committed. To
make it again after changing the design: `u8g2gl generate ui`.
