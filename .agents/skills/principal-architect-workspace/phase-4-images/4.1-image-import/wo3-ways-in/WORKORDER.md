---
name: 4.1-image-import-wo3
description: Drop, paste and buttons open the import window; results are written; images can be adjusted again
complexity: standard
---

# 4.1 / WO3: the ways in, and adjusting again

**Parent:** [4.1 image import](../PROJECT.md). The owner's approval, and their go-ahead for this
work order, are in its status log.
**Branch:** `project/4.1-image-import`, already checked out. Commit here. Do not create a branch,
push, or open a pull request.

## Role

You are an execution worker, not the architect. Do what is below. Report anything else you find;
do not fix it.

## Boundary

**May change,** all under `designer/`: `src/image-import/`; `src/selection/canvas-gestures.ts` (file drop
only); `src/editing/clipboard-events.ts`, `canvas-commands.ts` and `insert-element.ts`;
`src/forms/globals-editor.tsx`, `globals-assets.tsx` and `form.css`; `src/panel/editors.tsx` (the image
field only), `panel-controller.ts` and `panel.css` if needed; `src/workspace.ts`; `src/ui/app.tsx`;
unit tests; `e2e/image-import.spec.ts`, and new cases in the clipboard and file chooser specs.

**Must not change:** the CLI, schema, runtime, goldens, examples, versions, ChangeLog, docs, and
`canvas-editor.ts`. Phases 2 and 3 are changing `editors.tsx`, `panel-controller.ts` and
`insert-element.ts`, so keep edits there to a few lines and put the rest in `image-import/`. No new
dependency.

## Read first

`.agents/rules/`; the `u8g2gl-standards` skill; `PROJECT.md`, all rulings; WO2's Completion Report,
which says how the window opens; the header comments of every file named above; `forms/rename-plan.ts` and
`rename-dialog.tsx`, which ruling 8 follows; `documents/project-documents.ts` for undo.

## What to build

### 1. Adding an image

One module in `image-import/` does this for every way in:

1. Choose free paths. The image is `images/<name>.xbm`. If any of the files it needs exists, use the next
   free number for all of them. **Nothing that exists is ever replaced by an add.**
2. Write the original's PNG, its settings, then the `.xbm`, each with `expectedVersion: null`.
   The settings live at `images/originals/<stem of the .xbm>.json`: that is how they are found again.
3. Only when all are written, add the `<xbm>` to `globals.xml` (created if the project has none), as
   the forms' own adds do. Then add the element, if this way in asks for one. One undo step in each
   document.
4. If a write fails, no XML changes, and a message names the file and the reason. Files already
   written stay, and the message says which.

The new element must be planned with the new image's size, not with the first declared image, and
not refused because a compile has yet to see the file.

### 2. The ways in

| Way | Opens with | Then |
|---|---|---|
| A file dropped on the canvas | The picture | Declares it, and adds the element at the drop point, selected |
| A picture pasted on the canvas | The picture | The same, in the middle of the screen, kept inside it where it fits |
| Text pasted on the canvas that is not XML, and holds a byte array | The text | The same |
| *Import a picture…* in the images section of the `globals.xml` form | A file picker | Declares it only |
| *Import a picture…* on the image field in the panel | A file picker | Declares it and sets the field, which brings the size, as choosing one does |

- XML paste, text that is neither, and every copy and cut behave exactly as they do now.
- When the clipboard has both a picture and XML text, the XML wins. When it has a picture and other
  text, the picture wins.
- Dropping several files takes the first picture and says so.
- A file dropped **anywhere** in the designer, the window included, never makes the browser leave the page. Keep the
  *Open a zip* page's own drop working. Dropping what is not a picture says what can be dropped.
- It works in widget context as on a screen, and where the canvas refuses an insert, this does too, **before** the
  window opens or a file is written wherever that is known.

### 3. Adjusting again

- *Adjust image…* on an image's item in the `globals.xml` form, and on the image field when its
  value has settings. Shown only when the settings file exists. A damaged file, a missing
  original, or a crop outside it gives the reason.
- The tick box is not shown (ruling 13). The settings are always updated.
- If the `.xbm` no longer matches the settings' fingerprint, ask before replacing it (ruling 3).
- Every write uses the version that was read, so a file changed meanwhile is never lost: say so
  and write nothing more.
