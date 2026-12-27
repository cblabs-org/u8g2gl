# R-1: the first beta release

Plan: [PLAN-R-1.md](PLAN-R-1.md). Runtime 0.29.10-beta.1, CLI 0.47.24-beta.1.

## Status log

| Date | Entry |
|---|---|
| 2026-12-27 | **Plan approved by the owner.** Asked "Approve the beta release plan?", with the choices "Approve the plan" (the beta waits for the website) and "Don't wait for the site", the owner replied "Approve the plan". The four work orders are as the plan lists them. WO3, the tags beyond `dev` and npm, is the owner's to run. The PA does WO1 itself, on `u8g2gl-r1/beta-readiness`. |
| 2026-12-27 | **WO1 built by the PA.** The packed `package.json` carries `u8g2gl.runtimeTag`, chosen by `runtimeTagBeside()`, and `init --platformio` pins it; a checkout's does not. Packing refuses a runtime with no release, or one on a lower channel than the CLI's. **Found:** an Arduino Nano ESP32's plain pin numbers mean D-pins in the Arduino IDE and GPIO numbers in PlatformIO (`BOARD_USES_HW_GPIO_NUMBERS` in its board file), so the docs recommend `D7`. Node's floor is 22.12 because that is what is built and tested, not because an older one was seen to fail. |
