# 4.1: image import

**Status: built, and merged into `phase-4`, 2027-01-02.** Approved by the owner, 2027-01-01.
**Roadmap:** project 4.1 of [phase 4](../PLAN.md). Needs nothing.
**Branch:** `project/4.1-image-import`, one pull request into `phase-4`, merge commit.
**Ships:** in CLI 1.4.0, as part of the designer. No schema, runtime or generator change.

## What someone will be able to do

1. Drop a photo or logo on the canvas. A window opens with the picture on one side and the
   finished 1-bit image on the other.
2. Crop it, set its size, and adjust it. The result changes as they do, at the display's own
   pixel size and enlarged, with its cost: "64×64, 512 bytes of flash".
3. Press **Add**. The image is on the screen where it was dropped.
4. Later, press **Adjust image…** and carry on from the same settings.

Pasting a picture, or a C array copied from another project, opens the same window.

![Four ways to reach one bit, on the same picture at 128x64](looks.png)

Drawn by a throwaway program. The picture was made for the trial.

## Where we start from

- `globals.xml` can declare an `<xbm>` file, or a PNG in `<convert>` with a threshold or
  Floyd-Steinberg dithering. **Both must already be the right size:** a PNG of any other size is
  refused, by design, so that the build never resamples. There is no crop, brightness, contrast or
  inversion, and no JPEG, BMP or GIF.
- So today a photo needs another program first. That is the gap.
- An `<xbm>` is plain C text, which the CLI already checks, compiles, budgets and draws. **Writing
  one is all the designer has to do.**
- The `globals.xml` form can import a file, never over an existing one. Nothing can be dropped on
  the canvas, and canvas paste reads only text.
- `<convert>` and its rules stay exactly as they are.

## Rulings

1. **The import writes an `.xbm` file and an `<xbm>` in `globals.xml`.** Everything after that is
   what exists today, so the canvas and the device draw the same pixels.
2. **With decision 1 as recommended,** it also writes two files that nothing compiles:

   ```
   images/logo.xbm                  the finished image
   images/originals/logo.png        the reduced copy, at most 1024 pixels on its long side
   images/originals/logo.json       crop, size, adjustments, dithering
   ```

   A PNG of a photo that size is about 1 MB (an estimate). A picture already smaller is not
   enlarged.
3. **If the finished image was changed by hand or in the painter,** adjusting asks before replacing
   it. The settings file holds a fingerprint of the image it made.
4. **Bright parts of a photo light up, and dark parts of a logo do.** The importer guesses which
   from the border and any transparency. *Invert* changes it.
5. **Four ways to reach one bit:** threshold, Floyd-Steinberg, Atkinson and ordered. In the trial
   picture Floyd-Steinberg keeps the most shading, Atkinson keeps dark areas cleaner, and ordered
   gives a regular pattern. Drawings start on threshold, photos on Floyd-Steinberg.
6. **Resizing averages the pixels it covers,** then adjusts, then dithers, in that order. Our own
   code does it, so that every browser gives the same result from the same pixels. JPEGs may still
   differ by a grey level or so between browsers, which is harmless: the finished image is saved.
7. **It starts at the picture's shape, fitted to the display,** and never larger than the picture.
   Width and height are linked unless unlinked.
8. **Changing the size later** also changes every element that uses the image, in every screen,
   after listing them. An element whose width or height cannot be written as a plain number stops the
   change, with the reason.
