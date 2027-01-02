# 3.4: icon menu and page dots

**Status: built, 2027-01-01, for the owner's review. Its board test waits for 3.5.**
**Roadmap:** project 3.4 of [phase 3](../PLAN.md). Needs 2.6's choosing, which is in `phase-3`.
**Branch:** `project/3.4-icon-menu`, one pull request into `phase-3`, merge commit.
**Ships:** in CLI and runtime 1.3.0, schema 1.2.

## What someone will be able to do

Make a menu of icons, turned with an encoder or buttons, and show which of several pages is
open:

```xml
<u8g2gl_icon_menu name="menu" x="0" y="0" width="128" height="64" font="u8g2_font_6x10_tf"
                  options="Alarm|Sound|Setup" images="alarm|sound|setup" dots="true">
    <event_cb trigger="press" callback="on_menu" />
</u8g2gl_icon_menu>

<u8g2gl_page_dots x="44" y="58" width="40" height="5" count="3" bind_value="page" />
```

The sketch opens a screen for the chosen icon exactly as it does for the list today.

![Every look, drawn by the trial](looks.png)

Drawn with the real U8g2 and U8G2GL's own choosing code, by a throwaway program.

## Where we start from

- **The choosing is done.** The selector and the list share one class: the highlight moves, a
  press chooses, a long press puts it back, and a subject can be bound. The menu uses it
  unchanged, so it behaves as the list does.
- **2.6's options can hold the captions, but not the icons.** They are one text with bars
  between them. The icons need an attribute of their own: decision 20.
- **An icon font is linked whole,** so it can cost much more than the menu:

| Icons from | 16 pixels | 32 pixels |
|---|---:|---:|
| Open Iconic, all 223 | 5617 | 11460 |
| Open Iconic, one of its groups, such as `app` or `thing` | 149 to 772 | 262 to 1541 |
| An image, each | 32 | 128 |

  A menu's icons seldom come from one group. Six images at 32 pixels are 768 bytes.
- **Some icons cannot be typed.** In the "all" fonts the gear is character 129, which is
  invisible. It works written as `&#129;`, tried with today's glyph element, but nobody would
  guess it. Phase 4's icon picker (4.2) is the real answer.

## Rulings

1. **The chosen icon is always in the middle** and the row moves under it. The caption is below.
2. **It behaves as the list does** (2.6): alone in its focus ring it turns at once, `press`
   fires on the icon already chosen too, the ends stop, and `cycle` goes round. Going round,
   the first icon follows the last with no gap when there are enough to fill the width.
3. **The mark matches the list's:** a frame at rest, and decision 19's look while turning.
4. **The caption changes at once,** even while the icons slide, so a fast turn can be read.
5. **Every icon in a menu is the same size.** Images of different sizes are an error, as is a
   number of icons that differs from the number of options.
6. **The dots show the highlight, not the chosen value,** so they move as you turn. They appear
   only when some icons can be out of sight (the owner, after 3.4 was merged).
7. **Page dots take no input.** They show a number. Their size is the element's height, and
   they shrink until they fit its width. From 3 pixels high.
8. **Sizes that fit:** 32-pixel icons, a caption and dots on 128x64; 16-pixel icons and a
   caption in a 5x8 font on 128x32.

## What it costs

Measured in compiled firmware on an ESP32, ESP32-C3 and RP2040, with the trial's code, added to
a screen with a bound label and a button in a focus ring. Icons and fonts are extra. Nothing for
firmware that uses neither. The final code will differ: 3.3's grew by 13 to 32%.

| | RAM | Flash | Phase plan's estimate |
|---|---:|---:|---|
| The list, for comparison | 60 to 64 | 1960 to 3352 | |
| First icon menu, no dots, icons jump | 88 to 96 | 2836 to 4706 | 40 RAM, 1000 flash |
| Sliding | part of the above, at most 16 | 160 to 208 | none |
| Its dots | 0 | 408 to 624 | none |
| Images instead of an icon font | 0 to 8 | 272 to 312 | none |
| Each further menu | 80 to 88 | 100 to 200 | none |
| Page dots alone | 52 to 64 | 872 to 1544 | 32 RAM, 300 flash |

The phase plan's figures were the element's own code only, as they were for 3.3. In a design that
also has a list, the two share the choosing code, so the second costs less; not measured.

The build will link the dots only for a menu that asks for them. It should also get below the
trial's RAM: the trial keeps its slide in full-size numbers.

**As built:**

| | RAM | Flash | Against the trial |
|---|---:|---:|---|
| First icon menu, no dots, icons jump | 88 to 96 | 2764 to 4450 | 3 to 5% less flash, the same RAM |
| Sliding | 0 | 16 to 38 | Less, because every menu now holds the code for it |
| Its dots | 0 | 432 to 664 | 6% more |
| Images instead of an icon font | 0 | 124 to 164 | About half |
| Each further menu | 80 to 88 | 84 to 144 | Less |
| Page dots alone | 48 | 1048 to 1870 | 20 to 21% more flash, up to 16 bytes less RAM |

