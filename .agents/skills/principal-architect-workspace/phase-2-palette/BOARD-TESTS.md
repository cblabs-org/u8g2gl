# Phase 2: tests on the real board

**Owner, 2026-12-31:** gather the board tests and do them all together at the end of
phase 2, before its beta. A project no longer waits for its board test before it merges.
Flashing still needs the owner's yes each time.

**Owner, 2027-01-01:** the board is coming out now, built the Arduino way. So the projects
built so far are tested before the rest of the phase.

**Board:** Waveshare ESP32-S3-Nano with the 256x64 SSD1322 display.
**Ask first:** which controls are wired, an encoder or buttons.

**With the Arduino tools:** `bash arduino-sketches.sh` exports a sketch of each test, and the library, to
`tmp/arduino/export/`, and compiles them as the IDE would. The owner loads and uploads
them from the IDE: [arduino-read-me-first.txt](arduino-read-me-first.txt).

**Result, 2027-01-01:** the owner loaded all five sketches from the Arduino IDE and reported
that they all worked perfectly.

Each project adds its row when it is built, with a sketch that compiles and has been run
on the computer where it can be.

| Project | What to check on the board | State |
|---|---|---|
| 2.1 Colour, button shadow | The 4 steps in [`board-test/`](2.1-colour/board-test/README.md): inverted curves and button shadows look as they do on the canvas | Passed, 2027-01-01 |
| 2.4 Checkbox, adjusting | The 16 steps in [`board-test/`](2.4-checkbox-adjusting/board-test/README.md). Also: are "selected" and "adjusting" easy to tell apart, and does holding to stop feel right? | Passed, 2027-01-01 |
| 2.5 Slider and stepper | The 13 steps in [`board-test/`](2.5-slider-stepper/board-test/README.md). Also: is a hollow thumb against a solid one easy to see? | Passed, 2027-01-01 |
| 2.6 Choosing from a list | The 18 steps in [`board-test/`](2.6-choosing/board-test/README.md). Also: does a long list keep up with a quick turn, and is it clear that a selector changes nothing until it is pressed? | Passed, 2027-01-01 |
| 2.8 Gauge, and the bar's range | The example [`08_Gauges`](../../../../examples/08_Gauges/08_Gauges.ino), which turns all three styles and the bar through their ranges by itself. Is the needle smooth, and are the smaller dials readable? | Passed, 2027-01-02. Owner: "guages look great!! We should add that one to our samples". It is one already, from 1.2.1 |
| 2.2 Turned and double-size text | The 8 things to look at in [`board-test/`](2.2-turned-text/board-test/README.md). Also: note the frame time, and is moving double-size text smooth? | Passed, 2027-01-02. Owner: "rotated text seems good". Frame time not recorded, and nothing said about double-size text in particular |
| 2.7 Multi-line text | The 8 things to look at in [`board-test/`](2.7-wrapped-text/board-test/README.md), and the two times it prints, on the slowest board as well | Passed, 2027-01-02. Owner: "wrapped text looks fine". Neither time recorded, and not run on the slowest board |
| 2.3 Polygon | The 6 things to look at in [`board-test/`](2.3-polygon/board-test/README.md), and the four times it prints, on the slowest board as well. The limit of 64 corners depends on them | Passed, 2027-01-02, built with Arduino's own ESP32 package. Owner: "confirmed polygon compiles on stock arduino and shows fine". The four times were not recorded, and it was not run on the slowest board |
| Our two U8g2 fixes | `xor` curves, and vertical mirroring with a page buffer. The 3 pages in [`upstream-board-test/`](upstream-board-test/README.md). See [UPSTREAM.md](UPSTREAM.md) | Passed, 2027-01-01 |

**The risk in waiting:** 2.5, 2.6 and 2.8 build on how adjusting feels in 2.4. If that
turns out wrong on the board, all of them may need changing.
