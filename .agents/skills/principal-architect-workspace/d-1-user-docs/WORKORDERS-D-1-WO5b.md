---
name: d-1-wo5b
description: Work Order 5b of D-1 — a focused switch must show its focus (honour the focus style's invert), found by tutorial 3
---

# Role

You are a senior C++ engineer, an execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.

**Parent project:** `d-1-user-docs` ([PROJECT.md](PROJECT.md)). The owner's approval of this fix
("resume please", 2026-12-23, answering the PA's proposal that included "Fix the switch as WO5b")
is in its status log (rule 00).

# The bug

`focus_style="selected"` works by setting `invert` on the focused element. `u8g2gl_button::render`
honours it (`src/u8g2gl_button.cpp`, Step 3: inverted when `FOCUSED` or `style_.invert`, never
while disabled). `u8g2gl_switch::render` ignores it, so a focused switch looks exactly like an
unfocused one, although `docs/reference/common.md` says `invert` "Inverts the element's whole
box". Reproduce: the `settings` scenario fixture, Preview input on `main`, press Press: the
toolbar says "focus: switch_1" and the canvas doesn't change.

# Where you work

- **Worktree:** `../U8G2GL-d1wo5b`, branch `u8g2gl-d1/wo5b-switch-focus`, no upstream, from the
  PA's records on `u8g2gl-d1/wo5-tutorials` (which is main plus records only). `extern/u8g2` is
  checked out.
- **Boundary:** `src/` and `include/u8g2gl/` for the focusable built-ins' rendering; their tests
  (`test/`); the runtime and CLI version files; regenerated goldens; the ChangeLog; and
  `docs/reference/` only if its text about focus or `invert` is wrong.
- **Not touched:** the designer's source, the generator's logic, manifests, schema, CI, the
  scenarios and tutorials (WO5 retakes its shots after you).
- `npm ci` from lockfiles only, **no other downloads**. **No PlatformIO at all.** Scratch in your
  session scratchpad or `tmp/`. The managed Emscripten toolchain
  (`node ../scripts/with-toolchain.mjs`) for the editor Wasm. ctest: FetchContent pointed at
  `/Users/mcneillm/Documents/Projects/U8G2GL/build/_deps/googletest-src` with
  `FETCHCONTENT_FULLY_DISCONNECTED=ON`. Load `u8g2gl-standards`. Run
  `node scripts/check-home-paths.mjs` before each commit. **Suites one at a time.** Verify the
  branch before every commit. Commits end
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Ports 5430–5439 only.
- Never touch `../U8G2GL-d1wo4` (WO5's worker), `../U8G2GL-d1`, `-d1wo3`, `-m1`, `-a1`, `-w1`,
  `-w3`, `-demo` (port 5321).

# What to build

1. **The switch shows focus.** Follow the button's rule exactly: inverted when focused or when its
   style sets `invert`, never while disabled. The inverted look must keep the track, the handle
   and the on/off state readable (draw in the inverse colour over a filled box, as the button
   does, or the clearest equivalent); explain the choice in a why-comment.
2. **Audit the other focusable built-ins** (every element the focus ring can stop on). Any other
   that ignores `invert` gets the same fix. List each one and what you found.
3. **Tests:** a runtime test per fixed element that fails on today's code (focused vs unfocused
   pixels differ; disabled + focused draws unfocused). Parity tests and goldens updated as they
   must be, and nothing else moves.
4. **Versions (rule 03):** main has runtime 0.28.0 and CLI 0.46.0, both merged untagged, so this
   PR sets runtime **0.28.1** (`library.json`, `CMakeLists.txt`, `u8g2gl_version.h`, and the CLI's
   `cli/src/data/runtime-version.json` stamp) and CLI **0.46.1**; regenerate goldens for the moved
   floor. ChangeLog entries for both.
5. **Docs:** if `docs/reference/` describes focus or `invert` wrongly for the switch, correct it
   (regenerate generated pages with their script, don't hand-edit them).

# Checks

Suites, one at a time: ctest, CLI build and tests (+ lint), the editor Wasm build and its tests,
designer unit, the designer e2e (Chromium, through a scratch wrapper config pointing at the cached
1260 headless shell — never download a browser), the scenarios project, the reference generator's
staleness check, the package check, `node scripts/release-version.mjs check`-style consistency if
it applies without a tag.

# Deliverable

Commits on `u8g2gl-d1/wo5b-switch-focus`, then a report: each element audited and fixed, the
tests that fail before and pass after, every suite's count, the version moves, and anything you
found but didn't fix.
