# Board test: adjusting, and the checkbox

A small sketch for the ESP32-S3-Nano and its 256x64 SSD1322. It tries the parts of
project 2.4 that a person has to feel: `docs/design_spec.md` §12.5.

**Status:** compiled for the board. Not flashed. The same sketch was run on a
computer with simulated knob turns and button presses, and did what the list
below says.

## Wiring

Use an encoder, three buttons, both or neither. A pin with nothing on it is ignored.
Each switch goes between its pin and GND.

| Part | Pins |
|---|---|
| Display (as already wired) | CS `D7`, DC `D6`, clock `D13`, data `D11`, no reset |
| Encoder | A `D2`, B `D3`, push `D4`, common to GND |
| Buttons | previous `D8`, next `D9`, press `D5` |
| Neither | keys in a serial monitor at 115200: `p` previous, `n` next, space press, `l` long press |

The pins are at the top of `src/main.cpp`. If the encoder runs backwards, swap `A`
and `B`. If it takes two clicks for one step, set `ENCODER_STEPS_PER_CLICK` to 2.

A long press is 0.7 seconds. "Event" on the bottom line counts the callbacks that ran.

## What to press, and what should happen

Next and previous are a click of the encoder either way, or the two buttons.

| | Do this | What should happen |
|---|---|---|
| 1 | Power on | The volume bar is selected (its colours are swapped), "Level 5", "Moving" |
| 2 | Next, next, next | Selection goes to Muted, then the button, and stays there |
| 3 | Previous until the volume bar | It stops there |
| 4 | Press | "Adjusting", and the bar's colours go back to normal. The event does not change |
| 5 | Next, 7 times | The level goes to 10 and stops. The bar stays selected; the last two change nothing |
| 6 | Previous, 12 times | The level goes to 0 and stops |
| 7 | Next, then press | "Level 1", then "Moving". The event is "press" |
| 8 | Press, next, then hold | "Level 2", then "Moving" while you are still holding. The level stays 2, and there is no "long press" event |
| 9 | Hold again | The event is "long press", because nothing was being adjusted |
| 10 | Next, then press | Muted is ticked. The event is "value changed" |
| 11 | Press | The tick goes |
| 12 | Next, then press "One control" | A screen with one bar, already "Adjusting" |
| 13 | Next | The level changes at once, with no press first |
| 14 | Press | The event is "press", and it is still "Adjusting" |
| 15 | Hold | Back to the first screen, with "One control" selected and the level kept |
| 16 | Turn quickly, on the bar while adjusting | The level keeps up and never moves the selection |

Also worth saying: whether swapped colours against normal ones make "selected" and
"adjusting" easy to tell apart, and whether a long press feels right for stopping.

## Building it

Through the PlatformIO MCP, environment `nano`. The generated code is committed. To
make it again after changing the design: `u8g2gl generate ui`.
