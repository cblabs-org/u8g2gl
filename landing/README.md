# The landing site

The pages at `u8g2gl.com` ([hosting_design.md](../docs/hosting_design.md) §5.3). Plain HTML,
CSS and a little JavaScript: **no build step and no dependencies**. This folder is what gets
deployed; the `landing` entry of `scripts/hosting/generate-firebase-json.mjs` sets its headers
and leaves this file, `test/` and `scripts/` out of the upload.

| File | What it is |
|---|---|
| `index.html` | The landing page |
| `agents.html` | How to design with Claude Code or Antigravity |
| `skills/u8g2gl/SKILL.md` | The skill that page offers, copied from [`cli/skills/`](../cli/skills/u8g2gl/SKILL.md) |
| `privacy.html` | **Generated** from [`docs/hosting/privacy-notice.md`](../docs/hosting/privacy-notice.md) |
| `terms.html` | **Generated** from [`docs/hosting/terms-of-service.md`](../docs/hosting/terms-of-service.md) |
| `llms.txt` | What U8G2GL is and where its documentation is, for AI agents ([the form](https://llmstxt.org/)) |
| `tokens.css` | The brand's values, copied from [`docs/brand/tokens.css`](../docs/brand/tokens.css) |
| `style.css` | The styles, built on the tokens |
| `logo/` | Copies of the brand's logo files. **Read [`logo/README.md`](logo/README.md) before forking** |
| `img/` | The tutorials' finished screens, a designer screenshot and the link-preview image |
| `settings.js` | The one settings place: the base domain and the Analytics measurement ID, chosen by host name |
| `consent.js` | The consent banner; Google Analytics loads only after Accept |
| `site.js` | The campaign tags on the links into the designer, and the copy button |

How the page looks and what it says: [`docs/brand/`](../docs/brand/brand-guidelines.md).

## Changing it

- **The privacy notice or the terms:** edit the Markdown, then
  `node landing/scripts/build-notices.mjs` and commit both files. Only the owner removes the "Not reviewed by a lawyer." line.
- **The header and footer** are written three times: in `index.html`, in `agents.html`, and in
  `scripts/build-notices.mjs` for the privacy page and the terms.
- **The skill:** edit it in `cli/skills/`, then copy it here; a test fails while they differ.
- **Something that needs a released version of the command:** every beta tag deploys this site, but
  `npx u8g2gl` stays on the last stable version. So put what needs, say, 1.1.0 between
  `<!-- from 1.1.0 -->` and `<!-- end -->`, and name a whole file in `HELD_FILES` in
  `scripts/hosting/assemble-designer-site.mjs`. The deploy leaves both out until a stable 1.1.0 or
  later is released. The dev site shows them as soon as `cli/package.json` says that version.
- **Links to the documents** are written to `blob/main`, which the tests check against the working
  tree. The deploy points them at the newest stable release, or on dev at the commit deployed
  (`scripts/hosting/document-links.mjs`). It stops if that release lacks one of them: put the link
  between the same two markers, with the release that has it.
- **Markers don't nest.** To hold something inside a held part, end that part, write the new one, and
  start the first again, as "What you can build" does.
- **The pictures:** `node landing/scripts/build-images.mjs` draws the screens from the tutorials'
  final frames (`test/scenarios/`), the samples in "What you can build" and in the README's
  gallery (`GALLERY` in that script) and the link-preview image. Run it when a frame changes, and
  commit the result.
- **The departures board and `img/designer.png`** come from the designer itself. Copy
  `test/scenarios/departures/project`, cut the `message` sample to "Platform 3 is closed this
  morning", give `label_6` `align="left"`, and run `u8g2gl design` on the copy. In a 1400×820
  window: freeze the canvas, choose zoom 2×, widen the canvas to fit it, select `label_6`, and
  take the screenshot (then cut it to a 256-colour palette to keep it small, if a tool is to
  hand). `scripts/departures-board.pbm` is the canvas's own 256×64 frame.
- **The brand's values or logos:** edit them in `docs/brand/`, then copy them here; a test fails
  while they differ.
- **The measurement ID:** replace the `G-XXXXXXXXXX` placeholder for `u8g2gl.com` in
  `settings.js`. Give `dev.u8g2gl.com` its own property or leave the placeholder, so that test
  visits are never counted as real ones.

## Tests

They use the designer's installed Playwright, so run `npm ci` in `designer/` once.

```bash
node --test landing/test/*.test.mjs scripts/hosting/generate-firebase-json.test.mjs
```

`BROWSER=firefox` or `BROWSER=webkit` runs the browser tests in another engine; CI runs Chromium.
To look at the site, serve it with any static server, for example
`python3 -m http.server --bind 127.0.0.1 -d landing 5460`.

## Google's endpoints, as measured

The tests stand in for `gtag.js`, so CI never contacts Google. The policy rests on one run of
the real `gtag.js` by hand (2026-12-24, from the UK, in Chromium, Firefox and WebKit, with the
placeholder ID), after Accept, under the policy:

| Request | Policy |
|---|---|
| `https://www.googletagmanager.com/gtag/js` (script) | allowed by `script-src` |
| `https://region1.google-analytics.com/g/collect` (fetch) | allowed by `connect-src https://*.google-analytics.com` |
| `https://www.googletagmanager.com/td` (image, Chromium only, tag diagnostics) | **blocked**: not needed to measure visits |

**Measure again once the real property exists.** Its settings (enhanced measurement, Google
signals) can change what is requested, and a visitor outside Europe gets another regional host.
Open the browser's console on the dev site, press Accept, and look for policy violations.

## Photos the owner should supply

There are no hardware photos in the repository, so the page shows screens as the runtime draws
them. Please supply, straight-on, in focus, the screen lit and readable, with no personal items or
location data in the file (strip EXIF):

| Photo | Size | Replaces |
|---|---|---|
| A wide panel (256×64) showing the departures board | 1920×800 (12:5), under 300 KB | `img/departures-board.png` at the top |
| Optional: a 5 to 10 second loop of that board's scrolling message | 1920×800 MP4 or WebM, muted, under 2 MB | the same |
| A 128×64 OLED on an ESP32 board, showing a U8G2GL screen | 1600×1200 (4:3), JPEG or WebP, under 300 KB | a new picture in the proof section |

A photo of a screen is never drawn with `image-rendering: pixelated`. A video would need
`media-src 'self'` added to the landing policy.
