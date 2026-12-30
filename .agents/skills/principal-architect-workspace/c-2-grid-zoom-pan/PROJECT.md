# C-2: grid, zoom and pan on the canvas

**Status: APPROVED 2026-12-30. In progress.**
**Roadmap:** project 1.2 of [phase 1](../../../../ROADMAP.md#phase-1-canvas-essentials).
**Branch:** `u8g2gl-c2/grid-zoom-pan`, one pull request into `next`, merge commit.
**Ships:** designer only, in CLI 1.1.0. The runtime and the schema do not change.

## What someone will be able to do

| Input, with the pointer or the keyboard on the canvas | What it does |
|---|---|
| ⌘ or Ctrl + scroll, or a trackpad pinch | Zoom in or out about the pointer |
| `+` and `-` | Zoom in and out one step |
| `0` | Fit the display to the panel |
| Space + drag, or middle-button drag | Pan |
| Scroll | Pan, as now |

A new **View** menu on the canvas toolbar has every one of these, and switches for
the **pixel grid**, the **tile grid** (8 pixels) and the **rulers**. The Zoom
dropdown stays.

## Where we start from

- **Zoom exists only as a dropdown**: fit, 1×, 2×, 3×, 4×, 6× and 8×. It starts at
  fit on every load, and nothing remembers it.
- **Panning exists only as scrollbars**, once the display is larger than the panel.
- **There are no grids, no rulers and no View menu.** `docs/ui_spec.md` §8 describes
  zoom about the pointer, space-drag and both grids as if they were built, and §5
  puts the zoom in the status bar, where it isn't.
- **The pointer's place is worked out from the display's box on the page**, so
  selecting, dragging and snapping should stay right at any zoom or scroll position.

Read from the source. Tried on 2026-12-30 on a small test page with the canvas's
layout, headless, in Chromium 156, Firefox 157 and WebKit 27.2: a Ctrl+scroll reaches
the canvas and can be kept from zooming the page; the plain keys arrive; and every
edge of a display larger than the panel can be scrolled to. A real trackpad pinch was
not tried.

## Rulings

1. **The zoom steps are the dropdown's**: 1, 2, 3, 4, 6 and 8×. Whole numbers only,
   since a fractional zoom draws some pixels wider than others. A key press or one
   notch of a wheel is one step; small trackpad movements add up to one.
2. **Zooming keeps the pixel under the pointer where it is.** With the keys and the
   menu it keeps the centre of the panel. Where the display is smaller than the
   panel it stays centred, so there the pointer has no effect.
3. **Panning moves the view only as far as there is display to see.** A display that
   fits does not move, so it can't be lost off the edge.
4. **Panning never edits or selects.** While Space is held the cursor is a hand and a
   press pans, over an element too. Pressing Space in the middle of a drag does
   nothing, and zoom is ignored until the drag ends.
5. **Zoom, pan, the grids and the rulers also work during the input preview.** None
   of their keys is one of the preview's. A text field, the XML editor and a dialog
   keep theirs.
6. **The grids and rulers are drawn round and over the picture, never in it**, so
   test runs, saved frames and the lit-pixel count are unaffected.
7. **The pixel grid shows at 4× and above**, as the specification says. Below that the
   lines would hide the pixels. The menu says so when it is on but not showing.
8. **The tile grid shows at any zoom**, in a stronger line, and lines up with the
   display's top left. A widget shown on its own is measured from its own top left,
   and its tile grid says nothing about where the tiles fall once it is placed.
9. **Rulers** run along the top and left of the display in device pixels, with a
   mark for each tile and numbers as often as they fit. They mark the pointer's
   position and the extent of the selection. They stay in view when the display is
   scrolled.
10. **The designer remembers** the zoom and the three switches in this browser, for
    every project, as it remembers Outlines. The specification puts view state in a
    `.u8g2gl-editor.json` file, which was never built; it will be corrected to say
    what the designer does.
11. **The status bar shows the zoom**, and the pointer's pixel while it is over the
    display.

## Work orders

In order, in one worktree: they share `canvas-view.ts` and `canvas-panel.tsx`.

### WO1: zoom and pan
- One module for the zoom steps, the fit and where to scroll after a zoom, tested
  without a browser. The panel's zoom state moves out of the component so the keys,
  the menu, the wheel and the dropdown share it.
- Wheel, pinch, keys, Space-drag and middle-drag; the View menu; remembering the
  zoom; the zoom in the status bar. Rulings 1 to 5, 10 and 11.
- **Done when** the pixel under the pointer stays there through a zoom in and out, in
  the three engines; and an element can be selected, dragged, resized and nudged
  after any mix of zooming and panning.

### WO2: the grids
- Both grids, their switches and their memory. Rulings 6 to 8.
- They are one small repeated tile, not a second full-size canvas. The largest
  display in the catalogue at 8× on a high-density screen already needs a very large
  overlay, and doubling it would cost memory. It also keeps the grid out of what is
  redrawn as an element is dragged.
- **Done when** lines fall exactly on pixel edges at every zoom and at screen
  densities of 1, 1.5 and 2, and the drag timing test still passes.

### WO3: rulers and documentation
- The rulers. Ruling 9. Fit allows for the space they take.
- `docs/ui_spec.md` §5, §8 and §15, `docs/reference/designer-keys.md`, `ChangeLog`.
- **Done when** every command has a menu entry, all are documented, and the marks
  agree with the status bar's figures at every zoom.

### Boundary
Files under `designer/`, `docs/` and `ChangeLog`. Nothing in `src/`, `cli/` or the
schema. Anything that needs more stops and is reported.

## Checks before the pull request
- Unit tests for the steps, the fit, the scroll position and the ruler's numbering.
- Browser tests in the three engines, at screen densities of 1 and 2.
- By hand in the running designer: each command once, on 128×64 and 256×64 displays.
- The full local suite once, on the finished branch, and the first-download size
  against its 1,300,000-byte limit.

## Risks
- **Safari's trackpad pinch.** Safari may report a pinch in its own way. It will be
  handled, but the test browsers can't pinch, so it needs a try by hand on a Mac.
- **The toolbar is getting full.** The View menu adds one button. Moving Outlines and
  Layout only into it would win space back, but moves things people know, so it is
  not included.
- **Middle-drag** has its own meaning in some browsers (automatic scrolling, or paste
  on Linux). It is stopped on the canvas; if that fails anywhere, it is left out
  there and Space-drag remains.

## Decisions for the owner
1. **Zoom keys.** Recommended: plain `+`, `-` and `0`. The alternative, ⌘ or Ctrl
   with the same keys, is what desktop drawing tools use, but it would take the
   browser's own page zoom away whenever the canvas has the keyboard, and some
   people need that to read the page.
2. **What is on at first.** Recommended: the pixel grid on, the tile grid and rulers
   off. The grid helps most people at once; the rulers take room from the display.
   The alternative is everything off, so the canvas looks as it does now.
3. **How far to zoom.** Recommended: stop at 8×, as the specification says. A 16×
   step would suit single-pixel work, but on a large display it needs a different way
   of drawing the overlay. The bitmap painter (3.3) is the better place for it.

## Status log

| Date | Entry |
|---|---|
| 2026-12-30 | C-1 merged into `next` ([pull request 257](https://github.com/cblabs-org/u8g2gl/pull/257)). Plan written. Not approved yet. |
| 2026-12-30 | **Owner approved the plan.** Asked "Do you approve the plan for project 1.2, grid, zoom and pan, so I can start building it?", the owner replied, verbatim: "Approve the plan". The three decisions stand as recommended: plain zoom keys, the pixel grid on at first with the tile grid and rulers off, and 8× as the largest zoom. This approval covers C-2 only. |
| 2026-12-30 | `next` with C-1 in it passed the full CI run on the draft pull request into `main`. |
| 2026-12-30 | **WO1 done.** Zoom by wheel, pinch, key, menu and dropdown; panning; the status bar. Choosing a zoom now keeps the middle of the view, so four older tests that relied on the display starting at the left edge scroll there first. Safari's pinch is tested by its events only. |
| 2026-12-30 | **WO2 and WO3 done, in one commit.** The grids are two canvases one pixel thick, stretched over the frame, rather than a repeated tile: as small, and each line is placed exactly. **One addition to the plan:** where a zoom was not a whole number of screen pixels (5× at 150% scaling, say), the browser drew the display's pixels at uneven widths, and no grid could match them. Each display pixel is now drawn as a whole number of screen pixels. Nothing changes at densities 1 and 2. The lines are compared with the drawn pixels' edges in screenshots, at densities 1 and 2 in the three engines and at 125% and 150% in Chromium started with that scaling (Playwright's emulation of it rounds differently from a real screen). |
| 2026-12-30 | **Hand trial and full local suite done.** Every command on the production build served by the built CLI, on 128×64 and 256×64 displays: no console errors, and the project files unchanged. The suite found one defect, the grid being made where there is no page (the frame comparison tests), and the trial another, the View button being narrower than its label; both fixed, and the unit suite, the size check and the canvas's browser tests rerun. The font determinism test fails only from this worktree's long path; `cli/` is unchanged. First visit: 1,256,170 bytes of 1,300,000, 2,869 more than after C-1. |
