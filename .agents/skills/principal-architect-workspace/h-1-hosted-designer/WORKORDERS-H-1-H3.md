---
name: h-1-h3
description: Work Order H3 of H-1 — a host seam in the designer and a static build of it that runs with no design server, the hand-off screen, bundled samples, and a measured bundle-size limit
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
- [PLAN-H-1.md](PLAN-H-1.md): "What exists today", "Principles" (4 especially), H3, H4 (which
  builds on yours), "Risks";
- `docs/hosting_design.md` §3 (every server route and its static equivalent), §4 (what the
  hosted designer can and can't do, and the hand-off), §11.1 (the demo makes no outside request),
  §12 (the static build is taken from the packed CLI later, in H5);
- `designer/src/main.tsx`, `designer/src/session.ts`, `designer/src/workspace.ts`,
  `designer/vite.config.ts`, and every module that calls `/api/*`: `wasm/asset-injector.ts`,
  `wasm/editor-wasm-controller.ts`, `wasm/editor-module.ts`, `test-run/test-run-controller.ts`,
  `toolchain/toolchain-installer.ts`, `ui/file-actions.ts`, `forms/file-chooser.tsx`,
  `documents/project-documents.ts`;
- `cli/src/core/project-fs/` (the interface and `InMemoryProjectFileSystem`);
- `designer/playwright*.config.ts` and `designer/e2e/support/`.

# Where you work

- **Worktree:** `../U8G2GL-h1wo3`, branch `u8g2gl-h1/h3-static-designer`, from main after PR
  #126 merged, no upstream. Check `extern/u8g2` is checked out. Your first commit is this work
  order.
- **Boundary:**
  - `designer/src/**`, `designer/vite.config.ts`, `designer/package.json` scripts,
    new `designer/e2e/static/` specs and a static Playwright config;
  - a build script for the static fonts, under `designer/scripts/` or `scripts/`;
  - `cli/package.json` and `cli/package-lock.json` (the PATCH bump only), `ChangeLog`;
  - `.github/workflows/ci.yml`: a `designer-static` job only;
  - `docs/ui_spec.md`: **nothing** (the `[UD-2]` amendment is H9b's).
  - **Not touched:** `cli/src/**` (if the core must change, stop and report), the runtime, the
    generator, the schema, `infra/`, `services/`. Anything outside the Boundary: **stop and
    report**.
- `npm ci` from the lockfiles only; **no new dependencies** without stopping to ask. Use ports
  5440–5449 only, and the managed Emscripten toolchain (`node ../scripts/with-toolchain.mjs`) for
  the framework Wasm. Load `u8g2gl-standards`. Run `node scripts/check-home-paths.mjs` before each
  commit. **Suites one at a time.** Verify the branch before every commit. Commits end
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other sessions use many `../U8G2GL-*` worktrees, including designer work in `../U8G2GL-w1`,
  `../U8G2GL-w3` and the D-1 ones. Never touch them. If main moves under you with designer
  changes, rebase only at the end, and report conflicts rather than guessing.

# The change

1. **The host seam.** One `DesignerHost` interface the workspace is given at start-up, owning
   everything the designer asks of its host beyond the file system: built-in fonts, the project
   Wasm build, the editor Wasm location, Run and its report, the toolchain, Open and Reveal,
   sample-set removal, and **capabilities** (which of those exist). Two implementations:
   - **served:** today's behaviour, moved, not changed. `main.tsx` builds it from the session
     exactly as now.
   - **static:** fonts from generated static files; the framework Wasm only; every server-only
     capability reported absent.
   After this, **no module outside the served host calls `/api/*`**. A test (or a lint-style
   script in CI) proves it by searching the source.
2. **The static entry.** A second Vite entry or mode, `npm run build:static`, writing
   `designer/dist-static/`. It needs no session token and no server. For now it opens a bundled
   sample in an `InMemoryProjectFileSystem`, or an empty project; **H4 owns the demo's UI**
   (download, "Nothing is kept", Join the beta), so keep the start-up minimal and leave a single
   clear place for H4 to build on.
3. **Static fonts.** At build time, write every built-in font the served `/api/font/builtin`
   would return as static files, loaded by the static host. Report their total size.
4. **Hide or hand off (§4).** Absent capabilities are **hidden**, not disabled-with-error: Open,
   Reveal, the toolchain installer. Where a project needs what isn't there (a C++ widget's
   project Wasm, Run), show the **hand-off screen**: why, the `npx u8g2gl design` command, and a
   "Download project" placeholder H4 will wire up. Wording follows §4; keep it in one component.
5. **Bundled samples.** Bundle a small set of projects for the demo, from what exists in the
   repository today (the scenario projects or `examples/`, whichever are self-contained and use
   only built-in elements). Invented content only (MIT): never departures-board material from
   outside the repository. List them in the PR; Q20's tutorial samples come later in H9b.
6. **Tests.**
   - **Served mode is unchanged:** the designer's unit, e2e and scenario suites all pass, with
     no test edited except to construct the served host.
   - **Static suite** (`designer/e2e/static/`, Chromium, Firefox and WebKit): open each sample,
     make an edit, see the canvas redraw; an absent capability is not on screen; a C++-widget
     project shows the hand-off.
   - **No outside request:** load the static build and fail on any request that leaves its own
     origin (§11.1).
7. **Bundle size.** Measure the first-visit transfer (compressed, as Firebase Hosting would serve
   it: Brotli or gzip) and the repeat-visit transfer with hashed files cached. Put both in the
   PR, and set a CI limit just above the first-visit figure in the `designer-static` job.
   **Report the real figure against the design's 3 MB guess**, because §15's costs depend on it.
8. **Version.** The designer ships in the CLI: bump `cli/package.json` to the next unreleased
   PATCH once, per rule 03, with a `ChangeLog` line. Generated output doesn't change.

**Done when:** step 6 passes locally (suites one at a time) and in CI; the search for `/api/`
outside the served host finds nothing; the size figures are in the PR and the limit is set.

# Before you commit

Show the owner the hand-off screen (a screenshot from the static suite) and the size figures,
and ask whether they're happy with the changes before committing.

# Completion Report

Append the template's Completion Report here when done: status, changes, decisions (the shape of
`DesignerHost` especially), dead ends, out-of-scope findings (for example, any core module that
assumes a server), blockers.
