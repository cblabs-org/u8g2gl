# Board test: the spinner

Both kinds of spinner, at 48, 24, 12 and 9 pixels, at three speeds, then hidden, then during two
kinds of long job. For the 256x64 SSD1322. The bottom line says which step it is at.

**Status:** compiles for the Arduino Nano ESP32 with Arduino's own package. Not yet run: it is for one
sitting with 3.3's and 3.4's.

## Wiring

The display only, as for [2.4's test](../../../phase-2-palette/2.4-checkbox-adjusting/board-test/README.md#wiring).
No controls. Open a serial monitor at 115200.

## What should happen

`expected.png` is the screen at the start, as the canvas draws it.

| | The bottom line | What should happen |
|---|---|---|
| 1 | One turn a second | All turn clockwise, in step with each other. **Is this the right speed to start with? Can the small ones be made out?** |
| 2 | Fast: 0.4 s a turn | Still clearly turning, with no flicker |
| 3 | Slow: 3 s a turn | Each step can be counted: eight to a turn |
| 4 | Hidden | All gone for five seconds. The monitor says 0 or 1 frames |
| 5 | Back | They turn again at once |
| 6 | A job in 100 parts | They turn as in step 1 |
| 7 | A job that blocks | They stand still for four seconds. This is the limit the documents warn of |

Write down the seven lines the monitor prints. Steps 1 to 3 should be near 64, 160 and 21 frames.
If a frame takes the 13 ms that 3.2's test measured, step 6 is near 36.

## Building it

`../../arduino-sketch.sh 3.5-spinner` compiles it with Arduino's own package for the Nano ESP32 and
prints the command to flash it, which replaces the sketch only. Or through the PlatformIO MCP,
environment `nano`. The generated code is committed. To make it again after changing the design:
`u8g2gl generate ui`.
