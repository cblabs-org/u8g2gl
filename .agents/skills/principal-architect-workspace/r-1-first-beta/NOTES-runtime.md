# runtime 0.29.10-beta.1

The first release of the U8G2GL runtime: the C++ library that draws the screens
you design with U8G2GL, on U8g2. Built and tested against U8G2 2.36.18.

**This is a beta.** It is ready to try, and things may still change before 1.0.

## Install
- **PlatformIO:** `u8g2gl init --platformio` writes this for you.
  ```ini
  lib_deps =
      https://github.com/cblabs-org/u8g2gl.git#runtime-v0.29.10-beta.1
  ```
- **Arduino IDE:** download `u8g2gl-runtime-0.29.10.zip` below, then
  **Sketch › Include Library › Add .ZIP Library…**. Install U8g2 from the
  Library Manager.

## What has been tested
- Compiled for ESP32, ESP32-C3 and RP2040, and for ESP32 in the Arduino IDE's
  own builder.
- Run on one board: the departures example on an ESP32-S3 with a 256x64 SSD1322
  over SPI.
- Not run yet: any other board or display, or input from real buttons.

Classic 8-bit AVR boards (Uno, Nano, Mega) are not supported.

[ChangeLog](https://github.com/cblabs-org/u8g2gl/blob/runtime-v0.29.10-beta.1/ChangeLog) ·
[Report a problem](https://github.com/cblabs-org/u8g2gl/issues)
