# Board test: turned and double-size text

One screen for the ESP32-S3-Nano and its 256x64 SSD1322. It needs only the display, wired
as for [2.4's test](../../2.4-checkbox-adjusting/board-test/README.md#wiring). It should
start as [expected.png](expected.png), which `u8g2gl render` drew.

| | Look at | What should be seen |
|---|---|---|
| 1 | The left edge | "Greenhouse" reading upwards, centred beside a line |
| 2 | The large number | It counts from 0 to 20 and back, twice the size of the same number below it. No letter sits higher or lower than in the small one |
| 3 | "Upside down" | Readable with the board turned round, starting at its right |
| 4 | The first column of moving text | It runs from top to bottom without end, smoothly |
| 5 | The second | Twice the size, it runs up to its end and back, as smoothly as the first |
| 6 | The lit column | Dark text on a lit box, cut short with dots at its lower end |
| 7 | The icons | The same one level, turned right and upside down, and one twice the size |
| 8 | The serial monitor at 115200 | The longest time a frame took, each second. Please note it here |
