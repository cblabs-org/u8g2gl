# Roadmap

What we plan to build after version 1.0, in phases. Each phase is a set of
projects, and each project can be released on its own.

This is a draft of intent, not a promise: there are no dates, and the order may
change. A project starts only when its own plan has been approved.

## At a glance

| Phase | Goal | Projects | Depends on |
|---|---|---|---|
| [1. Canvas essentials](#phase-1-canvas-essentials) | Editing feels complete and familiar | 1.1 to 1.4 | Nothing |
| [2. A fuller palette](#phase-2-a-fuller-palette) | Everything useful U8g2 can draw, and more working controls | 2.1 to 2.8 | Nothing; 2.5 and 2.6 need 2.4 |
| [3. Images and icons](#phase-3-images-and-icons) | From any picture to a good 1-bit image, without leaving the designer | 3.1 to 3.3 | Nothing |
| [4. Animation](#phase-4-animation) | Moving images on the display | 4.1 and 4.2 | 3.1 and 3.3 |
| [5. Screen flow](#phase-5-screen-flow) | See and edit how screens connect | 5.1 | Nothing |
| [Font builder](#separate-initiative-font-builder) | Make and edit bitmap fonts | F.1 to F.4 | Runs separately; shares work with 3.3 |

## What every project keeps to

- **Everything is in the designer.** Nothing can be done only by editing XML.
- **RAM comes first.** A feature costs nothing in firmware that does not use it,
  and each project reports its flash and RAM.
- **The canvas is the runtime.** New elements are drawn by the same code on the
  canvas and on the device.
- **1.x stays compatible.** New elements and attributes are additions, as
  [Compatibility](docs/reference/compatibility.md) promises. Phases 2 and 4 add
  to the schema, so each needs a decision on its version number.

## Phase 1: Canvas essentials

Designer only: no change to the schema or the runtime.

| Project | What it delivers |
|---|---|
| **1.1 Undo and clipboard** | Undo and redo while the canvas has the keyboard. Copy, cut, paste and select all, including pasting into another screen. |
| **1.2 Grid, zoom and pan** | A pixel grid, a separate 8-pixel tile grid, rulers, Ctrl/⌘+scroll zoom about the pointer, zoom keys, and panning. The [designer specification](docs/ui_spec.md#8-the-canvas) already describes most of this. |
| **1.3 Order, group and lock** | Bring forward and send back, and drag to reorder in the element tree. Group elements into a container, and ungroup them. Lock an element in the designer so it cannot be moved by accident. |
| **1.4 Finishing touches** | Align a single element to the display, resize from the centre, and save a screen as a PNG from the designer. |

**Done when** a screen can be laid out, rearranged and corrected without touching
the XML.

## Phase 2: A fuller palette

Changes the schema, the runtime and the designer.

| Project | What it delivers | To settle first |
|---|---|---|
| **2.1 Drawing colour** | Shapes that clear or invert what is beneath them, as well as light it. Today only text, images and other objects can. Also a drop shadow for buttons. | What to do for ellipses, which U8g2 does not draw reliably in invert (XOR) mode. |
| **2.2 Rotated and double-size text** | Labels turned by 90, 180 or 270 degrees, and text or icons at twice their size without a second font. | How a turned label measures, aligns, clips and scrolls. |
| **2.3 Polygon** | A polygon with corners you can drag, add and remove, outlined or filled. | Which can be filled: U8g2 fills convex shapes only, with six points at most unless it is rebuilt. |
| **2.4 Checkbox, and adjusting a value** | A checkbox with a caption, which a press toggles. A way for buttons and encoders to change a focused element's value, not just move the focus. | How a user starts and stops adjusting: today next and previous always move the focus. |
| **2.5 Slider and number stepper** | A horizontal or vertical slider, and a number that steps up and down. Both have a range and a step, are bound to a value, and are changed by input. | Their look on small displays, focused and being adjusted. |
| **2.6 Choosing from a list** | Radio buttons, a one-line option selector, and a scrolling list with a highlighted row. | Where the options come from: fixed in the design, or filled by the sketch. |
| **2.7 Multi-line text** | A text area that wraps, with alignment, line spacing and a limit on lines. It shows text; typing on the device is not included. | Where the wrapping is worked out, and what it costs in RAM. |
| **2.8 Progress arc and gauge** | A circular progress bar, and a needle over a tick scale. The progress bar also gains a minimum and maximum. | An earlier plan for this was approved but not started. It needs updating for the 1.x schema. |

U8g2 supports rotated text directly, in four directions, and it is on by default.
It can be compiled out to save flash on small boards, so generated code that needs
it must say so clearly when it is missing.

### How much of U8g2 we cover

Checked against U8g2 2.36.18, the version we build with, by tracing each routine
through the runtime, the schema and the designer.

| Area | Covered | Missing |
|---|---|---|
| **Shapes** | Pixel, lines, box, rounded box, circle, ellipse, arc and triangle, filled or outlined, with quarters of a circle or ellipse | Polygon (2.3); choosing the drawing colour (2.1) |
| **Text** | UTF-8 text, single glyphs, solid or transparent background, scrolling log | Rotation and double size (2.2); wrapping (2.7); kerning and right-to-left text (not planned) |
| **Images** | XBM, solid or transparent | Nothing that matters: U8g2's older bitmap format draws the same pictures |
| **Buttons** | Border, rounded corners, invert | Shadow (2.1) |
| **Menus and input** | Buttons, switches, focus and moving between screens | Checkbox (2.4), number entry (2.5), radio buttons, options and lists (2.6); message boxes and text entry (not planned) |
| **Display** | Every full-buffer display, rotation and mirroring | Page-buffer mode, which the design rules out. Contrast, sleep and flip stay in your sketch, which can call U8g2 directly |

To keep this true, 2.1 also adds a check that lists any drawing routine a new
U8g2 version brings that we have neither covered nor chosen to leave out.

**Done when** each new element has a palette entry, a full property panel, a
reference page and a tested example, and has been checked on a real display.

## Phase 3: Images and icons

| Project | What it delivers |
|---|---|
| **3.1 Image import** | Drop a PNG, JPEG, BMP or GIF on the canvas, or paste an existing C byte array. Crop, resize, and adjust brightness, contrast, threshold and inversion, with a choice of dithering. A live 1-bit preview at the display's real size, with the flash it will use. |
| **3.2 Icon picker** | Search and choose icons by sight, from the icon fonts U8g2 already includes, instead of typing a character number. Only the glyphs used go into the firmware. |
| **3.3 Bitmap painter** | Draw and correct an image pixel by pixel: pencil, eraser, line, fill, pattern brushes, select, flip, rotate and invert. Turn selected elements into one bitmap. |

**To settle first:**

- Whether an import keeps the original file and its settings, so it can be
  adjusted again, or only the finished 1-bit image.
- Whether "only the glyphs used" can work for U8g2's built-in fonts, which are
  compiled already, and what their licences ask of us.

**Done when** someone with only a photo or logo can get a clean image onto their
display without another tool.

## Phase 4: Animation

| Project | What it delivers |
|---|---|
| **4.1 Animated image** | An element that plays a set of frames kept in flash: speed, loop or play once, and start and stop from a bound value. |
| **4.2 Frame import and editing** | Make the frames from an animated GIF, a set of images or a short video. Reorder, copy and time them, see the frame before through the current one, and edit each in the bitmap painter. |

**To settle first:**

- How frames are stored. They add up quickly: one second of full-screen 128×64
  animation at 10 frames a second is 10 KB uncompressed.
- Whether video is worth supporting, or GIF and image sequences are enough.

This is frame playback in one element. A timeline that moves elements around the
screen stays [out of scope](docs/ui_spec.md#14-deliberately-not-in-scope).

**Done when** an animation plays at the chosen speed on a real display, and the
designer shows its flash cost before you add it.

## Phase 5: Screen flow

| Project | What it delivers |
|---|---|
| **5.1 Screen-flow view** | Every screen on one page, with arrows for the events that load another screen or go back. Drag an arrow to connect two screens, then try the flow with the existing input preview. It is described in the [designer specification](docs/ui_spec.md#73-screen-flow-context). |

**Done when** navigation for a multi-screen project can be built and tried
without opening a screen's XML.

## Separate initiative: Font builder

A builder for BDF fonts inside the designer: start from nothing, from an existing
BDF, or from a TrueType or OpenType font, and finish with a font compiled into
your project. It is large enough to have its own plan, and can run alongside the
phases above.

| Project | What it delivers |
|---|---|
| **F.1 Research** | A short report recommending what to reuse and what to write, with a working trial of the riskiest part: turning an outline font into clean small bitmaps in the browser. |
| **F.2 Read, edit and save BDF** | Open a BDF, change its glyphs, spacing and font settings, and save it with nothing lost. |
| **F.3 Import outline fonts** | Turn TTF, OTF and WOFF files into BDF at a chosen pixel height and set of characters, then correct the glyphs by hand. |
| **F.4 Build your own** | New fonts and icon fonts from scratch: a glyph grid, live sample text at real size, copying glyphs between fonts, and the compiled size as you work. |

**Where the research starts:**

- **What we already have:** U8g2's `bdfconv`, which we run in the browser to
  compile BDF fonts, and U8g2's own font tools, which include `otf2bdf`.
- **Reading BDF:** [bdfparser-js](https://github.com/tomchen/bdfparser-js) (MIT).
  Check whether it can write a BDF as well as read one.
- **Outline fonts:** [FreeType](https://freetype.org/) compiled to WebAssembly,
  or [opentype.js](https://github.com/opentypejs/opentype.js) (MIT).
- **Editors to learn from:**
  [pixel-font-lab](https://github.com/aa-blinov/pixel-font-lab) (MIT) and
  [bdfeditor](https://github.com/yonirom/bdfeditor) (Apache-2.0).

**To settle first:**

- The quality of small sizes. Outline fonts turn ragged below about 12 pixels,
  so hinting and hand correction matter more than the conversion itself.
- Font licences. Many do not allow a converted copy to be shared, so the designer
  should keep the licence with the font and say what it found.
- How much of the pixel editor is shared with the bitmap painter (3.3). Whichever
  comes first should be built for both.

**Done when** a font can be made or converted, corrected, and drawn on a real
display without leaving the designer.

## Not planned

| Idea | Why not now |
|---|---|
| Other display libraries, or colour displays | U8G2GL is for monochrome displays that U8g2 drives |
| A public gallery of designs | It needs hosting and moderation, and there is no demand yet |
| Rebuilding a design from existing U8g2 drawing code | Useful for moving a project over, but hard to do reliably. Worth another look after Phase 3 |
| Typing text on the device | With buttons alone it means stepping through one character at a time. Worth another look after 2.5 |
| Message boxes over a screen | The runtime has no way to draw one screen over another yet. A separate screen does the job today |
| Kerning, right-to-left and joined scripts | U8g2 has routines for these, but they need their own font data and testing by people who read those scripts |
