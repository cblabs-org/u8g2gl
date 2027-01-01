# Phase 4: outlines of 4.2 and 4.3

Outlines only. Each gets its own plan when its turn comes, because the code will have moved.
The decisions are in [PLAN.md](PLAN.md#decisions-for-the-owner).

## 4.2 Icon picker

**What someone will be able to do:** press *Choose an icon* on a glyph element, or add an icon
from the Add panel. Search by name ("wifi", "arrow"), pick a size, and see it drawn by U8g2's own
code. Only the icons chosen go into the firmware.

**How it would work:**
- A data file, built from U8g2's source as the font samples are, lists each offered icon: its
  set, name, code, sizes and pixels. It is fetched when the picker first opens.
- Choosing an icon adds it to an icon font in the project, such as `fonts/icons_16.bdf`, and
  declares that font once. The set's licence file is written beside it. The generated code already
  names such a file.
- The glyph's fields show the icon instead of a number. A table of icons, chosen by a bound value,
  is edited as a row of pictures. 3.4's icon menu should use the same control.
- *Remove unused icons* takes out the ones no element uses, and says how much flash that saves.

**To settle in its plan:**
- The codes icons get in the project's font. Some of Open Iconic's are invisible characters, which
  3.4's trial ran into. Giving each icon a typeable code solves that, and lets one file hold icons
  from several sets.
- What happens to a design that names a whole icon font today. Nothing should change until the
  author asks.
- Whether one icon font per size is enough. A font's box is its largest glyph's, which affects how
  a smaller icon is centred.

**Size:** the smallest of the three. **Main files:** a new `designer/src/icons-picker/`, a
catalogue build step, the glyph's panel fields.

## 4.3 Bitmap painter

**What someone will be able to do:** open any image in the project and correct it pixel by pixel:
pencil, eraser, line, fill, pattern brushes, select, flip, rotate and invert, with undo. Start one
from nothing. Turn selected elements into one image.

**How it would work:**
- It edits the `.xbm` file 4.1 writes. An image with a kept original says that adjusting it again
  will replace the painting, and asks.
- A `<convert>` is turned into an `<xbm>` first, after asking. The PNG stays.
- Undo belongs to the painter until it is saved.
- The grid and the tools know nothing about images or fonts, so that the font builder (F.5) uses them.
- *Turn into one image* draws the selected elements with the canvas's own module, so the pixels
  are the device's, then replaces them in one step. It can refuse: an element bound to a value
  would stop changing, and one that takes input would stop working.

**To settle in its plan:**
- A bitmap holds lit and unlit pixels only. Elements that clear or invert what is beneath them may
  not look the same once turned into one.
- Where it opens: in place of the canvas, or as a tab beside it.
- Whether painting on an image used by several screens shows them all.

**Size:** the largest. **Main files:** a new `designer/src/painter/`, the editor tabs, the canvas
commands. 2.3 should be merged first, because both change the canvas.
