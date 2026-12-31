# Board test: the radio button, the selector and the list

A menu that opens two screens, for the ESP32-S3-Nano and its 256x64 SSD1322. The
design in `ui/` is also the project's example: it opens in the designer, where
**Preview input** works it without a board (the menu's rows open nothing there,
because the sketch opens the screens).

**Status:** compiled for the board, and run on a computer. Not flashed.

## Wiring

As for [2.4's test](../../2.4-checkbox-adjusting/board-test/README.md#wiring): the
display, and an encoder, three buttons, both or neither. Keys in a serial monitor at
115200 do the same: `p` previous, `n` next, space press, `l` long press. `r` changes how
many networks there are, as a new scan would.

## What to press, and what should happen

Next and previous are a click of the encoder either way, or the two buttons.

| | Do this | What should happen |
|---|---|---|
| 1 | Power on | A menu with a solid bar on "Fan", and a scroll bar. "Adjusting" |
| 2 | Next, 6 times | The bar moves down, and the rows scroll only when it reaches the bottom. It stops at "About" |
| 3 | Next, 3 times | Nothing |
| 4 | Previous, 9 times | Back to "Fan", and stops |
| 5 | Press | The fan screen, with "Automatic" selected and its dot in |
| 6 | Next twice, press | "High" has the dot, and the name beside it says High. The event is "changed" |
| 7 | Press again | Nothing changes, and there is no new event |
| 8 | Next | The upper selector is selected, with a hollow arrow each side |
| 9 | Press, then next | The arrows fill and it says Auto. The dot has not moved |
| 10 | Press | Now the dot is at "Automatic" |
| 11 | Next, press, next | "10 minutes", with no arrow on the right |
| 12 | Hold | Back to "1 minute" |
| 13 | Next, press | The menu again, still at "Fan" |
| 14 | Next, press | The networks |
| 15 | Next, 6 times | Scrolls to "Garage". One row is "Cafe \| upstairs", bar included |
| 16 | `r` in a serial monitor | Three networks, the last one selected, and no scroll bar |
| 17 | Press | "Workshop" at the top right |
| 18 | Hold | The menu, still at "Networks" |

Also worth saying: whether a long list keeps up when the encoder is turned quickly, and
whether it is clear that a selector changes nothing until it is pressed.

## Building it

Through the PlatformIO MCP, environment `nano`. The generated code is committed. To
make it again after changing the design: `u8g2gl generate ui`.
