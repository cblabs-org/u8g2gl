---
name: h-1-h9a
description: Work Order H9a of H-1 — the landing page for u8g2gl.com (static HTML and CSS), Google Analytics only after consent, and the privacy and cookie notice drafted for the owner's review
complexity: standard
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work. No deploy, no cloud resource, no Google Analytics property created.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval
("approved", 2026-12-23) is in its status log on main (rule 00). Check it there before starting;
if it isn't on main, stop and report.

**Read first:**
- [PLAN-H-1.md](PLAN-H-1.md): "Principles", H9a;
- `docs/hosting_design.md` §5 (addresses; the `/designer` redirect), §5.1 (docs live on GitHub),
  §5.3 (the landing page, in full), §9 (analytics, approach C: Google Analytics on the landing
  page only, behind consent), §9.2 (retention), §10 (privacy: the controller, the contact
  address, the two-stage notices, the ICO fee), §11.1 (the landing site gets its own looser
  policy) and §19's Q3, Q7, Q8, Q10, Q19 and Q20 rows;
- `README.md`, `docs/tutorials/README.md` and the tutorials that exist, for wording and the
  Learn list;
- `scripts/hosting/generate-firebase-json.mjs`: the landing site's placeholder policy you
  replace.

# Where you work

- **Worktree:** `../U8G2GL-h1wo9a`, branch `u8g2gl-h1/h9a-landing`, from main, no upstream.
- **Boundary:**
  - new `landing/` (pages, CSS, images, a tiny consent script, its tests and README);
  - new `docs/hosting/privacy-notice.md` (the source text, reviewed in the PR) and the page built
    from it under `landing/`;
  - `scripts/hosting/generate-firebase-json.mjs`: **only** the landing site's policy (to allow
    Google Analytics' endpoints, measured, and nothing else) and its test;
  - `.github/workflows/ci.yml`: one `landing` job, or steps in `infra-checks`.
  - **Not touched:** `designer/` (its policy never allows Google), `.github/workflows/hosting-*.yml`
    (H5 is writing them and will deploy `landing/` as it is), `infra/`, `services/`. Anything
    else: **stop and report**.
- **No build step and no framework:** plain HTML, CSS and a few lines of JavaScript, no npm
  dependencies of its own. Tests may use the designer's installed Playwright. **No new
  dependencies** (an accessibility checker included) without stopping to ask the PA.
- Load `u8g2gl-standards` (file headers in HTML, CSS and JS too). Run
  `node scripts/check-home-paths.mjs` before each commit. Verify the branch before every commit.
  Commits end `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Testing, per the owner's rule (2026-12-24):** your own tests locally; leave the full suites
  to CI. If main moves, merge it in (never rebase).
- H4 works in `../U8G2GL-h1wo4` (`designer/`) and H5 in `../U8G2GL-h1wo5` (workflows,
  `scripts/hosting/` except the landing policy). Never touch them; if your change to
  `generate-firebase-json.mjs` might clash with H5's, keep it to the landing site's entry.

# The change

1. **The page (§5.3).** One `landing/index.html`, fast and readable on a phone:
   - what U8G2GL is in one sentence, and a picture of a real screen. **There are no hardware
     photos in the repository:** use a designer screenshot or a scenario's final frame for now,
     and list in the README exactly which photos the owner should supply, with sizes;
   - **Try it now** → `https://design.u8g2gl.com/` (dev: the dev domain), with campaign tags so
     the designer's events can attribute the visit (§9);
   - **Join the beta**, shown as "coming soon" until the beta opens;
   - **Use it locally:** `npx u8g2gl design`, with a copy button, and a link to the README;
   - **Learn:** the tutorials that exist on main, each linking to its page on GitHub (§5.1);
     the browser route for tutorials 1–3 comes later (H9b);
   - Arduino support named as "coming with the beta" (Q14);
   - a footer with the privacy and cookie notice, the contact address, the licence and the repo.
   No embedded designer (§5.3). The site's base domain is a build-free setting in one place, so
   dev and prod differ only there.
2. **Analytics only after consent (Q7).** A small banner: **Accept** and **Reject**, equally
   prominent, nothing pre-ticked, and a way to change the choice later from the footer.
   - Before consent, **no request leaves the origin** and nothing is stored on the device.
   - After Accept, load Google Analytics (`gtag.js`) with the measurement ID from the one
     settings place (a placeholder; the owner creates the property). Store only the choice
     itself, which the notice explains.
   - After Reject, nothing loads, and the choice is remembered.
   - **Tests:** with Playwright, assert no outside request and no cookie before a choice, none
     after Reject, and that Analytics loads only after Accept.
3. **Its policy.** Replace the landing site's placeholder in `generate-firebase-json.mjs` with a
   policy that allows exactly the Google Analytics endpoints it uses (measure them in the
   Accept test), keeps `frame-ancestors 'none'` and the other common headers, and never touches
   the designer's policy. Update its test.
