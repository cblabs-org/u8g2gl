# Board test: series

Two series drawn by three graphs, for the ESP32-S3-Nano and its 256x64 SSD1322. The
design in `ui/` opens in the designer, where **Data** gives the series sample readings.

**Status:** compiled for the board. Not flashed.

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

Through the PlatformIO MCP, environment `nano`. The generated code is committed. To
make it again after changing the design: `u8g2gl generate ui`.
