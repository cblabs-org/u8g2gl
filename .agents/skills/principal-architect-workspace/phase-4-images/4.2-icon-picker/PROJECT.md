# 4.2: icon picker

**Status: approved to build, 2027-01-02. Waiting for phase 3 to reach `next` (decision 7).**
**Roadmap:** project 4.2 of [phase 4](../PLAN.md). Best after phase 3, whose icon menu it also serves.
**Branch:** `project/4.2-icon-picker`, one pull request into `phase-4`, merge commit.
**Ships:** in CLI 1.4.0, as part of the designer. No schema, runtime or generator change.

## What someone will be able to do

1. Select a glyph, or add one, and press **Choose an icon…**. A window opens.
2. Type "wifi" or "arrow", pick a size, and click the icon wanted. Its cost is shown before it is used.
3. Press **Use icon**. It is on the screen. Only that icon goes into the firmware, not its whole font.
4. For an icon that follows a value, choose one icon for each value, as a row of pictures.
5. Do the same for the icon menu's icons.
6. Later, **Remove unused icons** drops those no element uses, and says what that saves.

![The picker, searching for arrows](picker.png)

A mock-up, drawn with the real icons. The layout is not final.

## Where we start from

- A glyph element asks for a font and a **character number**. To find the number you need U8g2's font
  tables. The font is then linked whole: Open Iconic at 16 pixels is 5,617 bytes for one icon.
- Phase 3's icon menu (3.4) has a control that shows a font's characters as pictures. It is on `phase-3`, not
  here yet. It has no names, no search, and still links the font whole. **4.2 builds on that control**
  and does not write a second one.

## How it works

Choosing an icon copies it into a small font in the project, `fonts/icons_16.bdf`, which
`globals.xml` declares once as an ordinary `<bdf>`. The existing build compiles it. The command line, the
Arduino export and the canvas need nothing new.

```xml
<bdf name="icons_16" src="fonts/icons_16.bdf" />
…
<u8g2gl_glyph name="link" font="icons_16" glyphs="AB" bind_index="connected" … />
```

Each icon gets a plain letter: the first is `A`, the next `B`. So the XML can be read and typed, and nothing depends on
invisible characters, which Open Iconic's own numbering includes.

## Decisions for the owner

