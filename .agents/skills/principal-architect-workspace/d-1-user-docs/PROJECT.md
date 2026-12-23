# D-1: User documentation — reference, tutorials, README

**Status: APPROVED by the owner 2026-12-18 ("Approve all three": D-1, A-1 and M-1 as planned, every decision as recommended).**

**Plan:** [PLAN-D-1.md](PLAN-D-1.md) (with its Arduino addendum).
**Base:** U8G2GL `origin/main` @ `10d604bd`.
**Source:** the owner, 2026-12-17: "1) let's create a reference manual (in the wiki?) for the cli usage and all the xml elements. 2) once we have a reference manual I would like you to create some tutorials based exactly on the end-to-end designer test scenarios ... 3) then I would like to write a repo readme file ...", then "can we make the tutorials work for arduino users too".

## Approved scope

- **Q1a:** docs live in the repository under `docs/`, not the wiki.
- **Q2a:** the element reference is generated from the manifests and schema, with a CI staleness check.
- **Q3a:** tutorial screenshots are captured by the scenario runs in a tutorial mode.
- **Q4a:** `u8g2gl --help` is fixed to list all eight commands, in WO1 (a CLI patch bump).
- **Q5:** the quickstart and README lead with the Arduino IDE track once A-1 lands, PlatformIO alongside.
- Every tutorial ends with "Run it on your board", Arduino IDE and PlatformIO tracks; the hardware sections and the README's memory table wait for A-1 and M-1.
- **WO1** CLI reference; **WO2** element and file-format reference; **WO3** tutorial capture; **WO4** tutorial 1 + quickstart; **WO5** tutorials 2–4; **WO6** README, CONTRIBUTING, docs index; **WO7** walk-through and records.

## Status log

| Date | Event |
|---|---|
| 2026-12-17 | Plan drafted after the owner's request. |
| 2026-12-18 | Arduino addendum after the owner's "can we make the tutorials work for arduino users too". |
| 2026-12-18 | **Approved.** Owner, verbatim: "Approve all three". WO1 issued. |
| 2026-12-18 | **WO1 merged** (#109). WO2 (element and file-format reference) and WO3 (tutorial capture) issued side by side, as the plan allows; they touch disjoint files. Owner, verbatim, on the footprint findings: "please raise an issue to capture the findings. I would prefer us to move forward to the documentation production." (issue #114). |
| 2026-12-22 | **WO2 verified by the PA** on main `035f7f41` (includes #112): CLI rebuilt, `gen-reference.mjs --check` current (18 pages), its 28 tests pass (every XML example validated); CI step reviewed. Nine gaps reported (spec examples §5.1/§8.4 stale, `<target_override>` unimplemented, `$` outside widgets and stray `focus_style` undiagnosed, no manifest events, `bind_text` on every `u8g2gl_obj`, terse help) — put to the owner. |
| 2026-12-22 | Owner, reviewing #115's `attributes.md`: "I don;t understand the Anchors and centring section.. Why do we use 'right' and 'y' and not 'x' and 'y' something here feels like we are mixing two different ways of doing it". Then, verbatim: "yes fix that and the 9 gaps in 115". **WO2a issued** for the anchors rewrite and gaps 1, 2, 4, 5, 7, 9; the scope of 3, 6 and 8 (open design questions) is being settled with the owner first. |
| 2026-12-22 | **Owner's decisions on gaps 3, 6, 8** (question card): gap 3 "Document as planned" (stays out of schema 0.7; reference says planned and why); gap 6 "Add events to manifests" (an `<event>` declaration, within unreleased 0.7, own work order); gap 8 "Only text elements" (`bind_text` declared only where text is drawn, elsewhere an error, within 0.7, own work order). Both land on #115 after WO2a, as WO2b. |
| 2026-12-22 | **WO2a verified by the PA:** CLI 3,865 + lint (PA fixed one unused import, `b5bff6cc`), `gen-reference` current and 28/28, check-package PASS (u8g2gl-0.45.5). Owner, verbatim, on the clock page: "I could not make sense of the bindings such as the text binding - I mean binding text to a clock makes no sense." (gap 8). **WO2b issued** for gaps 6 and 8 as the owner chose, plus a plain-language bindings table and the spec entries WO2a's Boundary left out. PA decision: the manifests ship in the library's `include/`, so this PR also sets the runtime to its next PATCH, **0.27.1** (rule 03), once. |
| 2026-12-22 | **#115 merged** at `dc5bff3c` (WO2 only) before WO2a and WO2b were pushed; they follow in their own PR to main. **WO2b verified by the PA** after merging main: CLI 3,881 + lint, `gen-reference` current and 28/28, release-version 37/37, ctest 796, Wasm 9/9, designer unit 501, e2e Chromium 255, production Chromium pass, scenarios 4/4, check-package PASS (u8g2gl-0.45.5). Browser suites on the cached Chromium rev 1260 (1248, the lockfile's, is not downloaded here); Firefox and WebKit not run locally — CI runs them. |
| 2026-12-23 | **#116 and #117 merged** at their final commits (`af4a1eea` → `82c011af`, `00dcfd34` → `14dbccab`); main is runtime 0.27.1, CLI 0.45.5. Owner, verbatim: "ok - 116 & 117 merged.  Proceed with next." **WO4 issued** (tutorial 1 and the quickstart), branch `u8g2gl-d1/wo4-tutorial-1` from `14dbccab`. Arduino IDE track deferred to A-1 inside the tutorial, as the addendum planned. |
| 2026-12-23 | **WO4 verified by the PA** at `61e96bee`: read the tutorial, quickstart and images; anchor check pass (1 tutorial, 10 anchors) and its tests; UI-only check and self-test pass; smoke scenario re-run with shots on (cached Chromium 1260 wrapper) passed and rewrote all 9 images byte-identical to the committed ones. **Incident:** the worker's PlatformIO check (`pio run`, not the MCP) contacted the PlatformIO registry despite a dead proxy and caused pioarduino to reinstall shared packages from the existing download cache; afterwards `esptool` no longer imports in PlatformIO's Python (its editable install points at `packages/tool-esptoolpy`, which now holds only metadata), so ESP32 builds stop at `bootloader.bin`. Reported to the owner; not repaired without their OK. Seven findings reported to the owner (not fixed). |
