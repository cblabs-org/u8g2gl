# C-3: order, group and lock

**Status: built 2026-12-30, in review.**
**Roadmap:** project 1.3 of [phase 1](../../../../ROADMAP.md#phase-1-canvas-essentials).
**Branch:** `u8g2gl-c3/order-group-lock`, one pull request into `next`, merge commit.
**Ships:** designer only, in CLI 1.1.0. The runtime and the schema do not change.

## What someone will be able to do

| Command | Keys | What it does |
|---|---|---|
| Bring forward, Send backward | `]` and `[` | One place up or down among its neighbours |
| Bring to front, Send to back | Shift with the same keys | All the way |
| Group | ⌘G or Ctrl+G | Puts the selected elements in a container, where they are |
| Ungroup | ⌘⇧G or Ctrl+Shift+G | Takes them out again, where they are |
| Lock, Unlock | none | Stops the canvas from picking or changing an element |

All are in the **Edit** menu, and the keys work in the element tree too. In the tree,
rows can be **dragged** to reorder them or to move them into and out of a container,
and each row has a **padlock** beside its eye.

## Where we start from

- **Drawing order is the order in the XML**, and only editing the XML changes it.
- **Containers exist.** `<u8g2gl_obj>` holds other elements, placed relative to it, and
  with no border it draws nothing. Nothing in the designer makes one round elements
  that are already there.
- **A click inside a container picks the element, not the container.** The container
  is reached by clicking again at the same point, or from the tree.
- **The eye** hides an element in the designer only, remembered in the browser. There
  is no lock.

Read from the source, except this, tried on 2026-12-30 with the built CLI: a box, a
horizontal line, a label and a sloping line were put in a `<u8g2gl_obj>` by hand, with
their positions made relative to it. The project validates, and the rendered PNG is
identical, byte for byte. The build report has one more object. The design
specification gives a container as 24 bytes of RAM on a 32-bit device. An element
that starts before its container's edge is an error.

## Rulings

### Order
1. **The order is the XML's.** A command moves the element's own text among the other
   elements of its container. It is one undo step, and nothing else changes.
2. **One step is one row of the tree**, whether or not the two overlap, so the tree
   always shows what happened. Several selected elements move together and keep their
   order.
3. **The tree stays in the XML's order**, so the front is at the bottom. Many drawing
   tools put it at the top, but the tree and the XML have to agree.
4. **A comment on its own line directly above an element moves with it.**
5. **The focus order does not change.** It has its own list in the XML.

### Group
6. **A group is an ordinary `<u8g2gl_obj>`**, with a generated name and the smallest
   box round what its elements draw. There is nothing new in the schema, and the
   device draws the same picture.
7. **The elements must be in the same container.** The group goes where the frontmost
   of them was.
8. **Ungroup only takes away a container that does nothing itself.** One with a
   border, a style, a binding, a condition, an event, a place in the focus order or
   contents it cuts off is left alone, and the reason is given. So is a widget.
9. **In a layout + C++ widget**, ungrouping removes a name its C++ may use, so it asks
   first, as Delete does.
10. **A group does not grow by itself.** An element moved past its edge is cut off and
    shown in Problems, as in any container now. Ungrouping and grouping again refits it.
11. **Dragging a row into or out of a container** keeps the element where it is on the
    display. It is refused, with the reason, where grouping would be, or where the
    element would not fit in the container.

### Lock
12. **A lock is never an edit.** It is not in the XML, the undo history or generated
    code.
13. **Locking an element locks what is inside it.**
14. **The canvas passes over a locked element**: a click lands on what is beneath, and a
    marquee and Select all leave it out. It can still be selected in the tree or the
    XML, and is then outlined without handles.
15. **No canvas command changes it**: move, resize, nudge, align, order, group, cut or
    delete, or a drag in the tree. The property panel and the XML editor still do,
    because changing it there is not an accident. A command on a mixed selection
    leaves the locked ones and says so.
16. **The toolbar says how many are locked**, with **Unlock all**, as it does for hidden
    elements.

## Work orders

In order, in one worktree: they share `canvas-commands.ts`, `structure-edits.ts` and
the element tree.

### WO1: order
- The four commands, keys and menu entries, and dragging rows within a container.
  Rulings 1 to 5.
- **Done when** each command changes only the moved elements' text, undo restores the
  file exactly, and the frame shows the new order, in the three engines.

### WO2: group and ungroup
- Both commands; dragging rows between containers; how a click picks a group
  (decision 1). Rulings 6 to 11.
- **Done when** grouping and then ungrouping leaves the picture and every position as
  they were, for every kind of element in the palette, and each refusal says why.

### WO3: lock, and documentation
- The padlock, the commands, the toolbar's count and the memory. Rulings 12 to 16.
- `docs/ui_spec.md` §6 and §8, `docs/reference/designer-keys.md`, `ChangeLog`.
- **Done when** no gesture, key or menu entry on the canvas can change a locked element.

### Boundary
Files under `designer/`, `docs/` and `ChangeLog`. Nothing in `src/`, `cli/` or the
schema. Anything that needs more stops and is reported.

## Checks before the pull request
- Unit tests for the text each command writes, including comments, CRLF, several
  elements on one line, and nested containers.
- The frame before and after a group and an ungroup, compared pixel by pixel.
- Browser tests in the three engines; by hand, each command once on the production
  build.
- The full local suite once, on the finished branch, and the first download against
  its 1,300,000-byte limit (1,256,170 now).

## Risks
- **Browser shortcuts.** ⌘G and Ctrl+G are a browser's Find next. The canvas should be
  able to keep them, but headless tests don't show a browser's own shortcuts, so they
  need a try by hand. The Edit menu works either way.
- **Keyboards without `[` and `]` keys of their own**, such as German and French, need a
  modifier to type them. The menu and the tree cover those.
- **How a click picks a group** touches every gesture on the canvas, so it is the part
  most likely to upset something that works now.

## Decisions, all as recommended (owner, 2026-12-30)
1. **What a click on a group picks.** Recommended: the group, and a second click the
   element inside. While something inside is selected, clicks pick its neighbours
   directly. This would apply to every container that holds elements, existing
   projects' included, because a group is not marked as one. The alternative is to
   leave clicks as they are: the element first, so dragging one pulls it out of place
   in its group unless the group was selected first.
2. **Grouping an element that is centred, anchored to the right or bottom, bound to
   data, or placed by an expression.** Its position is worked out from its container,
   so a new container would change it. Recommended: refuse, naming the element and the
   reason. The alternative is to write its present position as plain numbers, which
   keeps the picture but loses the centring or anchor on other display sizes. It could
   not be done for bound data.
3. **Where locks are kept.** Recommended: in this browser, as the eye is, so the project
   files stay clean. The alternative is in the project, so that locks follow it to
   other people and computers. That needs a place in the project files, which this
   project otherwise doesn't touch.

## Status log

| Date | Entry |
|---|---|
| 2026-12-30 | C-2 merged into `next` ([pull request 258](https://github.com/cblabs-org/u8g2gl/pull/258)). Plan written. Not approved yet. |
| 2026-12-30 | Owner: "Approve the plan". All three recommendations stand. The full CI run on `next` after C-2 passed. |
| 2026-12-30 | **WO1, WO2 and WO3 done**, in one feature commit, because the click order, the lock and the commands share the same files. Every element in the Palette was grouped and ungrouped in a unit test: the picture and then the text came back the same. **Beyond the plan:** Delete and Backspace now work in the element tree, as C-1's documentation already said they did. |
| 2026-12-30 | **Hand trial and full local suite done.** The order, group and lock commands on the production build served by the built CLI, on a 128×64 display, with no console errors. The full suite passes except the font determinism test, which fails only from this worktree's long path; `cli/` is unchanged. First visit: 1,261,218 bytes of 1,300,000, 5,048 more than after C-2. |
