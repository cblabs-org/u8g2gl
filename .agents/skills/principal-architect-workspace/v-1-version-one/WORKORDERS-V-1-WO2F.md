# WORKORDER V-1 WO2f: the About box and the Feedback button

Parent: V-1 (`PROJECT.md`; the owner's request and approval are in its status log, 2026-12-29). Branch `u8g2gl-v1/wo2f-about-feedback`, on top of WO2c. CLI **0.47.44**. No runtime or schema change, no golden moves except by the version if any does.

## Goal
Someone testing a beta can see which build they are running, and can report a fault or suggest a feature in two presses, with the facts we need already filled in.

## Build
1. **One place for the build's facts:** the designer's version with its channel, the runtime version, the schema version, hosted or local, the browser and system, and a short commit for a build that is not a release. Today the page knows only the core from `cli/package.json`, so the live site says 0.47.42 where the release is `0.47.42-beta.1`. GitHub Actions already gives a build `GITHUB_REF_NAME` and `GITHUB_SHA`: use them if that is enough, so no hosting workflow changes. The local designer must show what `u8g2gl --version` prints. Two merges to dev with one version must be tellable apart. What usage events send and what is stamped into generated files does not change.
2. **Help → About U8G2GL,** a dialog in the designer's own style: those facts; **Copy details** (plain text, to paste into a report); links to the release notes, the licence and GitHub; "Drawing by U8g2, by olikraus", with a link. Keyboard and screen reader use as the other dialogs have.
3. **Feedback, a button just above Help** in the foot of the activity bar: a menu with **Report a bug** and **Suggest a feature**. Each opens a GitHub issue form in a new tab with the facts filled in. The menu says, briefly, that issues are public and need a GitHub account. **Report a problem** leaves the Help menu. Nothing from the project goes in: no names, paths, XML or messages, and a test says so.
4. **Issue forms** `.github/ISSUE_TEMPLATE/bug.yml` and `feature.yml`, short, carrying the labels `bug` and `enhancement` themselves (labels in a link are ignored for people without access), with field ids the links fill in; and `config.yml`, which keeps blank issues and points security problems at private reporting (`/security/advisories/new`). A test holds the links' field names to the forms'.

## Boundary
`designer/`, `.github/ISSUE_TEMPLATE/`, tests, `docs/ui_spec.md`, the docs that name the Help menu, ChangeLog, version files. Not workflows, `infra/`, `docs/hosting/`, the generator, the CLI's commands or `src/`. If a release build cannot know its tag without a workflow change, say exactly what ops must add. Don't push, tag or publish; create no GitHub issue, label or release.

## Done
Typecheck, unit, the CLI's docs and packaging tests, lint, home paths; browser specs for both features in the served and the hosted designer; axe where the other dialogs have it; pictures of the bar, the menu and the dialog in both, light and dark if both exist. Tutorial pictures that show the bar move: list them, and retake them only once the rest is finished. Report what you could not test.
