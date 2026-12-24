---
name: h-1-h4
description: Work Order H4 of H-1 — demo mode in the static designer (in-memory project, "Nothing is kept", generate and download a zip that equals `u8g2gl generate`), and a Wasm loader that runs under the §11.1 security policy
complexity: architect
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work. No deploy, no cloud resource.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval
("approved", 2026-12-23) is in its status log on main (rule 00). Check it there before starting;
if it isn't on main, stop and report.

**Read first:**
- [PLAN-H-1.md](PLAN-H-1.md): "Principles", H4, H4b (which adds events on top of yours),
  "Risks" (the `generate()`-in-a-browser row);
- H3's Completion Report in [WORKORDERS-H-1-H3.md](WORKORDERS-H-1-H3.md): the `DesignerHost`
  shape, `static-start.ts`, the hand-off screen's "Download project" placeholder, the finding
  about `new Function`;
- `docs/hosting_design.md` §4 (the demo's capabilities), §7 (the in-memory file system), §8.3
  ("Keep this project", "Join the beta"), §10 (what the demo says about privacy), §11.1 (the
  policy the demo must run under);
- `designer/src/static/`, `designer/src/host/`, `designer/src/wasm/editor-module.ts`,
  `wasm/CMakeLists.txt` (the editor's Emscripten flags) and wherever the CLI builds a project's
  editor Wasm with the same flags (`cli/src/node/`);
- `cli/src/core/generator/generate.ts` and `cli/src/core/assets/compile-project-assets.ts`, and
  how `u8g2gl generate` calls them (`cli/src/node/`).

# Where you work

- **Worktree:** `../U8G2GL-h1wo4`, branch `u8g2gl-h1/h4-demo-mode`, from main, no upstream.
  Check `extern/u8g2` is checked out.
- **Boundary:**
  - `designer/src/**`, `designer/scripts/**`, `designer/e2e/static/**`, the designer's
    Playwright and Vite configs, `designer/package.json` scripts;
  - the editor Wasm's link flags in `wasm/CMakeLists.txt`, and the CLI's matching flags for a
    project's editor Wasm, **only** as step 1 needs;
  - `cli/package.json`, `cli/package-lock.json` (the PATCH bump), `ChangeLog`;
  - `.github/workflows/ci.yml`: the `designer-static` job only.
  - **Not touched:** the generator, the schema, the runtime's C++, `infra/`, `services/`,
    `landing/`, `scripts/hosting/`. If `generate()` or the asset compiler needs a change to run in
    a browser, **stop and report** before changing `cli/src/core/`.
- `npm ci` from the lockfiles; **no new dependencies** without stopping to ask (the zip writer
  in step 3 is small enough to write). Ports 5450–5459 only. Managed Emscripten
  (`node ../scripts/with-toolchain.mjs`). Load `u8g2gl-standards`. Run
  `node scripts/check-home-paths.mjs` before each commit. Verify the branch before every commit.
  Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Testing, per the owner's rule (2026-12-24):** run the static suite, the unit suite and the
  type-check yourself. The full served suites (`test:e2e`, `test:scenarios`) run in CI; run them
  locally only once, at the end, not after every change. If main moves under you, merge it in
  (never rebase), fix version or ChangeLog clashes quickly, and carry on.
- Other sessions use many `../U8G2GL-*` worktrees; H5 works in `../U8G2GL-h1wo5`
  (`.github/workflows/` except `ci.yml`, `scripts/hosting/`) and H9a in `../U8G2GL-h1wo9a`
  (`landing/`). Never touch them.

# The change

1. **A loader that runs under §11.1.** `editor-module.ts` evaluates the Emscripten loader with
   `new Function`, which needs `'unsafe-eval'`; the policy allows only `'wasm-unsafe-eval'`, so
   the canvas never draws. Fix the loader, never the policy:
   - build the editor Wasm as an ES module (`-sEXPORT_ES6=1`, keeping `MODULARIZE` and the
     export name) and load it with `import()` of its same-origin URL, for both the framework
     build and a served project build;
   - keep what the current comment protects: a project build must never replace the framework's
     factory, and no factory becomes a page global;
   - if a served project build's URL can't be imported without the session token in a query,
     **stop and report** with the options.
   - **Prove it:** a static test serves the build with the exact §11.1 demo policy (the header
     `scripts/hosting/generate-firebase-json.mjs` produces) and sees the canvas draw. The served
     suites still pass.
2. **Demo mode** on top of `static-start.ts`:
   - a sample chooser (the bundled samples and "Empty project"), and the URL's `?sample=`;
   - a plain, always-visible note: **"Nothing is kept. This project lives only in this tab."**,
     and a warning before leaving the page with unsaved edits;
   - **"Keep this project"**, offering the zip (step 3) and a disabled **"Join the beta (coming
     soon)"**, one component the beta can switch on later (§8.3);
   - the hand-off screen's "Download project" now downloads the project's own files (no
     `generated/`).
3. **Generate and download a zip.**
   - Run core's `generate()` and `compileProjectAssets()` in the browser, in a worker if they
     would block the page, on the in-memory project.
   - **First, check that the font and image compilers (bdfconv's Wasm) run there.** If they
     can't, stop and report: the plan's fallback is a zip of the sources plus a note to run
     `u8g2gl generate`, and that's a decision for the PA.
   - The zip holds the project's files and `generated/`, laid out as `u8g2gl generate` writes
     them. Write a small ZIP writer (stored or `CompressionStream('deflate-raw')`), with a test
     that Node's and the system's `unzip -t` both accept its output.
   - **The check that matters:** for each bundled sample, a test generates in the browser,
     downloads the zip, and compares `generated/` **byte for byte** with `u8g2gl generate` run
     by the CLI on the same files. Any difference fails, and is reported rather than papered over.
   - The generator version stamped in the output is the CLI's, the same as `u8g2gl generate`
     from this checkout.
4. **No outside request still holds** (§11.1): the existing static test covers every new path
   (chooser, generate, download).
5. **Version.** Bump `cli/package.json` to the next unreleased PATCH once (rule 03), with a
   `ChangeLog` line. Generated output must not change.

**Done when:** the static suite (three engines), unit suite and type-check pass locally; the
byte-for-byte check passes for every sample; the policy test draws the canvas; CI's served
suites pass; the first-visit size stays under the CI limit, or the PR says why it moved.

# Before you commit

You can't reach the owner directly. You may commit on your branch as you go. When the checklist
is done, write the Completion Report, then stop and report to the Principal Architect: how the
loader now works, the byte-for-byte result per sample, a screenshot of demo mode, the size, and
test results.

# Completion Report

Append the template's Completion Report here when done: status, changes, decisions (the loader,
the zip writer, where generate runs), dead ends, out-of-scope findings, blockers.
