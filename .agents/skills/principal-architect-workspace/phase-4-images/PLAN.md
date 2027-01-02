# Phase 4: images and icons

**Status, 2027-01-02: 4.1 is merged into `phase-4`. [4.2](4.2-icon-picker/PROJECT.md) is approved, and waits for phase 3 to reach `next`. 4.3 is an outline, not approved.**
**Roadmap:** [phase 4](../../../../ROADMAP.md#phase-4-images-and-icons), projects 4.1 to 4.3.
**Ships:** the designer, so the CLI. No schema change and no runtime change, if decisions 1 and 6
go as recommended. CLI 1.4.0 (decision 4).
**Branches:** `phase-4`, cut from `next` once the owner approves building. Each project is
`project/4.<n>-<name>`, one pull request into `phase-4`, merge commits only.
**Read from:** `next` at `659556d0` (CLI 1.2.1), and `origin/project/3.4-icon-menu` at `7bbc8061`.

## Order

| Step | Project | Why here | Needs |
|---|---|---|---|
| 1 | [4.1 Image import](4.1-image-import/PROJECT.md) | It alone meets most of the phase's goal, a photo or logo on a display. It also builds what 4.3 needs: writing an image file, and changing one that is in use | Nothing |
| 2 | [4.2 Icon picker](OUTLINES.md#42-icon-picker) | Small. Phase 3's icon menu (3.4) is hard to use without it | Nothing. Best after 2.2 and 3.4, which change the same panel fields |
| 3 | [4.3 Bitmap painter](OUTLINES.md#43-bitmap-painter) | The largest. Phase 5 needs it, and so does the font builder (F.5) | 4.1 |

## Decisions for the owner

**Needed before 4.1 starts. All four accepted as recommended, 2027-01-01:**

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 1 | Does an import keep the original? (the roadmap's question) | **Yes: a reduced copy and its settings, beside the finished image.** You can adjust it again at any time. The firmware uses only the finished image. The copy is at most 1,024 pixels on its long side, and carries no camera details such as where a photo was taken. A tick box turns it off | **Only the finished image:** nothing extra in the project, but a small change means importing again. **Or settings in the XML, converted at each build:** needs new schema, and the command line would need its own JPEG, GIF and BMP readers |
| 2 | The order | **4.1, 4.2, 4.3** | 4.1, 4.3, 4.2: reaches phase 5 sooner, and leaves 3.4 without a picker for longer |
| 3 | Start 4.1 while phases 2 and 3 are still being built? The [rules](../../../rules/04-branch-hygiene.md#how-many-phases-at-once) allow two at once, so this is an exception | **Yes, 4.1 only.** It shares almost no code with either: see [the overlap](#where-the-phases-meet). Look again before 4.2 | Wait until 2.7 and 2.3 are merged |
| 4 | The phase's version number | **CLI 1.4.0,** if phase 4 ships after phase 3's 1.3.0. The runtime and schema keep whatever numbers phase 3 leaves | Ship before phase 3: then phase 4 takes 1.3 and phase 3 moves to 1.4 |

**Both accepted as recommended, 2027-01-02,** with 4.2's plan, which added emoticons and m2icon's 5 and 9 pixel files to the sets offered:

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 5 | Which icon sets the picker offers, given [their licences](#licences) | **Open Iconic (223 icons, five sizes) and U8g2's public domain sets.** Unifont's symbols can follow, as its licence also allows it. **Leave out Streamline, Siji, Waffle and IconQuadPix.** All of them can still be chosen as fonts, as today | Offer every set and show its licence. Streamline's own terms rule a picker out without a paid agreement |
| 6 | "Only the glyphs used" (the roadmap's question) | **It works. The picker writes the chosen icons to a small icon font in the project,** which the existing `<bdf>` support compiles. No schema or runtime change, and the painter and font builder can edit it later | `range` on `<builtin>`: no extra file, but it is new schema, and the licence notice has no place in the project |

## Does anything need a schema or runtime change?

| Project | Schema | Runtime | Generated C++ for existing projects |
|---|---|---|---|
| 4.1 | No | No | Does not move |
| 4.2 | No, with decision 6 as recommended | No | Does not move |
| 4.3 | No | No | Does not move |

The elements needed are there already: a bitmap drawn from a declared `<xbm>`, and a glyph drawn
from a `<bdf>` font.

## "Only the glyphs used": what the trial showed

U8g2's fonts are compiled already, and a font is linked whole. But its compiled format is a list
of separate glyphs, so glyphs can be copied out of it. U8g2's own source also has every icon set
recommended here as a BDF file.

| Font | Whole | Four icons, cut from the compiled font | Four icons, from the BDF with our `bdfconv` |
|---|---:|---:|---:|
| Open Iconic, 16 pixels (223 icons) | 5617 | 151 | 148 |
| Open Iconic, 32 pixels (223 icons) | 11460 | 288 | 287 |
| Streamline, 21 pixels (656 icons) | 40861 | 295 | 294 |

Every pixel and spacing matched the whole font, both ways. Cutting three glyphs also gave identical pixels in
2,007 of U8g2's 2,039 fonts. The other 32 stopped the trial's simple reader, and were not looked
into; those seen were all Crox text fonts.

For comparison, four 16-pixel icons as images are 128 bytes. So a small icon font saves little
over images at that size. At 32 pixels it is a little over half: 287 bytes against 512. Its other use is that a bound value can choose
between the icons of one font.

**Icons can be found by name.** Open Iconic's and Streamline's BDF files name each icon, such as
`account-login`. Siji and Waffle have only codes.

## Licences

Read in U8g2's own source and wiki text, and at each set's home page on 2027-01-01. This is a
reading of the terms, not legal advice.

| Set | Terms | What it means for a picker |
|---|---|---|
| **Open Iconic** | U8g2 says SIL Open Font License. The project itself says MIT for the icons and the Open Font License for the font | Usable. Keep the notice with the copy: the picker writes a licence file beside the icon font |
| **m2icon, emoticons, TwelveDings** | U8g2 records all three as public domain | Usable |
| **Cursor** (X11) | "These glyphs are unencumbered" | Usable |
| **Battery** | No licence is stated | Ask U8g2's author first. Phase 3 draws its own battery |
| **Unifont** | Open Font License 1.1, or GPL 2 or later with a font exception | Usable under the first, with its notice |
| **Streamline** | Free with a link to Streamline; at most 50 icons in a project; files may not be passed on. Apps that let people choose its icons "need an Enterprise agreement" | **Leave out** |
| **Siji** | GPL 2, no font exception | **Leave out.** It may require a firmware that uses it to be GPL too |
| **Waffle** | GPL 3, no font exception | **Leave out,** for the same reason |
| **IconQuadPix** | Creative Commons NonCommercial | **Leave out** |

**This reaches further than phase 4.** U8g2 includes all these sets, so our npm package and the
online designer carry them already, and the font chooser offers them with no word about their
terms. That is a question for the owner and the roadmap session. This plan does not change it.

## Where the phases meet

Checked against `next`, and against phase 3 including 3.4's branch.

| Files | Phase 4 | Phases 2 and 3 |
|---|---|---|
| Canvas panel, clipboard, canvas commands, file chooser, the images section of the `globals.xml` form, `cli/src/core/images/` | 4.1 changes them | **No commits since phase 1** |
| `panel/editors.tsx` | 4.1 adds one button to the image field | Phase 2 added option editing; phase 3 adds more, and 3.4 puts icons in it. Small conflicts |
| `panel/panel-controller.ts`, `editing/insert-element.ts`, `workspace.ts` | Small additions | Both have changed some of them. Small conflicts |
| `editing/canvas-editor.ts`, `selection/` | 4.1: nothing. 4.3: turning elements into an image | 2.3, still to come, adds corner handles here |
| Glyph element and its panel | 4.2 | 2.2 has changed it. 3.4 uses the same way of naming icons |
| `ChangeLog`, `cli/package.json`, `ui_spec.md`, `design_spec.md`, `project-files.md` | Lines added | Lines added. Keep both |
| Schema, runtime, generator, registries, goldens | **Nothing** | Most of both phases |

To keep it small, the importer and the painter are folders of their own, joined to the rest in a
few lines. `next` is merged into `phase-4` before each project starts, and once more before
its pull request.

**3.4 and 4.2.** 3.4 gives each icon as an image or as a character, and its plan says 4.2 is the
answer to characters nobody can type. Nothing in 3.4 needs to change: 4.1's images and 4.2's icon
fonts both fit what it accepts.

## Risks

| Risk | What we do |
|---|---|
| **A change of size breaks a screen.** A bitmap element must be exactly its image's size, in every screen that uses it | 4.1 changes the image and each element that uses it together, and lists them first |
| **Undo cannot restore a file.** The designer's undo covers XML, not images | Say so, as the file chooser does today. Settings are kept, so adjusting back is easy. 4.3 needs undo of its own while painting |
| **A private photo ends up in a public repository** | Decision 1's copy is reduced and has no camera details. The tick box says what is kept and where |
| **Browsers set to resist tracking** return altered pixels when a page reads a picture back | 4.1 checks with a known pattern first, and explains rather than importing noise |
| **Three phases at once** on one computer and one owner | Decision 3. One worker at a time here, and the full tests once per project |
| **The pixel editor is built twice**, for 4.3 and for the font builder | 4.3's grid and tools are written for both, and tested without an image file |

## Rules every project follows

The [roadmap's](../../../../ROADMAP.md#what-every-project-keeps-to), and:

- **Pictures stay in the browser.** Nothing is uploaded. The local designer writes to your disk
  through its own server; the online one writes to your folder or the zip.
- **No new dependency.** The browser reads PNG, JPEG, BMP and GIF itself.
- **No golden and no generated example moves.**
- The full C++, CLI and designer suites once, on the final commit. One CLI font test fails in
  worktrees because the folder path is too long; that is known.

## Suggested to the roadmap session

- "To settle first" for phase 4 can be replaced by decisions 1 and 6, once taken.
- 3.4 is easier to use after 4.2. The table's "depends on" could say so.
- The licence question above, for the fonts we already carry.

## What was checked, and what was not

**Tried,** in throwaway programs outside the repository:
- Cutting glyphs from U8g2's fonts, as above, with the project's own `bdfconv`.
- Reading the same picture as PNG, JPEG, BMP and GIF in Chromium 156, Firefox 157 and WebKit 27.2
  (the engine in Safari). All three read all four, within one grey level of 255 on average.
- Four ways of dithering, in [this picture](4.1-image-import/looks.png).

**Read in the source:** how images, icons and fonts are declared, compiled, drawn and edited, and
what phases 2 and 3 have changed.

**Not done:** no U8G2GL test was run, nothing was tried in the designer or on a board, and Safari
itself was not used.

## Status log

| Date | Event |
|---|---|
| 2027-01-01 | Drafted for the owner's review |
| 2027-01-01 | **Approved by the owner,** in this session. Asked to approve creating `phase-4` from `next` and building 4.1 with decisions 1 to 4 as recommended, the owner replied: "Approved, create phase-4 and build 4.1 as recommended." Decisions 5 and 6 wait for 4.2 |
| 2027-01-02 | 4.1 merged into `phase-4` ([cblabs-org/u8g2gl#301](https://github.com/cblabs-org/u8g2gl/pull/301)). **4.2 approved by the owner,** with decisions 5, 6 and 7 |
| 2027-01-02 | 4.1 finished: the undo fix ([cblabs-org/u8g2gl#308](https://github.com/cblabs-org/u8g2gl/pull/308)) and the sample ([cblabs-org/u8g2gl#309](https://github.com/cblabs-org/u8g2gl/pull/309)) are merged. On the two together, the type check and the 943 designer unit tests passed. **Not run on the two together:** the designer's browser, online, scenario and timing suites, and the CLI suite. Run them before phase 4 goes to `next` |
| 2027-01-02 | **Paused** until 1.2 is out, to save the owner's usage for it (passed on by the roadmap session). Then, in order: merge `next` into `phase-4` once it has phase 3, and start 4.2 |
| 2027-01-02 | **To do before 1.4:** phase 2 is building a gallery of samples for the README and the homepage. Once it has reached `phase-4`, add the imported pictures sample to both, linked to the sample in the designer, and show the owner both pages before they merge (the owner's choice of samples, passed on by the roadmap session) |
