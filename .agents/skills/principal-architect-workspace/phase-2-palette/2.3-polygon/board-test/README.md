# Board test: polygons

One screen for the ESP32-S3-Nano and its 256x64 SSD1322. It needs only the display, wired
as for [2.4's test](../../2.4-checkbox-adjusting/board-test/README.md#wiring). It should
start as [expected.png](expected.png), which `u8g2gl render` drew.

| | Look at | What should be seen |
|---|---|---|
| 1 | The star on the left | Solid, with five sharp points and no stray pixels in the dents |
| 2 | The one beside it | Its sides cross, and the part in the middle is empty |
| 3 | The gear | 64 corners, solid, the same all the way round |
| 4 | The two arrows across the lit panel's edge | Lit above the edge and dark below it, with no pixel missing where their sides meet |
| 5 | The small arrow at the top right | Moves smoothly from side to side |
| 6 | The serial monitor at 115200 | Four times. Please note them. The last, for 64 corners, should be under 5000 |
