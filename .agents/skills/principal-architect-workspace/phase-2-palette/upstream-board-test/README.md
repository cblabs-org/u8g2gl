# Board test: our two U8g2 fixes

Plain U8g2, without U8G2GL, on the ESP32-S3-Nano and its 256x64 SSD1322. It is built
with a copy of the IDE's U8g2 that has the two patches from [UPSTREAM.md](../UPSTREAM.md).
The three pages should match [expected.png](expected.png).

Next page: the button on `D9`, the encoder's push on `D4`, or `n` in a serial monitor at
115200.

| | Page | What should be there |
|---|---|---|
| 1 | Inverted once | Seven curved shapes across the edge of a lit band, with no gaps |
| 2 | Inverted twice | Only the lit band: the second drawing undoes the first exactly |
| 3 | Mirrored, eight rows at a time | The whole picture upside down: "TOP LINE" at the bottom, the line unbroken, and a frame on all four sides |

To see the faults, build it with the released U8g2. Page 3 then writes outside its
buffer, so do that only if U8g2's author asks for it.
