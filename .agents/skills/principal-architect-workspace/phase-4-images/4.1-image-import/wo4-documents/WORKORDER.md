---
name: 4.1-image-import-wo4
description: Documents, ChangeLog and version for the image import
complexity: standard
---

# 4.1 / WO4: documents

**Parent:** [4.1 image import](../PROJECT.md). The owner's approval is in its status log.
**Branch:** `project/4.1-image-import`, already checked out. Commit here. Do not push. The architect
runs the readability review, the full suites and the pull request.

## Boundary

**May change:** `docs/` (not `docs/decisions/`), the packaged agent guide and skill text if they describe images,
`ChangeLog`, `cli/package.json` and `cli/package-lock.json` (version only), and generated
copies of documents that a script makes. **Must not change** any other source, test, schema, golden,
or `ROADMAP.md`. The source is being reviewed while you work: if a document and the code disagree,
report it.

## Read first

`.agents/rules/`, above all the ones on versions and documents; `PROJECT.md`, all rulings; the Completion
Reports of WO1 to WO3; `docs/release_strategy.md`; how recent ChangeLog entries are written; the
documents below. Read the code in `designer/src/image-import/` for the exact words on the screen.

## What to write

1. **`docs/ui_spec.md`:** dropping and pasting on the canvas (§8), the import window, both buttons, and
   *Adjust image…* (§12). Follow its dated style: 2027-01-02, project 4.1. Correct anything it
   says is "not yet" that now exists.
2. **`docs/design_spec.md` §14.2:** the import makes an `<xbm>`, so the build still never resamples.
   `<convert>` is unchanged. The `images/originals/` files are not compiled.
3. **`docs/reference/project-files.md`:** the three files, which to commit, and that the kept copy is a real, smaller copy of
   the picture with no camera details, so a private photo is still visible to anyone who sees the project.
4. **A short how-to,** where the other how-tos are, linked from where they are listed: a logo, a photo and a pasted
   array, and adjusting again. Use pictures from
   `/private/tmp/claude-502/s/773145225280/scratchpad/` (`import-photo.png`, `import-logo.png`,
   `import-array.png`, `wo3-added-photo.png`, `wo3-size-change-list.png`), copied in and reduced if the repository
   has a size rule. Retake any that no longer matches. Say which dithering suits what, and the flash cost
   at four common sizes.
5. **`ChangeLog`:** CLI 1.4.0. **`cli/package.json`:** 1.4.0, the owner's number. The runtime and schema do not
   move. Phase 3 takes 1.3.0 on its own branch: add no entry for it.

Plain, concise British English. Say what it does, not how it was made. State limits: GIFs give
their first frame, SVG and WebP are not read, 1024 by 1024 at most, undo does not delete files,
and *Edit > Paste* takes a C array but not a picture.

## Checks before you report

Every link and anchor resolves; every script or test that checks documents, versions or generated
copies passes (name them); `git status` shows only files in the boundary. Do not run the full suites. Each
commit message ends with:

`Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`

Keep the owner's email address out of everything. Never name a commercial design tool.

## Completion Report

*Filled in by the worker.*
