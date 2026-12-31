# A menu bar, and a right-click menu on the canvas

**Status: approved by the owner 2026-12-31, with all three recommendations; being built.**
**Roadmap:** not on it. The owner asked for it on 2026-12-31, after trying phase 1.
**Branch:** `fix/menu-bar`, one pull request into `next`, merge commit.
**Ships:** designer only, in CLI 1.1.0. The runtime and the schema do not change.

## Why

The owner found the menus "weird to find and a bit scattered - they look like small
buttons". Checked in the running designer:

- There are five menus in three places: **Menu** at the top of the left bar, **Feedback**
  and **Help** at its foot, and **Edit** and **View** on the canvas toolbar.
- The left bar's three look the same as the buttons beside them that open panels.
- **Edit** and **View** have no arrow and look like **Save** next to them.
- The canvas toolbar wraps to four rows in a window 1440 pixels wide.
- Right-clicking the canvas shows nothing of ours. It works in the element tree.

## Alternatives considered

| Option | For | Against |
|---|---|---|
| Arrows on today's buttons | A very small change | Still scattered |
| **A menu bar across the top** | Familiar; every command has one home | A row of height |
| One main menu button | Compact | Commands stay hidden a level down |
| A searchable command list | Fast for experts | Doesn't help anyone find what exists |

The menu bar is recommended, with a right-click menu on the canvas. A command list could be
added later from the same entries.

## What someone will see

```
File  Edit  View  Arrange  Help        departures   ...the online designer's notes and account
```

| Menu | Holds |
|---|---|
| **File** | All of today's **Menu** except Reset layout: New, Open, Save, downloads, Generate. Then **Save as PNG**, moved from View |
| **Edit** | Undo, Redo, Cut, Copy, Paste, Duplicate, Delete, Select all |
| **View** | Zoom, grids and rulers as now, Outlines, Show all hidden elements, the four side panels, **Reset layout** |
| **Arrange** | Order, Group and Ungroup, Lock and Unlock, Unlock all, Align, Distribute |
| **Help** | The manual, **Keyboard shortcuts**, Report a bug, Suggest a feature, About |

**Right-click on the canvas:** Cut, Copy, Paste, Duplicate, Delete, then Order, Group,
Ungroup, Lock and Align for what is under the pointer.

## Rulings

### The bar
1. **One row at the very top**, in the local designer and online. Online it shares the row
   that has the project's name, notes and account, so nothing there gets shorter.
2. **It behaves as desktop menus do.** A click opens one; moving along the bar with one open
   switches to the next. ← and → do the same, and F10 puts the keyboard on the bar.
   Screen readers are told it is a menu bar.
3. **An entry that doesn't apply is grey, not missing**, and shows its keys, as now.
4. **The left bar keeps the panels and Generate.** Menu, Feedback and Help leave it.
5. **The canvas toolbar loses Edit and View.** Save, Undo, Redo, Zoom and the rest stay.

### What the entries act on
6. **File, View and Arrange** always act on the project and the canvas.
7. **Edit acts on whichever had the keyboard last**, the canvas or the XML editor, because
   Undo while typing XML should not undo something else. See choice 2.
8. **One list of commands feeds the bar, the right-click menu and the keys**, so they can't
   disagree about what is available.

### Right-click
9. **It selects what is under the pointer first**, unless that is already selected. It
   follows the click rule: the container first.
10. **On empty canvas** it offers Paste and Select all.
11. **Shift+F10 or the Menu key** opens it for the selection.
12. **It never moves or draws anything**, and is off while Preview input is on.

## Not in this project

- A searchable command list.
- Moving Run, Preview input, Data or the frame picker off the canvas toolbar.
- Font families, which are F.1 on the roadmap.

## Choices for the owner

1. **The align buttons:** keep them on the toolbar as well as in Arrange (recommended,
   because aligning is often repeated), or only in the menu, which saves about 220 pixels
   of toolbar.
2. **Edit while typing XML:** act on the XML (recommended), or always on the canvas, which is
   simpler to build but surprising.
3. **The name "Container":** the designer calls the element that Group makes an "Object".
   Call it "Container" (recommended). The name is in a file the runtime library also
   ships, so if chosen it goes in a small pull request of its own with its own version step.

## Work orders

- **WO1:** the bar, with File and Help, in the local designer, a folder and the demo.
- **WO2:** Edit, View and Arrange from one list of commands; the old buttons go.
- **WO3:** the right-click menu.
- **WO4:** `ui_spec.md`, the keys page, the tutorials' wording and their screenshots, which
  all show the left bar and toolbar. The images go in a commit of their own.

## Checks

- Unit: what each menu holds in each place (local, folder, demo), and what is grey when.
- In three browsers: the keyboard paths, switching along the bar, right-click on an
  element, in a container and on empty canvas, and Edit acting on the XML editor.
- Every existing test that opens a menu moves to the new place. About 25 test files name one.
- The full local suite, the online download size against 1,300,000 bytes, and a trial by
  hand on the production build.

## Risks

- **Height:** the local designer loses one row, about 28 pixels. The toolbar should wrap
  to fewer rows, which gives some or all of it back.
- **Paste from a menu** needs the browser's permission, and Firefox may ask each time. The
  keys never ask. That is so today.
- **F10** is used by some Linux desktops for their own menu bar.
- **The beta:** this changes where every menu is, so it is better in the first beta than after it.
