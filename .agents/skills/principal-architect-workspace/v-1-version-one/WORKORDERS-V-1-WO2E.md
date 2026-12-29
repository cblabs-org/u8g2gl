# WORKORDER V-1 WO2e: remember the panel layout (issue 216)

Parent: V-1 (`PROJECT.md`, whose status log records the owner's approval). Branch `u8g2gl-v1/issue-216-layout`.

The owner: "Sometimes I want to have the panel layout different (e.g. display editor at the top and xml underneath) but when I restart the panel layout returns to default view. Can we save these (and have a menu item to restore defaults etc?)"

## Build
1. **Remember the arrangement and sizes** of the panels in the editor area, in this browser, in the way `side-bar-state.ts` does. It is about the window, not a project: file names, tabs open and anything else of a project must not be stored. Decide how the place where files open is remembered when no file is open at the end, so that "canvas above, XML beneath" survives a restart, and opening the first file puts it there. The property panel and side bar only if they can be resized today.
2. **Never trust what was stored:** something damaged, from another version, naming an unknown panel, or that leaves the canvas or Problems unreachable gives the default layout, silently. A layout saved in a large window must be usable in a small one. Decide what a closed Canvas or Problems tab means at the next start, given how one is reopened today, and say so.
3. **Reset layout** in the Project menu restores the default at once, keeps open files and unsaved edits, and forgets the stored one. Hosted and local alike.
4. **A steady address for the local designer.** Without `--port` it now takes any free port, and browser storage belongs to the address, so nothing remembered survives a restart. Prefer one fixed port and fall back to any free one when it is taken. Never 5321. An old page left open on that port from an earlier session must fail as clearly as it does today, and the token and Host checks must be exactly as strict. `--port` keeps its meaning, 0 included. The e2e and other test servers must go on using free ports.
5. Docs: `docs/ui_spec.md`, `docs/reference/cli.md` and the CLI's own help.

## Strict boundary
`designer/`, `cli/src/node/design/`, the `design` command's port default and help, their tests, and those docs. No new dependencies. No `infra/`, hosting files, terms or runtime. **Do not touch version files or the `ChangeLog`**: put the text in your report. Another worker is changing the parser and validator in another worktree, so keep out of them. Do not push.

## Done
Tests that really restart: arrange, reload, find it; restart the local server and find it; reset; damaged and foreign stored values; the taken port. Then CLI suite and lint, designer typecheck, unit, served, static and scenario suites. Tutorial pictures must not move, or say which and why. Never run the CLI suite beside the designer's unit suite. Home paths clean. Report decisions, counts and what is untested.