**All three accepted as recommended, 2027-01-02.**

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 5 | Which sets to offer | **Open Iconic** (223 icons at 8, 16, 32, 48 and 64 pixels), **emoticons** (21 pixels) and **m2icon** (tiny marks at 5 and 9 pixels). See [the picture](#the-sets) | **Open Iconic only:** a simpler window, and no faces or tiny marks. **Or add Unifont's symbols:** thousands more, all 16 pixels, and most are not icons |
| 6 | How "only the icons used" is stored | **A small icon font in the project,** as above | New schema that picks characters out of a built-in font: no extra file, but it changes the schema and leaves nowhere to keep the licence |
| 7 | When to build it | **Once phase 3 is in `next`.** 4.2 extends 3.4's control, and both change the same panel files | **Now, for the glyph element only.** It is ready sooner, but needs a control that is then replaced, and a second round for the icon menu |

Streamline, Siji, Waffle, IconQuadPix and the battery font stay out, for the reasons in
[the phase plan](../PLAN.md#licences). They can still be chosen as whole fonts, as today.

## The sets

![Every icon in the three sets](sets.png)

**What is missing.** Open Iconic is a general set from the web. It has wifi, bluetooth, signal, battery, sun, rain
and a water drop, but no thermometer, fan, door or plug. Those need an image (4.1) or the painter (4.3).

## Cost

Measured with the project's own `bdfconv`, for a font holding only the chosen icons. It costs no RAM.

| Icons of | 1 icon | 4 icons | 10 icons | 20 icons | 4 as images | The whole font |
|---|---:|---:|---:|---:|---:|---:|
| 8 pixels | 41 | 82 | 157 | 292 | 32 | not measured |
| 16 pixels | 51 | 132 | 281 | 555 | 128 | 5,617 |
| 32 pixels | 70 | 248 | 555 | 1,135 | 512 | 11,460 |
| 48 pixels | 92 | 392 | 893 | 1,840 | 1,152 | not measured |
| 64 pixels | 109 | 498 | 1,145 | 2,403 | 2,048 | not measured |

These are for icons next to each other in the list; others differ by a few bytes each.

**The download.** The icons at all five sizes are about 37 kB compressed. They are fetched when the picker first opens, and
the window's code with them, so the online designer's first visit does not grow by more than a button.

## Rulings

1. **One icon font for each size:** `icons_8`, `icons_16` and so on. The trial put a 21-pixel face in a font of 16-pixel
   icons, and the others moved down, because an element is centred by its font's tallest character.
2. **A letter is never given to another icon,** even after the first is removed. Otherwise undoing an edit could show the
   wrong icon. The file records the next one free.
3. **The same icon twice is one entry.** Choosing one that is already there writes no file.
4. **Undo** takes back the element and the declaration, as for any edit. The icon stays in the font file until *Remove unused icons*,
   and the designer says so. It costs flash until then, and breaks nothing.
5. ***Remove unused icons* never guesses.** It lists what will go and the bytes saved. An icon that could be
   chosen in a way the designer cannot see, such as by the sketch's own code, is for the author to judge, and the list says so.
6. **A font the author made or edited is theirs.** The picker writes only to files that carry its own mark. If the name is taken
   it uses the next, `icons_16_2`.
7. **Designs that name a whole icon font do not change.** A glyph using Open Iconic whole is offered *Use only
   the icons needed*, with the bytes saved. Nothing happens until it is pressed.
8. **The notice travels with the icons.** Open Iconic's licence is written beside the font, and the generated code already names
   such a file.
9. **Search knows other words.** "settings" finds `cog`, "delete" finds `trash`. The list is ours, short, and kept in the repository.
10. **Drawn by U8g2's own code,** as the font view does, so the picker shows what the display will.
11. **Keyboard and screen reader:** the arrow keys move through the icons, Enter chooses, and each has its name.

## Work orders

Written when the work starts, because phase 3 will have moved the files.

| # | Work | Main files |
|---|---|---|
| 1 | The list of icons, built from U8g2's source and checked against it, with the search words | A build step in `cli/src/node/`, the data file |
| 2 | The icon font: read, add, remove, letters, licence, and its tests against `bdfconv` | `cli/src/core/fonts/` |
| 3 | The window, and its button on the glyph and the icon menu | A new `designer/src/icon-picker/`, 3.4's `icon-list.tsx` |
| 4 | *Remove unused icons*, *Use only the icons needed*, and the documents | The fonts view, `docs/reference/` |

Then a readability review, the full suites once, and a board test of a few icons at each size.

## Risks

| Risk | What we do |
|---|---|
| **The icon is in the file but the declaration was undone,** or the other way round | The file is written first. An unused entry is harmless, and choosing the icon again declares it again |
| **Two windows or an outside editor change the font file** | It is written only over the version that was read, as images are |
| **Open Iconic's two licence statements differ:** U8g2 says Open Font License, the project says MIT for the icons | Both allow this use. The notice carries both |
| **m2icon's 7-pixel file contradicts itself:** its header reserves all rights, and a property says public domain | Offer only the 5 and 9 pixel files, which say public domain and nothing else |
| **3.4's control changes before phase 3 lands** | Decision 7 as recommended |

## What was checked, and what was not

**Tried,** in a throwaway program outside the repository: an icon font made from U8g2's source files for two of the sets, with letters for
codes. It compiled with our `bdfconv`, passed `validate`, and the canvas's renderer drew it correctly, for a fixed icon and for
one chosen by index. The costs, the download size and ruling 1 come from it. All five Open Iconic files hold the same 223 names
in the same order.

**Read:** the glyph element, the `<bdf>` declaration, 3.4's control on `phase-3`, and the licence lines in each set's source file.

**Not done:** nothing was tried in the designer or on a board. The search words are not written.

## Status log

| Date | Event |
|---|---|
| 2027-01-02 | Drafted for the owner's review |
| 2027-01-02 | **Approved by the owner,** in this session. Asked to approve building 4.2 with decisions 5, 6 and 7 as recommended, the owner replied: "Approve 4.2 as planned". Work starts once phase 3 is in `next` |
