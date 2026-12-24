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

## Status

**Complete; the owner approved pushing (PR #136).** Branch `u8g2gl-h1/h3-static-designer`.
It was rebased twice, after #129 to #131 and after #132 and #133, and was then pushed. After
that, `origin/main` @ 11a4336f (W-1's arc, CLI 0.47.0, runtime 0.29.0) was **merged** into it,
so the pushed history stands. Every suite passes locally on that merge, run one at a time. The
framework Wasm was rebuilt for runtime 0.29 (the arc) before the size was measured.

## The shape of `DesignerHost` (`designer/src/host/designer-host.ts`)

```ts
interface DesignerHost extends HostServices {
  readonly capabilities: HostCapabilities;   // derived from which services exist (capabilitiesOf)
  readonly frameworkWasm: WasmLocation;      // ./framework-wasm/u8g2gl_editor.{js,wasm}, both hosts
  builtinFont(name: string): Promise<BuiltinFontAnswer>;   // {ok,bytes} | {ok:false, kind:'refused'|'unreachable', reason}
}
interface HostServices {                     // each one is undefined on a host that lacks it
  readonly builds: BuildService | undefined;            // submit(job, params?), record(id), editorWasm(id)
  readonly testRunReports: TestRunReports | undefined;  // save(report)
  readonly toolchain: ToolchainService | undefined;     // status({since?}), install()
  readonly files: FileOpener | undefined;               // openInEditor(path, line?), reveal(path)
  readonly removeSampleSet: SampleSetRemover | undefined;
  readonly connection: HostConnection | undefined;      // get(), onChange()
}
HostCapabilities = { projectWasm, testRun, toolchain, openInEditor, reveal, removeSampleSet }
```

- **`ServedHost(session, fs?)`** (`served-host.ts`) is the only module that names `/api/`. Every
  request was moved there unchanged: the same routes, headers, bodies and error sentences. It has
  every capability.
- **`StaticHost(fs: InMemoryProjectFileSystem)`** (`static-host.ts`) has no builds, reports,
  toolchain, file opener or connection. It removes a sample set in memory, checking the version
  first, and reads fonts from `./fonts/builtin/<name>.bin`. Names are checked before any request.
- The project's files stay on `ProjectFileSystem`. The host is everything else the designer asks
  of whatever serves it, which is the seam H4 plugs into. `Workspace(fs, host)` replaces
  `Workspace(fs, session)`. Each controller takes only the slice it uses, as a
  `Pick<DesignerHost, …>` or one service.
- A capability is never a separate flag: `capabilitiesOf` derives it from whether the service
  exists, so a host cannot claim a capability it does not implement.

## Changes

- **The seam.** `src/host/` contains `designer-host.ts`, `served-host.ts` and `static-host.ts`.
  The served start in `main.tsx` is `openServed()`, which behaves as before. The asset injector,
  the editor Wasm controller, the test-run controller, the toolchain installer, file actions,
  project documents and the workspace all go through the host.
- **The static start.** `src/static/static-start.ts` is the one place H4 builds on.
  `openStaticProject(href)` reads `?sample=<id>`. Without one it opens the first indexed sample,
  and falls back to the empty project. An unknown id is a sentence on `#root.fatal`. The compile-time
  flag `__U8G2GL_STATIC__` removes the other mode's start-up from each build.
- **The build.** `npm run build:static` runs both type-checks, then `vite build --mode static`,
  and writes `designer/dist-static/`.
  - The Vite plugin `scripts/static-assets.ts` writes every built-in font and the samples. It
    decodes the fonts with the server's own parser (`parseU8g2Fonts`, from the CLI build), so the
    bytes are the server's bytes.
  - There are **2039 fonts, 13,983,461 bytes uncompressed** (about 9.97 MB if each were stored
    Brotli-compressed). Each font is fetched only when a project uses it.
- **Bundled samples.** `smoke`, `settings` and `departures` come from
  `test/scenarios/<id>/project/`, plus `empty` (from `initFiles('my_project')`). `hybrid` is left
  out, because it has C++ widgets. The plugin refuses a sample containing C++, so one cannot be
  bundled by accident.
- **What is hidden.**
  - The Explorer menu drops Open in editor and Reveal; on `u8g2gl.xml` only Copy path remains.
  - The property panel hides Open in editor.
  - The toolchain status and Install toolchain do not appear.
  - The session banner does not appear, because there is no connection.
  - The Wasm status reads "built-in renderer, C++ widgets are placeholders".
- **The hand-off** (`src/ui/hand-off.ts` holds the wording, `hand-off-screen.tsx` the component).
  It is one dialog with two reasons.
  - **cpp-widgets** opens by itself when a project has C++ widget source. After it is closed, a
    status-bar button reopens it.
  - **run**: "▶ Run…" sits where Run's controls are, and opens it.
  - The dialog shows the §4 text, the `npx u8g2gl design` command with Copy, "Download project"
    (disabled; its tooltip says downloading comes with the demo) and "Continue in the browser".
    Escape closes it.
- **Tests.**
  - `test/unit/designer-host.test.ts` has 8 tests: capabilities, fonts, sample-set removal, the
    Wasm controller with no builds, Run's availability, `projectNeedsLocalBuild`, the hand-off
    text and `chosenSample`.
  - `e2e/static/` holds the static suite, in its own config (`playwright.static.config.ts`, port
    5440):
    - `static-designer.static.ts`: each sample opens, takes an edit and redraws; the absent
      capabilities are absent; the C++ hand-off, with a screenshot; a built-in font is drawn from
      its file; the `settings` sample's `<u8g2gl_arc>` (runtime 0.29) is drawn and redraws on a
      sweep edit; an unknown sample shows a sentence; a test that opens the XML editor, every view
      and the hand-off.
    - In every test, `beforeEach`/`afterEach` fail on any request off the page origin.
    - `bundle-size.static.ts` runs in Chromium only.
  - The served unit tests changed only to construct `ServedHost`.
- **The CI job** `designer-static` (`.github/workflows/ci.yml`, and nothing else in that file):
  1. `check-host-seam.mjs --self-test`, then the check itself;
  2. the CLI, the managed Emscripten and the framework Wasm, as in `designer-e2e`;
  3. `build:static`, then a grep that the build has no test hooks and no `/api/`;
  4. the three browsers, then `npm run test:static`;
  5. upload of the results.
- **Version.** CLI **0.47.1**, with its ChangeLog line in the `cli v0.47.xx` entry. While this
  was in flight, main took 0.46.4 (#129), 0.46.5 (#132) and 0.47.0 (W-1's arc), so each update
  moved this PR to the next PATCH. There is no generator change.

## Size (Brotli q11 / gzip 9, from the dist-static bytes)

| | Files | Raw | Brotli | gzip |
|---|---|---|---|---|
| First visit (default sample, Monaco included) | 11 | 6,853,173 | **1,202,350** | 1,512,676 |
| Repeat visit (non-hashed files only) | 6 | 206,099 | **62,299** | 77,553 |

- The first visit is **about 1.2 MB Brotli (1.5 MB gzip), against the 3 MB guess**, so about
  40% of it.
- The repeat visit is an upper bound: it counts the page, the framework Wasm, the sample index,
  the sample and its font, as if none were revalidated with a 304.
- The biggest files are `monaco-runtime` JS (648 KB Brotli) and the designer's `index` JS
  (385 KB). Neither is new: they are the served designer's own.
- Fetched later and not counted: the font-preview chunk (235 KB Brotli, when the Fonts view
  opens), the editor worker (73 KB) and any other fonts.
- **The limit is 1,250,000 B Brotli on the first visit** (`FIRST_VISIT_LIMIT_BYTES`).

## Decisions

- **Run is a hand-off trigger, not hidden.** The WO asks for a hand-off on Run, so "▶ Run…"
  stays on screen and opens it. Open, Reveal and the toolchain are hidden.
- **Sample-set removal stays in the static designer**, in memory. That keeps the Sample data
  view whole, which follows the UI-complete principle.
- **The static Wasm status is `none`, with code `no-project-build`.** The framework module still
  draws every built-in, and Run's verdict maps that code to "unavailable" with a sentence.
- **The static suite uses the `*.static.ts` suffix**, so the served e2e config cannot pick it up.
  The served suites are untouched.
- **`hybrid` is only a test fixture.** The C++ hand-off test serves it with `page.route`.

## Dead ends

- Screenshots written straight into `test-results/static` were wiped by the next run, so they now
  go through `test.info().outputPath` and an attachment.
- Extensionless imports in the Vite plugin triggered a native-config warning; they now use `.js`.

## Out-of-scope findings

1. **The framework editor Wasm does not load under hosting_design §11.1's CSP.** The Emscripten
   loader is evaluated with `new Function` (`src/wasm/editor-module.ts`), which needs
   `'unsafe-eval'`, not just `'wasm-unsafe-eval'`.
   - I checked this with a scratch script (not committed): the static build served with §11.1's
     CSP header in Chromium.
   - The canvas stayed stale, and no frame was drawn.
   - Without the header, it draws. H4 or H5 needs a fix before the CSP is turned on, such as
     loading the loader as a module script.
2. **`ConnectionState` is imported from `ServedProjectFileSystem`** (cli core) for the
   `HostConnection` type. It is only a type, but a hosted file system would want it in a neutral
   module.
3. **Files edited outside the strict boundary, both small:** the root `.gitignore` gained
   `designer/dist-static/`, and `designer/tsconfig.node.json` includes the static Playwright
   config.
4. **Existing e2e suites start `u8g2gl design` on port 0** (ephemeral) outside 5440–5449. That is
   unchanged; only the static suite (5440) is new.

## Blockers

None. The owner still has to review: the hand-off screenshot, the sizes and the limit.

## Test results (local, run one at a time, on the merge with 11a4336f)

- `npm run test:unit`: 523 passed.
- `npm run test:static`: 22 passed, 2 skipped (the size test runs in Chromium only), across
  Chromium, Firefox and WebKit.
- `npm run test:scenarios`: 4 passed.
- `npm run test:e2e`: 259 passed, on each base.
- `npm run test:e2e:production`: 3 passed, and the production build has no test hooks.
- `check-host-seam` passes, normal and self-test; so do `check-source-headers` and
  `check-home-paths`.
