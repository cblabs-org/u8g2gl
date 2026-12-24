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
