# U8G2GL brand guidelines

How U8G2GL looks and sounds on its landing page (`u8g2gl.com`) and in its
tutorials. The work orders that restyle `landing/` and publish the tutorials
build from this page.

| File | What it is |
|---|---|
| This page | The rules |
| [`tokens.css`](tokens.css) | Every value, ready to use. If it and this page disagree, `tokens.css` is right |
| [`landing-page-plan.md`](landing-page-plan.md) | What the landing page says, top to bottom |
| [`tutorial-template.md`](tutorial-template.md) | How a tutorial page is built |
| [`mock-up.html`](mock-up.html) | All of it applied. Open it in a browser |
| [`logo/`](logo/), [`screens/`](screens/) | The logo files, and real display frames |

**Approved by the owner on 2026-12-24:** the Night panel direction, the pixel
wordmark with GL lit, the CB Labs vector logo, the CB Labs link, a prominent
credit to Oli Kraus and U8g2, and who may use the names (§3).

## 1. The idea: Night panel

The page feels like the product's own screen. Matte graphite, plenty of space,
and **one accent: the amber of a lit pixel**. The designer is dark graphite and
draws its canvas in the same amber, so moving from the page to the designer
feels like one product.

Three rules carry most of it:

1. **Amber means lit.** Use it for display art, the primary button, links and
   the lit half of the wordmark. Never use it as decoration.
2. **The display is the picture.** Show real screens. No stock art,
   illustrations, gradients, glows or circuit-board patterns.
3. **When in doubt, take something away.** Refined comes from space, alignment
   and few sizes of type.

## 2. Positioning and voice

**In one sentence:** U8G2GL is a visual designer for monochrome displays that
generates the C++ your firmware runs.

**For:** people building devices with small OLED and LCD screens who are tired
of nudging coordinates and reflashing.

**What sets it apart:** the canvas is the real runtime, so what you design is
what the display draws; and the output is C++ you can read.

Write like a colleague who knows the subject: plain, exact and calm.

| Do | Don't |
|---|---|
| "Drag a label onto the canvas." | "Effortlessly craft stunning interfaces" |
| Give the number: "1,637 display setups" | "Supports tons of displays" |
| Say what isn't ready: "Not on npm yet" | Hide it, or promise a date |
| "You" and "your firmware" | "Users", "we're excited to" |

British spelling. Sentence case everywhere, buttons included. No exclamation
marks, no emoji. Never invent users, testimonials or figures.

## 3. Names and logos

### U8G2GL

- In text, always **U8G2GL**, in capitals. In code it is `u8g2gl`.
- The library it builds on is **U8g2** in landing and tutorial text, the way its
  author writes it. Constructor names and code stay as they are
  (`U8G2_SSD1306_…`). Existing docs mostly say "U8G2"; change them as they are
  next edited, not in a sweep.
- **U8G2GL is built on U8g2 and is not affiliated with it.** The footer says so
  on every page. Never write "official", "by U8g2" or "U8g2's designer".
- U8g2 has its own logo: an orange serif "U∞g²" with an arrow under it. Never
  show it, and never bring ours near it: no orange, no serif, no raised 2, no ∞.

### Credit to Oli Kraus and U8g2

U8G2GL exists because U8g2 does. Its author, **Oli Kraus**, is thanked by name and
where people will see it, not in small print.

