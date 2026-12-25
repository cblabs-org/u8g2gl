# U-4: links from messages to the manual

Plan: [PLAN-U-4.md](PLAN-U-4.md). Follows U-3 (#174, #177).

## Status log

| Date | Entry |
|---|---|
| 2026-12-25 | **Plan approved by the owner**, in their words: "gi for the website. it's better I think.", to "Do you approve U-4 as planned, both PRs with short u8g2gl.com links, or both PRs with GitHub links instead?". Read as "go": both PRs, with the short links. They also asked whether the same text exists as Markdown on GitHub: it does, and `/help` forwards to it. |
| 2026-12-25 | **WO1 and WO2 issued:** [WORKORDERS-U-4-WO1.md](WORKORDERS-U-4-WO1.md), [WORKORDERS-U-4-WO2.md](WORKORDERS-U-4-WO2.md). WO1 starts from #177's head, which is not merged yet; WO2 from WO1's tip. |
| 2026-12-25 | **WO1 built** (CLI 0.47.17), not yet reviewed: one list of problem codes (`cli/src/core/schema/problem-codes.ts`), [Messages explained](../../../../docs/reference/messages.md) with an entry for each, `= more:` on the terminal, `help` under `--json`, and `/help` on the site. `U8G2GL_TOOLCHAIN`, which the work order lists as a code, is an environment variable and has no entry. The address goes to the first problem of a code, in printed order, that carries no suggestion. |
| 2026-12-25 | **WO1 verified by the PA.** Read all 108 entries on the page and checked the least certain facts in source; one corrected (`~` in `bdfconv` leaves characters out, it is not a range). Tried the built CLI on a faulty project: one address per code, none for a usage error, `help` in `--json`. CLI 4,369 and lint, designer typecheck and unit 555, script tests 263, reference, examples, tutorial and home-path checks pass; no golden moved. Browser suites left to CI. Seen, not changed: the caret for an unknown attribute sits under its value, not its name. |
| 2026-12-25 | **WO2 built** (CLI 0.47.18), not yet reviewed: "Learn more" beside each row of the Problems panel whose code has an entry (`designer/src/ui/problem-help.ts`), in a new tab. Rows used to run off the side of a narrow panel; they now wrap, down to the 100 px a panel can shrink to. The link also works in the static build under the hosted designer's headers. |
| 2026-12-25 | **WO2 verified by the PA.** Read the change and looked at the panel at normal and narrow widths. Added the designer to the manual page's list of where links appear. Tutorial scenarios 5 of 5; pictures retaken and compared: only tutorial 1's `01-init` shows a problem row, so it alone changed (the others differed in anti-aliasing or the status bar's build id and were kept). Designer unit 559, page guards and script checks pass. The worker ran the 18 e2e specs that touch the panel in three browsers (107), static 88 (2 skipped) and production 3; the rest is left to CI. |
