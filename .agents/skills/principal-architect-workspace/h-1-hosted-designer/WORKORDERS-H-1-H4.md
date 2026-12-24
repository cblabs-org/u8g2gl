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

## Status

**Complete; awaiting the PA's review. Not pushed.** Branch `u8g2gl-h1/h4-demo-mode`, from main
@ 3322e778. Main moved during the work (#143 the buffer Wasm in CI, #144 H9a, #145 H5), and
`origin/main` @ 048461ee was **merged** in, not rebased. It merged cleanly: main is still at CLI
0.47.2, and the designer's policy did not change. The type-check, unit and static suites were
re-run on the merge. The owner's approval was checked first in
PROJECT.md's status log on main (2026-12-23, "approved").

## How the loader works now (step 1)

- **Both editor Wasm builds are ES modules.** `wasm/CMakeLists.txt` adds `-sEXPORT_ES6=1` to
  `EMSCRIPTEN_LINK_FLAGS` and keeps `MODULARIZE` and the export name. The design server's project
  build reads that list (`framework-sources.ts`), so it is a module too. The loader's default
  export is the factory, and the output contains no `eval` or `new Function`.
- **`loadEditorModule`** (`designer/src/wasm/editor-module.ts`) fetches the `.wasm` bytes and
  imports the loader, then starts it with `wasmBinary`. The loader is imported one of two ways:
  - **With no headers** (the framework build, beside the page, under `/app/<token>/` when served),
    it calls `import()` on the same-origin URL, resolved against the page. This is the only path
    the static designer takes, and it runs under §11.1's `script-src 'self' 'wasm-unsafe-eval'`.
  - **With headers** (a served project build): `import()` cannot send a header, and the token must
    never be in a URL. So the source is fetched with the Bearer header and imported from a `blob:`
    URL, which is revoked once the import settles. Only the served designer takes this path, and it
    sends no policy; the static designer never loads a project build. This was the stop condition.
    The PA chose this option (A) over `?token=` (B) and a server route under `/app/<token>/` (C).
- **No factory is ever a global, and a project build cannot replace the framework's.** Each
  factory is held only as a module's default export.
- **Node.** `wasm/u8g2gl_editor.mjs` imports the loader instead of `require()`-ing it. The project
  build marks its directory `{ "type": "module" }`. Every Node consumer goes through
  `createEditor()`: all ten `wasm/test/*.test.mjs` pass, as do the CLI's 108 Emscripten tests
  (`test/node/design/build`, `test/node/design/test-run`), none skipped. The harness keeps its own
  CommonJS flags.

## Changes

- **Step 1, the loader.** The flag is in `wasm/CMakeLists.txt`, the loader in
  `editor-module.ts` (with `ModuleImporter` and `ObjectUrls` injectable for tests), plus the
  Node wrapper and the project build's `package.json` type.
  - `test/unit/editor-module.test.ts` has 4 tests:
    - the framework build is imported by its URL;
    - a project build gets the header and a revoked blob, and the token is in no URL;
    - after a project build, the framework factory is still the framework's, and
      `createU8g2glEditor` is not a global;
    - a loader with no factory is refused.
  - `e2e/static/policy.static.ts` serves every response with the designer's `**` headers, read
    from `scripts/hosting/generate-firebase-json.mjs` itself, records every
    `securitypolicyviolation`, and fails on any. Four tests:
    - the policy is the shipped one and forbids `'unsafe-eval'`;
    - every sample (and the empty project) draws lit pixels;
    - the Fonts view, Monaco and generate-and-download run;
    - bdfconv compiles a `<bdf>` font, and the download goes ahead.
- **Step 2, demo mode.**
  - `src/static/demo-session.ts` holds the demo's state and both downloads.
  - `src/ui/demo-bar.tsx` is the bar: the chooser (bundled samples, then "Empty project", which
    navigates to `?sample=`), the always-visible note **"Nothing is kept. This project lives only
    in this tab."**, the download, and **"Keep this project"**. The bar's dialog offers the zip and
    `JoinBeta`, one component, disabled as **"Join the beta (coming soon)"**, with an `open` prop
    for the beta.
  - `src/ui/demo-text.ts` holds the words.
  - The leave-page warning is armed while the project has changed since it was opened or last
    downloaded. In the demo it replaces the shell's dirty-buffer guard, because saving keeps
    nothing there.
  - The hand-off's **Download project** now downloads the project's own files, with no
    generated directories. `static-start.ts` returns the sample index for the chooser.
- **Step 3, generate and the zip.**
  - `src/static/demo-generate.ts` is `loadProject()` for a directory over an in-memory map.
    Everything is the same as the CLI: the layout and code-unit order, the `'error'` missing-name
    policy, asset reading, the licence files beside a `<bdf>`, and the widget C++ for the two
    widget rules. Then `compileProjectAssets()` and `generate()`, stamped with
    `__U8G2GL_CLI_VERSION__` (from `cli/package.json`, defined in `vite.config.ts`), and refused
    on any error, as the CLI writes nothing then.
  - The zip puts the project's files and `<output dir>/…` under one top folder named after the
    project. Unsaved buffers are included as text, keeping a BOM.
  - `src/static/zip-writer.ts` is a stored-only ZIP with UTF-8 names and a fixed 1980-01-01 time,
    so it is deterministic. It has no ZIP64 and refuses inputs that would need it.
    `test/unit/zip-writer.test.ts` has 5 tests: `unzip -t` and `unzip -p` per file; an
    independent reader checking every CRC with Node's `zlib.crc32`; determinism; path refusals.
  - `test/unit/demo-generate.test.ts` has 7 tests: byte-for-byte against the built CLI for each
    sample and the BDF+XBM fixture, in Node, plus the refusals.
  - `e2e/static/demo-download.static.ts` has 8 tests, in three engines:
    - per sample: open, edit `label_1`, download, `unzip -t`, unpack, run the built CLI on the
      zip's own project files, then compare `generated/` byte for byte and check the version
      stamp;
    - the empty project is refused, as the CLI refuses it;
    - the BDF+XBM project, served as a sample, so bdfconv runs in each engine;
    - the bar, the dialog and its screenshot;
    - the leave warning, before and after a download;
    - the hand-off's download.
- **Step 4.** Every new static test keeps the off-origin request check, H3's included. The
  chooser, generate and both downloads are covered.
- **Step 5.** CLI **0.47.3**, with its line in the `cli v0.47.xx` ChangeLog entry. No generator
  change, and no golden moved.
- **CI.** Only the `designer-static` job's comment changed: it notes the CLI build and `unzip`
  the new tests use. Its steps already build the CLI first. `playwright.static.config.ts` takes
  `U8G2GL_STATIC_PORT`, still 5440 by default, so this worktree ran on 5450.

## Byte-for-byte result

Each sample was compared after an edit, so the bundled sample is not what is compared. Every file
of `generated/` matched byte for byte, in Chromium, Firefox and WebKit, and in Node:

| Project | Result |
|---|---|
| smoke | identical |
| settings | identical |
| departures | identical |
| BDF+XBM fixture (`cli/test/integration/fixtures/valid-project`, not bundled) | identical; bdfconv ran in the page |
| empty (`u8g2gl init`'s project) | **refused by both**: its `<target>` names no display, so `u8g2gl generate` refuses it too (1 error). The demo says "Generation refused: 1 error(s). Nothing was downloaded; see Problems." |

## Size (first visit, Brotli q11)

**1,225,651 B**, against the CI limit of **1,250,000 B** (H3: 1,202,350). It grew by 23,301 B
because the generator, the emitters and the demo UI are now in the page's main chunk. That leaves
24,349 B of headroom. The repeat visit is 65,030 B Brotli. The limit is unchanged.

## Decisions

- **The loader:** an ES module, imported. The served project build comes in through a revoked
  `blob:` URL (the PA's option A, above). The module is handed `locateFile`, so a `blob:` module
  can name its binary.
- **The zip writer:** stored entries, not `CompressionStream`. The files are a few KB of text,
  and stored entries keep the writer short, synchronous, deterministic and the same in every
  engine.
- **Where generate runs:** on the page's thread, not a worker. Generation takes tens of
  milliseconds per sample (about 150 ms in Node, including bdfconv), and the asset step is
  already asynchronous. A worker would add a second bundle and a message protocol for no
  measurable gain.
- **Unsaved edits are in the zip**, because the zip should hold what the visitor sees. Open but
  clean buffers use their saved bytes, so names the editor generated on open are not written in.
- **The leave warning** in the demo follows "changed since opened or downloaded", not the dirty
  set.
- **The Keep dialog is portalled to `<body>`.** Inside the bar, the shell's stacking covered it.

## Dead ends

- Mounted inside the bar, the Keep dialog's button could not be clicked. It is now portalled.
- WebKit upgrades `http://127.0.0.1` to HTTPS under `upgrade-insecure-requests`, and the test
  server has no TLS. The policy test leaves out only that directive, and only in WebKit. It
  asserts the directive is the shipped policy's last one, and says why. The site is HTTPS only, so
  the directive changes nothing there.
- The first served-suite run was started without `with-toolchain`, which CI uses, and its build
  tests stalled. It was restarted the CI way.
- **A real defect, found by the served suite and fixed** (commit f859eff1).
  - The EXPORT_ES6 glue names its binary with `new URL('u8g2gl_editor.wasm', import.meta.url)`
    even when `wasmBinary` is given.
  - A `blob:` module's URL cannot resolve a relative one, so every served project build failed to
    start, and the status read "build failed". The framework path was unaffected: its URL is
    hierarchical.
  - The loader now passes `locateFile`, returning the absolute `.wasm` URL. It is only a name;
    nothing is fetched from it.
  - The unit test's fake loader now names its binary as the glue does. It fails without the fix
    (4 of 5 tests) and passes with it. A probe on the departures fixture then reached "editor
    Wasm: current".

## Files touched outside the named boundary

1. `wasm/u8g2gl_editor.mjs`: `import()` instead of `require()` (PA-approved).
2. `cli/src/node/design/build/editor-wasm-build.ts`: the project build's `package.json` type is
   now `module` (PA-approved).
3. `cli/src/node/design/test-run/test-run-build.ts`: **a comment only.** It said the harness is
   CommonJS "as the editor Wasm's is", which is no longer true. No behaviour change. Revert it if
   the PA prefers.

`cli/src/core/` is unchanged. `generate()` and `compileProjectAssets()` ran in the browser
unmodified.

## Out-of-scope findings

1. **The empty sample cannot be generated** until a display is chosen. That is correct, and the
   CLI agrees. A visitor's first download from "Empty project" is a refusal, though, so H9b's
   tutorial, or the demo's copy, may want to say "choose a display first".
2. **Node prints `MODULE_TYPELESS_PACKAGE_JSON`** when `wasm/test/*.test.mjs` imports
   `build-wasm/wasm/**/u8g2gl_editor.js`. The tests pass. A `{"type":"module"}` in the CMake
   output cannot be used, because `build-wasm/wasm/input/` also holds the CommonJS harness.
   Silencing it would need the harness in its own directory, or a `"type"` in the root
   `package.json`.
3. The sample chooser shows each project's own name (`smoke`, `settings`, `departures`), as the
   index lists it. Friendlier names would be a change to `scripts/static-assets.ts`'s index.
4. The served e2e suite starts `u8g2gl design` on port 0 (ephemeral, 49152–65535 on macOS),
   outside 5450–5459, as H3 also noted. It cannot collide with the fixed ranges.

## Blockers

None.

## Test results (local, one suite at a time)

- `npm run typecheck`: clean.
- `npm run test:unit`: 544 passed (on the merge).
- `npm run test:static`: 58 passed and 2 skipped (the size test runs in Chromium only), across Chromium, Firefox and WebKit (on the merge).
- `npm run test:e2e` (with `with-toolchain`, as CI): 263 passed (before the merge, which touched no designer, CLI or Wasm file).
- `npm run test:scenarios` (with `with-toolchain`): 5 passed (same).
- `wasm/test/*.test.mjs`: all 10 pass. CLI Emscripten tests: 108 passed, none skipped.
- `check-host-seam`, `check-home-paths`: pass. The static build has no test hook and no `/api/`.

The demo screenshot is `demo-<engine>.png` in the static suite's output, attached to the report.
A copy was given to the PA.
