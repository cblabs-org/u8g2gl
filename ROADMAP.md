# Roadmap

What we plan to build after version 1.0, in phases. Each phase is a set of
projects, and each project can be released on its own.

This is a draft of intent, not a promise: there are no dates, and the order may
change. A project starts only when its own plan has been approved.

## At a glance

| Phase | Goal | Projects | Depends on |
|---|---|---|---|
| [1. Canvas essentials](#phase-1-canvas-essentials) | Editing feels complete and familiar, for you and your AI agent | 1.1 to 1.5 | Nothing |
| [2. A fuller palette](#phase-2-a-fuller-palette) | Everything useful U8g2 can draw, and more working controls | 2.1 to 2.8 | Nothing; 2.5 and 2.6 need 2.4, and 2.8 needs 2.5 |
| [3. Charts and status](#phase-3-charts-and-status) | Show how a value changes over time, and the state of a device at a glance | 3.1 to 3.8 | 3.2 needs 3.1; 3.4 needs 2.6; 3.7 needs 3.6 |
| [4. Images and icons](#phase-4-images-and-icons) | From any picture to a good 1-bit image, without leaving the designer | 4.1 to 4.3 | Nothing |
| [5. Animation](#phase-5-animation) | Moving images on the display | 5.1 and 5.2 | 4.1 and 4.3 |
| [6. Screen flow](#phase-6-screen-flow) | See and edit how screens connect | 6.1 | Nothing |
| [Fonts](#separate-initiative-fonts) | Find the right font quickly, then make and edit your own | F.1 to F.5 | Runs separately; F.1 needs nothing, F.5 shares work with 4.3 |
| [Shared widgets](#separate-initiative-shared-widgets) | Use widgets other people have made, and share your own | S.1 to S.3 | Runs separately; nothing |

## What every project keeps to

- **Everything is in the designer.** Nothing can be done only by editing XML.
- **RAM comes first.** A feature costs nothing in firmware that does not use it,
  and each project reports its flash and RAM.
- **The canvas is the runtime.** New elements are drawn by the same code on the
  canvas and on the device.
- **1.x stays compatible.** New elements and attributes are additions, as
  [Compatibility](docs/reference/compatibility.md) promises. Phases 2, 3 and
  5 add to the schema, so each needs a decision on its version number.

## Phase 1: Canvas essentials

The designer, and the command line and website for 1.5. No change to the schema
or the runtime.

| Project | What it delivers |
|---|---|
| **1.1 Undo and clipboard** | Undo and redo while the canvas has the keyboard. Copy, cut, paste and select all, including pasting into another screen. |
| **1.2 Grid, zoom and pan** | A pixel grid, a separate 8-pixel tile grid, rulers, Ctrl/⌘+scroll zoom about the pointer, zoom keys, and panning. The [designer specification](docs/ui_spec.md#8-the-canvas) already describes most of this. |
| **1.3 Order, group and lock** | Bring forward and send back, and drag to reorder in the element tree. Group elements into a container, and ungroup them. Lock an element in the designer so it cannot be moved by accident. |
| **1.4 Finishing touches** | Align a single element to its container, or to the display when it is not in one, resize from the centre, and save a screen as a PNG from the designer. |
| **1.5 Design with an AI agent** | A website page on using U8G2GL with Claude Code and Antigravity, and a skill that makes an agent good at it. The agent asks what it needs to know, drafts the screens, shows the picture, and offers a review in the designer before it generates the C++. |

How 1.5 works:

- **`u8g2gl skill install`** puts the skill where Claude Code or Antigravity looks
  for it, in the project or, with `--global`, for every project. `--dir` names any
  other folder, for any other agent. It never replaces a skill you have edited
  unless told to.
- **`u8g2gl agent-guide`** prints the full guide for the installed version. The
  skill itself is small and sends the agent there, so updating the npm package
  updates the guide with nothing to reinstall. It also says when the skill is out
  of date.
- **The website offers the same small skill** as a download, and is published only
  once a released version has both commands.
- **The existing agent guide is revised**: it gains the designer review step, and
  no longer recommends another drawing tool. The concept document and the
  designer specification also stop naming that tool.

**Done when** a screen can be laid out, rearranged and corrected without touching
the XML, and the website's page has been followed from start to finish in both
Claude Code and Antigravity.

## Phase 2: A fuller palette

Changes the schema, the runtime and the designer.

| Project | What it delivers | To settle first |
|---|---|---|
| **2.1 Drawing colour** | Shapes that clear or invert what is beneath them, as well as light it. Today only text, images and other objects can. Also a drop shadow for buttons. | What to do for curved shapes, which U8g2 does not draw correctly in invert (XOR) mode. |
| **2.2 Rotated and double-size text** | Labels turned by 90, 180 or 270 degrees, and text or icons at twice their size without a second font. | How a turned label measures, aligns, clips and scrolls. Also how to draw double size: U8g2's own version puts letters in the wrong place. |
| **2.3 Polygon** | A polygon with corners you can drag, add and remove, outlined or filled. | Which can be filled: U8g2 fills convex shapes only, with six points at most unless its source is edited. |
| **2.4 Checkbox, and adjusting a value** | A checkbox with a caption, which a press toggles. A way for buttons and encoders to change a focused element's value, not just move the focus. | How a user starts and stops adjusting: today next and previous always move the focus. |
| **2.5 Slider and number stepper** | A horizontal or vertical slider, and a number that steps up and down. Both have a range and a step, are bound to a value, and are changed by input. | Their look on small displays, focused and being adjusted. |
| **2.6 Choosing from a list** | Radio buttons, a one-line option selector, and a scrolling list with a highlighted row. | Where the options come from: fixed in the design, or filled by the sketch. |
| **2.7 Multi-line text** | A text area that wraps, with alignment, line spacing and a limit on lines. It shows text; typing on the device is not included. | Where the wrapping is worked out, and what it costs in RAM. |
| **2.8 Progress arc and gauge** | A circular progress bar, and a needle over a tick scale. The progress bar also gains a minimum and maximum. | How the range is shared with the slider and number stepper (2.5), which come first. |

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
| **Menus and input** | Buttons, switches, focus and moving between screens | Checkbox (2.4), number entry (2.5), radio buttons, options and lists (2.6); message boxes (3.6, a study first); text entry (not planned) |
| **Display** | Every full-buffer display, rotation and mirroring | Page-buffer mode, which the design rules out. Contrast, sleep and flip stay in your sketch, which can call U8g2 directly |

To keep this true, 2.1 also adds a check that lists any drawing routine a new
U8g2 version brings that we have neither covered nor chosen to leave out.

**Done when** each new element has a palette entry, a full property panel, a
reference page and a tested example, and has been checked on a real display.

## Phase 3: Charts and status

Changes the schema, the runtime and the designer. Chosen by looking at one source
file from each of 686 public projects that use U8g2, for graphics that people
write again each time and that we do not have.

| Project | What it delivers | To settle first |
|---|---|---|
| **3.1 Series** | A list of numbers declared once in the project, with a type and a length. The sketch adds one reading at a time, or replaces them all. Several charts and screens can show the same series, and the designer fills it with sample readings. | Whether a list of numbers can be bound like a single value. The design specification says today that lists cannot be. |
| **3.2 Chart** | One element that draws a series as a history line, as bars (an equalizer, with optional peak marks) or as a live trace, with a fixed or automatic scale. | How automatic scaling avoids jumping about, and how much room labels and a grid may take on a small display. |
| **3.3 Battery and signal** | Two icons that follow a value, with charging, low and unknown states. | How many steps can be told apart at common sizes. |
| **3.4 Icon menu and page dots** | A row of icons to move through, and dots that show which page you are on. The dots can also be used alone. | Whether icons slide or jump: sliding redraws the whole display, which is slow over I2C. |
| **3.5 Spinner** | A small "busy" animation. | Nothing. |
| **3.6 Pop-up study** | A short report on drawing a message or a yes/no question over the current screen: what it needs from the runtime, what it costs in RAM, and where the focus goes. No element is built until it is agreed. | Nothing. |
| **3.7 Pop-ups** | A screen drawn over the one it was opened from, for a message or a question. Follows the study in 3.6, and is released after the rest of this phase. | How a screen is marked as a pop-up: on the screen, or where it is opened. |
| **3.8 Easier code behind a screen** | Less to look up when writing the sketch: a getter to match every setter, comments on the generated names, a guide to asking a question and acting on the answer, and a callback when a screen opens or closes. | Whether coming back to a screen counts as opening it. |

How a series is stored:

- **U8G2GL allocates it by default**, at the type and length in the design, with
  no heap, and reports what it costs: 128 one-byte readings are 128 bytes.
- **A sketch can supply its own memory later**, for readings it already holds, a
  length known only at run time, or an ESP32's external memory. 3.1 is designed so
  this can be added without breaking anything, but does not have to include it.

What 3.8 covers, from comparing our generated code with Visual Basic 6 and LVGL:

- **`ui_get_<value>()` beside `ui_set_<value>()`**, returning the enum's own type
  where the value has one, so a sketch need not keep its own copy.
- **A comment on each name in `ui.hpp`** saying what it is and what it is bound to.
  Setting the text of a bound label shows nothing today, and only the manual says so.
- **A guide page** that puts the existing parts together: open a screen, take the
  answer in a callback and go back. It also shows one callback serving several
  buttons, and why nothing waits for the answer.
- **Callbacks when a screen opens and closes**, to start a Wi-Fi scan, for example.
  They add to the schema, take no RAM, and cost a few bytes of flash where used.
- **A note on `add_observer()`**: a sketch cannot watch a value declared in the
  design, because there is no spare slot. Supporting that would take about 8 bytes
  of RAM for each watched value, and is left for later.

**Done when** a real display shows a day of temperature readings, a moving
equalizer and a battery level, and each element has a palette entry, a full
property panel, a reference page and a tested example.

## Phase 4: Images and icons

| Project | What it delivers |
|---|---|
| **4.1 Image import** | Drop a PNG, JPEG, BMP or GIF on the canvas, or paste an existing C byte array. Crop, resize, and adjust brightness, contrast, threshold and inversion, with a choice of dithering. A live 1-bit preview at the display's real size, with the flash it will use. |
| **4.2 Icon picker** | Search and choose icons by sight, from the icon fonts U8g2 already includes, instead of typing a character number. Only the glyphs used go into the firmware. |
| **4.3 Bitmap painter** | Draw and correct an image pixel by pixel: pencil, eraser, line, fill, pattern brushes, select, flip, rotate and invert. Turn selected elements into one bitmap. |

**To settle first:**

- Whether an import keeps the original file and its settings, so it can be
  adjusted again, or only the finished 1-bit image.
- Whether "only the glyphs used" can work for U8g2's built-in fonts, which are
  compiled already, and what their licences ask of us.

**Done when** someone with only a photo or logo can get a clean image onto their
display without another tool.

## Phase 5: Animation

| Project | What it delivers |
|---|---|
| **5.1 Animated image** | An element that plays a set of frames kept in flash: speed, loop or play once, and start and stop from a bound value. |
| **5.2 Frame import and editing** | Make the frames from an animated GIF, a set of images or a short video. Reorder, copy and time them, see the frame before through the current one, and edit each in the bitmap painter. |

**To settle first:**

- How frames are stored. They add up quickly: one second of full-screen 128×64
  animation at 10 frames a second is 10 KB uncompressed.
- Whether video is worth supporting, or GIF and image sequences are enough.

This is frame playback in one element. A timeline that moves elements around the
screen stays [out of scope](docs/ui_spec.md#14-deliberately-not-in-scope).

**Done when** an animation plays at the chosen speed on a real display, and the
designer shows its flash cost before you add it.

## Phase 6: Screen flow

| Project | What it delivers |
|---|---|
| **6.1 Screen-flow view** | Every screen on one page, with arrows for the events that load another screen or go back. Drag an arrow to connect two screens, then try the flow with the existing input preview. It is described in the [designer specification](docs/ui_spec.md#73-screen-flow-context). |

**Done when** navigation for a multi-screen project can be built and tried
without opening a screen's XML.

## Separate initiative: Fonts

First make the fonts we have easy to choose from. The Fonts view lists all 2,039
of U8g2's fonts in one long list, though many are one design in different sizes,
weights and character sets: Helvetica alone is 48 of them.

Then add a builder for BDF fonts inside the designer: start from nothing, from an
existing BDF, or from a TrueType or OpenType font, and finish with a font compiled
into your project.

This is large enough to have its own plan, and can run alongside the phases above.

| Project | What it delivers |
|---|---|
| **F.1 Font families** | One row for each family, drawn in its own font, that opens to show its sizes, weights and character sets. Search still finds a single font, and shows it inside its family. So do the filters for fixed or proportional width and for size, which go by each font's measured widths, not its name. The font field in the property panel works the same way, and so do your project's own fonts. |
| **F.2 Builder research** | A short report recommending what to reuse and what to write, with a working trial of the riskiest part: turning an outline font into clean small bitmaps in the browser. |
| **F.3 Read, edit and save BDF** | Open a BDF, change its glyphs, spacing and font settings, and save it with nothing lost. |
| **F.4 Import outline fonts** | Turn TTF, OTF and WOFF files into BDF at a chosen pixel height and set of characters, then correct the glyphs by hand. |
| **F.5 Build your own** | New fonts and icon fonts from scratch: a glyph grid, live sample text at real size, copying glyphs between fonts, and the compiled size as you work. |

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

- Where families come from. Names alone are not enough: 138 fonts lack the usual
  ending. U8g2's build files record the source font, spacing and character set
  behind each one, but group them by who made them, not by design. So start from
  those files, check the families by eye, and test that no font is left out.
- The quality of small sizes. Outline fonts turn ragged below about 12 pixels,
  so hinting and hand correction matter more than the conversion itself.
- Font licences. Many do not allow a converted copy to be shared, so the designer
  should keep the licence with the font and say what it found.
- How much of the pixel editor is shared with the bitmap painter (4.3). Whichever
  comes first should be built for both.

**Done when** a font can be found in a few clicks, and one can be made or
converted, corrected, and drawn on a real display without leaving the designer.

## Separate initiative: Shared widgets

A custom widget is already one folder, with its description, its C++ and its entry
in the designer's palette, and you can share one by copying it. What is missing is
a safe way to do that: a copied widget can need fonts or images the project does
not have, two authors can choose the same name, and nothing records its version or
which U8G2GL it works with.

| Project | What it delivers |
|---|---|
| **S.1 Package format** | What a shared widget contains: its files, the fonts and images it needs, its author, licence and version, and the U8G2GL versions it works with. `validate` checks all of it. |
| **S.2 Add, update and remove** | Commands that copy a widget from a Git repository into the project at a fixed version, and record where it came from. The files are yours to read and commit, and the project builds offline. The designer can do the same. |
| **S.3 Example packages** | Two or three widgets that are popular but too special to build in, such as animated eyes, a QR code or a radio waterfall. They prove the format and show authors how to do it. |

**To settle first:**

- **Trust.** A C++ widget is someone else's code in your firmware, and the designer
  compiles and runs it to draw it. What is shown, and what is asked, before one is
  added.
- **Names.** How an author's prefix keeps two widgets apart, in the XML and in C++.
- **The online designer.** The designer on your computer compiles C++ widgets with
  a toolchain. How the online one draws a shared widget is open.
- **Edited copies.** What an update does to a widget you have changed.

A central registry or gallery is not part of this. It can follow once people are
sharing widgets.

**Done when** someone can add another person's widget, see it in the designer, and
build it for both Arduino and PlatformIO, without copying a file by hand.

## Not planned

| Idea | Why not now |
|---|---|
| Other display libraries, or colour displays | U8G2GL is for monochrome displays that U8g2 drives |
| A public gallery of designs | It needs hosting and moderation, and there is no demand yet |
| Rebuilding a design from existing U8g2 drawing code | Useful for moving a project over, but hard to do reliably. Worth another look after phase 4 |
| Typing text on the device | With buttons alone it means stepping through one character at a time. Worth another look after 2.5 |
| Compass and analogue clock face | Rare in the projects we looked at, and both can share the gauge's drawing. Worth another look after 2.8 |
| Tables, tabs, calendars and artificial horizons | Almost no small-display projects draw them |
| Kerning, right-to-left and joined scripts | U8g2 has routines for these, but they need their own font data and testing by people who read those scripts |
