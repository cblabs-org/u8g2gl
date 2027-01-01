# Phase 2: tests on the real board

**Owner, 2026-12-31:** gather the board tests and do them all together at the end of
phase 2, before its beta. A project no longer waits for its board test before it merges.
Flashing still needs the owner's yes each time.

**Board:** Waveshare ESP32-S3-Nano with the 256x64 SSD1322 display.
**Ask first:** which controls are wired, an encoder or buttons.

Each project adds its row when it is built, with a sketch that compiles and has been run
on the computer where it can be.

| Project | What to check on the board | State |
|---|---|---|
| 2.1 Colour, button shadow | `xor` on curved shapes, and the button's shadow, look as they do on the canvas | No sketch yet |
| 2.4 Checkbox, adjusting | The 16 steps in [`board-test/`](2.4-checkbox-adjusting/board-test/README.md). Also: are "selected" and "adjusting" easy to tell apart, and does holding to stop feel right? | Ready: compiled, not flashed |
| 2.5 Slider and stepper | The 13 steps in [`board-test/`](2.5-slider-stepper/board-test/README.md). Also: is a hollow thumb against a solid one easy to see? | Ready: compiled, not flashed |
| 2.6 Choosing from a list | The 18 steps in [`board-test/`](2.6-choosing/board-test/README.md). Also: does a long list keep up with a quick turn, and is it clear that a selector changes nothing until it is pressed? | Ready: compiled, not flashed |
| 2.8 Progress arc, gauge | To be written with the project | Not built |
| 2.2 Turned and double-size text | To be written with the project | Not built |
| 2.7 Multi-line text | Drawing time, on the slowest board as well | Not built |
| 2.3 Polygon | Fill time, on the slowest board as well. The corner limit depends on it | Not built |
| Our two U8g2 fixes | `xor` curves, and vertical mirroring with a page buffer. See [UPSTREAM.md](UPSTREAM.md). Sooner if U8g2's author asks | No sketch yet |

**The risk in waiting:** 2.5, 2.6 and 2.8 build on how adjusting feels in 2.4. If that
turns out wrong on the board, all of them may need changing.
