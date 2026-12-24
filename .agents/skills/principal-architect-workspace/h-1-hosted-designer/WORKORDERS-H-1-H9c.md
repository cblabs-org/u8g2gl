---
name: h-1-h9c
description: Work Order H9c of H-1 — restyle the landing page and privacy page to the approved brand guidelines (docs/brand/), with the new hero, all four tutorials, the credit to Oli Kraus and U8g2, the proof points and the CB Labs credit
complexity: standard
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the brand, the wording rules or the design, create any branch beyond the one
  named here, push, or start other work. No deploy, no cloud resource, no Google Analytics
  property.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). H9c was added to the plan
after its first approval, so check the status log for the owner's go-ahead **for H9c by name**
(rule 00). The PA committed it as the first commit on your branch, after #152 merged. If it isn't
there, stop and report.

**Start only when PR #151 (text drawn one row low) is on main.** The screens you use must come
from the fixed runtime.

**Read first:**
- `docs/brand/brand-guidelines.md` (all of it), `docs/brand/landing-page-plan.md` (the page, top to
  bottom, and "Changes from today's page"), `docs/brand/tokens.css`, `docs/brand/logo/README.md`,
  and `docs/brand/mock-up.html` opened in a browser;
- `docs/hosting_design.md` §5.3, §9 and §10;
- H9a's Completion Report in [WORKORDERS-H-1-H9a.md](WORKORDERS-H-1-H9a.md), and `landing/` as it is,
  its tests included;
- `LANDING_CSP` in `scripts/hosting/generate-firebase-json.mjs`.

# Where you work

