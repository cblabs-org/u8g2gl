# Board test: text on several lines

One screen for the ESP32-S3-Nano and its 256x64 SSD1322. It needs only the display, wired
as for [2.4's test](../../2.4-checkbox-adjusting/board-test/README.md#wiring). It should
start as [expected.png](expected.png), which `u8g2gl render` drew.

| | Look at | What should be seen |
|---|---|---|
| 1 | The message on the left | It changes every 3 seconds, always starts at the top, and never runs past the line beside it |
| 2 | The third message | The longest: it breaks between words |
| 3 | The fourth | The long word is cut between letters and carries on below |
| 4 | The fifth | Nothing at all |
| 5 | The middle | Centred lines, a little apart, with "Centred" on its own |
| 6 | The lit box | Dark text, and dots at the end of its last line |
| 7 | Below it | Two lines against the right edge, the second ending in dots |
| 8 | The serial monitor at 115200 | Two times. The first should be less than 2000 above the second. Please note both here |
