---
name: m-1-wo2
description: Work Order 2 of M-1 — attribute each reference build's flash and RAM to design_spec §18's lines from the linker maps, into a committed footprint.json
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design, create any branch beyond the one named here, push, flash, or start
  other work.

**Parent project:** `m-1-memory-evidence` ([PROJECT.md](PROJECT.md)). The owner's approval is in
its status log (rule 00). Read [PLAN-M-1.md](PLAN-M-1.md) WO2, then your own WO1 output:
`test/footprint/` and `RESULTS.md`.

# Where you work

- **Worktree:** `../U8G2GL-m1`, branch `u8g2gl-m1/wo2-attribution`, cut from WO1's tip (PR #111,
  not yet merged), no upstream.
- **Boundary:** a script under `scripts/` (e.g. `footprint-attribute.mjs`) and its tests;
  `test/footprint/footprint.json` (committed, like a golden); `test/footprint/README.md` and
  `RESULTS.md`. Nothing else.
  - **Not touched:** the runtime, CLI, generator, designer, schema, CI (WO4), design_spec (WO3
    proposes its amendment). Anything outside the Boundary: **stop and report**.
- No downloads (every toolchain is installed). Never upload or flash. Scratch in your session
  scratchpad or `tmp/`. `node scripts/check-home-paths.mjs` before each commit; verify the branch
  before every commit. Commits end `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other workers use `../U8G2GL-a1` and `../U8G2GL-d1`; another session uses `../U8G2GL-w1` and
  `../U8G2GL-w3`. Never touch them.

# The change

1. **Attribute**, from each env's linker map (and `nm --size-sort` where the map is coarse), every
   byte U8G2GL adds over its baseline to one of §18's lines: runtime core; each framework element
   class (label, clock, …); custom element classes; fonts (builtin / compiled); image data;
   generated code; and for RAM: element objects, subject observer slots, binding pool, string
   storage, styles, other. Anything that fits no line goes to a named "unattributed" line, never
   silently into another. Per board, the lines must sum to the measured delta.
2. **Explain the flash.** One label costs ~11 KB on all three boards against §18's indicative
   ~6 KB. Name the largest contributors (top 15 symbols per board) and say whether each is fixed
   cost (paid once) or per-use. This is evidence for the owner, not a change.
3. **Write `footprint.json`**: per board and scenario, each line's bytes, plus the runtime, CLI,
   U8G2 and toolchain versions. Deterministic output (sorted keys), so a rebuild with no change
   gives no diff; show that.
4. **Update `RESULTS.md`** with an attribution table per board and the findings for item 2.

# Report

The attribution tables, the top contributors and what they suggest, the determinism check, and
the commit SHAs.
