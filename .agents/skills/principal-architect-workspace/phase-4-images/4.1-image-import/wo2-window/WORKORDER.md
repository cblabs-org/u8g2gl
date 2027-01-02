---
name: 4.1-image-import-wo2
description: The import window, from a file or pasted text to a finished image
complexity: standard
---

# 4.1 / WO2: the window

**Parent:** [4.1 image import](../PROJECT.md). The owner's approval is in its status log.
**Branch:** `project/4.1-image-import`, already checked out. Commit here. Do not create a branch,
push, or open a pull request.

## Role

You are an execution worker, not the architect. Do what is below. Report anything else you find;
do not fix it.

## Objective

A window that takes a picture or a pasted C array, lets someone crop, size and adjust it while
seeing the finished pixels, and hands back a result. It writes nothing. WO3 opens it from the
canvas and the forms, and writes the files.

## Boundary

**May change:** `designer/src/image-import/` (new files, its own CSS file, and WO1's files if a
defect is found); `designer/src/test-hooks.ts`, to open the window in the test build only; new unit tests
in `designer/test/unit/`; one new browser spec, `designer/e2e/image-import.spec.ts`; the one line or two
that mount the window where `ReplaceDialog` is mounted, and the workspace field it observes.

**Must not change:** the canvas, clipboard, panels, forms, schema, CLI, runtime, goldens, versions,
ChangeLog, or any other dialog. No new dependency.

## Read first

`.agents/rules/`; the `u8g2gl-standards` skill with `typescript.md` and `documentation.md`;
`PROJECT.md`, all rulings; WO1's Completion Report and the four files it built;
`ui/replace-dialog.tsx` and `ui/use-modal.ts` for how a dialog is made here; `styles.css` for
its colours and both themes.

## What to build

1. **Reading a picture.** `createImageBitmap(blob, { colorSpaceConversion: 'none',
   premultiplyAlpha: 'none' })`, which reads PNG, JPEG, BMP and GIF in the three engines.
   - Go by the file's first bytes, not its name. Say so for anything else, including SVG and WebP.
   - Read the size from the header and refuse over `MAX_PIXELS` **before** decoding.
   - A photo's orientation is respected.
   - Say when a GIF has more than one frame: only the first is used.
2. **The working copy** (ruling 12). At most 1024 pixels on the long side, never enlarged, made by
   averaging, with transparency kept and no colour bleeding from transparent pixels. Everything after works from
   it. Provide it as PNG bytes too, for WO3 to keep. A PNG made this way has no camera details:
   a test checks that.
3. **Altered pixels.** Draw a known pattern, read it back, and if it differs, explain that the
   browser's tracking protection changes pictures, and stop.
4. **The window.** A modal titled *Import a picture*, or *Adjust image* when given settings.
   - **Left:** the picture, with a crop box that can be dragged and resized, and its four numbers.
   - **Right:** the finished image in the display's look, lit on dark. Enlarged by a whole number,
     and beside it at one image pixel to one screen pixel. Under it: `64×64, 512 bytes of flash`.
   - **Controls:** width and height with a link button; *Fit the display*; the method, as four
     labelled choices; threshold, brightness, contrast, each a slider with a number; *Invert*;
     *Reset*; the name; *Keep the original, to adjust it later*, ticked, with a line saying what
     is kept and where.
   - Threshold stays enabled for every method, because all four use it.
   - A result larger than the display is allowed, with a note.
   - **Add** (or **Save** when adjusting) and **Cancel**. Escape cancels.
5. **A pasted array.** The same window without crop, brightness, contrast, threshold or method: a choice
   of array if there are several, width, height, the three layouts by plain names, and Invert. An
   array's `reason`, or too few bytes, shows in place of the preview and disables **Add**. Its
   pixels are never resampled. There is no original to keep.
6. **The name.** From the file or the array, made valid by the same rule the file chooser uses for
   a declared name. Names already taken are passed in; a clash is shown and disables **Add**.
7. **The result,** handed to a callback: the name, the `XbmImage`, and, when the original is kept, the
   PNG bytes and the `SettingsFile`. Cancel hands back nothing.

## House rules for this window

- Keyboard alone must do everything. `use-modal.ts` only stops at links, buttons, inputs and text
  areas: use those, and no `select`. The crop's numbers are its keyboard route.
- Every control has a visible label. Changes to size and cost are announced politely, not on every
  slider step.
- Recompute at most once a frame. Nothing may block the page for more than about 100 ms after the
  picture is read. If making the working copy takes longer, do it in slices with a *Reading…* line.
- Plain British English on screen, in the designer's own tone. It works in both themes and at 1024
  by 700 without the page scrolling.
- Close every `ImageBitmap`, and drop large buffers when the window closes.
- State lives in a plain model with no React, so that it is unit tested. The component only shows it.

## Tests

- **Unit:** the model, the names, the working copy's averaging and transparency, and refusals.
- **Browser, in Chromium, Firefox and WebKit:** each of the four formats; a rotated JPEG; an
  animated GIF; a 4000 by 3000 photo, with the longest block of the page measured; a whole import
  by keyboard alone; a pasted array in each layout; Cancel leaves no result; **the preview
  canvas's pixels, read back, equal the result's bytes**; and adjusting with the saved settings and
  copy gives the identical image.
