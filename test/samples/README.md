# Samples

Five finished projects: three that show the controls (an alarm clock, a panel of sliders and a
menu), a dashboard of gauges, and imported pictures.
The hosted designer lists them under **File › Open a sample**, and the Arduino library under
**File › Examples › U8G2GL**. No tutorial builds them.

Each folder holds:

- `project/`: the project, for a 256×64 SSD1322 display.
- `board.md`: the sketch's own C++, in the blocks the tutorials use
  ([board sections](../../docs/tutorials/README.md#board-sections)).
- `picture.png`: its picture in the designer's chooser.

`inputs.cpp` is the encoder and button code every sketch with controls starts with. After changing any of
these, build the CLI and run `node scripts/examples.mjs`.
The pictures sample's `images/` are written by the designer's import window, never by hand:
[`pictures.mts`](../../.agents/skills/principal-architect-workspace/phase-4-images/4.1-image-import/wo6-sample/pictures.mts)
draws the source pictures and imports them again. If the screen looks different, draw
its picture again, from the repository root. A test fails while one is out of date:

```bash
node cli/dist/node/cli.js render test/samples/alarm/project --scale 1 --focus hour --out test/samples/alarm/picture.png
node cli/dist/node/cli.js render test/samples/sliders/project --scale 1 --focus heating --out test/samples/sliders/picture.png
node cli/dist/node/cli.js render test/samples/menu/project --scale 1 --focus menu --out test/samples/menu/picture.png
node cli/dist/node/cli.js render test/samples/gauges/project --scale 1 --out test/samples/gauges/picture.png
node cli/dist/node/cli.js render test/samples/pictures/project --scale 1 --screen main --out test/samples/pictures/picture.png
```
