---
name: u-1-wo4
description: Work Order 4 of U-1 — the editor build follows saved changes to globals.xml and screens, and a stale build reads as catching up, not as an error
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work (WO5's version bump and docs pass).

**Parent project:** `u-1-first-run` ([PROJECT.md](PROJECT.md)); plan [PLAN-U-1.md](PLAN-U-1.md)
(read its WO4 section: it is the design). Read PROJECT.md first: the owner's approval of U-1 is
in its status log (rule 00).

**Read first:** `designer/src/wasm/editor-wasm-controller.ts` (`affectsEditorBuild()`, line ~92,
and `fileChanged()`, ~204); `designer/src/workspace.ts` (~304, `onDidChangeOnDisk`);
`cli/src/node/design/build/prepare-build.ts` (what the build hash covers: widget files, the
generated `u8g2gl_generated_config.h`, `ui_editor_registry.cpp`, the framework sources);
`cli/src/node/design/build/editor-wasm-job.ts`; the edit loop's handling of a refused scene
(`designer/src/canvas/edit-loop.ts`, the "binding 'bind_text' refused" message) and
`canvas-panel.tsx`; WO1's `no-display` waiting state, which this must not disturb.

# Where you work

- **Worktree:** `../U8G2GL-u1wo4`, branch `u8g2gl-u1/wo4-rebuild-on-save`, stacked on WO3
  (`3a81f2a8`, PR #95), no upstream. `extern/u8g2` is checked out. Its first commit is these PA
  records.
- **Boundary:** designer source and tests; the design server's build route or job only if the
  rebuild needs it (say exactly what and why); ui_spec text; the ChangeLog's "Unreleased" entry.
  - **Not touched:** the runtime, the schema, the generator's output, the validator, CLI commands.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- **Install:** `npm ci` in `cli/`, then `designer/`. Fetch nothing else. U8G2GL's managed
  Emscripten only (the e2e build tests use `startDesign({ ..., toolchain: true })` and skip
  without it; this machine has it).
- **Commits:** `git branch --show-current` as its own command before each; do not push.
- **Scratch:** the worktree's `tmp/`.
- **Baselines first,** one suite at a time (PA at WO3's tip: ctest 774, Wasm 9/9, CLI 3731,
  designer unit 478, e2e 250, production 3/3, check-package PASS). **Never run two suites at
  once.** Report every failure seen.
- **Standards:** load `u8g2gl-standards` before writing code; `node scripts/check-home-paths.mjs`
  must pass.
- **Browsers:** Playwright headless, `--no-open`; never open a window, editor, Finder or OS dialog.
- **Ports:** 5430–5439 for anything you start by hand; the suites keep the harness's port 0.

# The changes

1. **Rebuild on save:** a saved change on disk to `globals.xml` or any `screens/*.xml` also
   requests an editor build, as `widgets/` and `u8g2gl.xml` do today. A save whose build hash
   is unchanged must not swap the module or relink anything (the cache already gives this:
   prove it with a test, and say what the cost of such a request is in practice). A fresh build
   replaces a failed one's diagnostics in Problems, so a stale `U8G2GL_EDITOR_BUILD` error left
   by a since-fixed file disappears after the save that fixes it.
2. **Before saving:** when the canvas refuses a scene because the loaded build is too small for
   it (a binding, object or style beyond the loaded capacities), its message says so plainly and
   that saving will rebuild ("The canvas needs a larger editor build for this: save to rebuild"),
   with a Save button, instead of reading as an error in the user's XML. Decide from the
   refusal's own code or text which refusals are capacity refusals; if they cannot be told apart
   reliably, stop and report. Any other refusal keeps today's message.
3. **WO1's waiting state** (`no-display`) and the no-toolchain states are unchanged.

**Tests:**
- Unit: the new trigger rule (which paths request a build), and the capacity-refusal recognition.
- e2e with a real toolchain, from a fresh load (no Explorer click first unless the step needs one):
  - the U-1 user-test case: a project whose label is unbound; use WO3's Declare a subject… on
    `bind_text`; before saving, the canvas shows the save-to-rebuild message; after Save all, the
    editor build reaches `current` and the canvas draws with no refusal and Problems has no error;
  - a screen fixed with WO2's Add `<view>` and saved: the stale editor-build error leaves
    Problems after the rebuild;
  - a save that changes no capacity (for example a label's text) requests a build that reuses the
    cache: assert the module is not swapped (or whatever observable the code gives).
- Show each new e2e failing on `3a81f2a8` (say how).

**Versions:** none (WO5). No golden moves.

**Docs:** ui_spec's toolchain-indicator and canvas sections.

# Report

Tip commit, suite counts against baseline, how capacity refusals are recognised, what a
same-hash save costs, each new test's failure on the old code, and anything you stopped on.
