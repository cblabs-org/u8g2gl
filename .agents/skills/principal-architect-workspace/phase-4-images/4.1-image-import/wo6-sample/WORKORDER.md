---
name: 4.1-image-import-wo6
description: The imported pictures design as a sample in the online designer and an Arduino example
complexity: standard
---

# 4.1 / WO6: imported pictures, as a sample

**Parent:** [4.1 image import](../PROJECT.md). The owner, 2027-01-02, after seeing the board test (passed on by
the roadmap session): "They should also be a sample app".
**Branch:** `project/4.1-pictures-sample`, in this worktree. Commit here. Do not push or open a pull request.

## What to make

The [board test](../board-test/README.md)'s design as a sample, done as 2.8 did with Gauges (`git log` for
`examples/08_Gauges`; `test/samples/README.md` has the steps):

1. **`test/samples/pictures/`**: `project/`, `board.md`, `picture.png`. Two screens: the logo, the landscape and the
   pasted C array; then the landscape in all four methods. The sketch changes screen every 8 seconds and needs no controls. Tidy the
   layout if that makes it look better, but keep what it shows.
2. **The kept originals and their settings**, so that *Adjust image…* works on the logo and every landscape. The files must be the import's own, not imitations: draw the source pictures with a
   program ([`pictures.mts`](pictures.mts) made the board test's; its paths need changing), then bring them in through the real import window with Playwright,
   choosing each method there. Choose source pictures small enough (about 320 pixels) to keep the originals
   light; say what they weigh. The C array has no original, as in the import itself. Use only our own pictures.
3. **The online designer's list**, after Gauges: id `pictures`, name "Imported pictures", and one line of description
   in the style of the others. It loads only when opened.
4. **`examples/11_ImportedPictures`**, written by `scripts/examples.mjs`, never by hand. Numbers 9 and 10 are taken on
   another branch, so 11 is deliberate. Where a test or comment assumes numbers run on, make the smallest honest change.
5. **The usage counter**: `SAMPLES` in `services/events/src/event-list.ts`, and whatever checks it against the list.
6. Every test and document that lists the samples or examples: `grep` for `08_Gauges` and `'gauges'`. Add a
   sentence in `docs/reference/importing-pictures.md` pointing to the sample.

## A known trap

`projectFiles()` in `designer/scripts/static-assets.ts` reads every file as UTF-8, and the sample's JSON maps a path to text
(`designer/src/static/static-start.ts`). A PNG original would be **corrupted silently**. Carry binary files
properly, for example as base64 in a separate `binary` map, by the existing way of writing bytes to the
project. Follow every route a sample's files take: opening it, *Save* as a ZIP or folder, and a reload.

The online designer's first visit is 1,297,979 bytes against a limit of 1,300,000, so add almost nothing to the first
load. **Do not raise the limit.** If it does not fit, stop and report the number.

## Boundary

**May change:** what is listed above, their tests, `ChangeLog` (1.4.0 entry), and this folder. **Must not change:** the
runtime, schema, generator, versions, the import's own source, or other examples' files. If *Adjust image…* does not work
on the sample in the online designer, report why; don't work around it.

Lists shared with phase 3 (samples, examples) will meet theirs at a later merge: keep each addition on its own line where the style allows.

## Read first

`.agents/rules/`; the `u8g2gl-standards` skill, with `typescript.md` and `documentation.md`; `docs/reference/importing-pictures.md` and `project-files.md`.

## Tests

- In the online designer: open the sample; no Problems; the kept original decodes and has the same bytes as the file in the repository; *Adjust image…* opens on
  the landscape with its kept settings; choose another method and save; the image changes. Run it in Chromium, Firefox and WebKit.
- The sample's originals, run again through the import's own code with their kept settings, give its `.xbm` files byte for byte.
- `picture.png` matches what `u8g2gl render` draws, as for the other samples.

## Checks before you report

`npm run typecheck` in `designer/` and the tests you touched; `node --test scripts/*.test.mjs`; `node scripts/examples.mjs --check`; the events service's
tests; `npm run build:static-e2e`, then the static sample, `image-import` and `bundle-size` tests. Compile the example for
`esp32:esp32:nano_nora` with the Arduino IDE's `arduino-cli`, using a library folder of your own in your scratchpad
(`phase-2-palette/arduino-sketches.sh` shows how). Do not run the full suites. Another test run is using this computer:
**run one browser suite at a time**, and do not raise a timeout to make a test pass. `node_modules`, `cli/dist` and `build-wasm` here are copies, ready
to use; do not rebuild the Wasm. `git status` shows only files in the boundary. Commit messages end with:

`Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`

Keep the owner's email address out of everything. Never touch `~/Documents/Arduino`, except to read the U8g2 library. Temporary files go in your
scratchpad.

## Completion Report

**Done, 2027-01-02.** Nothing was pushed.

**Built**

- `test/samples/pictures/` (project, `board.md`, `picture.png`). The first screen's three things are now spaced
  evenly; it shows what the board test showed. The landscape image is called `landscape` there, not `photo`.
- `pictures.mts`, rewritten: draws the two 320x320 sources and brings every image in through the designer's own
  windows in headless Chromium (`u8g2gl design` on a scratch project), then replaces the sample's `images/`.
- The chooser entry `pictures`, `examples/11_ImportedPictures`, the events list, tests, documents and ChangeLog.
- The trap: a sample's JSON now has a `binary` map (base64) beside `files`, for whatever is not UTF-8.
- An example's number is now read from its folder's name, not counted.

**Weights**

- Originals: `logo.png` 3,846 bytes; the landscape 14,504 bytes, kept five times (each image keeps its own);
  settings about 300 bytes each. About 78 KB in all.
- `samples/pictures.json`: 123,843 bytes, 23,515 gzipped, fetched only when the sample opens.
- First visit: 1,297,611 bytes Brotli, limit 1,300,000.
- Compiled for `esp32:esp32:nano_nora`: 401,978 bytes of flash, 59,268 bytes of global RAM.

**Checks**

- `npm run typecheck`: clean.
- Unit (`sample-pictures`, `demo-generate`, `render-command`): all passed; each original and its settings give
  its `.xbm` byte for byte.
- `node --test scripts/*.test.mjs`: 267 of 267. `examples.mjs --check`: current, 9 examples.
- Events service: 127 of 127 (after `npm run build`, with `node_modules` copied from the main checkout and
  removed afterwards: this worktree had none).
- `check-host-seam`: clean.
- Static (`sample-pictures`, `image-import`, `bundle-size`, `static-designer`, `policy`, `demo-download`), one
  browser at a time: Chromium 36 passed; Firefox 34 passed, 2 skipped; WebKit 34 passed, 2 skipped (the folder
  test and the size measurement are Chromium's alone).
- The example compiled with the Arduino IDE's `arduino-cli`. It has not been run on a board.

**Not covered.** The designer has no way to save an opened sample into a folder, so the routes are opening, the
ZIP downloads and a reload. The ZIP compared was *Download .zip with generated code*; *Download Arduino sketch*
takes its files from the same `projectFiles()` but was not unpacked.
