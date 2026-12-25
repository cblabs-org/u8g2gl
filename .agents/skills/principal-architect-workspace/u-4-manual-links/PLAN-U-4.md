# U-4: links from messages to the manual

Owner, 2026-12-25: "yes plan them now" (links in, before the beta).

## What a user gets
- One manual page, `docs/reference/messages.md`: an entry per problem code (what it means, a common
  cause, the fix, a link on to the full page).
- Terminal: under a problem, `= more: https://u8g2gl.com/help#off_panel`.
- Designer: "Learn more" beside each row of the Problems panel.
- `--json`: a `help` field with the address, on every diagnostic that has an entry.

## Facts (surveyed 2026-12-25)
- 77 codes in `DIAGNOSTIC_CODES`, about 30 more as literals (preview, sample, test-run, toolchain,
  usage). Codes are already a public API; `cli.md` says so. No page lists them.
- Terminal text comes from `cli/src/node/format-diagnostic.ts`; the designer's from
  `designer/src/ui/problems-panel.tsx` (already shows the code).
- u8g2gl.com is NOT our site yet: every path answers 200 with Squarespace's "Coming Soon".
  No hosting deploy variables are set in the repository. The prod landing page deploys with a `cli-v*` tag.

## Design
1. **Address:** `https://u8g2gl.com/help#<code, lower case, without U8G2GL_>`. One redirect in
   `scripts/hosting/generate-firebase-json.mjs`: `/help` -> the page on GitHub (`main`), type 302 so it can
   move. Browsers carry the `#...` part across a redirect, so no rule per code is needed.
   The base address is one constant.
2. **Rows on the page:** heading = the code's short name, so GitHub's own anchor matches. Codes are never
   removed from the page once released; a retired one says so.
3. **When the link shows in the terminal:** once per code per run, and not when the problem already carries a
   "did you mean" suggestion, nor for usage errors. `--json` and the designer always have it.
4. **Where it is computed:** from the code, at the output edge. `Diagnostic` in core does not change.
5. **Literal codes** move into one list, so the test can see them all. No code is renamed.
6. **Guards:** every code has an entry; every entry has a code; every onward link and anchor resolves; the
   redirect's target page exists.

## Work orders
- **WO1 (CLI PATCH):** the page, the code list, terminal line, `--json` field, redirect, guards,
  `cli.md` and spec section 15.1.
- **WO2 (next CLI PATCH):** the designer's link; keyboard reachable, separate from the row's own button;
  opens in a new tab; tests in three browsers; retake any tutorial picture that shows the panel.

No runtime, schema or generated-code change. Goldens must not move.

## Dependency on the site
The links work only when u8g2gl.com serves our landing page. The beta plan gets a gate: open `/help` before
`npm publish`. If the site will not be live by then, change the one constant to the page on GitHub at the
release's own tag (`blob/cli-vX.Y.Z-beta.N/docs/reference/messages.md`), which is longer but needs no hosting
and cannot break when pages move.

## Risks
- About 110 entries of prose: a wrong fix is worse than none. Each is checked against the rule in source, and
  the PA reads them all.
- Noise in the terminal: limited by rule 3.
- The other hosting work edits the same generator script: small, additive, merged from main first.
