# The landing site

The pages at `u8g2gl.com` ([hosting_design.md](../docs/hosting_design.md) §5.3). Plain HTML,
CSS and a little JavaScript: **no build step and no dependencies**. This folder is what gets
deployed; the `landing` entry of `scripts/hosting/generate-firebase-json.mjs` sets its headers
and leaves this file, `test/` and `scripts/` out of the upload.

| File | What it is |
|---|---|
| `index.html` | The landing page |
| `privacy.html` | **Generated** from [`docs/hosting/privacy-notice.md`](../docs/hosting/privacy-notice.md) |
| `settings.js` | The one settings place: the base domain and the Analytics measurement ID, chosen by host name |
| `consent.js` | The consent banner; Google Analytics loads only after Accept |
| `site.js` | The "Try it now" campaign tags and the copy button |
| `img/` | Designer screenshots, standing in for photos (below) |

## Changing it

- **The notice:** edit the Markdown, then `node landing/scripts/build-privacy.mjs` and commit
  both files. Only the owner removes the "Draft. Not reviewed by a lawyer." line.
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

There are no hardware photos in the repository, so the page uses designer screenshots. Please
supply, straight-on, in focus, the screen lit and readable, with no personal items or location
data in the file (strip EXIF):

| Photo | Size | Replaces |
|---|---|---|
| A 128×64 OLED on an ESP32 board, showing a U8G2GL screen | 1600×1200 (4:3), JPEG or WebP, under 300 KB | `img/screen-hello.png` at the top |
| A wide panel (256×64) showing a departures board | 1920×800 (12:5), under 300 KB | a new picture beside the designer screenshot |
| Optional: a 5 to 10 second loop of a scrolling message or an animation | 1280×960 MP4 or WebM, muted, under 2 MB | the top picture |
| Optional: a link-preview card for shared links | 1200×630 | `og:image`, not yet set |

A photo of a screen should not use the `pixels` class, which is for drawn pixels. A video would
need `media-src 'self'` added to the landing policy.