| Where | What it says |
|---|---|
| Landing hero, under the buttons | "Built on **U8g2** by **Oli Kraus**" |
| Landing page, a section of its own | The full credit and a button to U8g2 ([the wording](landing-page-plan.md#6-built-on-u8g2)) |
| Every footer | "Built on U8g2 by Oli Kraus" |
| The repository's README | Under the picture, and a section of its own |
| Tutorial 1, in its introduction | One sentence with the link |

- "U8g2" links to `https://github.com/olikraus/u8g2`, "Oli Kraus" to
  `https://github.com/olikraus`.
- Say what is his: the display drivers and the drawing underneath, made with the
  library's contributors. Not every font is, as they come from many sources.
- Thank him; don't speak for him. Nothing may suggest that he made, reviewed or
  endorses U8G2GL.
- The credit is set in ordinary text and link colours. Name him in words, and
  don't use his logo or picture unless he agrees.

### The wordmark

The name in 5×7 display pixels. **"U8G2" is in the text colour and "GL" is lit**:
the library, plus what this project adds.

| File | Use |
|---|---|
| `logo/u8g2gl-wordmark-dark.svg` | On dark grounds. GL is amber `#ffd84f` |
| `logo/u8g2gl-wordmark-light.svg` | On light grounds. GL is bronze `#a87200`, because amber is too faint on cream |
| `logo/u8g2gl-wordmark-mono.svg` | One colour: print, engraving, a one-colour display. Inline it to set the colour; in an `<img>` it is black |
| `logo/u8g2gl-icon.svg` | The icon, 48 px and above |
| `logo/u8g2gl-icon-small.svg` | The favicon, and any icon below 48 px. Drawn on a 16-pixel grid, so use it at 16 or 32 px |

- Height: 22 px in the header, never below 14 px.
- Clear space: two of its pixels (2/7 of its height) on every side.
- Don't retype it in a pixel font, recolour it, outline it, tilt it or add a
  glow. Don't light other letters.

### Who may use the names

Decided by the owner on 2026-12-24. **Forks may use the U8G2GL name. They may not
use the CB Labs name or logo**, which are the owner's own brand and outside the
MIT licence. [`logo/README.md`](logo/README.md) has the terms.

### CB Labs, the maker

CB Labs is the name of the owner's GitHub organisation for public projects. **It
is not a company or a business, so never call it one**, and never write "Ltd",
"Inc." or "team". Where a page names the owner, it is by GitHub handle, linked to
the profile; only the privacy notice also gives the full name, once. No personal email or home
address appears anywhere.

U8G2GL leads and CB Labs signs. The credit appears twice on a page:

- **Header:** after the wordmark, a hairline, then "by", the leaf mark at 20 px
  and "CB Labs" in muted text.
- **Footer:** "Made by" and the full logo at 32 px, then the line
  "© 2026 @matthewmcneill", with the handle linked to
  `https://github.com/matthewmcneill`.

**Both link to `https://github.com/cblabs-org`.** This is the one place that
address is decided. It may change later, so when it does, change it here first,
then on the pages.

| File | Use |
|---|---|
| `logo/cblabs-dark.svg` | Full logo on dark: "CB" in light copper `#d4775f`, "Labs" in cream |
| `logo/cblabs.svg` | Full logo on light |
| `logo/cblabs-mark-small.svg` | The leaves at 16 to 32 px. A simpler drawing, a tenth of the size |
| `logo/cblabs-mark.svg` | The leaves above 32 px |
| `logo/cblabs-mono.svg` | One colour |

- The full logo is never below 24 px high. Clear space is the height of the
  "C".
- It is never amber, never on a display render and never animated. Copper red
  belongs to this logo and is not used elsewhere on the page.
- Swap the light and dark files with `<picture>` and
  `media="(prefers-color-scheme: dark)"`, so a visitor downloads only one.

## 4. Colour

The page follows the visitor's system. Dark is the lead design, and light is a
full second version on warm paper, not an inversion.

| Token | Light | Dark | For |
|---|---|---|---|
| `--bg` | `#f5f3ee` | `#111214` | The page |
| `--surface` | `#ffffff` | `#1a1c20` | Cards, notes, the consent banner |
| `--sunken` | `#ebe8e0` | `#0b0c0d` | Code |
| `--line` | `#dcd8cf` | `#2e3136` | Hairlines. Decoration only |
| `--control` | `#827e75` | `#6f737b` | Edges of buttons and fields |
| `--text` | `#16171a` | `#ebe8e2` | Text |
| `--muted` | `#5c5953` | `#a19e97` | Captions, secondary text |
| `--link` | `#7a4f00` | `#ffd84f` | Links, the focus ring |
| `--action` / `--on-action` | `#16171a` / `#ffd84f` | `#ffd84f` / `#111214` | The primary button |
| `--danger` | `#a8322d` | `#f58a86` | Errors, gotchas |
| `--ok` | `#2b6a3d` | `#8fcf9f` | Results, success |
| `--lit` / `--unlit` | `#ffd84f` / `#141414` | the same | Display art |

`--lit` and `--unlit` are the designer's own canvas colours
(`cli/src/core/canvas/framebuffer.ts`). If those change, these change with them.

**Contrast.** WCAG AA asks for 4.5:1 for text and 3:1 for control edges and
graphics. The lowest figure for each colour across `--bg`, `--surface` and
`--sunken`, rounded down:

| | Light | Dark | Needs |
|---|---|---|---|
| Text | 14.6 | 13.9 | 4.5 |
| Muted | 5.7 | 6.3 | 4.5 |
| Link | 5.8 | 12.3 | 4.5 |
| Danger | 5.4 | 7.1 | 4.5 |
| OK, and code strings (light) | 5.3 | 9.4 | 4.5 |
| Code strings (dark) | | 8.8 | 4.5 |
| Label on the primary button | 12.9 | 13.5 | 4.5 |
| Control edges | 3.3 | 3.5 | 3 |
| The lit GL | 3.3 | 12.3 | 3 |

- `--line` has too little contrast to carry meaning. If an edge is the only sign
  that something is a control, use `--control`.
- Colour never carries meaning alone. Notes have a word, links an underline.
- In light mode, amber itself appears only on dark things: the display and the
  primary button's label.

**The designer's blue** (`#4f8cff`) marks selection inside the designer. It
isn't a brand colour and doesn't appear on these pages, except in screenshots.

## 5. Type

**System fonts, for everything but the wordmark.** They load nothing, which
keeps the promise of no outside requests, and they match the designer, which
uses the same stack. If a custom typeface is ever wanted, it is served from the
site itself (the policy's `font-src` allows only `'self'`), never from a font
service.

| Style | Token | Size | Weight and line |
|---|---|---|---|
| Hero | `--size-hero` | 34 to 52 px | 600, 1.04, tracking −0.025em |
| Page title | `--size-h1` | 30 to 42 px | 600, 1.15, −0.015em |
| Section | `--size-h2` | 24 to 30 px | 600, 1.15, −0.015em |
| Card, sub-heading | `--size-h3` | 19 px | 600, 1.3 |
| Lead | `--size-lead` | 18 px | 400, 1.6, muted |
| Body | `--size-body` | 16 px | 400, 1.6 |
| Caption, note | `--size-small` | 14 px | 400, 1.6, muted |
| Code | `--mono` | 13 to 14.5 px | 400, 1.6 |

Two weights only, 400 and 600. Nothing smaller than 13 px. Lines of text stop at
42rem. Don't set headings in capitals, in monospace or in a pixel font: display
pixels belong to the wordmark and to screens.

## 6. Space and layout

- An 8-pixel grid, like a display's tiles: `--s1` (4 px) to `--s8` (96 px).
- The page is at most 70rem wide, with a gutter of at least 20 px.
- Sections are separated by a hairline and 64 px of space above and below, not
  by changing the background.
- One column on a phone, with no sideways scrolling at 320 px. Only code may
  scroll sideways, inside its own box.
- Corners: 6 px on controls, 12 px on cards and the display's bezel. No shadows.
- Text aligns left. Nothing is centred except a display in its bezel.

## 7. Showing displays

**Drawn screens**

- Use a real frame from the runtime. Never mock one up in an image editor or set
  it in a pixel font. `screens/` holds four at one image pixel per display pixel,
  drawn by the runtime with U8g2. (`mock-boot.png` is the exception: it was drawn
  for the mock-up and must not ship. The `readme-` pictures are screens at 6× in
  the bezel, for GitHub, where `pixelated` isn't available.)
- **No clipped letters.** Check the tails of *g*, *j*, *p*, *q*, *y* and the comma.
  A label must be **at least as tall as its font**, as one dropped in the
  designer is. Check again after choosing a bigger font.
  Runtimes before 0.29.3 drew text 1 pixel low and lost the last row even then.
  `screens/` was laid out with room to spare for that; the tutorials' frames
  have since been captured again and are safe to use.
- **Scale by whole numbers only** (1×, 2×, 3×), with `image-rendering:
  pixelated`. At 2.3× some pixels come out fatter than others, and this audience
  will notice. Step the width at breakpoints, as the mock-up does with container
  queries.
- Set it in the bezel: `--bezel`, 12 px corners, 10 to 20 px of padding, in both
  modes.
- Always lit amber on near black, even for a display that is blue or white in
  life. Photos show true colours.

**Photographs**

- Real hardware, straight on, in focus, the screen lit and readable, on a plain
  dark or neutral surface. One device per picture. No tangle of jumper wires, no
  hands, nothing personal in shot.
- No frame, filter or added glow. Never use `pixelated` on a photo.
- `landing/README.md` lists the photos wanted, with sizes. Strip EXIF data.
- Until there is a photo, don't imply there is one: caption a drawn screen
  "as the runtime draws it".

**Screenshots of the designer** are shown whole or cropped to one panel, with a
hairline and 6 px corners, and never tilted or placed in a laptop. They're dark
in both modes, because the designer is.

**Every picture has alt text that says what the screen shows**, not "a
screenshot".

## 8. Components

All are drawn in the mock-up.

**Buttons.** At least 44 px high, 6 px corners, 15 px semibold label that starts
with a verb.
- *Primary:* `--action`. The same action may repeat down the page, but only one
  *kind* of thing is ever primary: "Try it now" on the landing page, "Start in
  your browser" in a tutorial.
- *Secondary:* transparent with a `--control` edge.
- *Not available yet:* dashed edge, muted label that says why ("Coming soon").

**Links** are underlined in running text. In the header they are muted and gain
the text colour on hover.

**Cards.** `--surface`, a hairline, 12 px corners, 24 px of padding: a heading,
one or two sentences, one action at the bottom. For choices only. Don't put
ordinary text in boxes.

**Code blocks.** `--sunken`, a hairline, 13 px mono, no line numbers. A file
sample has a bar with its path and a Copy button. Colour tags and names with
`--code-tag`, strings with `--code-string`, comments with `--muted`, and nothing
else. A block that scrolls can be reached by keyboard (`tabindex="0"`, a role
and a label).

**Command with copy.** One command in a box with a Copy button. No `$` in the
text, so that a hand-made selection works too. After a copy the label reads
"Copied", and a status line announces it, as `landing/site.js` does now. Without
JavaScript the button is hidden.

**Notes.** `--surface`, a hairline, and a bold first word: **Why** (plain),
**Result** (`--ok`), **Gotcha** (`--danger`). No icons and no thick side stripe.

**The consent banner.** Fixed to the bottom, `--surface`, a 3 px top edge in
`--text`. **Accept and Reject are the same button at the same size.** Neither is
ever primary. Nothing about it is animated, and it never covers the element that
has focus.

**Focus.** A 3 px outline in `--link`, 3 px clear of the element, on everything
that takes focus. Never removed.

## 9. Motion

Sparing: a display may come to life once, and controls respond to the pointer.

- Hover and press: 120 ms, colour only. Nothing moves or grows.
- The hero display may play a short start-up sequence **once, over within five
  seconds**, ending on a still frame. Frames change in steps, as a real display's
  do, with no cross-fade.
- Anything that moves for longer, or loops, needs a visible Pause button (WCAG
  2.2.2).
- No scroll effects, parallax, reveal-on-scroll or typing effects.
- With `prefers-reduced-motion: reduce`, nothing moves and the final frame shows
  from the start.

## 10. Building within the site's rules

- Static HTML and CSS, no framework, no build step.
- The landing site's policy (`scripts/hosting/generate-firebase-json.mjs`) has
  `style-src 'self'` and `img-src 'self'`. So **no `<style>` blocks, no
  `style=""` attributes and no `data:` images**, all of which the browser would
  block. The mock-up uses the first two; don't copy them across.
- A video needs `media-src 'self'` added to that policy.
- `tokens.css` uses `light-dark()`, and the mock-up uses container queries. Check
  both against the browsers the site supports before relying on them.
- `landing/test/accessibility.test.mjs` checks contrast, landmarks, heading order
  and sideways scrolling at 320 px. Keep it passing in both modes.

## 11. Still open

- **Photos of real hardware**, from the owner (§7).
- **The designer** keeps its own look for now. Giving it the wordmark and icon
  would be a separate piece of work.
