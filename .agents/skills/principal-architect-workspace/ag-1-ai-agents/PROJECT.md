# AG-1: U8G2GL for AI agents

Plan: [PLAN-AG-1.md](PLAN-AG-1.md). One PR per work order, `--base main`, merge commits.

| WO | What | CLI | Status |
|---|---|---|---|
| WO1 | `u8g2gl render` | 0.47.33 | #229 open |
| WO2 | The agent guide; `elements` and `fonts` | 0.47.34 | #230 merged |
| WO3 | The proof with fresh agents, and its fixes | 0.47.35 | #231 open |
| WO4 | `render --focus` | 0.47.36 | Built and verified 2026-12-28 |

## Status log

| Date | Entry |
|---|---|
| 2026-12-28 | Raised by the owner: "how easy is it for an agent to build screens in lopaka ?". Asked "Plan making U8G2GL easy for AI agents to use?", the owner: "Yes, plan it". |
| 2026-12-28 | **Order.** Offered a start after the beta opens, the owner: "I think we shoul dhave this when we post to the u8g2 forums.  We need a differentiator, first thing someone will say is Lopaka does that, why do we need yours.  It's a good question". So it comes before the post and ahead of H-1's B5. |
| 2026-12-28 | **Owner approved all three PRs.** Asked "Approve all three PRs of the AI agents plan, starting now?", the owner replied, verbatim: "Approve, start now". WO1 issued: `WORKORDERS-AG-1-WO1.md`. |
| 2026-12-28 | **Owner asked for a comparison with Lopaka** ("can you spin up a sub-agent to try and build departurs board in lopaka?", then "Yes, compare it" for the settings menu, where the PA added U8g2's MUI). Lopaka's editor needs an account, so its code was reconstructed. ESP32, handwritten lines / flash / RAM. Departures: Lopaka 83 / 310,376 / 26,076; U8G2GL 47 / 328,464 / 27,684. Settings: Lopaka 99 / 309,808 / 24,804; MUI 94 / 312,476 / 24,924; U8G2GL 60 / 330,284 / 25,644 (39 lines with U8g2's button reader). Saving code is a weak pitch. Findings for WO2: `ui_handler()` "redraws only what changed" is wrong (any change redraws the frame), and `docs/concept.md` is out of date on Lopaka and too harsh on MUI. |
| 2026-12-28 | **WO1 built and verified by the PA** (CLI 0.47.33). Re-run: CLI 4,741, designer unit 698 (the pixel comparison with the canvas over 48 projects included), static 326 in three engines, accounts 18, online scenarios 3, script, hosting and landing checks 317. Tried by hand: samples, a later time, three screens, wrong names, a stranger's file and links in the way. PA additions: a stale path in the brand guidelines, and the manual says a picture shows no focus. |
| 2026-12-28 | **WO2 issued** under the approval of all three PRs ("Approve, start now"): `WORKORDERS-AG-1-WO2.md`. It also corrects the wording the comparison found wrong, as the PA told the owner it would. |
| 2026-12-28 | **WO2 built and verified by the PA** (CLI 0.47.34). The guide is 1,942 words. The PA followed it word for word with a script: both projects validate, render and generate, and both compile for an ESP32 (cold store 326,740 bytes of flash, kitchen timer 328,456). Re-run: CLI 4,791, designer unit 698, static 326, online scenarios 3, scripts 244, landing and hosting 74, `check-package`. Two validator gaps found, not fixed: `%f` in `bind_text_fmt` on an int subject passes, and a sample value over 32 bytes on a string with no `max_len` is not reported. |
| 2026-12-28 | #228 and #229 merged. #230's CI failed: the guide's test draws pictures, and `cli-tests` has no drawing module. The drawing checks now run in `designer-static`, which has it. **WO3 issued** under the approval of all three PRs: `WORKORDERS-AG-1-WO3.md`. |
| 2026-12-28 | **WO3 round 1:** three departures boards and one settings menu, by agents new to U8G2GL with only the package and its guide. All four validate, compile for an ESP32 and meet their description, in 2 to 4.5 minutes each. Eleven guide and help faults found; fixes issued in `WORKORDERS-AG-1-WO3.md`. |
| 2026-12-28 | **Owner on the post:** lead with the designer for U8g2, similar in approach to LVGL, with an agent designing and a person tweaking by eye; mention open source, runs locally, a web editor for simpler screens, the command line, and custom widgets. |
| 2026-12-28 | **WO3 round 2 passed** (0.47.35): one departures board and one settings menu by new agents, no tool errors, both compile. #230 merged. Verified by the PA: CLI 4,792, designer unit 698, scripts, hosting and landing 318, tutorial scenarios 5 with four pictures retaken, the guide's projects compiled for an ESP32. |
| 2026-12-28 | **Owner approved a focus option:** asked "Add a focus option to u8g2gl render before the release?", the owner replied "Yes, add it". `WORKORDERS-AG-1-WO4.md`, its own PR after #231. The release follows it. |
| 2026-12-28 | **WO4 built and verified by the PA** (0.47.36). Without `--focus`, 18 pictures of five projects are byte for byte those of 0.47.35. Re-run: CLI 4,803, designer unit 703 (every stop of three projects against the designer's input preview), scripts, hosting and landing 318, `check-package`. An element inside a layout widget cannot be focused, because a focus ring holds only elements written in the screen: refused with that reason. |
