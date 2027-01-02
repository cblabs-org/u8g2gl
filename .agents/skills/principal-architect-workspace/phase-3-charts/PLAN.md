# Phase 3: charts and status

**Status: 3.1 is built and merged. 3.2 is [approved to build](3.2-chart/PROJECT.md).
The others are outlines.**
**Roadmap:** [phase 3](../../../../ROADMAP.md#phase-3-charts-and-status), projects 3.1 to 3.6.
**Ships:** CLI and runtime 1.3.0, schema 1.2 (decision 3).
**Branches:** `phase-3`, cut from `phase-2` once the owner approves building. Each project
is `project/3.<n>-<name>`, one pull request into `phase-3`, merge commits only.
**Read from:** `phase-2` at `0648a14f` (2.1 and 2.4 merged, 2.5 being built).

## Order

| Step | Project | Why here | Needs |
|---|---|---|---|
| 1 | [3.1 Series](3.1-series/PROJECT.md) | 3.2 draws it. It shares the least code with phase 2 | Nothing |
| 2 | [3.5 Spinner](3.5-spinner/PROJECT.md) | Small, and needs no other project | Nothing |
| 3 | [3.2 Chart](3.2-chart/PROJECT.md) | The main reason for the phase | 3.1, and **2.5** |
| 4 | [3.3 Battery and signal](3.3-battery-signal/PROJECT.md) | Signal uses the same range as the chart | **2.5** |
| 5 | [3.4 Icon menu and page dots](3.4-icon-menu/PROJECT.md) | Built on phase 2's list | 2.6 |
| Any | [3.6 Pop-up study](3.6-popup-study/REPORT.md) | A report, so it conflicts with nothing. Best after 2.6, when menus exist to test it against | Nothing |

**Two needs the roadmap does not list:** 3.2 and 3.3 both use the lowest and highest
value that 2.5 builds (kept in flash, shared by elements with the same range). Building
their own would give two ways to write one thing. Suggested to the roadmap session.

## Building while phase 2 is still being built

| Project | Before phase 2 is finished? |
|---|---|
| 3.1 | **Yes.** See the overlap below |
| 3.5, 3.6 | Yes |
| 3.2, 3.3 | Once 2.5 is merged into `phase-2` |
| 3.4 | Wait for 2.6. Better to wait for the whole phase |

**This needs the owner's exception.** [Branch rules](../../../rules/04-branch-hygiene.md#how-many-phases-at-once)
allow a second phase to be built only if the first is finished or the second does not
depend on it. Phase 3 does depend on phase 2, which is not finished. Decision 2.

**Where the two phases meet.** Of the roughly 40 files 3.1 is likely to change, phase 2 has already
changed at least 22, counting 2.5's work in progress:

| Files both change | What to expect |
|---|---|
| `ChangeLog`, `library.json`, `cli/package.json`, `u8g2gl.h`, `test/CMakeLists.txt`, `expected_features.txt`, both specs, and the reference pages `messages`, `optional-features`, `project-files` and `customising-with-cpp` | Each adds lines. Small conflicts, settled by keeping both |
| `schema-version.ts`, `newer-attributes.ts`, `schema-raise.ts`, `file-vocabulary.ts`, `diagnostic.ts` | Real edits in the same places. Read each one |
| `editor-registry.ts`, `u8g2gl_editor.h` and `.cpp`, `scene.ts`, `wasm/bridge.cpp` | The canvas. 3.1 starts this part after 2.5 merges |
| Generated test files | **Never merged by hand: generated again.** Every new built-in element rewrites all of the editor registries, 23 files so far. 3.1 adds no built-in element, so it should move none of them. 3.2 to 3.5 each will |

The files that hold most of 3.1 are untouched by phase 2: how subjects are parsed, checked,
named, counted, generated and budgeted. Phase 2 has changed the runtime's binding code
(`u8g2gl_obj.cpp`), and 3.1 is designed not to need it.

**How they stay together:** phase 2 has been in `next` since 2027-01-01
([pull request 283](https://github.com/cblabs-org/u8g2gl/pull/283)), and `phase-2` is gone.
Before each new piece of work, `next` is merged into `phase-3`. It is a direct git merge.
`phase-3` stays separate and keeps 1.3.0. GitHub deletes a branch when a pull request from
it merges, and only `next` is protected, so the only pull request from `phase-3` is its
final one.

## Decisions for the owner

**Needed before 3.1 starts:**

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 1 | Can a list of numbers be bound like a single value? | **Yes, for plain numbers only.** The rule against lists ([D-8]) exists because an early design kept pointers into the app's memory, and tied the project to one widget's code. A series does neither: U8G2GL owns the memory and copies each number in. Tables and rows of text stay as they are | No: a list belongs to one chart. Two charts or screens then need two copies in RAM, and the sketch must fill both |
| 2 | Start 3.1 before phase 2 is finished? | **Yes, 3.1 only.** Look again when it is done. The cost is merging `phase-2` into `phase-3` a few times | Wait for all of phase 2. No conflicts, but 3.1 stands still for five or more projects |
| 3 | Version numbers | **CLI and runtime 1.3.0, schema 1.2,** if phase 3 ships next after phase 2 | Leave them open. 3.1 needs a schema number to be tested, so it would use 1.2 for now and might change it |
| 4 | How a series is written | **`<series name="outside" type="int16" length="96"/>`** among the subjects. Types `int8`, `uint8`, `int16`, `int32`. Tenths of a degree are whole numbers, as elsewhere: 215 for 21.5 | Fewer types: simpler, but a small reading then takes twice the RAM. Decimals: four bytes each, and slow on boards without the hardware |
| 5 | A reading that is missing, such as a failed sensor | **Can be recorded, and a chart leaves a gap.** The lowest value of a signed type is kept for it. `uint8` has no spare value, so it cannot hold one. **This cannot be added later** without changing what stored numbers mean | Leave it out. The sketch repeats the last reading, and the chart shows a flat line that never happened |

**Can wait until each project's turn.** Shown now because the roadmap asks for them:

| # | For | Decision | Recommended | The alternative |
|---|---|---|---|---|
| 6 | 3.2, [evidence](3.2-chart/PROJECT.md#decisions-for-the-owner) | How automatic scaling avoids jumping about | **Round the ends outwards to steps of 1, 2 or 5** (20 to 25, not 21.3 to 23.8), with a smallest range the design can set. The scale then moves rarely, and the same readings always look the same | Follow the readings exactly: every new one can move the whole line |
| 7 | 3.2 | Labels and grid | **Both off at first.** When on: the top and bottom number only, and a few dotted lines. The numbers take about 18 of 128 columns | Always on, or a full axis with ticks |
| 8 | 3.3 | Steps that can be told apart | **Battery fills pixel by pixel, with no fixed steps. Signal has four bars.** The owner sees both at 12, 16 and 24 pixels before they are built | Fixed steps for the battery, as phones once had: easier to read when tiny, less exact |
| 9 | 3.4, [evidence](3.4-icon-menu/PROJECT.md#decisions-for-the-owner) | Icons slide or jump | **Jump at first, and slide when asked.** A slide redraws the whole display for every step: 8 steps of a 128x64 display take about 0.2 seconds over I2C (estimated), during which the sketch waits | Slide at first |
| 10 | 3.2 | How the kind of chart is written | **`type`: `line`, `bar` or `trace`** | LVGL's `type` and `update_mode` |
| 11 | 3.2 | When to try the chart on the board | **During 3.2** | At the end of the phase |

3.5 turned out to have three: decisions 23 to 25, in [its plan](3.5-spinner/PROJECT.md#decisions-for-the-owner).
3.6 has nothing to settle. Pop-ups, planned after it as 3.7, have three: decisions 26 to 28, in
[its plan](3.7-popup/PROJECT.md#decisions-for-the-owner).

## What it costs a device

Nothing for firmware that does not use it. RAM is for each one; flash is for the first.

| New part | RAM | Flash | Basis |
|---|---:|---:|---|
| Series | 24 and its readings: 152 for 128 of `uint8`, 216 for 96 of `int16` | 392 to 512 to add and read, 228 to 272 more to replace and clear, then 40 to 84 for each further one | **firmware**, three boards |
| Each chart showing a series | 20 for the binding, and 8 after the first | about 50 | RAM measured in 1.0; flash estimated |
| Chart, one kind | 48 to 60 | 1100 to 1500 | part compiled, part estimate: [3.2](3.2-chart/PROJECT.md#what-it-is-expected-to-cost) |
| Peak marks on bars | 8, and 1 for each bar | 200 to 300 | estimate |
| Battery / signal | 48 / 56 to 64 | 1596 to 2618 / 1176 to 2498 | **firmware**, three boards: [3.3](3.3-battery-signal/PROJECT.md#what-it-costs) |
| Icon menu / page dots | 88 to 96 / 48 | 2764 to 4450 / 1048 to 1870 | **firmware**, three boards, as built: [3.4](3.4-icon-menu/PROJECT.md#what-it-costs) |
| Spinner | 32 | 668 to 1242 | **firmware**, three boards, as built: [3.5](3.5-spinner/PROJECT.md#what-it-costs) |

The sizes compared with are phase 2's: object files for ESP32, before linking. Each project
replaces its estimates with sizes measured in firmware on the three usual boards.

## Risks

- **Two unfinished phases at once.** If phase 2 changes something 3.1 has used, 3.1 is
  corrected. 3.1 is chosen first because it uses almost nothing phase 2 is still building.
- **Something added for every design.** The trial found one such trap: teaching the
  runtime's binding code a new type would cost every firmware a few bytes. A series avoids
  it by reusing the whole-number value's notification. The link test must show it.
- **The schema is permanent.** Decisions 1, 4 and 5 cannot be undone in 1.x.
- **Drawing cost.** Every new reading redraws the whole display. A live trace over I2C is
  limited to about 40 frames a second at best, from the spec's estimate of 25 ms to send
  128x64. Nobody has measured it. 3.2 does, on a real board.
- **Late board tests.** As in phase 2, they are gathered for the end unless the owner
  wants otherwise. The chart's should not wait: how a live trace feels decides its design.

## Rules every project follows

The [roadmap's](../../../../ROADMAP.md#what-every-project-keeps-to), and phase 2's:

- Unused means free, held by `test/feature_link/` and a row in the optional-features page.
- Existing output does not move, apart from version numbers. `test/compatibility/`
  compiles unedited.
- A palette entry, a full property panel, a reference page and a tested example. Nothing
  is only in the XML.
- LVGL's names, where LVGL has the thing.
- The full C++, CLI and designer suites once, on the final commit. One CLI font test
  fails in worktrees because the folder path is too long; that is known.

## What was checked, and what was not

**Tried,** in a throwaway program outside the repository, against phase 2's runtime:
adding, replacing, wrapping round and clamping, missing readings, compared with a
plain list; and its size, linked into a small program for ESP32, ESP32-C3 and RP2040.

**Read in the source:** how values are bound, released, generated, reported and given
sample data; and the files phase 2 has changed.

**Not done:** no U8G2GL test was run, nothing was linked into real firmware, drawn, or tried
on a board. The costs marked "estimate" are judgements.

## Status log

| Date | Event |
|---|---|
| 2026-12-31 | Drafted for the owner's review |
| 2026-12-31 | The owner approved building 3.1 before phase 2 is finished, with decisions 1 to 5 as recommended. Decisions 6 to 9 stay open |
| 2026-12-31 | 3.1 finished: [pull request 281](https://github.com/cblabs-org/u8g2gl/pull/281) into `phase-3`, for the owner to merge |
| 2027-01-01 | 3.1 merged by the owner. [3.2](3.2-chart/PROJECT.md) planned in detail, with decisions 10 and 11 added, for the owner's review |
| 2027-01-01 | The owner approved building 3.2, with decisions 6, 7, 10 and 11 as recommended |
| 2027-01-01 | [3.3](3.3-battery-signal/PROJECT.md) planned in detail, with decisions 12 to 18 added, for the owner's review. Its flash estimate here was two to three times too low, and is corrected |
| 2027-01-01 | The owner approved building 3.3, with decisions 8 and 12 to 18 as recommended |
| 2027-01-01 | 3.3 built, for the owner's review. Its board test waits for 3.4 and 3.5 |
| 2027-01-01 | The owner merged 3.3. `next` at 1.2.1 merged into `phase-3`; the charts example is now `09_Charts`, as 1.2.1 has `08_Gauges` |
| 2027-01-01 | [3.4](3.4-icon-menu/PROJECT.md) planned in detail, with decisions 19 to 22 added, for the owner's review. Its estimates here were far too low, and are corrected |
| 2027-01-01 | The owner approved building 3.4, with decisions 9 and 19 to 22 as recommended |
| 2027-01-01 | 3.4 built, for the owner's review. Its board test waits for 3.5, with 3.3's |
| 2027-01-02 | 3.4 and the download limit merged by the owner. [3.5](3.5-spinner/PROJECT.md) planned in detail, with decisions 23 to 25 added, for the owner's review. Its flash estimate here was far too low, and is corrected |
| 2027-01-02 | The owner approved building 3.5, with decisions 23 to 25 as recommended. Built, for the owner's review. The board tests of 3.3, 3.4 and 3.5 are ready for one sitting |
| 2027-01-02 | The owner merged 3.5, and asked for library 1.3.0 to be installed to test 3.3, 3.4 and 3.5 on the board |
| 2027-01-02 | [3.6](3.6-popup-study/REPORT.md) reported. The owner accepted its design ("approved on the design"): a pop-up is a screen drawn over the one it was opened from. It is to be planned as a project of its own, after 1.3 |
| 2027-01-02 | The owner merged 3.6 and asked for pop-ups to be planned now. [3.7](3.7-popup/PROJECT.md) planned, with decisions 26 to 28 added, for the owner's review |
| 2027-01-02 | The owner decided that 3.8, easier code behind a screen, ships in 1.3. [3.8](3.8-code-behind/PROJECT.md) planned, with decisions 29 to 31 added, for the owner's review |
| 2027-01-02 | The owner approved building 3.8, with decisions 29 to 31 as recommended |
| 2027-01-02 | 1.2.3 merged from `next` into `phase-3`. 3.8 built and [measured](3.8-code-behind/PROJECT.md#what-it-costs-measured): 8 to 12 bytes of flash where none of it is used, and no RAM |
| 2027-01-02 | Phase 3 merged into `next` as 1.3.0. The homepage and README galleries show charts and the icon menu |
| 2027-01-02 | The roadmap session passed on the owner's decision on the missing designer field for `bind_text_fmt`: "Add it in 1.3.1". To be built on a `fix/` branch from `next` once 1.3.0 is on dev: a field for every element that takes it, with the command line's checks shown where it is typed |
