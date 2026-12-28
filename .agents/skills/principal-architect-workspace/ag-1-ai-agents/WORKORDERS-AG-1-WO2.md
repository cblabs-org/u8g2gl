# AG-1 WO2: the agent guide, and finding elements and fonts

**Parent:** AG-1 (`PLAN-AG-1.md`, PR 2).
**Approval:** `PROJECT.md` status log, 2026-12-28, "Approve, start now" (all three PRs). Verify it there.
**Branch:** `u8g2gl-ag1/wo2-guide`, already checked out in this worktree, stacked on WO1 (#229). Commit here. **Never push.**
**Version:** CLI 0.47.34, one bump, with its ChangeLog line. Runtime and schema unchanged.

## 1. `u8g2gl elements [name] [--json]`
- With no name: every element a screen can hold, one line each (tag, what it is for), then the project-level parts an
  author writes in XML (bindings, events, focus ring, styles, subjects), if the vocabulary data holds them.
- With a name: its attributes with type, default, whether required and what it does, the bindings and events it takes,
  what may go inside it, and one short valid example. An unknown name suggests the nearest.
- Run in a project, it includes the project's own widgets, with their props.
- Everything comes from the manifests and vocabulary the validator and `gen-reference` already use. Nothing is retyped.

## 2. `u8g2gl fonts [--height <px>] [--charset <…>] [--json]`
- U8G2's built-in fonts from the shipped data: name, height in pixels, character set, and whether it is fixed width, as
  far as the data gives them. Say what "height" measures. Choose the filter names to suit the data; keep them few.
- With no filter the text output is a short list of good starting fonts by size, and says how to see all.

## 3. The guide: `docs/agents.md`
Written for a coding agent that has never seen U8G2GL, under 2,500 words. It must be enough on its own with the CLI.
- **The loop:** find the display, `init` (Arduino or PlatformIO), write the XML, `validate --json`, `render` and look,
  `generate`, then the author's `.ino`.
- **The file layout, and one whole small project** in full.
- **The rules agents get wrong.** Find them: write two or three screens yourself from the reference alone, note every
  mistake the validator or the picture catches, and cover those. Expect: font height against element height, no
  automatic layout, names, subjects and their types, `max_len`, styles against attributes, focus rings, what a picture
  does not show (focus, the project's own C++, text cut short), files under `generated/` are never edited.
- **Two worked examples:** a data screen with a repeated row, and a menu with a second screen.
- **When not to use it:** a single static drawing or a plain menu on a very small board. Name the alternatives fairly
  (U8g2 alone, MUI, Lopaka), in one or two sentences, with no claim this repository cannot support.
- **Every command and every XML block in it is run by a test:** the examples validate, render and generate, and the
  commands exist with the options shown.
- Plain English for the people who will read it too. No internal references.

## 4. Where agents find it
- The npm package carries the guide as a skill: `skills/u8g2gl/SKILL.md`, with the usual `name` and `description` front
  matter, made from `docs/agents.md` when the package is staged. One source, never two.
- `u8g2gl --help` ends with one line saying where the guide is, on disk and online.
- `landing/llms.txt`: a short plain file in the llms.txt form, naming the project, the guide, the reference and the
  tutorials. Make sure the landing build and its link test cover it. If the hosting files need a change to serve it,
  report that; do not make it.
- Link the guide from `README.md`, `docs/README.md` and `cli/README.md`, one line each.

## 5. Corrections found in the comparison (PROJECT.md, 2026-12-28)
- "`ui_handler()` redraws only what changed" is wrong: when anything has changed it draws and sends the whole frame, and
  otherwise it sends nothing. Correct the generated starter comment, its goldens, the examples, the manual and the
  tutorials. Keep the comment one line. Search for the same claim in other words, `landing/` included.
- `docs/concept.md` §2.2 and §4: Lopaka now has several screens, variables, animations, clickable prototypes and agent
  access, though its U8g2 guide says it does not generate navigation or application state (checked on its site,
  2026-12-28). MUI places fields anywhere and takes custom ones, so "Menus only, no general layout" is too harsh.
  Correct both, dated. Change no conclusion that does not depend on them.

## Strict Boundary Box
May change: `cli/`, `docs/` (not `docs/hosting/`), `README.md`, `ChangeLog`, `examples/*/*.ino` (the comment only),
`landing/llms.txt` with the landing build and tests, `scripts/check-package.mjs`, tutorial text for §5 only, tests.
May not: `src/`, `wasm/`, `designer/src/`, `infra/`, `services/`, `scripts/hosting/`, `.github/`, tutorial pictures, the
project records. If something needs a file outside this box, stop and report it.

## Rules
- House style: the `u8g2gl-standards` skill. No home-folder path or email address in any file. The repository is public.
- The starter's comment is generated output: the determinism rule is met by this PR's version bump.
- No downloads. Ports: never 5321. No `pio` in a shell. Stop only programs you started.
- Never run the designer's unit suite and a Playwright suite at once, nor rebuild `cli` while the scripts' tests run.
  Otherwise run independent checks together, at most about four heavy jobs.

## Suites
CLI; scripts', hosting and landing tests; `check-package`; `check-home-paths`; reference, tutorial-anchor and example
checks; designer unit and typecheck; the online and local tutorial scenarios; the static suite's sketch tests.

## Report
What changed; every suite's result as printed; the guide's word count; the mistakes you made while writing screens and
how the guide covers each; sample output of both commands; anything not tested; any choice the owner should see.