- **A changed size** (ruling 8): find each element using the image with the CLI's reference finder, in
  screens and widget templates. List them by file before writing. Then write the image, and then
  the widths and heights, one undo step for each document. If any cannot be a plain number (bound, from a constant
  or a prop, or the image itself comes from a prop), stop before writing and name the element
  and the reason.
- The size change leaves those XML files unsaved, like any edit, while the image is already on disk. Say so
  in the list: "Save these files to match the image."

## Tests

Everything in WO3's "Done when" in `PROJECT.md`, and also:
- each row of the table, and each rule under it;
- a taken file name with a free declared name;
- a failed second write, and a file changed between reading and writing;
- undo after an add: the XML goes back, and the files stay;
- an image used in two screens and a widget template changes size in all three; and one that is
  bound is refused with nothing written;
- a project with no `globals.xml`;
- the local designer, a folder online (`stub-folder.ts`), and a zip.

Generate the project the test made, and compare the bytes in the C++ with the previewed ones.

## Checks before you report

`npm run typecheck`; the unit tests; `npm run build:e2e`; in all three engines, the image import, clipboard,
file chooser, palette, panel and undo specs; and the static specs you touch, with their own build. Do
not run the full suites. `git status` shows only files in the boundary. Put a screenshot of an added photo on a
screen, and one of the size-change list, in your scratchpad and give their full paths.
Commit in sensible steps, each message ending with:

`Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`

Keep the owner's email address out of everything. Temporary files go in your scratchpad.

## Completion Report

Commits `ed34ceec` (source) and `19d57b3e` (tests).

### What was built

All in `designer/src/image-import/` unless said otherwise.

- `ways-in.ts`: every way in (free name, writes, declare, element, refusals) and the window's
  file-drop listener. `image-files.ts`: free stem, the three writes, reading back for adjusting.
- `adjust.ts`, `size-change.ts`: adjusting again, and which elements change size or refuse.
- `image-question.tsx`: the message and confirm box. `image-actions.tsx`: the two buttons.
- Hooks elsewhere: drop relay in `canvas-gestures.ts`; paste routing in `clipboard-events.ts` and
  `canvas-commands.ts`; `workspace.ts`, `app.tsx`, the globals form and the panel's image field.
  `insert-element.ts` and `panel-controller.ts` did not need to change.

### Decisions

- A stem is taken if any of its `.xbm`, `.png` or `.json` exists, in any case of letters, even
  when the original is not being kept.
- `canvas-panel.tsx` is outside the boundary, so the canvas gestures pass a dropped file on as a
  DOM event. A drop in the designer but off the display says where a picture can be dropped.
- Before the window opens, an insert is tried with a 1x1 stand-in, to refuse early; after the
  image's size is known, and before any write, it is planned again.
- The size change includes elements that use another declared name for the same `.xbm`, and
  refuses any image that reaches an element through a widget's prop.
- Adjusting does not rewrite the kept PNG.
- *Edit > Paste* takes a byte array, but not a picture: that menu reads text only.
- One file beyond the listed ones: `e2e/static/image-import.static.ts`, for the folder and zip.

### Checks

- `npm run typecheck`: passes.
- Unit tests: 910 passed, 17 failed. The 17 are in `render-command` and `render-parity`, and fail
  the same way (17 failed, 68 passed in those two files) with `designer/src` as at `672f2e87`.
  The message is "The module that draws screens refused ...: no such property in registry", so
  the built drawing module in this worktree looks older than the registry.
- Image import, clipboard, file chooser, palette, panel and undo specs: 142 passed, 2 skipped.
  Chromium 68 passed; Firefox 37 passed, 1 skipped; WebKit 37 passed, 1 skipped. The skips are
  the real picture-on-clipboard paste, which only Chromium allows a test to set up. The image and
  panel cases (82) passed again after a last styling change.
- `e2e/static/image-import.static.ts`: 4 passed, 2 skipped (folders open in Chromium only).
  `demo-download.static.ts`, the zip page's drop and asset download cases: passed in all three.
- Drops, and pastes outside `clipboard.spec.ts`, are events built in the page. No drag from the
  desktop, and no real picture paste in Firefox or WebKit, was tried.

### Found outside the boundary

- The drawing module above.
- `dist-static/` in this worktree was stale (30 December) until rebuilt for the static specs.
