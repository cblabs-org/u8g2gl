# AG-1 WO3: the proof

**Parent:** AG-1 (`PLAN-AG-1.md`, PR 3). **Approval:** `PROJECT.md`, 2026-12-28, "Approve, start now" (all three PRs).
**Run by the PA.** Branch `u8g2gl-ag1/wo3-proof`, stacked on WO2 (#230).

## Method
- The CLI is packed and installed outside the repository. Each agent starts with no context, in an empty folder, with
  the command and the description below, and is told not to read the repository, the web or another run.
- Three agents get the departures board, one the settings menu. No agent is told what others got wrong.
- The PA, not the agent, judges: `validate` and `generate` again, compile for an ESP32, look at every picture, and
  check the description point by point.

## Descriptions
**Departures.** A 256x64 SSD1322 (4-wire hardware SPI, NHD variant) on an ESP32, Arduino. Station name top left, time
top right, a rule under them; the next three trains, each with time, destination, platform and expected time or
status; a message along the bottom that scrolls when it is too long. Long destinations are shortened with dots. When
there are fewer than three trains the spare rows are blank.

**Settings.** A 128x64 SH1106 I2C on an ESP32, Arduino, three buttons (up, down, select). A main menu with Brightness,
Units and About; Brightness opens a screen with a bar and a percentage; Units switches between C and F on the menu
itself; About shows the name and version. Every second screen has a way back.

## Fixing
What trips agents up is fixed in the guide, `--help` or a message, in this PR, and the same run repeated with a new
agent. A fault in the CLI's behaviour is reported to the owner, and fixed here only if small. CLI 0.47.35 if shipped
files change.
