# C-1: undo and clipboard on the canvas

**Status: APPROVED 2026-12-30, all work orders including WO2b. In progress.**
**Roadmap:** project 1.1 of [phase 1](../../../../ROADMAP.md#phase-1-canvas-essentials).
**Branch:** `u8g2gl-c1/undo-clipboard`, one pull request into `next`, merge commit.
**Ships:** designer only. The CLI goes to 1.1.0; the runtime and the schema do not change.

## What someone will be able to do

| Keys (⌘ on a Mac, Ctrl elsewhere) | On the canvas or in the element tree |
|---|---|
| ⌘Z | Undo the last change to the screen or widget shown |
| ⌘⇧Z, or Ctrl+Y | Redo it |
| ⌘C, ⌘X | Copy or cut the selected elements |
| ⌘V | Paste them, on this screen, another screen or another project |
| ⌘A | Select every element |
| ⌘D | Duplicate the selection (decision 2) |

The canvas toolbar also gains **Undo** and **Redo** buttons, and an **Edit** menu
with the rest, so nothing depends on knowing a shortcut.

## Where we start from

- **Undo mostly exists.** Every canvas edit already lands on the document's one
  Monaco history, grouped into sensible steps ([UD-3], `canvas-editor.ts`). What
  is missing is a way to trigger it while the canvas has the keyboard: today the
  author must click into the XML first.
- **Copying mostly exists.** Alt-drag already copies whole elements with fresh
  names (`structure-edits.ts`). Dropping from the Add view already checks an insert
  and refuses one that would add an error (`insert-element.ts`). Paste joins the
  two.
- **There is no clipboard and no select-all.**

Read from the source, not tried in the running designer. Each work order starts
by confirming its part.

## Rulings

1. **Undo acts on the document the canvas shows.** An open nudge group is closed
   first. During a drag the keys do nothing. Undo stays per document (ui_spec §14):
   a drop that also declared a font is undone one document at a time, as now.
2. **Undo brings the selection back.** Elements that reappear are selected, so
   undoing a delete leaves them ready to move. Otherwise the selection follows the
   text as it does today.
3. **Text fields keep their own keys.** In the XML editor, a property field or a
   dialog, every key above does what it does today. While input preview is on,
   none of them edits.
4. **The clipboard holds XML**, as plain text on the system clipboard: the selected
   elements as written, comments and children included. So a copy can be pasted into
   the XML editor, another tab or another project, and XML copied from anywhere can
   be pasted on the canvas.
5. **A paste is refused only when it is impossible** *(revised 2026-12-30, after the
   owner's question)*: the clipboard is not well-formed XML; it holds something that
   is not an element for a screen, such as a whole `<screen>` or `<globals>`; the
   document has no `<view>`; or it would put a widget inside itself. A refusal says
   why and changes nothing. Pasting never runs, fetches or writes a file.
6. **Names.** A pasted name is kept if nothing in the project uses it, so cut and
   paste keeps names. Otherwise it gets a fresh one, as a duplicate does.
7. **Where a paste goes.** Into the container it was copied from, if that is on the
   screen shown, else into the `<view>`. It is last, so it is drawn on top, and it
   becomes the selection.
8. **Position.** On another screen, exactly as copied. On the same screen, 8 px
   right and down for each paste, so the copy never hides its original. An axis that
   is bound or an expression is not moved. A paste after a cut is not offset.
9. **Anything else is pasted, and its problems are reported** *(revised 2026-12-30)*.
   The elements land and are selected, each new error shows in Problems as any error
   does, and a message by the canvas says so: *Pasted with 2 problems: no font
   "small_9", no style "alert"*. The project does not generate until they are fixed,
   as now. One undo takes the whole paste back.
   - **A widget this project does not have** is pasted too. The message names it and
     says to add the widget to the project or remove the element. Its files (the
     manifest, any C++, its own fonts) are never copied across: the clipboard holds
     only the element.
   - Dropping from the Add view keeps its own check. It creates something new, so it
     can choose valid values; a paste holds what the author already chose.
10. **Cut asks what Delete asks** when a widget's C++ uses the element.
11. **Select all** takes the top-level elements of the view, leaving out any hidden
    with the eye, since acting on what cannot be seen would surprise.
12. **Each command is one undo step.**

## Work orders

They run in order in one worktree, because they share `canvas-gestures.ts` and
`canvas-panel.tsx`.

### WO1: undo and redo
- Undo and redo in `canvas-editor.ts`; keys on the canvas and the element tree;
  toolbar buttons, disabled when there is nothing to undo or redo.
- Rulings 1 to 3. The CLI set to 1.1.0 with its `ChangeLog` entry, as the phase's
  first change.
- **Done when** a move, nudge, resize, delete, drop, align and property change can
  each be undone and redone without clicking into the XML.

### WO2: copy, cut and paste
- **First, a trial in Chromium, Firefox and WebKit** of the browser's own copy, cut
  and paste events with the canvas focused. They need no permission prompt, but
  WebKit may not send them without a text selection. If it does not, stop and report
  the choices before building further.
- A new module that plans a paste, tested on text alone. It shares the "what errors
  would this add" check with `insert-element.ts` rather than copying it.
- Rulings 4 to 10.
- **Done when** a container with children survives cut and paste to another screen
  unchanged; an element with a missing font, style, image, constant, subject or
  widget is pasted and each problem is named; and a refused paste leaves the text
  byte for byte the same.

### WO2b: keep the canvas live when something is missing
Tried on 2026-12-30 through the live pipeline, one element at a time. "Live" means
it still produces a scene to draw; how each looks was not checked.

| Pasted element has | Canvas today |
|---|---|
| A missing font, style, image or constant; a name already used; a position off the display | Live, with the error in Problems |
| **A missing subject, or an unknown widget** | **Frozen on the last good picture** |

- In the designer's preview only, draw an unknown widget as a labelled placeholder
  box, and a binding to a missing subject as if it were not bound.
- Both stay errors in `validate`, `generate` and Problems: nothing the CLI accepts
  or writes changes.
- It also helps outside pasting, such as when a subject in use is deleted.
- **If it needs more than the preview's own path** through the shared resolver, stop
  and report. WO2 still works without it: the canvas keeps its last good picture and
  its message says why.

### WO3: select all, duplicate and the Edit menu
- ⌘A, ⌘D if approved, and the Edit menu. Rulings 11 and 12.
- `docs/ui_spec.md` §8 and the user documentation, with the full key table.
- **Done when** every command has a menu entry and a key, and both are documented.

### Boundary
Files under `designer/`, `docs/`, `ChangeLog`, `cli/package.json` and its lock file.
WO2b may also touch the preview and resolver code in `cli/src/core/`. Nothing in
`src/` or the schema. A worker that needs more stops and reports.

## Checks before the pull request
- Unit tests for the paste planner, naming, offsets and undo grouping.
- Browser tests in all three engines, with a Mac and a Windows keyboard.
- By hand in the running designer: each command once, and a paste between two
  projects.
- The full local suite once, on the finished branch.

## Risks
- **WebKit's clipboard events** (WO2's trial). The fallback is the menu and the
  browser's clipboard API, which may ask permission.
- **Undo reaching further than expected.** The canvas and the XML share one history,
  so undo on the canvas can also take back typing in the XML. That is the design
  ([UD-3]); the change is visible in both places.

## Decisions for the owner
1. **Clipboard as XML on the system clipboard** (ruling 4). Recommended. The
   alternative, a private clipboard inside the designer, is simpler but cannot reach
   another tab or project.
2. **⌘D for duplicate.** Recommended: it is not in the roadmap, but the copying code
   already exists. It replaces the browser's bookmark shortcut while the canvas has
   the keyboard.
3. **An 8 px offset for a paste on the same screen** (ruling 8). Recommended: one
   tile, the same step as Shift+arrow.
4. **WO2b, the live canvas.** Recommended: without it, pasting a widget the project
   lacks leaves the picture frozen until it is fixed or undone.

## Status log

| Date | Entry |
|---|---|
| 2026-12-30 | The owner chose one phase at a time, `next` with a small pull request per project, and a draft pull request from `next` into `main`. |
| 2026-12-30 | Plan written. Not approved yet. |
| 2026-12-30 | The owner questioned refusing a paste on any error: "If we refuse, then it should only be where it is really impossible", and asked about widgets the destination lacks. Rulings 5 and 9 revised and WO2b added. Not approved yet. |
| 2026-12-30 | **Owner approved the plan.** Asked "Do you approve the updated plan for project 1.1, undo and clipboard, including the live canvas work, so I can start building it on its own branch?", the owner replied, verbatim: "Approved. I would like you to spin up a new chief architect sub-agent for the execution." The four decisions above stand as recommended. |
| 2026-12-30 | Phase 1 is run by its own chief architect session, not by the roadmap session: "Please do not run phase 1 from here." This approval covers C-1 only; projects 1.2 to 1.4 each need their own plan and approval. |
| 2026-12-30 | **WO2's trial passed, so WO2 goes ahead as planned.** With a focused element that holds no text selection, `copy`, `cut` and `paste` arrive in Chromium 156, Firefox 157 and WebKit 27.2, can set and read plain text, and ask no permission. Playwright sends keys below the menu bar, so the system's own WebKit was checked too, through the menu validation Safari uses: Cut, Copy and Paste are enabled there and the events arrive. Not tried in Safari itself. |
| 2026-12-30 | **WO1 done.** Undo and redo by key on the canvas and in the element tree, and from the toolbar; CLI 1.1.0. Each kind of edit in "Done when" is undone and redone in the three engines, with a Mac's keys and a Windows keyboard's (`designer/e2e/undo.spec.ts`). |
| 2026-12-30 | **WO2 done.** Copy, cut and paste through the system clipboard, on the canvas and in the element tree, in the three engines with real key presses. A browser takes only its own platform's clipboard key, so the tests press ⌘ on a Mac and Ctrl where CI runs them. Read into ruling 8: each paste is 8 px from the last copy still on the screen, so a second paste after a cut, or on another screen, does not hide the first. Fixed with it: an Alt-drag copy renamed the style an element applies (`<style name>`), which broke the reference. |
| 2026-12-30 | **WO2b done, and its table corrected.** The table was read from the scene the pipeline produces, not from the canvas. On the canvas a missing image, constant or screen, and a missing style on some elements, froze the picture as well. The same method covers them, so all now stay live: an unknown widget or missing image is a labelled box, a missing constant is 0, a missing subject, style or screen is as if not written. It is one new module in `cli/src/core/preview/`, which only the designer calls; the resolver and the checks are unchanged. **Still frozen:** a value of the wrong kind (an enum value that does not exist), a required coordinate left out, and an unknown widget inside a layout + C++ widget once the project's own build is loaded, because its class expects exact members. |
| 2026-12-30 | **WO3 done.** ⌘A, ⌘D and the Edit menu, with `docs/ui_spec.md` §8 and a new user page, `docs/reference/designer-keys.md`. The menu's clipboard entries use the browser's clipboard API, which may ask; refused, they say to use the keys and lose nothing. Left: the hand trial, the full local suite and the pull request. |
| 2026-12-30 | **Hand trial and full local suite done; one decision open.** By hand, on the production build served by the built CLI: every command by key and from the menu, and a paste between two new projects. The suite passes except **the online designer's first-visit limit**: 1,253,301 bytes against 1,250,000. `next` was already at 1,248,655, so this project adds 4,646. The limit's own comment makes raising it a decision, so it is left for the owner. Until it is settled, the static job of the draft pull request into `main` will fail. Two failures were the machine's: the drag timing passed alone (it had shared the machine with three other shards), and the font determinism test passed from a shorter folder path (macOS limits a socket's name). |
| 2026-12-30 | **Owner's decision: the first-visit limit is raised to 1,300,000 bytes**, rather than trimming the download now. It leaves room for 1.2 to 1.4. `docs/hosting_design.md` §15 has the new figures. |
