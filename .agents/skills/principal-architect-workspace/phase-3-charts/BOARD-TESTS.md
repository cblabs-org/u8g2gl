# Phase 3: tests on the real board

Gathered and done together at the end of the phase, before its beta, as the owner
decided for [phase 2](../phase-2-palette/BOARD-TESTS.md). Flashing needs the owner's yes
each time.

**Board:** Waveshare ESP32-S3-Nano with the 256x64 SSD1322 display.

Each project adds its row when it is built, with a sketch that compiles.

| Project | What to check on the board | State |
|---|---|---|
| 3.1 Series | The six steps in [`board-test/`](3.1-series/board-test/README.md). Write down the time of one reading, and of the slowest frame | Ready: compiled, not flashed |
