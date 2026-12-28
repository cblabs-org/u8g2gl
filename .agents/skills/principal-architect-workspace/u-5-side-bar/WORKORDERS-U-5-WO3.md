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

# Amendment 1 (2026-12-28, owner's decision in PROJECT.md): Generate in the demo too
Replaces "Not the demo" in point 2.

- The demo's side bar has **Generate** in the same place, with the same look. It opens a box; it never
  downloads by itself. The demo's Menu keeps "Download .zip with generated code" and gains no Generate.
- The box, titled "Generate", says in plain words that the online demo can't write to your computer,
  and that you can download a zip with the project and its generated C++ now, or, with the beta, open
  your own folder and generate straight into it. It also gives the local designer's command, as
  "Keep this project" does.
- Its buttons: **Download .zip with generated code** (primary, focused), **Join the beta**, Cancel.
  Join the beta is the existing component: disabled and "coming soon" until B3 opens sign-up. One place
  must change for both boxes then. Nothing may suggest that sign-up works today.
- One dialog component serves this and "Keep this project"; only the words differ. "Keep this project"
  and the bar's blue Download stay as they are: the direct download gets no extra step.
- The box doesn't open for a project with errors? It does: the download already says why it refuses.
  Check that refusal is seen, not hidden behind the box.
- No new usage event. The existing ones fire as they do for "Keep this project".
- Tests: opens by mouse and keyboard; focus trapped and returned; Escape; the download is the same
  bytes as the bar's; the beta button disabled; refusal visible; fits at 1024x768 with wide fonts.
- Screenshots: `bar-demo.png` with the button, and `demo-generate-box.png`.

# Amendment 2 (2026-12-28, owner's decision in PROJECT.md): Save in the demo says the same
In the demo a save reaches only the tab's memory, so a Save that just goes grey tells an author their
work is safe when it isn't.

- **In the demo only**, the canvas toolbar's Save, the status bar's unsaved item, the Menu's Save all
  and both save shortcuts first do today's save into the tab, then open the box of Amendment 1 with
  its own title and words: "Save your project"; the online demo can't save to your computer; download
  a zip now, or, with the beta, open a folder and save straight into it. Same buttons.
- The Menu entry reads "Save project…" in the demo, and "Save all" elsewhere.
- These are enabled while changes are **not downloaded**, not while a file is unsaved, so an author
  who cancels can come back. After a download they are disabled until the next edit. With nothing to
  save, a shortcut opens nothing.
- In the box, Enter downloads and Escape closes, so the shortcut then Enter is a save. A held-down or
  repeated shortcut opens one box.
- Not changed: saving a sample set or a frame by name, which are steps of editing; Generate and
  Download, which save into the tab without a box; and everything in a folder or the local designer.
- One dialog component still serves all three: keep, generate, save.
- The online tutorials and scenarios change where a step saves. Their words must match what happens.
- Tests: each way in; enabled and disabled as above; cancel and come back; the bytes downloaded
  include the last edit; a folder and the local designer never show the box.
- Screenshot: `demo-save-box.png`.
