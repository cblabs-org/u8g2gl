# L-1 Work orders

Parent: [PROJECT.md](PROJECT.md). Each WO here becomes a `WORKORDER.md` in its PR's
worktree once the owner approves the decomposition.

## PA rulings (2026-12-23, during L-1a)

1. **The source-layout section of the standards moves from WO1 to WO4.** Written in
   L-1a, it would describe paths that do not exist until L-1b lands. WO4 writes it
   alongside the move, so the standards and the tree change together.
2. **The check joins the reviewer's procedure in WO1, not WO8.** The script exists
   from L-1a on, and running it in report mode is useful straight away. WO8 only turns
   the CI step into a failing check.

---

## PR L-1a: Standards

### WO1: Upgrade `u8g2gl-standards` and `readability-reviewer`

Boundary: `.agents/skills/u8g2gl-standards/**`, `.agents/agents/readability-reviewer.md`.
No source changes.

- [x] ~~New §: source layout~~: moved to WO4 (PA ruling 1).
- [ ] **`.cpp` files get a summary block, `Implements:`.** It lists every function the
      file defines, grouped the same way as its header, plus file-scope statics and
      helpers, which no header shows. This is the foundation's rule that the header
      block goes on both `.hpp` and `.cpp`.
- [ ] **Export lists name every public symbol.** Remove "group by concern" shorthand
      such as `get_x/y/w/h()`. Keep the grouping: one line per symbol, within groups.
- [ ] **Tag overrides** as `- tick(): … [u8g2gl_obj]`, after the foundation's
      interface-grouped exports. `label.h` does this ad hoc today.
- [ ] **One-line comments on enum values and on variables and constants at file
      scope** (foundation style guide §5).
- [ ] **`Purpose:` states why the module exists, in a few lines, without history.**
      Change history goes in `docs/decisions/` and `git log`. The §4.1 rule (existing
      citations are not defects) stays.
- [ ] **Fix the contradictions:**
      - `cpp.md` §4 says the runtime "lacks these entirely".
      - There are two header templates, and `cpp.md`'s has no `Purpose:`. Keep one, in
        `documentation.md`.
      - `SKILL.md` §4 describes the old `U8G2GL_REQUIRE_RUNTIME_VERSION` minor check.
        It should describe the PATCH floor (`03-versioning.md`).
      - The skill itself cites `WO6, Finding C/D`.
- [ ] Update `readability-reviewer.md`'s checklist to match, and add the check as its
      first step (PA ruling 2).

### WO2: `scripts/check-source-headers.mjs`, report-only

Boundary: `scripts/`, its tests, `.github/workflows/ci.yml` (one non-failing step).

- [ ] For every runtime `.h` and `.cpp`, check that:
      - the header block, SPDX line and `Purpose:` are present;
      - `File:` matches the real path;
      - every public declaration in a `.h` appears in its export list;
      - every function defined at file scope in a `.cpp` appears in `Implements:`.
- [ ] Parse with plain text rules, not a C++ parser. A symbol the script cannot
      classify is reported, never silently skipped.
- [ ] Tests on small fixture files: each failure mode, one at a time.
- [ ] Runs in CI as **report-only**. WO8 makes it a failing check.

---

## PR L-1b: Layout

### WO3: Decision record and spec

Boundary: `docs/decisions/`, `docs/design_spec.md`.

- [ ] Write `d23-source-layout.md`: the layout, the LVGL precedent, the clean break, the
      owner's quote, and why generated code keeps exact headers rather than the
      umbrella.
- [ ] Update `design_spec.md` everywhere it names `include/u8g2gl/`: §16 and its
      Arduino paragraph, [Q-18] (resolved or narrowed), §6.5, §13.

### WO4: Move the runtime

Boundary: `src/`, `include/` (removed), `CMakeLists.txt`, `library.json`, `wasm/`,
`test/` (include lines and CMake only).

- [ ] Move every file with `git mv`. **Rename only.** The diff contains no content change
      except `#include` lines and `File:` lines, so `git log --follow` and blame survive.
      `u8g2gl_internal.h` becomes `core/u8g2gl_private.h`.
