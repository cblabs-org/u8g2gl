# Board test: the icon menu and the page dots

A menu of four icons on the left, turned by the sketch in three ways. On the right, a smaller
menu and page dots that follow what was chosen. For the 256x64 SSD1322.

**Status:** compiles for the Arduino Nano ESP32 with Arduino's own package. Not yet run: it waits
for one sitting with 3.3's and 3.5's.

## Wiring

The display only, as for [2.4's test](../../../phase-2-palette/2.4-checkbox-adjusting/board-test/README.md#wiring).
No controls: the sketch sends the events an encoder would. Open a serial monitor at 115200.

## What should happen

`expected.png` is the screen at the start, as the canvas draws it. Each way turns the menu twelve
times, then once more, and chooses. Then the next way begins.

| | When | What should happen |
|---|---|---|
| 1 | "Jump", a turn a second | The icons jump. The chosen one is in a filled box, and can be made out from across the room |
| 2 | "Slide", a turn a second | They slide. **Is it smooth? Is 150 ms right, or too slow?** |
| 3 | "Slide, fast", 11 turns a second | They keep up, and never jump back. **Can the caption be read?** |
| 4 | While it turns | The dots on the left move. The right half stays still |
| 5 | After each way | It is chosen: the small menu and the dots on the right move to the same icon |

Write down the three lines the monitor prints. Each gives the number of frames and the slowest
one. 12 jumps are 12 frames; a slide of 150 ms should be about 10 frames a turn here, if a frame
takes the 13 ms that 3.2's test measured.

## Building it

`../../arduino-sketch.sh 3.4-icon-menu` compiles it with Arduino's own package for the Nano
ESP32 and prints the command to flash it, which replaces the sketch only. Or through the
PlatformIO MCP, environment `nano`. The generated code is committed. To make it again after
changing the design: `u8g2gl generate ui`.
