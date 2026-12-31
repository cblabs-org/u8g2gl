---
name: u8g2gl
description: "Design screens for monochrome OLED and LCD displays that U8g2 drives (SSD1306, SH1106, SSD1322, ST7920 and more) on ESP32, RP2040, STM32 and similar boards, with the u8g2gl command: write screens as XML, draw them to PNG without a board, adjust them with the user in a visual designer, and generate C++ for the Arduino IDE or PlatformIO. Use for a status screen, dashboard, clock or menu on a small display, or when a project has a u8g2gl.xml file."
---

# U8G2GL

The `u8g2gl` command carries the full guide for its own version. Run this, read
all of it, and follow it from the first step:

```sh
u8g2gl agent-guide --skill 1
```

Do not write the XML from memory: its elements and attributes are in the guide.

## If the command does not work

- **`u8g2gl` is not found.** It needs Node 22.12 or newer. Ask the user before you
  install it: `npm install -g u8g2gl`. If they would rather not, or npm may not
  write to its global folder, write `npx u8g2gl@latest` wherever the guide says
  `u8g2gl`.
- **`agent-guide` is an unknown command.** The version installed is older than 1.1.
  Update it as it was installed: `npm install -g u8g2gl@latest`, or
  `npm install -D u8g2gl@latest` in a project that lists it.