9. **A moving GIF gives its first frame,** and the window says so. Frames are phase 5.
10. **A pasted C array** is read as U8g2's own layout (XBM), as left-to-right with the highest bit
    first (common in Adafruit examples), or as columns of eight (an SSD1306's own memory). The
    window shows the picture, guesses from any size named in the text, and lets you change the
    layout and size until it looks right. Every array in the text is offered.
11. **A picture is refused with a reason** if it cannot be read, or is over 50 million pixels.
12. **The import works from the reduced copy from the start,** whether or not it is kept. So the
    crop means the same when the picture is adjusted again, the result is the same, and every
    change shows at once. The original file is read once and let go.
13. **A kept original stays kept.** The designer cannot delete a picture file, so the tick box is not
    shown when adjusting. *Adjust image…* appears only on an image whose settings are there.
14. **Dropping a file that is not a picture** says what can be dropped. Today the browser would leave
    the designer and open the file.

## What it costs a device

One bit a pixel, each row rounded up to whole bytes, as any image today: 32 bytes at 16x16, 512 at
64x64, 1,024 at 128x64 and 2,048 at 256x64. No RAM beyond the bitmap element's. No new code.

## Work orders

One worker at a time. Each ends with its own tests passing.

### [WO1](wo1-pixels/WORKORDER.md): from pixels to an image file

**In:** `cli/src/core/images/`, for writing an `.xbm` and reading pasted C arrays, because it
already reads `.xbm`. A new `designer/src/image-import/` for crop, resize, adjust, dither, the
guess in ruling 4, and the settings file. Plain functions, with no browser features.
**Out:** `png-to-xbm.ts` and everything the generator calls.

**Done when** tests cover:
- each adjustment, each dithering method on a known small picture, and sizes that are not a
  multiple of 8;
- an image written and read back through `parseXbm()` unchanged;
- each array layout, hexadecimal, binary and decimal, `PROGMEM`, comments, several arrays in one
  text, and an array too short for its size;
- a settings file that is damaged or from a newer version, which is refused and not half used.

### [WO2](wo2-window/WORKORDER.md): the window

**In:** `designer/src/image-import/`. Reading the file with the browser, the check for altered
pixels, crop handles, the controls, the preview at 1:1 and enlarged, the cost, and the name.
**Out:** the canvas and panels.

**Done when** a picture can be cropped, sized and adjusted with the keyboard alone as well as the
mouse; a 12-megapixel photo does not freeze the page; the preview's pixels equal the finished
file's; and closing the window writes nothing.

### [WO3](wo3-ways-in/WORKORDER.md): the ways in, and adjusting again

**In:**
- dropping on the canvas and pasting (`canvas-panel.tsx`, `clipboard-events.ts`,
  `canvas-commands.ts`);
- *Import a picture…* in the images section of the `globals.xml` form, and on the image field in
  the property panel;
- *Adjust image…* in the same two places;
- writing the files, never over one that exists unless adjusting, and only if it has not changed
  since it was read;
- the size change of ruling 8, using the CLI's reference finder.

**Done when** browser tests show:
- drop, paste and each button reach the same window;
- one picture added is one undo step in the screen and one in `globals.xml`;
- adjusting changes the image everywhere, and a changed size updates two screens;
- a failed write leaves the XML as it was;
- it works in the local designer, in a folder online, and in a zip;
- copying and pasting elements still works;
- `generate` on the result gives the previewed bytes.

### [WO4](wo4-documents/WORKORDER.md): documents, full tests and pull request

`ui_spec.md` §8 and §12, `design_spec.md` §14.2, `project-files.md`, a short how-to with pictures,
the agent guide, the ChangeLog, and the CLI's version with the owner's number. A readability
review. Then the full C++, CLI and designer suites once, and the pull request.

**Done when** someone who has not seen it gets a logo and a photo onto a screen using only the
how-to, and, with the owner's yes, both are shown on a real display.

## Boundary

**In:** the above. **Out:** drawing on the image (4.3); icons (4.2); frames and video (phase 5);
SVG and WebP; changing `<convert>`; importing from the command line; a whole screen made from a
picture.

## Risks

- **Ruling 8 touches several files at once.** It follows the designer's rename, which already does
  this and lists the changes first.
- **Writing several files can stop half way.** The image goes first and the XML last, so the worst
  result is a file nothing uses.
- **The window is the hard part to get right.** The owner sees it working at the end of WO2, before
  WO3 joins it to the canvas.

## Decisions for the owner

1, 3 and 4 in the [phase plan](../PLAN.md#decisions-for-the-owner). None of its own. Ruling 5 is
the one most worth a look.

## Status log

| Date | Event |
|---|---|
| 2027-01-01 | Planned, for the owner's review |
| 2027-01-01 | **The owner approved this plan and its four work orders,** in their own words: "Approved, create phase-4 and build 4.1 as recommended." |
| 2027-01-01 | WO1 built and checked by the architect: its tests run again, and the code read against the rulings. Ruling 12 added, as a crop measured on the original would not fit the smaller copy |
| 2027-01-01 | WO2 built and checked by the architect: 42 unit tests and 42 browser tests (14 in each of three engines) run again and passing, and the window opened in a live designer. Waiting for the owner to see it before WO3 |
| 2027-01-01 | **The owner saw WO2 and said "go ahead."** to joining the window to the canvas and the forms. Ruling 13 added |
| 2027-01-02 | WO3 built and checked by the architect. Its 17 unrelated unit test failures were an old drawing module in this worktree: all 85 of those tests pass once it is rebuilt. Two corrections: an image is matched to its settings by folder as well as name, and the size list says what will change. `next`, with 2.7, merged in |
| 2027-01-02 | WO4 and the readability review done, and the review's findings fixed. The full tests found two more faults, both fixed: the online designer's first visit was over its size limit, and a picture added before the XML editor had loaded was written but never declared |
| 2027-01-02 | **The owner asked for undo to be fixed before 1.4** (passed on by the roadmap session: "yes, fix the undo before 1.4, tell phase 4"): undoing a size change must put back the image file as well. It follows in its own pull request |
| 2027-01-02 | **Board test passed.** The owner ran [the sketch](board-test/README.md) on their board and said "images look great too" (passed on by the roadmap session). No favourite dithering method was given, so photos still start on Floyd-Steinberg |
| 2027-01-02 | Merged into `phase-4` ([cblabs-org/u8g2gl#301](https://github.com/cblabs-org/u8g2gl/pull/301)) |
| 2027-01-02 | **Undo fixed** ([WO5](wo5-undo/WORKORDER.md)): undoing a size change in any one file puts back the image, its settings and every element, and redo likewise. The drag timing test, which went over its limit on a busy computer, reads 11 to 13 ms against 16 on a quiet one |
