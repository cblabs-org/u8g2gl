# S-1: Scenario tests — real projects built from nothing, through the designer

Status: DRAFT for owner approval. Starts after U-1 (#96, #97) merges.
Origin: owner, 2026-12-17, after the U-1 user test: "should we update the e2e
test protocol with a set of real-world scenario tests like we ran earlier
starting from zero and then building a complex board?" then "ok, plan it as a
project after U-1".

## Why

The designer's 61 e2e specs each start from a prepared fixture and test one
feature. None walks the path a new author takes, so the gaps *between*
features (no init, no subject declared where you bind, a stale canvas after a
binding) passed 250 tests and were found only by a person. S-1 makes that path
a test, and makes the manual walk-through a standing part of the protocol.

## Rules every scenario keeps

1. **From nothing.** The only step outside the designer is the built CLI's
   `u8g2gl init`. No fixture, no file written by the test.
2. **Through the UI only.** Real clicks, keys, typing and Playwright's real
   drag-and-drop. The test hook (`__u8g2gl`) may be *read* (problems, buffers,
   status) but never used to act — no `save()`, no buffer writes. Enforced by a
   check (WO1), not by intent. Saves are ⌘S / Save all, as a person does it.
3. **Checked at milestones, not every click.** At each: Problems is empty, the
   canvas is current. At the end: `validate` 0/0, `generate` exit 0.
4. **Invented content only.** No departures-board text, layout or fonts
   (CC BY-NC-SA never enters U8G2GL, MIT). Made-up stations and data.
5. **Waits on the condition that matters** (F-1 WO3 discipline): no retries,
   no blanket timeouts, no sleeps.

## The end-state is pinned twice

Each scenario's finished project is also committed as a fixture
(`test/scenarios/<name>/`):
- **The e2e side** compares what the UI built against it, file by file,
  normalised (attribute order, whitespace). A UI change that alters what gets
  written shows up as a diff a reviewer reads.
- **The C++ side** (ctest) generates the fixture, compiles it for the host, and
  runs the existing editor-parity check (`test_editor_parity` pattern): the
  firmware functions and the editor's scene draw the same calls. So the
  scenario reaches compiled firmware code, not just valid XML.
- **One final-frame image** per scenario: the canvas's 1-bit frame at the end,
  committed as a small PBM and compared exactly. The canvas is deterministic
  Wasm, so this is stable; it changes only with a real rendering change.

## Work orders

| WO | Scope | Repo |
|---|---|---|
| WO1 | **Harness.** Shared step helpers (`initProject`, `chooseDisplay`, `drop`, `declareSubject`, `placeWidget`, `setProp`, `addSample`, `saveAll`), each acting through the UI only. A `scenarios` Playwright project and its own CI job, `designer-scenarios`, running beside `designer-e2e` (so the existing 17 min job doesn't grow). The read-only check: a lint over `e2e/scenarios/**` that refuses any hook call outside a read allow-list. Project-file normaliser and the PBM frame compare, with an explicit `--update` to rewrite goldens. | U8G2GL |
| WO2 | **Scenario A: a departures board.** The U-1 re-run path, fuller: `init`, display picker, header (station label, clock), New widget… for a service row with props, three instances, subjects declared from their binding controls, a scrolling message, a sample set, the label's `dots` and a style. Committed fixture + editor-parity + compile + final frame. | U8G2GL |
| WO3 | **Scenario B: a settings menu.** Several screens, New screen…, focus ring and button input, a switch, enum subjects with flag conditions, styles and consts, a progress bar. Same end-state checks. | U8G2GL |
| WO4 | **Scenario C: a layout + C++ widget.** New widget… with C++, `<data>` rows, static children, a child-event handler; the C++ is typed in the designer's source view (that *is* the user's path). Same end-state checks. | U8G2GL |
| WO5 | **The protocol.** `docs/testing.md` (new): the scenario suite, its rules, how to update goldens deliberately; the **manual walk-through** — required when a project changes the designer: a short timed attempt at a realistic task by the PA, findings written up, and any path no scenario covers added to one. The PA skill's verification checklist gains both. Records. | U8G2GL |

No runtime, CLI or schema change is expected: test and docs only, so no
version bump. If a scenario finds a product bug, it's reported and put to the
owner before it's fixed — S-1 doesn't quietly widen into product work.

## Costs

- Each scenario needs several Wasm builds: ~2–4 min each, so the new CI job
  runs ~10 min, in parallel with the others.
- Long tests are more fragile; the helpers carry the UI knowledge so a UI
  change means fixing one helper, and rule 5 keeps waits honest.

## Decisions for the owner

- **Q1, when they run.** (a) every PR, as their own parallel CI job
  *(recommended)*; (b) only on main and before releases.
- **Q2, the end-state checks.** (a) committed fixture + host compile + editor
  parity + one final frame *(recommended)*; (b) `validate`/`generate` only.
- **Q3, scenario C.** (a) in S-1 *(recommended: hybrids are the canonical
  widget, and their path is the least walked)*; (b) later.
- **Q4, the manual walk-through.** (a) required for any project that changes
  the designer *(recommended)*; (b) at the PA's discretion.
