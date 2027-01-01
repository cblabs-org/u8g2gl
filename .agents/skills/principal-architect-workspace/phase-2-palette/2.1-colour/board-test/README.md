# Board test: inverted shapes, and buttons with shadows

One screen for the ESP32-S3-Nano and its 256x64 SSD1322. It should match
[expected.png](expected.png), which `u8g2gl render` drew with "Two" selected.

Wiring and keys are as for [2.4's test](../../2.4-checkbox-adjusting/board-test/README.md#wiring).

| | Do this | What should happen |
|---|---|---|
| 1 | Power on | Six shapes across the edge of a lit band, each inverting what is under it, with no gaps or stray pixels in any curve |
| 2 | Look at the two discs on the right | They are lit, and dark where they overlap |
| 3 | Look at the buttons | "One" has a thin shadow, "Two" a thicker one with round corners, "Three" none |
| 4 | Next, then next | The selection moves from "One" to "Three". Each shadow stays as it was |

`validate` gives three warnings that a press does nothing. That is intended here.
