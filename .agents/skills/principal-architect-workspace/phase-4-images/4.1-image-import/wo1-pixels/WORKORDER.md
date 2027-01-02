---
name: 4.1-image-import-wo1
description: From pixels to an image file, as plain functions
complexity: standard
---

# 4.1 / WO1: from pixels to an image file

**Parent:** [4.1 image import](../PROJECT.md). The owner's approval is in its status log.
**Branch:** `project/4.1-image-import`, already checked out. Commit here. Do not create a branch,
push, or open a pull request.

## Role

You are an execution worker, not the architect. Do what is below. Report anything else you find;
do not fix it.

## Objective

The functions the import window will call: turn RGBA pixels and settings into a finished 1-bit
image, write it as `.xbm`, read pasted C arrays, and read and write the settings file.
Nothing is shown on screen in this work order.

## Boundary

**May change:**
- `cli/src/core/images/`: new files `xbm-write.ts` and `byte-array.ts`, and exports in `index.ts`.
- `designer/src/image-import/`: new folder.
- Tests: `cli/test/` beside the existing image tests, and the designer's unit tests where
  `playwright.unit.config.ts` finds them.

**Must not change:** `png-to-xbm.ts`, `xbm.ts`, `convert-decl.ts`, `png-decode.ts`, the generator,
schema, runtime, goldens, examples, versions, ChangeLog, and every other designer file. No new
dependency.

## Read first

`.agents/rules/`; the `u8g2gl-standards` skill, with its `documentation.md` and `typescript.md`;
`PROJECT.md` rulings 1 to 11; `cli/src/core/images/xbm.ts` and `png-to-xbm.ts` for the house
pattern and the bit order.

## What to build

### In the CLI's core

1. **`writeXbm(name, image: XbmImage): string`.** Standard XBM text: `#define <name>_width`,
   `_height`, then `static const unsigned char <name>_bits[] = { ... }` in lower-case hex, 12 to a line,
   ending in a newline. The same input always gives the same text. `parseXbm(writeXbm(n, i))` equals
   `i`.
2. **`findByteArrays(text): readonly PastedArray[]`.** Every `{ ... }` list of byte literals in a piece
   of C, in order. Each has its identifier if there is one, its bytes, and a size if the text
   gives one: `#define` pairs for its name, `// 'logo', 128x64px` as image2cpp writes it, or a
   `_16x16` style ending on the name.
   - Hexadecimal, `0b` binary, octal and decimal. `PROGMEM`, `U8X8_PROGMEM`, `static`, `const`,
     attributes, `//` and `/* */` comments, and trailing commas.
   - Wider types (`uint16_t`, or a value over 255) give an entry with a `reason`, not a throw.
   - A list of names (an array of pointers) is not a byte array and is left out.
   - Bounded: text over 4 MB is refused with a reason. No regular expression that can backtrack badly on
     hostile input.
3. **`arrayToXbm(bytes, width, height, layout): XbmImage | { reason }`.** Layouts
   `row-lsb` (XBM), `row-msb`, and `column-lsb` (pages of eight rows; each byte a column, lowest
   bit at the top). Too few bytes is a reason naming both counts. Extra bytes are ignored
   and the result says how many.

### In the designer, `designer/src/image-import/`

No DOM, React or browser API in these files.

4. **`import-settings.ts`.** The type and its defaults:
   - `crop` in source pixels (`x`, `y`, `width`, `height`); `width` and `height` of the result;
   - `brightness` and `contrast`, each -100 to 100, 0 for none; `threshold` 0 to 255;
   - `method`: `threshold`, `floyd-steinberg`, `atkinson`, `ordered`;
   - `invert`.

   Also `readSettings(json)` and `writeSettings()`: format version 1, the kept original's file
   name, and a fingerprint of the finished image's size and bytes. A damaged, out-of-range or newer
   file gives a reason, never a partly used result. Write keys in a fixed order.
5. **`resample.ts`.** Crop, composite on white, convert to grey with the same Rec. 601 weights as
   `png-to-xbm.ts`, and resize by averaging the source area each result pixel covers, weighted for part
   pixels. Enlarging repeats the nearest pixel. Use typed arrays. A 4000 by 3000 picture to 128 by 96
   should take well under a second in Node; report the time.
