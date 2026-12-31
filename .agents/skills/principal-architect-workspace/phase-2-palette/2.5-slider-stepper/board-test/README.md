# Board test: the slider and the number stepper

A settings screen with two sliders and two number steppers, for the ESP32-S3-Nano and
its 256x64 SSD1322. The design in `ui/` is also the project's example: it opens in the
designer, where **Preview input** works it without a board.

**Status:** compiled for the board. Not flashed.

## Wiring

As for [2.4's test](../../2.4-checkbox-adjusting/board-test/README.md#wiring): the
display, and an encoder, three buttons, both or neither. Keys in a serial monitor at
115200 do the same: `p` previous, `n` next, space press, `l` long press.

## What to press, and what should happen

Next and previous are a click of the encoder either way, or the two buttons.

| | Do this | What should happen |
|---|---|---|
| 1 | Power on | The volume slider is selected (its colours are swapped), its thumb hollow. "4", "Moving" |
| 2 | Press | "Adjusting", and the thumb fills. The event does not change |
| 3 | Next, 8 times | The thumb moves a step each time and the number beside it follows, up to 10. The last two do nothing |
| 4 | Press | "Moving", and the thumb is hollow. The event is "press" |
| 5 | Next | The heating is selected, 21.5°C with an arrow each side |
| 6 | Press, then next | The arrows fill, then 22.0°C |
| 7 | Previous until it stops | 5.0°C, and the left arrow has gone |
| 8 | Hold | "Moving". What was set stays |
| 9 | Next, press, previous 6 times | The balance goes from +0 to -5 and stops, with no left arrow |
| 10 | Press, next, press | The upright slider is being adjusted, its thumb near the top |
| 11 | Previous, several times | The whole display gets dimmer at each step |
| 12 | Next until it stops | The last step is a short one, from 250 to 255 |
| 13 | Turn quickly while adjusting | The value keeps up, and the selection never moves |

Also worth saying: whether a hollow thumb against a solid one is easy to see at this
size, and whether a step for each click feels right over a long range.

## Building it

Through the PlatformIO MCP, environment `nano`. The generated code is committed. To
make it again after changing the design: `u8g2gl generate ui`.
