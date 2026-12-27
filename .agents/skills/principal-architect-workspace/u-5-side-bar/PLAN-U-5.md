# U-5: the side bar and the Project menu

**Status: approved by the owner on 2026-12-27 ("Approve both PRs"); see PROJECT.md.** Raised by the owner on 2026-12-27 after using the hosted
designer: most buttons looked like dummies, the icons didn't say what they do, project operations
belonged there, and an account button is needed once sign-up exists.

## Found (live designer and source, main at 1aaa508e)
- Seven buttons, three disabled (Assets, Flow, Search). No visible names, only tooltips.
- `files` reads as "copy"; `database` is wrong for sample values.
- The Fonts view overflows its 230 px side bar. A second click on the open view does nothing.
- Project actions are in the demo bar, the canvas toolbar and the status bar. The local designer has
  no Generate at all.

## The side bar
Top: **Menu**, a line, then **Project · Add · Data · Fonts**. Bottom: **Help**, then **Account** (B3).
- Icon with a short name under it. Names are the accessible names, so tests and docs use them.
- Assets, Flow and Search leave the bar and return when built. Images is the first candidate.
- A second click on the open view closes the panel, and the choice is remembered in the browser.
- The Fonts panel gets the width it needs, as Data does.
- **Help:** quickstart, tutorials, reference, "Messages explained", report a problem.

## The Project menu
| | Online demo | Online, signed in | Local |
|---|---|---|---|
| New, open a sample, open a zip | yes | yes | no: one project per session |
| Open a folder, reopen, forget it | "Join the beta" | yes | no |
| Save all | yes | yes | yes |
| Generate the C++ | in the download | into the folder | into the folder |
| Download .zip | yes | yes | no |

It shows only what works there. The top bar keeps the project's name, whether it is saved, and one
main button (Download, or Generate with a folder open). Every item keeps its present behaviour and
its warnings about unsaved work.

## Account (built in B3, not here)
B3 already has who you are, change the answers, sign out and delete my account. Added:
- **Shows everything held about you,** so there is nothing else to ask for.
- **Turn beta emails off** at any time, as easily as on.
- **Sign out** also forgets the remembered folder, for a shared computer.
- **Delete** asks first; the sign-in service may ask you to sign in again. It removes the profile,
  then the account. The page says: your project files are untouched, and backup copies expire after
  the retention period.
- **It works even while new sign-ups are closed.** B2 must leave user deletion enabled.

## Pull requests, after the folders PR (B1) merges
| PR | What | CLI |
|---|---|---|
| 1 | Side bar, Project menu, Help, Fonts width; the newcomer's three fixes (the amber "no toolchain" in a project with no C++ widgets, "Next:" under npx, the display picker at 1024 px); tutorials' words and pictures | next PATCH |
| 2 | Generate in the local designer: the design server runs the CLI's own `generate` and write plan, with the session's existing protections; `ui_spec.md` amended | next PATCH |

Then B3 (sign-up, with Account in the bar).

## Tests
Unit tests for what the menu offers in each place; browser tests by visible name, keyboard and
small window; the demo still contacts nobody and stays under its first-visit size; Generate equals
`u8g2gl generate` byte for byte; tutorial scenarios and their pictures.

## Cost and risk
- No change to the runtime, the XML format or generated code.
- The bar grows from 44 to about 64 px, so the canvas loses 20 px until the panel is closed.
- Up to 148 tutorial pictures are retaken; each changed one is looked at.
- Generate locally writes files from a browser click, so it needs the same guard as saving.
