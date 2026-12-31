# C-4: align to the display, resize from the centre, save a picture

**Status: built 2026-12-30, in review.**
**Roadmap:** project 1.4 of [phase 1](../../../../ROADMAP.md#phase-1-canvas-essentials), the last one in this session's scope.
**Branch:** `u8g2gl-c4/align-resize-png`, one pull request into `next`, merge commit.
**Ships:** designer only, in CLI 1.1.0. The runtime and the schema do not change.

## What someone will be able to do

| Command | How | What it does |
|---|---|---|
| Align one element | The align buttons, with one element selected | Lines it up with an edge or the centre of the display |
| Resize from the centre | Alt + drag a handle | Both sides move, and the middle stays |
| Save a picture | **View**, **Save as PNG**, then 1×, 4× or 8× | Downloads the screen as an image |

## Where we start from

- **The align buttons need two elements.** With one selected they are all disabled.
- **A handle moves one edge** and leaves the opposite one. Shift keeps the shape's
  proportions. Alt does nothing on a handle; Alt + drag elsewhere on an element copies it.
- **A centred element can't be resized on that axis on the canvas**: it refuses, because
  moving one edge would move its middle.
- **`u8g2gl render` makes PNGs** from the command line, two colours, 4× by default, named
  after the screen. The designer has no way to save one. The online designer has no
  command line at all.

Read from the source on 2026-12-30.

## Rulings

### Align
1. **One selected element aligns to its surroundings; two or more align to each other**,
   as now. The buttons' tooltips say which. Distribute still needs three.
2. **It writes positions as plain numbers**, by the rules a drag uses. It doesn't write
   `hcenter`, so the element can still be dragged. An element that is bound or
   calculated, or already centred by an attribute, refuses with the reason.
3. **Uneven space rounds to a whole pixel**, as aligning several does.
4. **A locked element isn't moved**, and one undo takes an align back.

### Resize from the centre
5. **Alt, held or let go during the drag, takes effect at once**, as Shift does. With both,
   the shape keeps its proportions about its middle.
6. **Both edges move by the same whole number of pixels**, so the size changes by two at a
   time and the middle never drifts by half a pixel.
7. **A centred element can be resized this way**: only its size is written, and it stays
   centred. Dragging a handle without Alt still refuses, and the reason now suggests Alt.
8. **It covers box handles, and the ends of horizontal and vertical lines.** The points of
   sloping lines and triangles, and an arc's angles, have no opposite edge, so Alt does
   nothing there.
9. **Only the dragged edge snaps to guides.**

### Save a picture
10. **The picture is the frame the canvas shows**: its sample set, its moment in an
    animation, and the focus while Preview input is on. There are no grids, rulers,
    outlines or handles in it.
11. **It has the same colours and format as `u8g2gl render`**: two colours, whole-number
    scaling, no smoothing. A test compares the two, pixel by pixel.
12. **It is written from the display's own buffer**, not read back from the page, because
    some browsers' privacy settings alter what a page reads back.
13. **It is a download named after the screen**, such as `main.png`, on both the local and
    the online designer. Nothing is written to the project.
14. **It is disabled while the canvas is showing an old frame** because of errors.

## Work orders

In order, in one worktree.

### WO1: align one element
- Rulings 1 to 4, and decision 1.
- **Done when** each of the six buttons puts one element of every kind in the Palette on
  the right pixels, and undo restores the text.

### WO2: resize from the centre
- Rulings 5 to 9.
- **Done when** the middle stays put for every resizable element, with Shift and without,
  and pressing or releasing Alt in mid-drag gives the same result as holding it throughout
  or not at all.

### WO3: save a picture
- Rulings 10 to 14, and decision 2.
- **Done when** the downloaded file's pixels are those of `u8g2gl render` for the same
  screen, in the three engines and on the online designer.

### WO4: documentation, and the end of the phase
- `docs/ui_spec.md` §8, `docs/reference/designer-keys.md`, `ChangeLog`.
- The tutorials' screenshots, if decision 3 is yes.
- A check of the roadmap's "done when": lay out, rearrange and correct a screen without
  touching the XML. Anything that can't be done is reported, not built.

### Boundary
Files under `designer/`, `docs/` and `ChangeLog`. Nothing in `src/`, `cli/` or the schema.
Anything that needs more stops and is reported. Project 1.5 runs beside this one in its own
session and also edits `ChangeLog`, so a conflict there is expected and small.

## Checks before the pull request
- Unit tests for the text each align and resize writes, and for the PNG's bytes.
- Browser tests in the three engines; by hand, each command once on the production build.
- The full local suite once, on the finished branch, and the first download against its
  1,300,000-byte limit (1,261,218 now).

## Risks
- **Alt + drag on Linux.** Some desktops use it to move the window, so the browser never
  sees it. Alt + drag to copy already has this problem. The property panel is the way round.
- **The tutorials' screenshots** are about 150 files, so they make a large pull request.
  They would go in a commit of their own.

## Decisions, all as recommended (owner, 2026-12-30)
1. **What one element inside a container aligns to.** Recommended: its container, and the
   display when it isn't in one. Aligning to the display could push it out of its container,
   where it would be cut off and reported as an error. The alternative is always the
   display, which is the roadmap's wording.
2. **Elements hidden with the eye, in a saved picture.** Recommended: they are drawn,
   because the picture shows what the device will show, and the designer already promises
   that this hiding never leaves it. The menu entry would say so when something is hidden.
   The alternative is to leave them out, so the picture matches the canvas.
3. **The tutorials' screenshots.** They don't show the buttons added in this phase.
   Recommended: take them again at the end of this project, once the toolbar has stopped
   changing. The alternative is to leave them for later.

## Status log

| Date | Entry |
|---|---|
| 2026-12-30 | C-3 merged into `next` ([pull request 260](https://github.com/cblabs-org/u8g2gl/pull/260)). Plan written. Not approved yet. |
| 2026-12-30 | Owner: "Approve the plan". All three recommendations stand. This approval covers C-4 only. |
| 2026-12-30 | **WO1 to WO4 done.** The saved picture equals `u8g2gl render`'s in the three engines on the online designer. 43 tutorial images changed, each looked at. A circle, ellipse or arc grows about its own centre rather than its box's, so a partial arc stays on its pivot. |
| 2026-12-30 | **The phase's "done when", for the canvas:** on the production build a screen was laid out from empty, rearranged, corrected and grouped by mouse, keys and buttons alone, and passed `validate`. No gap found that needs the XML. The website's page is project 1.5's. |
| 2026-12-30 | **Full local suite done.** It found one fault, an extra redraw of the align toolbar, now fixed; the unit and end-to-end suites were rerun after it. Only the font determinism test fails, from this worktree's long path. First visit: 1,262,625 bytes of 1,300,000, 1,407 more than after C-3. |