- **Worktree:** `../U8G2GL-h1wo9c`, branch `u8g2gl-h1/h9c-landing-brand`, from main, no upstream.
- **Boundary:** `landing/**`, and the `landing` job in `.github/workflows/ci.yml` if a new test
  needs it.
  - **Not touched:** `docs/brand/` (report anything wrong or impossible in it, don't edit it),
    `docs/hosting/privacy-notice.md` (H4b's), `LANDING_CSP` (nothing here should need it changed;
    if something does, **stop and report**), `designer/`, `docs/tutorials/`, `infra/`, `services/`.
- **No build step, no framework, no new dependencies.** Tests use the designer's installed
  Playwright, as now. Ports 5460–5469 only.
- Load `u8g2gl-standards`. Run `node scripts/check-home-paths.mjs` before each commit. Verify the
  branch before every commit. Commits end
  `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`.
- **Testing, per the owner's rule (2026-12-24):** your own tests locally; the full suites are
  CI's. If main moves, merge it in (never rebase).
- H4b works in `../U8G2GL-h1wo4b`. Never touch it, or any other worktree.

# The change

1. **Tokens and styles.** Bring `tokens.css` into `landing/`, and rebuild `style.css` on it.
   - A test fails if `landing/`'s copy and `docs/brand/tokens.css` ever differ in value.
   - No `<style>` block, `style=""` attribute or `data:` image: the policy blocks all three.
   - `light-dark()` and container queries need a working fallback in browsers without them: the
     page must stay readable, if plainer.
2. **Header, footer, icons.** The pixel wordmark with GL lit, "by CB Labs" linking to
   `https://github.com/cblabs-org`, the footer as the plan writes it, the favicon, and the light
   and dark logo files swapped with `<picture>`.
   - CB Labs is never called a company. No personal email or address.
   - Put the CB Labs terms from `docs/brand/logo/README.md` beside the copied logo files, so a fork
     sees them.
3. **The page, in the plan's order and words:** hero with the still departures board; "How it
   works"; three ways in; Learn; Built on U8g2; Proof; footer.
   - **Learn lists all four tutorials**, each card showing its finished screen. The "Start in your
     browser" links belong to H9b, not here.
   - **Screens** come from the runtime after #151: the tutorials' recaptured frames, or
     `docs/brand/screens/` where they show the same thing with nothing clipped. Whole-number
     scales only, `image-rendering: pixelated`, in the bezel. Check every g, j, p, q, y and comma.
     Never ship `mock-boot.png`.
   - The optional start-up sequence is **not** part of this work order.
   - **Check each proof point against its source now**, and give the evidence in your report. Take
     the display and controller counts from `u8g2gl catalogue` at this commit. Leave out any you
     can't confirm. Make none of the claims the plan lists under "Don't claim yet".
4. **Campaign tags.** Each link into the designer carries `utm_content`: `hero` or `ways-in` (H9b
   adds `tutorial-1` to `tutorial-3`). H4b accepts exactly these values, so use no others.
5. **The privacy page** takes the same header, footer and styles through
   `landing/scripts/build-privacy.mjs`. Its wording doesn't change, and it still opens with
   "Draft. Not reviewed by a lawyer."
6. **The link-preview image:** 1200×630, the wordmark over the board on `#111214`, with its meta
   tags. Commit the script or page that draws it, so it can be made again.
7. **Consent stays exactly as strict.** Accept and Reject are the same button at the same size,
   and every existing consent test passes unchanged. If a selector has to change, say so in your
   report and keep the assertion.

**Done when:**
- the landing tests pass in Chromium, Firefox and WebKit, in light and dark, with contrast,
  heading order, visible focus and no sideways scrolling at 320 px checked in both modes;
- the page makes no outside request before consent;
- `prefers-reduced-motion` is respected;
- the first view's total download is measured and reported.

**Version:** none. `landing/` ships in neither component.

# Before you commit

You can't reach the owner directly. When the checklist is done, write the Completion Report, then
stop and report to the Principal Architect: absolute paths to screenshots at phone and desktop
widths in light and dark, the privacy page, the link-preview image, the evidence for each proof
point, where you departed from the mock-up and why, and test results. The PA shows the owner and
tells you whether to commit.

# Completion Report

Append the template's Completion Report here when done: status, changes, decisions, dead ends,
out-of-scope findings, blockers.

**Status (2026-12-24):** complete and verified locally; **not committed**, waiting for the owner's
view through the PA. Not pushed. The go-ahead for H9c was checked in PROJECT.md's status log
(`7f348215`) and PR #151 is on main; main had not moved.

**Changes** (all in `landing/`)
- `tokens.css` (copy of the brand's), `style.css` rebuilt on it, `logo/` with the CB Labs terms.
- `index.html`: the plan's page. `privacy.html` regenerated with the same header and footer;
  its wording is unchanged.
- `img/`: four finished screens at one pixel per display pixel, `link-preview.png`, and
  `designer.png` retaken (below). `favicon.svg` and `screen-hello.png` removed.
- `scripts/build-images.mjs` draws the screens and the link preview again, reading
  `scripts/departures-board.pbm` and the scenarios' final frames, nothing in `docs/brand/`.
- `site.js`: the copy button reads "Copied"; `utm_content` is the page's own.
- `test/`: `brand.test.mjs` new; the other three updated (below).
- No new dependency, build step, version bump or CI change. The landing policy is unchanged.

**Verification**
- `node --test landing/test/*.test.mjs`: 34 pass in Chromium, Firefox and WebKit.
  `generate-firebase-json.test.mjs`: 9 pass. `check-home-paths.mjs`: clean (tracked files;
  the new ones were grepped by hand).
- First view at 1280×800: 107 KB uncompressed, about 72 KB with text gzipped. 54 KB of it is
  `designer.png`, which is lazy but close enough to the fold to be fetched.
- Proof points, at this commit: 1,637 setups and 81 controllers (`u8g2gl catalogue`, CLI
  0.47.5, U8g2 2.36.18); canvas is the runtime (tutorial 1, "Why Emscripten?"); no heap (no
  `malloc` or `std::` container in `src/`, only placement `new`; none in the scenarios'
  generated code); MIT (`LICENSE`); tutorial steps tested (`check-tutorial-anchors.mjs` and the
  `designer-scenarios` job, which documentation-only changes skip). "Since 2015": U8g2's first
  commit is 2015-11-06.

**Decisions and departures from the plan and mock-up**
- "tested on each change **to the code**": CI skips the scenarios on documentation-only changes.
- The C++ sample adds `u8g2gl_set_active_screen`, without which nothing is drawn.
- Screens 1, 3 and 4 are the tutorials' own final frames; `docs/brand/screens/` lays 3 and 4 out
  differently.
- **The departures board** (after the PA's review: the brand's copy predates #151) was read from
  the designer's canvas at this commit, from a scratch copy of the tutorial's scenario project
  with two changes: the `message` sample cut to "Platform 3 is closed this morning", and
  `align="left"` on `label_6`. It differs from the tutorial's final frame in 97 pixels, all in the
  message row (y 55 to 63) from x 199 on: the cut tail. Without `align="left"` the short message
  would be centred, 29 pixels to the right.
- **The designer picture** is that project at 1400×820: frozen, zoom 2×, the canvas widened,
  `label_6` selected. The scratch XML is indented by 2 with that tag's attributes on their own
  lines, so they can be read in the narrower XML pane. Re-encoded to a 248-colour palette (no
  channel off by more than 8 of 255): 53.5 KB, against 111.9 KB for the old picture.
- Tutorial cards are two across only from 75rem, where the 256-pixel board fits at 2×; below
  that, one column. "Three ways in" is three across or one. Card actions share a top line.
- Today's "Read the README" link and `init my-display` note are gone, as in the mock-up. The
  "32-bit boards" sentence is kept. The footer keeps the privacy email, as the plan lists it.
- The privacy page's footer has "Back to the home page" where the home page has "Change your
  analytics choice": it runs no scripts.
- A colour fallback for browsers without `light-dark()`; without container queries, panels stay
  at 1×.

**Test changes**
- Campaign and dev-domain tests: two "Try it now" links now, so they check both, and the
  expected address gains `utm_content`. No consent assertion changed.
- The accessibility test never ran dark mode in Firefox: the page's
  `Cross-Origin-Opener-Policy` makes Playwright's Firefox drop the context's colour scheme. It
  now sets the scheme after loading and asserts it took.
- `links.test.mjs` also checks `srcset` and `tokens.css`, with four reviewed outside links added.

**Out of scope findings**
- `docs/brand/mock-up.html`'s C++ sample omits `u8g2gl_set_active_screen`.
- `docs/brand/screens/` differs from the tutorials' final frames (all four boards), and
  `departures-board.png` there predates #151.
- A `scroll` or `scroll_circular` label whose text fits is drawn centred unless `align="left"`
  is written, while Properties shows `left` as the default. Kept on purpose in
  `u8g2gl_label.cpp` (`render_scroll`), but the designer and `u8g2gl_label.md` don't say so.
- The designer's Properties panel shows internal references to authors (`§8.4`, `[Q-19]`).
- `generate-firebase-json.test.mjs` shares `tmp/hosting-test`, so parallel runs can fail it.
- `ignore` in the hosting config leaves only the root `README.md` out, so `logo/README.md` is
  deployed. It holds only the logo terms.

**Blockers:** none.
