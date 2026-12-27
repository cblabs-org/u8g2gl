# R-1: the first beta release

Plan: [PLAN-R-1.md](PLAN-R-1.md). Runtime 0.29.10-beta.1, CLI 0.47.24-beta.1.

## Status log

| Date | Entry |
|---|---|
| 2026-12-27 | **Plan approved by the owner.** Asked "Approve the beta release plan?", with the choices "Approve the plan" (the beta waits for the website) and "Don't wait for the site", the owner replied "Approve the plan". The four work orders are as the plan lists them. WO3, the tags beyond `dev` and npm, is the owner's to run. The PA does WO1 itself, on `u8g2gl-r1/beta-readiness`. |
| 2026-12-27 | **WO1 built by the PA.** The packed `package.json` carries `u8g2gl.runtimeTag`, chosen by `runtimeTagBeside()`, and `init --platformio` pins it; a checkout's does not. Packing refuses a runtime with no release, or one on a lower channel than the CLI's. **Found:** an Arduino Nano ESP32's plain pin numbers mean D-pins in the Arduino IDE and GPIO numbers in PlatformIO (`BOARD_USES_HW_GPIO_NUMBERS` in its board file), so the docs recommend `D7`. Node's floor is 22.12 because that is what is built and tested, not because an older one was seen to fail. |
| 2026-12-27 | **#198 merged; both betas tagged; website live; not on npm yet.** `runtime-v0.29.10-beta.1` and `cli-v0.47.24-beta.1` are at `f7369756` (merge of #200; only `infra/` differs from #198). "Release tag" passed for both and "Hosting release" passed. u8g2gl.com, design.u8g2gl.com and `/help` answer; the live designer opens the departures sample and draws it. The owner tagged beta directly, so WO2's rehearsal ran on the beta tags, without `dev` tags, before npm publishing: `check` passes for both; `check-package.mjs` PASS (982 files, 16.3 MB); the tarball installed in an empty folder; `init --arduino` and `init --platformio` with the departures design and a filled-in display constructor both build for ESP32 (Arduino with the 0.29.10 ZIP: 326,992 B flash, 27,636 B RAM; PlatformIO, fetching the tag from GitHub: 322,309 / 27,628). Not run: the new-project designer flow by hand, a board. |