4. **The privacy and cookie notice (Q19, §10)**, drafted for the owner, in plain English, in
   `docs/hosting/privacy-notice.md` and built into `landing/privacy.html`:
   - the controller: **the owner, as an individual, trading as CB Labs**, by name only (never a
     personal address), with the contact `privacy@u8g2gl.com`;
   - the landing page: Google Analytics, only with consent, Google as processor, what it
     collects, the 14-month setting and the export to BigQuery with identifiers stripped after
     13 months (§9.2);
   - the designer: no cookies, nothing stored on the device; demo projects never leave the tab;
     anonymous, cookie-free usage events (described now, built in H4b), kept without
     identifiers;
   - where data is held (London for ours, §6; Google's own for Analytics), the user's rights
     under UK GDPR, how to complain to the ICO, and the date;
   - clearly marked at the top: **"Draft. Not reviewed by a lawyer."**, which only the owner
     removes. Accounts, cloud projects and the terms of use belong to the beta (H8); say so.
5. **Checks.** An accessibility check with what Playwright already provides (roles, accessible
   names, heading order, keyboard reach, focus visible, colour contrast of the text you choose)
   and a link check of every local and GitHub link; both in CI.

**Done when:** the tests and checks pass locally and in CI; the page reads well at phone and
desktop widths (screenshots of both in the report); the notice draft is complete.

**Version:** none. `landing/` and `docs/hosting/` ship in neither component.

# Before you commit

You can't reach the owner directly. When the checklist is done, write the Completion Report,
then stop and report to the Principal Architect: screenshots at both widths, the consent
behaviour and its tests, the landing policy, the photos the owner should supply, and the path to
the notice draft. The PA shows the owner and tells you whether to commit.

# Completion Report

Append the template's Completion Report here when done: status, changes, decisions, dead ends,
out-of-scope findings, blockers.

**Status (2026-12-24):** complete and verified, committed after the owner approved it, as relayed by
the PA. Not pushed. The decomposition approval was checked in PROJECT.md on main before starting.

**Changes**
- `landing/`: `index.html`, `privacy.html` (generated), `style.css`, `settings.js`, `consent.js`,
  `site.js`, `favicon.svg`, `img/` (two designer screenshots from tutorial 1), `README.md`,
  `scripts/build-privacy.mjs`, `test/` (server, consent, accessibility and link tests).
- `docs/hosting/privacy-notice.md`: the notice draft, marked "Draft. Not reviewed by a lawyer."
- `scripts/hosting/generate-firebase-json.mjs` and its test: the landing entry only (the policy,
  and `README.md`, `test/**`, `scripts/**` added to its `ignore`).
- `.github/workflows/ci.yml`: one `landing` job. It runs on every change, documentation too.
- No new dependencies. No version bump. No deploy, cloud resource or Analytics property.

**Verification**
- `node --test landing/test/*.test.mjs scripts/hosting/generate-firebase-json.test.mjs`:
  35 pass. The 26 landing tests also pass with `BROWSER=firefox` and `BROWSER=webkit`.
- Mutation check: loading Analytics before a choice makes three consent tests fail.
- `node scripts/check-home-paths.mjs`: clean. `actionlint` is not installed here, so the new CI
  job has not been linted or run; CI will be its first run.
- Real `gtag.js` run by hand under the policy with the placeholder ID (this sent a few hits to
  Google under an ID that belongs to no property). Results in `landing/README.md`.

**Decisions**
- Consent Mode "basic": `gtag.js` is not loaded before Accept.
- `cookie_domain: 'none'`: Analytics' default would set cookies on `.u8g2gl.com`, which the
  browser would send to the designer's origin.
- Advertising features off. Google's sampled tag-diagnostics image
  (`www.googletagmanager.com/td`) is left blocked by the policy.
- `connect-src https://*.google-analytics.com`: only `region1` could be measured; the regional
  host follows the visitor's location.
- Dev and prod are told apart by host name in `settings.js`, because the same files deploy to both.
- `privacy.html` is committed output of a small script, checked by a test, so it cannot differ
  from the reviewed Markdown.
- A visitor's own `utm_*` tags replace the page's on the "Try it now" link.

**Dead ends:** none of note.

**For the owner or PA to settle**
- **The work order says the designer stores nothing on the device. The code does:** view settings
  (active target, sample set, outlines, layout-only, design-hidden, run after a pause) go to
  `localStorage`. The notice says so. Recording events still stores nothing.
- **The notice describes H4b's events before they exist.** Check it against H4b's event fields.
- **Owner to confirm in the notice:** Firebase Hosting's IP retention, the lawful bases, the
  Analytics cookie lifetime (default, up to 2 years), how long emails to `privacy@` are kept,
  and that the BigQuery export dataset will be created in London.
- **`npx u8g2gl` does not work until a stable npm release** (a `beta` publish does not reach it).
  The page says it is not on npm yet and links the quickstart; remove that line at the release.
- **There is no root `README.md`.** "Read the README" links `cli/README.md`.

**Out of scope findings**
- §9 says the designer's events carry the referrer "passed on from the landing page". Only
  campaign tags are passed; the designer will see the landing page's origin as referrer. H4b to
  decide whether it needs more.

**Blockers:** none.
