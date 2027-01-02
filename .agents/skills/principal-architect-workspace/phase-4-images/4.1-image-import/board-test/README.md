# Board test: imported pictures

Two screens for the ESP32-S3-Nano and its 256x64 SSD1322, changing every 8 seconds. It needs
only the display: CS D7, DC D6, clock D13, data D11, no reset. Compare them with
[expected.png](expected.png), which `u8g2gl render` drew.

The pictures were drawn by a program and made into images by the designer's own import code, with
the settings it guesses. They were not put through its window.

| | Look at | What should be seen |
|---|---|---|
| 1 | First screen, left | The logo: a clean lit ring and bolt on dark, with no stray dots |
| 2 | Middle | A bright sun over two hills, upright, the sun on the right |
| 3 | Right | A smiling face, from a pasted C array |
| 4 | Second screen | The same landscape four ways, each with its name |
| 5 | All four | Which looks best on the real display? The import starts photos on Floyd-Steinberg, the second |
| 6 | Both | Every dot as in expected.png: nothing mirrored, shifted or slanted |

**Result, 2027-01-02:** passed. The owner ran it and said "images look great too". No preference was given
for 5, so Floyd-Steinberg stays the starting choice.