- Make test pictures in code or with the page's own canvas. Commit no photograph. A small hand-made
  file is fine where a canvas cannot write the format.

## Checks before you report

`npm run typecheck`, the new unit tests, `npm run build:e2e`, and the new browser spec in all three
engines. Do not run the full suites. `git status` shows only files in the boundary. Put three
screenshots in your scratchpad, and give their full paths: a photo, a logo, and a pasted array.
Commit in sensible steps, each message ending with:

`Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`

Keep the owner's email address out of everything. Temporary files go in your scratchpad.

## Completion Report

*Filled in by the worker: what was built, how WO3 opens it, decisions made, test counts for each
engine, the longest block measured, and anything found outside the boundary.*

**Done, 2027-01-01.** All seven items are built. Nothing in the designer opens the window yet.

### What was built, in `designer/src/image-import/`

| File | What it holds |
|---|---|
| `image-import.ts` | The request, the result, and whether the window is open |
| `picture-header.ts` | Format and size from the first bytes; GIF frame count |
| `read-picture.ts` | The altered-pixel check, decoding, reading in tiles |
| `working-copy.ts` | The 1024-pixel copy, averaged with opacity as weight |
| `copy-png.ts` | The copy as PNG, written from the pixels |
| `import-model.ts` | State without React: sizes, crop, name, pasted arrays |
| `image-import-dialog.tsx`, `crop-stage.tsx`, `preview.tsx`, `fields.tsx`, `.css` | The window |

Outside the folder: two lines in `ui/app.tsx`, and `Workspace.imageImport`.
`test-hooks.ts` needed no change, as the tests open the window through the workspace it already
publishes. No WO1 file changed.

### How WO3 opens it

```ts
workspace.imageImport.open({
  source,            // { kind: 'picture', file: Blob, fileName? }
                     // { kind: 'text', text }
                     // { kind: 'adjust', name, original: Uint8Array /* the PNG */, settings: SettingsFile }
  display,           // { width, height }
  takenNames,        // declared image names; not consulted when adjusting
  onResult,          // ({ name, image, original?: { png, settings } }) => void
});                  // false if the window is already open
```

- `onResult` is called once, on **Add** or **Save**. Cancel and Escape call nothing.
- Write `original.png` to `images/originals/<original.settings.original>`, and
  `writeSettings(original.settings)` beside it.
- Read a settings file with `readSettings()` and give the whole `SettingsFile` to `adjust`.
- Left to WO3: asking before a hand-edited image is replaced (ruling 3), files that exist but are not
  declared, and what happens to a kept original when **Keep** is unticked while adjusting (the result
  then has no `original`).

### Decisions

1. **The kept PNG is written and read by our own code** (`CompressionStream`, and core's `decodePng()`
   when adjusting), not by a canvas. A canvas rounds half-transparent colours, so adjusting would not
   have given the identical image.
2. **An image is at most 1024 by 1024,** typed or pasted, so that the window cannot be made to stall.
3. **Fit the display** may enlarge a small crop. The starting size never does (ruling 7).
4. **A linked size follows a changed crop** into the display, or into the size last chosen.
5. **The name is read-only when adjusting,** as a new one would be a rename.
6. **The starting name** is the file chooser's `derivedName()`, so it is not one already taken; a typed
   clash disables Add. An array named `logo_bits` starts as `logo`.
7. **Reset** goes back to how the window opened, leaving the name and the Keep tick.
8. **1:1 means one image pixel to one device pixel,** so it is small on a high-density screen.
9. The altered-pixel check runs only when a picture is read through a canvas. Adjusting does not use one.

### Checks

- `npm run typecheck`: passes. `node scripts/check-source-headers.mjs`: no findings.
- Unit, `playwright test --config playwright.unit.config.ts image-import`: 42 passed (12 new, 30 of WO1).
- `npm run build:e2e`: passes.
- `image-import.spec.ts`: 14 tests, all passing in Chromium, Firefox and WebKit, run twice over
  (84 passed). The full suites were not run.

### Longest block, 4000 by 3000 JPEG (ms, two runs on the final code)

| Engine | Page idle | Reading | Using the controls | Add | Ready after |
|---|---|---|---|---|---|
| Chromium | 6 | 44 | 41-43 | 17-22 | 1.1 s |
| Firefox | 7-8 | 35-38 | 12-14 | 9 | 0.5 s |
| WebKit | 10 | 53-75 | 17 | 15-16 | 0.9 s |

Playwright's role queries themselves block Firefox for about 200 ms on this page, so the test waits
for readiness with a plain selector.

### Found, not changed

- The work order says **both themes**, but `styles.css` has only the dark one. The window uses its
  colours.
- A file dropped on the open window would still make the browser leave the designer (ruling 13, WO3).
- For a moment after a window resize the designer behind the dialog measures 96 px larger than the
  window each way. The layout test waits for it to settle.
