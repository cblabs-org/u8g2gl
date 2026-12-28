---
name: u-5-wo3
description: Work Order 3 of U-5 — a Generate button in the side bar, for the local designer and for a folder
complexity: standard
---

**Parent project:** `u-5-side-bar`; approval in [PROJECT.md](PROJECT.md) (2026-12-28, "Yes, add it").
Role, limits and reporting as [WO1](WORKORDERS-U-5-WO1.md). Branch `u8g2gl-u5/wo3-generate-button`,
stacked on the fix for protected directories. CLI **0.47.30**, `package.json`, lock and `ChangeLog`.

**Boundary:** `designer/**`, `docs/tutorials/**`, `docs/quickstart.md`, `docs/ui_spec.md`,
`docs/reference/cli.md`, the version files. No server, generator or runtime change.

# The change
1. **Generate** sits directly under **Menu**, above the line that separates actions from views. Same
   size as the others, a file-with-code icon from the Lucide sprite's source, in the info colour so it
   stands out in both themes and meets contrast.
2. **Where.** The local designer and a folder. **Not** the demo: it has nowhere to write, and keeps
   Download. For a folder, the button at the top right goes; the bar keeps the name, state, privacy
   sentence, messages and "open another folder". The Menu entry stays in both.
3. **One command.** Button and Menu entry run the same thing through the existing offer. No second path.
4. **Words.** The button always says "Generate"; the bar is too narrow for "Save and generate". Its
   tooltip says when it will save first.
5. **States.** Busy: disabled, visibly working, `aria-busy`, announced once. Read-only folder, or a
   folder whose access is lost: disabled, and the tooltip says why.
6. **The result is seen without opening anything.** In the local designer a success is announced and
   shown in the status bar (files written, or "nothing changed"), as the folder's bar does today. A
   refusal opens Output, as now.
7. The bar still fits at 1024x768 with Help and room for Account, and at the smallest supported height.
8. Tutorials, quickstart, CLI reference and `ui_spec.md` name the button first, and say the command
   stays for scripts and CI. Retake pictures by the documented command, including any vignette of the
   button, and compare **every** changed one with its old version.

# Tests
Present and absent in the right places; button and Menu do the same; busy, read-only and lost access;
success and refusal feedback; keyboard; fits at 1024x768 with wide fonts too (CI's Linux fonts are wider
than a Mac's). Note `test:static` serves `dist-static` (`npm run build:static`), the served suite
`npm run build:e2e`, and the online scenarios `build:static-e2e`: rebuild the right one.
