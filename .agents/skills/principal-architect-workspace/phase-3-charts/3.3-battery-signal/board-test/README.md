# Board test: the battery and the signal

Both icons at three sizes, sweeping through every look, and below them the real strength of
the strongest Wi-Fi network in the room. For the 256x64 SSD1322.

**Status:** compiles for the Arduino Nano ESP32 with Arduino's own package. Not yet run: the
owner decided to do it with 3.4's and 3.5's.

It scans for networks and joins none, so it needs no password.

## Wiring

The display only, as for [2.4's test](../../../phase-2-palette/2.4-checkbox-adjusting/board-test/README.md#wiring).
No controls. Open a serial monitor at 115200.

## What should happen

`expected.png` is the screen with the battery at 60, the made-up strength at -60 and the real
one at -72, as the canvas draws it.

| | When | What should happen |
|---|---|---|
| 1 | At power on | Question marks in the batteries, and crosses at the bottom until the first scan, a few seconds later |
| 2 | Over about 15 seconds | The batteries fill from 0 to 100, with an exclamation mark up to 20. The number below them agrees |
| 3 | The next time round | The same with a bolt in each. **Is it clearly a bolt at each size?** |
| 4 | Over about 20 seconds | The signals at the top go from nothing to full, then show a cross at 0 dBm |
| 5 | For a few minutes | The two at the bottom follow a real network. **Do they stay still while you do?** The monitor prints what each scan heard (0 when it missed the network), what is shown, and how often the step has changed |
| 6 | Walking away with the board | They fall a step at a time |

Write down how often the step changed while the board lay still, from the monitor. The
quarter-step margin of decision 14 was chosen with made-up noise, so this may still change it.

## Building it

`../../arduino-sketch.sh 3.3-battery-signal` compiles it with Arduino's own package for the Nano
ESP32 and prints the command to flash it, which replaces the sketch only. Or through the
PlatformIO MCP, environment `nano`. The generated code is committed. To make it again after
changing the design: `u8g2gl generate ui`.
