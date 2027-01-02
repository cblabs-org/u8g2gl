# Phase 3: tests on the real board

Gathered and done together at the end of the phase, before its beta, as the owner
decided for [phase 2](../phase-2-palette/BOARD-TESTS.md). Flashing needs the owner's yes
each time.

**Board:** an ESP32-S3-Nano with the 256x64 SSD1322 display. 3.1 and 3.2 ran on an Arduino Nano
ESP32 with Arduino's own package: `arduino-sketch.sh`.

Each project adds its row when it is built, with a sketch that compiles.

**For the sitting** (the owner, 2027-01-02), once 3.5 is built: copy each sketch, ready to open in
the Arduino IDE, with its README and `expected.png`, to the owner's sketch folder under
`tests/phase-3/`. Put the matching library ZIP beside them and say so: the installed library
is 1.2.1, which has none of phase 3. Do not replace it without the owner's yes, because phase 2's
tests use it. The owner uploads the sketches.

| Project | What to check on the board | State |
|---|---|---|
| 3.1 Series | The six steps in [`board-test/`](3.1-series/board-test/README.md). Write down the time of one reading, and of the slowest frame | Run 2027-01-01: one reading 1.5 µs, slowest frame 13.6 ms |
| 3.2 Chart | The six steps in [`board-test/`](3.2-chart/board-test/README.md), above all how the trace looks at each speed. Write down the long chart's first frame and the four lines about speed. The owner decided to do this one, with 3.1's, during 3.2 | Run 2027-01-01: long chart 33.4 ms, then 49 to 76 frames a second. The owner is pleased with the look |
| 3.3 Battery and signal | The six steps in [`board-test/`](3.3-battery-signal/board-test/README.md). Write down how often the step changes while the board lies still. The owner decided to do it with 3.4's and 3.5's | Run 2027-01-02: the icons look right. The bottom row flickered, by the sketch's fault, see below. Run again with that fixed: the owner says it works fine. The changes of step were not written down |
| 3.4 Icon menu and page dots | The five steps in [`board-test/`](3.4-icon-menu/board-test/README.md), above all whether the slide is smooth and the caption can be read while turning fast. Write down the three lines about frames | Run 2027-01-02: looks right. Jump 12 frames for 12 turns, slide 156, fast slide 90, slowest 13.4 ms |
| 3.5 Spinner | The seven steps in [`board-test/`](3.5-spinner/board-test/README.md), above all whether one turn a second is the right speed to start with. Write down the seven lines about frames | Run 2027-01-02: good. One turn a second stays the default, as the owner asked. The seven lines were not written down |

**2027-01-02, first try of 3.5's sketch: a blank screen.** The sketches for 3.3, 3.4 and 3.5 never called
`u8g2gl_set_active_screen()`, so nothing was drawn. They had been compiled but never run. Fixed in all
three, here and in the owner's folder, and each was then run on the Mac against the real U8g2, where its first
frame is drawn. Run a sketch this way before handing it over.

**2027-01-02, 3.3's bottom row flickered "like crazy"** between a strength and a cross, by the sketch's fault. It
started a Wi-Fi scan as soon as the last was reported, which cut that one off in the radio. Every scan after it
then found nothing, over 400 times a second by the board's own log, and the sketch showed each as no connection.
A first fix, keeping the strength through a few missed scans, was run on the board: it showed -45 dBm once, then
0, and the screen stopped, probably because of that many printed lines. Scans now start five seconds apart, and
the last strength is kept through four missed ones. On the Mac, with a radio made to behave as the log shows, the
earlier sketches scan 28,466 times a minute and this one 12, with the icon still. The owner then
ran it on the board: it works fine.
The quarter-step margin of decision 14 is unchanged: the monitor now counts the changes, to judge it.
