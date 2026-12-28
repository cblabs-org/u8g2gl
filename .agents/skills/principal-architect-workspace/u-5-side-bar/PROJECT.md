# U-5: the side bar and the Project menu

Plan: [PLAN-U-5.md](PLAN-U-5.md). One PR per work order, `--base main`, merge commits.

| WO | What | CLI | Status |
|---|---|---|---|
| WO1 | Side bar, Project menu, Help, the newcomer's three fixes, tutorials | 0.47.27 | Merged (#207) |
| WO2 | Generate in the local designer | 0.47.28 | Issued 2026-12-28 |
| WO3 | A Generate button in the side bar | 0.47.30 | Issued 2026-12-28 |

## Status log

| Date | Entry |
|---|---|
| 2026-12-27 | Raised by the owner: "the side bar on the left of the screen has 6 buttons, but (a) most of them are dummies and (b) their icon aren;t particularly indicative of their function ... Should we have our file / project operations here too?" and then "We probably do need an account one TBH, if we allo w signups then we should allow people to delete their accounts and log out as a minimum." |
| 2026-12-27 | **Owner approved both PRs.** Asked "Approve the side bar plan, both PRs, to start once the folder work is merged?", the owner replied, verbatim: "Approve both PRs". |
| 2026-12-27 | WO1 built (CLI 0.47.27) and verified by the PA: CLI 4,629, designer unit 597, static Chromium 147, re-run; all 68 changed tutorial pictures compared with the old ones; the reference pages' "Palette" row renamed. |
| 2026-12-27 | #207 CI: `designer-static` failed at 1024 px in all three engines. The check counted the Data table's own sideways scroll, which is by design and which Linux's wider fonts trigger. No product change; the test now checks the panel does not scroll and that the last field and the subject are both reachable. Proved with wide fonts in three engines. |
| 2026-12-28 | #207 merged (dd2da1b4). WO2 issued under the approval of 2026-12-27 ("Approve both PRs"). |
| 2026-12-28 | WO2 built (CLI 0.47.28) and verified by the PA: output identical to the command's by hand; token, unmarked-file and outside-project refusals tried on a running server. PA fix: the writer now refuses a symlink whose target is missing, which it followed before. Re-run: CLI 4,660, designer unit 602, static Chromium 147, 24 served tests in three engines. |
| 2026-12-28 | Found while verifying WO2: the editor's refusal of another tool's directory compared one spelling, at the top level only. **Owner:** "Fix it now". Fixed in its own PR (CLI 0.47.29): any case, any depth, and through symlinks; 17 checks fail without it. CLI 4,677, designer unit 602, static Chromium 147. |
| 2026-12-28 | **Owner asked for and approved WO3.** "perhaps the generate features should have a sidebar button of its own?  I could not see in the screenshot where it is initiated from." Shown a mock-up and asked "Add the Generate button to the side bar, as in the mock-up?", the owner replied, verbatim: "Yes, add it". |
| 2026-12-28 | **Owner's decision on the demo (WO3, Amendment 1).** "I think in that case we should leave the generate button in the demo too, but the action it takes is different, it has an interstitital saying can;t generate to your local machine - sign up for a beta or download a zip file with links/buttons to either sign up for beta or download a zip file?" |
| 2026-12-28 | **Owner's decision on Save in the demo (WO3, Amendment 2).** "Same with 'Save Project' button I guess". The PA told the owner how it applies to the keyboard shortcut. |
| 2026-12-28 | **WO3 verified by the PA, with one addition.** A project the generator refuses could not be saved from the demo's box at all. Save's and "Keep this project"'s box now stays and offers "Download project", without the C++; Generate's still closes. |
