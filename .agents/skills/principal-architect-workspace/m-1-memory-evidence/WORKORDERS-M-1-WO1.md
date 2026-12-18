---
name: m-1-wo1
description: Work Order 1 of M-1 — reference firmware builds of each scenario board against a U8G2-only baseline, on ESP32, ESP32-C3 and RP2040
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, flash, or start
  other work.

**Parent project:** `m-1-memory-evidence` ([PROJECT.md](PROJECT.md)). Read PROJECT.md first: the
owner's approval ("Approve all three") is the last row of its status log (rule 00), including the
approved RP2040 download. Then read [PLAN-M-1.md](PLAN-M-1.md).

**Read first:** design_spec §16 (build integration, the `U8G2GL_GENERATED_CONFIG` define) and §18
(the budget's lines); `test/xtensa/platformio.ini` and the CI job that builds it
(`.github/workflows/ci.yml` ~line 530); `test/scenarios/*/project` (the four scenario projects:
smoke, departures, settings, hybrid); `library.json`.

# Where you work

- **Worktree:** `../U8G2GL-m1`, branch `u8g2gl-m1/wo1-reference-builds`, from main (`10d604bd`),
  no upstream. `extern/u8g2` is checked out. Its first commit is these PA records.
- **Boundary:** a new `test/footprint/` (PlatformIO project, a small `main.cpp` per env, a README);
  a script under `scripts/` that generates each scenario's code into `test/footprint/` (or a
  git-ignored build folder) with the built CLI. Nothing else.
  - **Not touched:** runtime, CLI, designer, schema, CI workflows (CI is WO4), the scenarios.
  - Anything outside the Boundary, or a choice this order doesn't settle: **stop and report**.
- **PlatformIO:** use the PlatformIO MCP tools where they cover the operation (build, size
  report), else `pio` directly. Never upload or flash. Downloads allowed: the PlatformIO RP2040
  platform with the Arduino-Pico core, and whatever it pulls in; ESP32 and ESP32-C3 are already
  installed. No other downloads.
- Scratch in your session scratchpad or `tmp/`; build output in git-ignored folders. Load
  `u8g2gl-standards`. `node scripts/check-home-paths.mjs` before each commit. Verify the branch
  before every commit. Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Another session works in `../U8G2GL-w1` and `../U8G2GL-w3`: never touch them.

# The change

1. **Envs:** `esp32dev`, `esp32-c3-devkitm-1` and an RP2040 board (Raspberry Pi Pico, Arduino-Pico
   core), all Arduino framework, U8G2 at the version `extern/u8g2` pins (2.36.18), the runtime from
   this tree. For each board: a **baseline** env (U8G2 plus the scenario's display constructor
   drawing one string, no U8G2GL) and one env per scenario (the generated code, the
   generated config reaching the runtime via `U8G2GL_GENERATED_CONFIG` as §16 says, a minimal
   loop that shows the screen and ticks).
2. **Each env builds** with a linker map kept (git-ignored). Record, per env: flash (`.text` +
   `.rodata` etc.) and static RAM (`.data` + `.bss`) from the toolchain's size tool, and the
   difference from that board's baseline.
3. **Write the raw results** to `test/footprint/RESULTS.md` (a table per board, the exact commands,
   toolchain and core versions) — raw numbers only; attribution to §18's lines is WO2.
4. If a scenario doesn't build for a board, report why rather than working around it.

# Report

The table, the versions, anything surprising (a figure far from what §18 or the size probes in
PLAN-M-1 suggest), and how long a full build of all envs takes.
