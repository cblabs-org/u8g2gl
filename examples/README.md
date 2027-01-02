# Examples

One finished project per [tutorial](../docs/tutorials/), and six more that show the
controls, the gauges, the charts and an icon menu, to run, read or change.

| Example | What it shows | Display | Tutorial |
|---|---|---|---|
| [`01_FirstScreen`](01_FirstScreen/) | One label, set by the sketch | SSD1306 128×64, I²C | [1: your first screen](../docs/tutorials/01-first-screen.md) |
| [`02_DeparturesBoard`](02_DeparturesBoard/) | A clock, three departures and a scrolling message | SSD1322 256×64, SPI | [2: a departures board](../docs/tutorials/02-departures-board.md) |
| [`03_SettingsMenu`](03_SettingsMenu/) | Three screens worked with three buttons | SSD1306 128×64, I²C | [3: a settings menu](../docs/tutorials/03-settings-menu.md) |
| [`04_LayoutCppWidget`](04_LayoutCppWidget/) | A list that turns its own pages, with a C++ class | SSD1306 128×64, I²C | [4: a layout + C++ widget](../docs/tutorials/04-layout-cpp-widget.md) |
| [`05_AlarmClock`](05_AlarmClock/) | One focus ring through two numbers, two checkboxes and a button | SSD1322 256×64, SPI | None |
| [`06_Sliders`](06_Sliders/) | Sliders and number steppers | SSD1322 256×64, SPI | None |
| [`07_MenuAndLists`](07_MenuAndLists/) | A menu of three screens, with radio buttons, a selector and a list the sketch fills | SSD1322 256×64, SPI | None |
| [`08_Gauges`](08_Gauges/) | A gauge in each of its three styles, and a bar with a range | SSD1322 256×64, SPI | None |
| [`09_Charts`](09_Charts/) | A heartbeat, a temperature and a music equalizer, with readings the sketch makes up | SSD1322 256×64, SPI | None |
| [`10_IconMenu`](10_IconMenu/) | A menu of icons that slide, and the four screens it opens, one with page dots | SSD1322 256×64, SPI | None |
| [`11_AskAQuestion`](11_AskAQuestion/) | A question on a screen of its own, and a function that acts on a yes | SSD1306 128×64, I²C | [5: ask a question](../docs/tutorials/05-ask-a-question.md) |

Each folder holds the sketch (`.ino`), the U8G2GL project in `src/u8g2gl/`, and
the C++ generated from it in `src/u8g2gl/generated/`. The comment at the top of
each sketch says how it is wired. The pins are for an ESP32: change them to the
ones you wired.

## Run one

- **Arduino IDE:** install the [U8g2 and U8G2GL
  libraries](../docs/reference/arduino-library.md#install-it), then open
  **File › Examples › U8G2GL**. Choose your board and press **Verify**.
- **PlatformIO:** open the example's folder and build. Its `platformio.ini`
  fetches both libraries, with U8G2GL at the release the example was written for.

## Change one

Work in a copy. In the Arduino IDE, use **File › Save As…**; otherwise copy the
folder. Then, in the copy:

```bash
u8g2gl design     # edit the screens
u8g2gl generate   # write the C++ again before you build
```

## Keeping them true

Everything in the example folders is written by `node scripts/examples.mjs`, from
the tutorials and the projects their tests build, or for the last four from
[`test/samples/`](../test/samples/). Don't edit it by hand: see
[how they are held together](../docs/tutorials/README.md#the-finished-examples).
