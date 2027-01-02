---
name: 4.1-image-import-wo5
description: Undo and redo of an image's size change put back the image file as well as the elements
complexity: standard
---

# 4.1 / WO5: undo a size change completely

**Parent:** [4.1 image import](../PROJECT.md). Its status log records the owner's request: undo is to be
fixed before 1.4.
**Branch:** `project/4.1-undo-size`, in this worktree. Commit here. Do not push or open a pull request.

## The fault

*Adjust image…* with a new size writes the `.xbm` and its settings file to disk, then changes the width and height
of every element that uses it, one undo step in each document. Undo in one document puts back only that
document's elements. The image, its settings and the other documents keep the new size, so the project has
`IMAGE_SIZE_MISMATCH`. Redo has the same fault the other way.

## What must be true

1. Undoing that step **in any one** of the changed documents puts back the image, its settings file, and the elements in
   **every** document of the change. Redo in any one puts the new size back everywhere. Repeatedly, in any mix of
   documents.
2. However it is invoked: the toolbar, the menu, the keys on the canvas, and ⌘Z inside the XML editor.
3. **Another document edited since** the change keeps those edits. If its last step is the size change, undo that step
   there. If not, set its elements' sizes by a new edit, planned with `planSizeChange()`. An element that can no longer be set is named in a message.
4. **The files are protected as in a save:** written only over the version this change last wrote. If either has changed since, by
   the author or a later adjustment, no file is written, the other documents are left alone, and a message says why and
   what to do.
5. Two adjustments one after another undo in order, and redo in order.
6. Saving the XML between the change and the undo makes no difference.
7. Undo is never blocked or slowed. The files are written after it, one at a time in order, so quick
   undo and redo end on the right image.
8. Nothing is kept once it cannot be needed: when another project is opened, or an edit after an undo has
   dropped the redo. The record is in memory: after a reload there is no undo history either.

Adjusting without a change of size has no XML step, so it still has no undo. Say so in the how-to.

## Suggested approach

A small class in `designer/src/image-import/`, recorded to by `adjust.ts` when a size change lands. For each
document it keeps Monaco's alternative version id before and after the step. Monaco gives the same id again
when the step is undone or redone, and its change event has `isUndoing` and `isRedoing`. So a listener can
tell this step from any other, without touching the undo path. Guard against its own
`undo()` calls in the other documents starting the process again. A document whose model is not open can have no undo step.

`ProjectDocuments.subscribeContent` (or its equivalent) passes no undo flag. Add the smallest thing that gives you what you need.

## Boundary

**May change:** `designer/src/image-import/`; `designer/src/workspace.ts` and `documents/project-documents.ts` (a few lines
each); unit tests; `designer/e2e/image-import.spec.ts`; `docs/reference/importing-pictures.md`, `docs/ui_spec.md` (§12 and §14's list
of edits that span files) and the 1.4.0 entry in `ChangeLog`. **Must not change:** the CLI, schema, runtime, goldens, versions, or
anything else.

Keep the first load small: `designer/src/image-import/image-import-host.tsx` explains why. This code can load with
`adjust.ts`, since nothing is recorded before that.

## Read first

`.agents/rules/`; the `u8g2gl-standards` skill, with `typescript.md` and `documentation.md`; `adjust.ts`, `size-change.ts`,
`image-files.ts` and `ways-in.ts`; `documents/project-documents.ts`; the size-change tests in `e2e/image-import.spec.ts`.

## Tests

Write the failing browser test first: an image in two screens and a widget template, resized, then undone in
one of them. Then a test for each numbered point above, in a unit test where a browser adds nothing. After each
undo and redo, compare the `.xbm` on disk, the settings file, and all three documents, and check the Problems list is empty.

## Checks before you report

In `designer/`: `npm run typecheck`, the unit tests for `image-import` and `project-documents`, `npm run build:e2e`, then
`e2e/image-import.spec.ts` and `e2e/undo.spec.ts` in Chromium, Firefox and WebKit. Do not run the full suites: **this computer is heavily loaded, so
run one thing at a time**, and do not raise a timeout to make a test pass. This worktree's `node_modules`, `cli/dist` and `build-wasm` are copies, ready to use; do not
rebuild the Wasm. `git status` shows only files in the boundary. Each commit message ends with:

`Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`

Keep the owner's email address out of everything. Temporary files go in your scratchpad.

## Completion Report

*Filled in by the worker, 2027-01-02.*

**Built.** `designer/src/image-import/size-undo.ts` (`SizeUndo`), recorded to by `adjust.ts` once a size change
has landed. `ProjectDocuments`' content listeners are now also told whether an undo or a redo made the change.
`planSizeChange()` takes an optional `leave`, which reports an element that cannot be set and plans the rest.
`workspace.ts` is unchanged: the record is held per `Workspace` in `adjust.ts`, so it loads with it, and another
project is another page. Unit tests in `test/unit/image-size-undo.test.ts`; five browser tests in
`e2e/image-import.spec.ts`. The how-to, `ui_spec.md` §12 and §14, and the 1.4.0 ChangeLog entry say what it does.

**Checks.**

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| Unit: `image-size-undo`, `image-import*`, `project-documents` | 58 passed |
| `npm run build:e2e` | Pass |
| `image-import.spec.ts` and `undo.spec.ts`, Chromium | 37 passed, 0 failed |
| The same, Firefox | 36 passed, 0 failed |
| The same, WebKit | 36 passed, 0 failed |

The first browser test was run and seen to fail with the record switched off. The full suites were not run.
The online designer's first-load size test was not run: the new module is imported only by `adjust.ts`.

**Decisions.**

- A document given its sizes by a new edit keeps that step on record: undoing it there redoes the change everywhere.
- The new edit follows `planSizeChange()` over the whole project, so an element added since the change, even in a
  file the change never touched, is set too. Without that the project would have `IMAGE_SIZE_MISMATCH`.
- A refused undo leaves only the document the author stepped changed. The message says to redo there.
- The old `.xbm` and settings are restored byte for byte, including a hand edit the author agreed to replace.
- A change to an image whose `.xbm` had gone is not recorded: there is no file to put back, and none can be deleted.
- The messages use the import window's message box, and are logged to Output.

**Noticed, not changed.** The desktop device profiles give Chromium and Firefox a Windows user agent, so in a
browser test Monaco takes Control, not `ControlOrMeta`, on a Mac.