6. **`reduce.ts`.** Brightness, then contrast, then threshold or dithering, giving an `XbmImage`
   whose set bits are lit. **Bright lights up** unless `invert` is true. Transparent areas are never
   lit by `threshold`, whether inverted or not: carry an average alpha through the resize, and
   treat under half as transparent in all four methods. The ordered matrix is 4 by 4 Bayer.
   Atkinson spreads six eighths of the error. Errors spread left to right, top to bottom.
7. **`guess.ts`.** From the pixels, the starting settings (rulings 4, 5 and 7): whether to invert, the method,
   and the size fitted to the display without enlarging, at least 1 by 1.
   - Flat art (most pixels near a few tones, or a transparent background) starts on threshold,
     otherwise Floyd-Steinberg.
   - Flat art that is dark on a light or transparent ground starts inverted, so the drawing lights up.
   - A photo starts not inverted.
8. **`flashBytes(width, height)`:** `ceil(width / 8) * height`.

## Tests

Everything in WO1's "Done when" in `PROJECT.md`, and also: a picture of one colour; a one-pixel
picture; transparency with and without invert; every number outside its range. Expected
pixels are written out by hand or derived independently, not copied from the code's own output.

## Checks before you report

`npm run lint` and the image tests in `cli/`; `npm run typecheck` and the new unit tests in
`designer/`; `node scripts/check-source-headers.mjs`; `git status` shows only files in the boundary. Do not run
the full suites. Commit in sensible steps, each message ending with:

`Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`

Keep the owner's email address out of everything. Temporary files go in your scratchpad.

## Completion Report

### Built

- `cli/src/core/images/xbm-write.ts`: `writeXbm()`.
- `cli/src/core/images/byte-array.ts`: `findByteArrays()` and `arrayToXbm()`. Both new files are
  exported from `index.ts`.
- `designer/src/image-import/`: `import-settings.ts` (type, `defaultSettings`, `readSettings`,
  `writeSettings`, `fingerprint`, `flashBytes`), `resample.ts` (`resample`, `cropFits`, `greyOf`),
  `reduce.ts` (`reduce`), `guess.ts` (`guessSettings`).
- Tests: `cli/test/images/xbm-write.test.ts`, `byte-array.test.ts`, and
  `designer/test/unit/image-import.test.ts`.

### Decisions

- Text over 4 MB (counted in characters) gives one entry with a `reason` and no bytes, which fits
  the required array return type.
- An unusable list (wider type, including `int`, or a value that is not a byte) has no bytes. A
  list holding any name, cast or macro is left out. Each inner list of a 2D array is its own entry
  under the outer name. Names over 256 characters are dropped, to keep the scan linear.
- `arrayToXbm` clears unused bits at the end of each row, in all layouts, and returns `extraBytes`.
- `writeXbm` turns characters C does not allow in a name into `_`.
- Transparent pixels (average alpha under 128) are unlit in all four methods, and take no part in
  error diffusion. Invert flips opaque pixels only, after dithering.
- Floyd-Steinberg uses `png-to-xbm.ts`'s rounding rule. Ordered dithering spreads its cutoffs
  over the whole grey range, centred on the threshold.
- Contrast uses the usual `259(c+255) / 255(259-c)` factor about 128.
- Flat art: at least 85% of opaque pixels within 12 levels of three tones, or at least half the
  border transparent. "Light ground" is a border median of 128 or more, and something must be
  over 48 levels darker than it, so a plain white picture is not inverted.
- The settings file is refused for unknown keys too. `original` must be a bare file name. Sizes
  are limited to 50 million pixels (`MAX_PIXELS`).
- `resample` throws `RangeError` for a crop outside the picture; `cropFits()` lets the window check
  a saved crop against its original first.

### Checks

- `cli`: `npx vitest run test/images test/architecture`, 136 passed. `tsc -p tsconfig.test.json`
  clean; ESLint on `src/core/images` and `test/images` clean. `npm run lint` fails on one error
  outside the boundary (below).
- `designer`: `npm run typecheck` clean; `image-import` unit tests, 30 passed.
- `node scripts/check-source-headers.mjs`: 0 findings (it covers the C++ only).
- Resize, 4000 by 3000 to 128 by 96 in Node: 84 to 123 ms over three runs.

### Found outside the boundary, not changed

- `cli/src/core/generator/report/features.ts:43`: `'isHybrid' is defined but never used`, which
  makes `npm run lint` fail before it reaches `tsc`.
