---
name: h-1-b1
description: Work Order B1 of H-1 beta phase 1 — open the user's own folder in the static designer, save into it safely, and generate into it as the CLI does
complexity: architect
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect. Do not change
the design, create other branches, push, deploy or start other work.

**Parent project:** `h-1-hosted-designer` ([PROJECT.md](PROJECT.md)). The owner's approval of beta
phase 1 ("Approve as planned", 2026-12-27) is in its status log, committed on this branch (rule 00).
Check it before starting; if it's missing, stop and report.

**Read first:** `.agents/rules/`; [PLAN-H-1-BETA-PHASE-1.md](PLAN-H-1-BETA-PHASE-1.md), B1;
`docs/hosting_design.md` §4, §7, §7.2, §10, §11.1; `cli/src/core/project-fs/` and its contract suite
(`cli/test/project-fs/contract.ts`); `cli/src/node/design/{disk-project,project-watcher,ignored-paths}.ts`;
`cli/src/node/{find-project,write-generated}.ts`; `designer/src/main.tsx`, `designer/src/static/`,
`designer/src/host/`, `designer/src/ui/{demo-bar,demo-text,open-zip-page,source-panel}.tsx`,
`designer/src/documents/project-documents.ts`. Load the `u8g2gl-standards` skill.

# Where you work

- **Worktree:** this one, branch `u8g2gl-h1/b1-folders`, from main.
- **Boundary:** `cli/src/core/project-fs/**`; the write plan's move out of
  `cli/src/node/write-generated.ts` and the project-finding rule's out of `find-project.ts`, into
  `cli/src/core/`; their tests; `designer/src/**`; `designer/e2e/**`; `designer/scripts/**`;
  the designer's Vite and Playwright configs; `cli/package.json`, its lock and `ChangeLog` (the
  PATCH: **0.47.26**; 0.47.25 is taken by a parallel docs PR).
- **Not touched:** the generator's output, the schema, the runtime's C++, `infra/`, `services/`,
  `landing/`, `.github/workflows/`, `docs/tutorials/`, `README.md`. No new usage event (it needs a
  service deploy; B5 has it). If you need one of these, stop and report.
- **No new dependencies.** Ports 5450-5459 only; never 5321. No downloads beyond `npm ci`.
- Never write to a real user folder in a test or a check: use the browser's private storage
  (below) or your scratch directory.

# The change

## 1. `DirectoryProjectFileSystem` (core)
A `GuardedProjectFileSystem` over a `FileSystemDirectoryHandle`, passing the shared contract suite.
- The write boundary is the chosen project folder: every path passes `checkProjectPath`, and is
  walked one segment at a time from the root handle.
- `list()` returns the same files the design server lists for the same folder. Share its ignore
  rule rather than writing a second one.
- **Conditional write:** re-read and compare versions immediately before writing; `conflict` with
  the current version when it moved. Write through `createWritable()` and `close()`, so a failure
  part-way leaves the old file whole; abort the stream on error.
- Permission refused or withdrawn, a folder moved or deleted, a full disk: each returned as
  `unavailable` with a sentence a user can act on, never thrown and never silent. Unsaved edits
  stay in the editor.
- **Outside changes:** emit `added`/`changed`/`removed` as the server's watcher does. Use
  `FileSystemObserver` when the browser has it; otherwise re-scan when the page regains focus or
  visibility. Scan cheaply (size and last-modified first, then content). Your own write emits one
  event, not two.
- Removing a sample set: the same narrow rule as `removeSampleSet()`; nothing else is deletable
  through the designer except stale generated files (3).

## 2. Opening a folder (designer, static build only)
- "Open a folder…" beside "Open a zip…", and a page before the workspace starts, as the zip has
  (`?open=folder`), because a workspace can't change project once made.
- The chosen folder is the project when it holds `u8g2gl.xml`; else its `src/u8g2gl/` is, and the
  page says so. Neither: say what was looked for, and suggest choosing the sketch's folder.
- **Q12:** a project with a newer schema than this designer opens read-only, saying why.
- "Reopen <folder name>": keep the last folder's handle in IndexedDB, and ask the browser for
  permission on the click. "Forget this folder" deletes it. Store nothing else.
- With a folder open, the bar says "Your project stays in your folder, on your machine", never
  "Nothing is kept", and the leave-page warning is only for unsaved edits.
- A browser without `showDirectoryPicker` shows why the folder can't open there (Chrome or Edge
  can), and offers the zip and the local designer. No dead button.
- **The switch:** offered only when the page's host is `localhost`, `127.0.0.1` or
  `design.dev.u8g2gl.com`. On any other host the button is absent and `?open=folder` behaves as if
  it weren't there. One small function, unit tested, that B3 will replace with "signed in".

## 3. Generate into the folder
- A "Generate" action, in folder mode only, writing under the project's `<output dir>`. It uses
  `generateProject()` and **the CLI's own write plan**, moved to core and shared: unchanged files
  not rewritten, only stale files carrying the GENERATED marker deleted, emptied directories
  handled as the CLI does, nothing written when generation is refused.
- Unsaved edits: say that Generate saves first, and save; a conflict stops it before any write.
- Say what happened: created, updated, unchanged, deleted.

