---
name: a-1-wo2
description: Work Order 2 of A-1 — the installable Arduino IDE library (a flattened ZIP with library.properties), built by a script from the working tree, verified offline
---

# Role

You are a senior engineer, an execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, or start other
  work.

**Parent project:** `a-1-arduino-ide` ([PROJECT.md](PROJECT.md)). The owner's approval of this
work order ("Approve as planned", 2026-12-23) is in its status log (rule 00). Read
[PLAN-A-1-NEXT.md](PLAN-A-1-NEXT.md) (all of it) and [PLAN-A-1.md](PLAN-A-1.md).

# Where you work

- **Worktree:** `../U8G2GL-a1wo2`, branch `u8g2gl-a1/wo2-arduino-library`, from main (`6b818075`),
  no upstream. `extern/u8g2` is checked out.
- **Boundary:** a new `scripts/build-arduino-library.mjs` and its tests; `scripts/release-version.mjs`
  (and its tests) so `check` also covers `library.properties`; a committed `library.properties`
  template or the script's generation of it (your choice, explained); a CMake or script-driven
  **host compile test** of the flattened library; `.gitignore` for the build output; the runtime
  and CLI version files and regenerated goldens; the ChangeLog; `docs/RELEASING.md` (how the ZIP
  is made and attached to a runtime release); `docs/reference/` only for a short "Installing the
  Arduino library" page or section, written so it is true today (from the ZIP; U8g2 first from
  Library Manager; supported architectures; AVR not supported and why).
- **Not touched:** `include/` and `src/` (no runtime code changes), the generator, designer,
  manifests, schema, the tutorials, scenarios and CI workflows (WO4 adds CI).
- **No downloads at all** beyond `npm ci` from lockfiles: the owner is on a low-bandwidth link.
  **No `arduino-cli`, no PlatformIO.** Scratch in your session scratchpad or `tmp/`. ctest's
  FetchContent pointed at `/Users/mcneillm/Documents/Projects/U8G2GL/build/_deps/googletest-src`
  with `FETCHCONTENT_FULLY_DISCONNECTED=ON`. Load `u8g2gl-standards`. New files need complete
  summary headers (`node scripts/check-source-headers.mjs`). Run `node scripts/check-home-paths.mjs`
  before each commit. **Suites one at a time.** Verify the branch before every commit. Commits end
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never touch other worktrees (`../U8G2GL-d1wo4`, `-d1wo5b` have workers running) or port 5321.

# What to build

1. **The script** `node scripts/build-arduino-library.mjs [--out <dir>]` writes, from the working
   tree, a library folder in Arduino's 1.5 format and zips it as
   `u8g2gl-runtime-<version>.zip` (deterministic: fixed file order and timestamps, so two runs
   give identical bytes):
   - `library.properties`: `name=U8G2GL`, `version=` the runtime's `MAJOR.MINOR.PATCH` from its
     files, `author`/`maintainer` by name only (never an email: use the repository's existing
     author naming), `sentence`, `paragraph`, `category=Display`, `url` the GitHub repository,
     `architectures=esp32,rp2040,mbed_rp2040`, `depends=U8g2`, `includes=` the umbrella header the
     tutorials include (check which one generated code and sketches use).
   - `src/`: every runtime `.cpp` and private header from `src/`, and every public header from
     `include/u8g2gl/` under `src/u8g2gl/`, so `#include "u8g2gl/…"` resolves with only `src/` on
     the include path. Leave out `include/u8g2gl/manifests/` and anything only the CLI or tests
     use; list what you excluded and why.
   - `examples/` copied if the repository has one (it doesn't yet; the examples work order adds
     them), `LICENSE`, `THIRD-PARTY-NOTICES.md`, and a short `README` pointing at the docs.
2. **`release-version.mjs check`** refuses a runtime tag whose `library.properties` version (as
   the script would write it) differs from the runtime's files. Tests.
3. **The host compile test, the Arduino IDE's include rules without the IDE:** compile every
   flattened `src/*.cpp` and a small test sketch (`.ino` treated as C++ with `#include
   <Arduino.h>` stubbed, or a `.cpp` equivalent) with **only** the flattened library's `src/`,
   `extern/u8g2`'s Arduino-format sources and a minimal Arduino stub on the include path, in
   C++17. It must fail if a header is missing from the flattening or a path assumes `include/`.
   Wire it into ctest or a script the PA can run, and show it failing on a deliberately broken
   flattening.
4. **AVR:** show what happens for an AVR user. With `architectures` excluding `avr`, the IDE
   warns that the library may not run; say so in the docs. Don't add a compile-time `#error`
   unless the runtime's existing config already has a natural place for it; if you think one is
   needed, report it rather than editing `include/`.
5. **Versions (rule 03):** main has runtime 0.28.0 and CLI 0.46.1, merged untagged. WO5b (another
   worker) is taking runtime 0.28.1 and CLI 0.46.2. Set this PR to **runtime 0.28.2** and **CLI
   0.46.3** (the runtime bump moves every golden's floor); the PA renumbers at merge time if the
   order changes. ChangeLog entries.

# Deferred to a good connection (don't attempt)

The `arduino-cli compile` of a sketch against the ZIP for `esp32:esp32:esp32`. Write the exact
commands the PA will run later into your report and into `docs/RELEASING.md`'s check list.

# Checks

The new script's tests; two runs give identical ZIP bytes; the host compile test passes, and fails
on a broken flattening; `release-version.mjs` tests; `check-source-headers`; `check-home-paths`;
then suites one at a time: ctest, CLI build and tests (+ lint), designer unit, the package check.

# Deliverable

Commits on `u8g2gl-a1/wo2-arduino-library`, then a report: the ZIP's file list and size, what was
excluded and why, the host compile test (pass and the deliberate failure), every suite's count,
the version moves, the deferred `arduino-cli` commands, and anything you found but didn't fix.