The menu did not get below the trial's RAM, as this plan hoped. It is 68 bytes, and the dots 28.

**Speed.** Each step of a slide draws and sends the display, and the sketch waits for it: an
estimated 25 ms for 128x64 over I2C, so about 6 steps in 150 ms. 3.2's board test measured 13 ms
for 256x64 over SPI.

## Work orders

One worker at a time. Each ends with its own tests passing.

### WO1: both elements in the runtime

`src/widgets/icon_menu/` and `src/widgets/page_dots/`, C++11, no heap.

**Done when** tests cover 1, 2 and 20 options, both kinds of icon, the ends with and without
`cycle`, a turn in the middle of a slide, a value from outside, each size in `looks.png`, and
that nothing is redrawn once a slide has ended.

### WO2: schema, generator, canvas and designer

The manifests, and **a list of image names, which no attribute holds today:** checked, found by
"find references", followed by Rename, and written as a table in flash. In the designer, the
options editor gains an icon beside each caption, chosen from the project's images or given as a
character. Palette entries with their own icons.

**Done when** a menu is built with no XML typed, the canvas matches the runtime pixel for pixel,
slides included, and a project that uses neither generates what it did before.

### WO3: documents, example, sizes and board test

Reference pages, an icon-menu example with images that opens screens, the measured costs, a board
test for the sitting with 3.3 and 3.5, then the full suites once and the pull request.

## Boundary

**In:** the above. **Out:** choosing icons by sight (4.2); a grid of icons; icons in the list's
rows; icons the sketch supplies while running; a different icon for the chosen one; standing
menus or dots; changing screens by itself.

## Risks

- **The image list is the largest new part,** because it touches checking, renaming, the
  generator and the designer. If it grows, it becomes a second pull request.
- **Attribute names are permanent** once released: decision 22.
- **4.2 may want to change how icons are named.** Using `glyphs` exactly as today's glyph element
  has it means one picker can serve both.

## Decisions for the owner

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 9 | Icons slide or jump (the roadmap's question) | **Both, jumping at first.** `animate_duration_ms`, as the progress bar has it: 0 jumps, 150 slides well. The example slides | Slide at first. Prettier with no setting, but the sketch waits about 25 ms for each step over I2C |
| 19 | How the chosen icon is marked while turning. At rest it has a frame | **A: a filled box.** The list does the same, and it can be seen from furthest away | B: a frame, lighter, but the same as at rest. C: a line under it, the lightest |
| 20 | Where icons come from | **Images or an icon font, one or the other for each menu.** Images cost far less flash and can be drawn by the user; a font is quicker to try | Only a font: less to build, but large and hard to choose from until 4.2. Only images: nothing to use without drawing or finding some |
| 21 | Dots in the menu | **`dots="true"` on the menu, off at first.** Page dots bound to the menu's subject would move only after a press | No dots in the menu |
| 22 | Names. **Permanent once released** | **`u8g2gl_icon_menu`:** `options`, `images`, `glyphs`, `icon_font`, `font`, `value`, `bind_value`, `cycle`, `dots`, `icon_gap`, `animate_duration_ms`. **`u8g2gl_page_dots`:** `count`, `value`, `bind_value` | Other names. These match the list, the glyph and the progress bar; `value` counts from 0, as theirs does |

## What was checked, and what was not

**Tried,** in throwaway programs outside the repository: every picture, the slide, the sizes that
fit, and the costs for three boards. **Tried with today's `u8g2gl`:** the invisible character.
**Estimated:** the time of a frame over I2C. **Not done:** nothing was run on a board, and the
designer's part was not tried.

## Status log

| Date | Event |
|---|---|
| 2027-01-01 | Planned at the owner's request, passed on by the roadmap session ("tell phase 3 to plan 3.4"). `next` at 1.2.1 merged into `phase-3` first |
| 2027-01-01 | **Approved by the owner in the phase 3 session** ("approved"), with decisions 9 and 19 to 22 as recommended |
| 2027-01-01 | `next`'s turned text (1.2.1) merged in first |
| 2027-01-01 | Built. Four things the plan did not say: choosing icons by sight was needed here for both kinds, because nobody can type the gear, so 4.2 has a start; adding a menu to a screen starts it with three icons of a 906-byte font; a character without its font is an error; and the example, `10_IconMenu`, has icons drawn for it |
| 2027-01-01 | **For the owner:** the hosted designer's first download is 1,305,632 bytes and its limit is 1,300,000. It was 1,300,207 before 3.4, once `next` was merged. Raising the limit is a hosting-cost decision, so that one test is left failing |
| 2027-01-01 | 3.4 merged into `phase-3` by the owner. The owner then decided, in the roadmap session, to raise the download limit to 1,500,000 bytes; it follows in a pull request of its own |
| 2027-01-01 | The owner, on seeing it: dots should appear only when the menu does not fit, since they show how many pages there are. `dots="true"` now means that |