# Tests
- The contract suite against `DirectoryProjectFileSystem`, on a faithful in-memory handle in
  Vitest **and** on a real `FileSystemDirectoryHandle` in Chromium, from
  `navigator.storage.getDirectory()` (private storage; the native picker can't be driven).
- Static e2e, picker stubbed to return such a handle: open (root and `src/u8g2gl/`), edit, save,
  read the bytes back; outside change with and without unsaved edits; conflict; permission
  refused; permission lost before a save; newer schema; reopen and forget; the switch off.
- Generate's folder equals `u8g2gl generate`'s for the same project, byte for byte, including a
  stale file deleted and an unmarked file kept.
- The demo is unchanged: every existing static test passes, no request leaves the origin, and the
  first-visit size stays under its limit (put the folder code in its own chunk).
- Everything that writes a file must have a test that fails without its safeguard.

# Before you report
- Type-check, lint, designer and CLI unit suites, the static e2e suite. Run independent suites side by
  side, at most four heavy jobs. The served e2e suites are CI's; run only the specs your change touches.
- `node scripts/check-home-paths.mjs`. Verify the branch before each commit. Commit in reviewable
  steps, ending `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. **Never push.**
- Append a Completion Report here: what was built, test counts, first-visit size before and
  after, what a real browser may do that private storage doesn't show (symlinks, `.crswap` files,
  protected folders), and anything unverified. State it plainly.

# Completion Report (2026-12-27)

Branch `u8g2gl-h1/b1-folders`, not pushed. CLI 0.47.26. No new dependency, no new usage event,
no golden moved.

## Built
- **Core.** `DirectoryProjectFileSystem`, over a browser's folder handle. Moved to core and shared
  with the CLI, whose behaviour is unchanged: the write plan (`generator/write-plan.ts`), the
  project-finding rule (`project-fs/project-folder.ts`) and the ignore rule
  (`project-fs/ignored-paths.ts`).
- **Writing.** The version is compared before anything is touched and again just before the
  browser swaps the new file in, with the file held exclusively. A failed write leaves the old file
  whole and takes back only what it made itself, if still empty. A folder that cannot be read is
  never reported as empty or its files as removed.
- **Designer.** `?open=folder`, its page, the folder's bar, reopen and forget, read-only for a newer
  schema (checked before every write, not only at opening), and Generate. The switch is
  `designer/src/static/folder-switch.ts`.
- **Two faults found in `ProjectDocuments`, which `u8g2gl design` also uses, and fixed:** two quick
  saves of one file could conflict with each other (or with the save's own change event), and a
  file deleted under unsaved edits could not be saved at all.

## Tests
| Suite | Result |
|---|---|
| CLI unit (`npm test`), lint, type-check | 4624 passed; clean |
| Designer unit | 584 passed (9 new) |
| Static e2e, three engines | 222 passed, 198 skipped (Chromium-only tests in the other two engines) |
| Served e2e, Chromium: saving, session-lifecycle, samples, widget-source, file-chooser, new-widget, panel | 54 passed; one file-chooser test failed on trace files deleted by a suite running beside it, and passed when run alone |

- The contract runs on a faithful in-memory handle in Vitest and on Chromium's own handles (80
  tests), each with an observer and without.
- Each write safeguard was removed in turn, in the file system (19) and in the documents (6), and
  every removal failed a test.
- `check-home-paths`, `check-host-seam` and CI's greps of `dist-static` (no test hook, no route but
  `/api/events`) pass.

## First visit (Brotli, limit 1,250,000 B)
Before 1,230,260 B; after **1,231,376 B** (+1,116 B). The folder's code is in chunks of its own.

## Decisions to review
1. **Generate is stricter than the CLI in one case.** Where a generated file would replace one
   without the GENERATED marker, `u8g2gl generate` replaces it; the designer refuses before writing
   anything and names the file. An empty file is not refused. This follows "no user's file silently
   overwritten" over strict parity.
2. **One file outside the literal boundary:** `cli/src/node/design/ignored-paths.ts` is now a
   re-export, because the order asks for one ignore rule and core may not import from `node/`.
3. `designer/src/forms/file-chooser-model.ts` imports one module instead of the core barrel, which
   had pulled the folder code into the main chunk.
4. A file deleted by another program under unsaved edits also stops Generate, as a conflict does.
   An explicit save writes the file again.
5. In folder mode the hand-off to the local designer has no Download: the project is already in a
   folder.

## What a real browser may do that private storage does not show
- **Nothing here has used the real picker or a real folder.** The picker, and permission refused or
  withdrawn, are stubbed; the handles are real, in private storage. Try it by hand in Chrome and
  Edge, on macOS and Windows, on a copy of a project, before it is offered to anyone.
- **`.crswap` files.** While a file is being written Chromium keeps `<name>.crswap` beside it. The
  designer never lists its own, but an IDE or git may see one for a moment, and a crash can leave
  one behind.
- **A crash while a new file is being made** can leave it empty: the browser creates it before its
  content is swapped in. An existing file is not exposed to this.
- **Another program saving in the instant between the last check and the swap** can still be
  overwritten. No browser offers compare-and-swap; the window is one call wide.
- **Symlinks.** The API does not say what is a link, so the CLI's symlink check has no equivalent
  here. What Chrome does with a link out of the folder is unverified.
- **Protected folders** (the home folder, Documents itself, system folders) are refused by Chrome's
  own picker, in its own words.
- **Unverified:** whether the swap keeps a file's permission bits; `FileSystemObserver` on network
  or cloud-synced folders; the time a scan takes with a very large tree (`.pio/`) in the folder,
  since every file but the ignored ones is listed.

## Also worth knowing
- The browser stores the folder's handle and nothing else about it. The designer's existing view
  settings (hidden elements, active target, sample set) are still kept by project name in
  localStorage, as in the demo.
- The served specs use a free port the system picks, as they always have; the static suite used 5450.