- [ ] **Write the source-layout section of `u8g2gl-standards`** (PA ruling 1): the
      directory map, what goes in each area, where a new widget goes
      (`src/widgets/<name>/`, with its `.h`, `.cpp` and `.xml`), the umbrella header,
      `_private.h` for headers that are not public API, and include paths written
      from `src/`. Update `cpp.md` §3 to match.
- [ ] Add the umbrella `src/u8g2gl.h`. It includes every public header except the editor
      header, which is only for `U8G2GL_EDITOR` builds.
- [ ] Internal includes use paths from `src/` (`#include "core/u8g2gl_obj.h"`), or the
      `u8g2gl/` form if the owner picks Q1's alternative.
- [ ] Update `CMakeLists.txt` (source list and PUBLIC include dir), `library.json`
      (export and include settings, checked against PlatformIO's library rules),
      `wasm/CMakeLists.txt` and `test/CMakeLists.txt`.
- [ ] **Verify:**
      - every host test passes (CMake);
      - the Wasm build succeeds;
      - the Xtensa control fixtures compile for an ESP32 target through the PlatformIO
        MCP (compile only, no flash);
      - a consumer test project includes only `u8g2gl.h` and builds.

### WO5: CLI paths

Boundary: `cli/src/**`, `cli/scripts/**`, `cli/test/**`.

- [ ] `build-manifests.ts` finds manifests by walking `src/`, and records each one's
      header path, relative to `src/`, in `manifests.json`.
- [ ] `screen-model.ts` `classOf()` takes a framework class's include from that recorded
      path, not from `` `u8g2gl/${name}.h` ``.
- [ ] Update the infrastructure header constants: `ui-hpp.ts`, `screen.ts`,
      `view-base.ts`, `editor-registry.ts` and `generated-config.ts`.
- [ ] Update `framework-sources.ts`: the marker check, the include list and
      `headersIn`, which is already recursive. Also update `stage-package.mjs` and
      `build-runtime-version.ts` / `runtime-version-header.ts`, which read
      `u8g2gl_version.h`.
- [ ] Regenerate the goldens. The determinism check fires; that is correct and is
      answered by the CLI bump in WO6.
- [ ] **Verify** through the built CLI, not only unit tests:
      - `npx u8g2gl generate` on a fixture compiles against the moved runtime;
      - `npx u8g2gl design` builds its project Wasm;
      - the packed CLI's `framework/` tree has the new layout.

### WO6: Versions, docs, review

- [ ] Set the versions agreed in Q2 in `library.json`, `CMakeLists.txt`,
      `u8g2gl_version.h` and `cli/package.json`. Add the ChangeLog entries and a
      "regenerate after upgrading" note.
- [ ] Update `docs/reference`, `docs/testing.md`, `docs/RELEASING.md` and the tutorials
      wherever they name old paths.
- [ ] Regenerate `generated/` in our own dev projects that live in this repository.
- [ ] Run a readability review against the WO1 standards (for the moved files: paths and
      `File:` lines only).
- [ ] PA verification: run the suites one at a time, a clean-clone build, and the
      headline behaviour through the built CLI.

---

## PR L-1c: Backfill

### WO7: Complete the summaries

Boundary: comments in `src/**` only.

- [x] Add an `Implements:` block to all 19 `.cpp` files, and complete every header's
      export list, with override tags.
- [x] **Prove the change is comment-only:** with comments stripped (`g++ -fpreprocessed
      -dD -E` or equivalent), the source before and after is identical. A comment-only
      PR changes no generated output and needs no version bump.
      *Done with an equivalent:* Apple clang has no `-fpreprocessed`, so a script
      stripped comments (strings kept) and compared the token streams of all 35 files
      against `main`: identical. A planted one-token code change was detected.
- [x] `check-source-headers.mjs` reports zero findings.

### WO8: Make the check a failing gate

- [x] Change the CI step from report-only to a failing check.
- [x] ~~Add the check to the `readability-reviewer` procedure~~: done in WO1 (PA
      ruling 2).
