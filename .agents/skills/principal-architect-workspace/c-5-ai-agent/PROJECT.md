# C-5: design with an AI agent

**Status: APPROVED 2026-12-30. Built and tested; pull request open for the owner's review.**
**Roadmap:** project 1.5 of phase 1 (added by cblabs-org/u8g2gl#259).
**Branch:** `u8g2gl-c5/ai-agent`, one pull request into `next`, merge commit.
**Ships:** CLI 1.1.0 (already set by C-1), the website and the documentation. No
change to the schema, the runtime or `designer/`.
**Follows:** [AG-1](../ag-1-ai-agents/PROJECT.md), which wrote the current guide.

## What someone will be able to do

1. Run one command, or save one file, and their agent knows when and how to use
   U8G2GL.
2. Ask for a screen in their own words. The agent asks what it needs to know,
   drafts the screens and shows the picture.
3. Open the draft in the designer, move things by eye and save. The agent carries
   on from what they saved, and generates the C++.

```sh
u8g2gl skill install --for claude               # this project
u8g2gl skill install --for antigravity --global # every project
u8g2gl skill install --dir some/skills/folder   # any other agent
u8g2gl agent-guide                              # what the skill tells the agent to run
```

## Where we start from

Checked on 2026-12-30.

| Fact | Checked by |
|---|---|
| All four folders in the brief are right, `~/.gemini/config/skills/` included: Antigravity's app, command line and IDE all read it | [Claude Code](https://code.claude.com/docs/en/skills) and [Antigravity](https://antigravity.google/docs/skills) documentation |
| One file suits both tools: `SKILL.md` with a `name` and a `description`, in a folder of the same name | The same, and the [shared format](https://agentskills.io/specification) |
| In either tool the user can also call the skill by typing `/u8g2gl` | The same |
| **In Claude Code a global skill beats a project's skill of the same name** | Its documentation |
| Claude Code gives an agent about 30,000 characters of a command's output, then only a short preview. The guide is 19,064 | Its documentation; `wc` |
| An edit made outside the designer shows on the canvas at once | Tried in the released 1.0.0 |
| Saving in the designer over a file that has changed on disk is refused, and the user chooses which to keep | Tried in 1.0.0 |
| **The reverse is not protected:** an agent that writes from memory would undo what the user saved | Follows from the above |
| The guide is 2,468 words, and its test allows 2,500 | `wc`, the test |
| **A beta tag also deploys `u8g2gl.com`**, while `npx u8g2gl` still gives the last stable version | `hosting-release.yml`; the versioning rule |

The last row means that waiting to merge is not enough to hold the page back. See
ruling 13.

## Rulings

### The skill
1. **It is small and has one source,** `cli/skills/u8g2gl/SKILL.md`. It says when to
   use U8G2GL, how to install it, and to run `u8g2gl agent-guide` and follow it. The
   package ships that file, `skill install` writes it, and the website offers a copy
   that a test holds equal.
2. **It says what to do if the command is unknown:** the installed version is older
   than 1.1, so update it.

### `u8g2gl skill install`
3. **The project is the default,** meaning the folder the command is run in. It
   prints the full path it wrote. `--global` is for every project. `--dir <folder>`
   writes `<folder>/u8g2gl/SKILL.md`, and cannot be combined with the other two.
4. **`--for` can be given twice,** for someone who uses both tools.
5. **No tool named:** in a terminal it asks. Otherwise, as when an agent runs it, it
   lists the choices, writes nothing and exits 2.
6. **It replaces only our own, unedited file.** The CLI knows the fingerprint of every
   version of the skill it has shipped. A file that matches one is replaced; any
   other is left alone and named, unless `--force` is given. Line endings are ignored,
   since git may change them on Windows. A skill newer than the CLI is not replaced
   either: it says to update the CLI.
7. **It warns when a global copy would win** over the project copy it just wrote.
8. **`--json`** works as in every other command.

### `u8g2gl agent-guide`
9. **It prints the guide and nothing else,** in plain Markdown. The last line of
   `--help` now names this command.
10. **How it knows a skill is out of date:** the skill carries a revision number and
    passes it, as in `u8g2gl agent-guide --skill 1`. So it works for a skill in any
    folder, downloaded ones included. If the number is old, the guide starts with a
    note giving the command to update it. The number changes only when the skill's
    text does, so an ordinary npm update never asks for a reinstall.

### The guide
11. **The steps gain a start and a middle:**
    - **Ask first,** in one message, and only what the request and the project do not
      already answer: the display, the board, buttons or an encoder, Arduino or
      PlatformIO, and what the screens must show.
    - **Draft, check, draw, and show the picture.** If the agent cannot show an
      image, it gives the file's path.
    - **Offer the designer once,** after the first draft and before generating, and
      again only for a new screen or when asked. The agent starts `u8g2gl design`
      in the background, gives the link, and does not touch the files until the
      user says they have saved.
    - **Then read the files again,** keep the user's changes, check, draw and
      generate.
    - Where the user's browser cannot reach the agent's machine, as in a cloud
      session, it says so and carries on with pictures.
12. **The guide still works with CLI 1.0.0,** because the copy on GitHub is read by
    people who have not updated. The length limit becomes 3,000 words and 25,000
    characters, so an agent gets all of it in one go.

### The website
13. **The page is held back by the deploy, not by memory.** The page, the skill file
    and the links to them are marked as needing 1.1.0. The script that assembles the
    site leaves them out until a **stable** 1.1.0 or later is among the released
    versions.

    | Site | When the page appears |
    |---|---|
    | `dev.u8g2gl.com` | When `next` is merged into `main`, so the owner can review it |
    | `u8g2gl.com`, at 1.1.0-beta.1 | Not yet |
    | `u8g2gl.com`, at 1.1.0 | With that release |

    `docs/RELEASING.md` gains one line: for this release, approve npm before the
    website, so the commands work when the page appears.

## The page, in outline

`u8g2gl.com/agents.html`, in the site's own style.

1. **What you get:** the agent drafts, you adjust by eye, the C++ is generated.
2. **Install:** a tab for each tool, project or global, with the command to copy.
   The download is beside it, with where to save it.
3. **A first prompt to copy,** and one line on what the agent will ask back.
4. **Taking turns:** the agent's draft, your edits in the designer, save, tell the
   agent. Save before you hand back, and let one of you edit at a time.
5. **Best results:** name the exact display; say what each value looks like at its
   longest; describe what matters most on the screen; ask for the picture after each
   change; commit the project skill, so that teammates and cloud sessions have it.
6. **If it does not work:** the skill is not listed, or the command is unknown.

## Work orders

They run in order in this session's worktree.

### WO1: the skill and the two commands
- Rulings 1 to 10. New: the skill, `skill-command.ts`, and its table of folders.
  Changed: `agent-guide.ts`, `cli.ts`, packaging, `check-package.mjs`,
  `docs/reference/cli.md`, `ChangeLog`.
- First, find out whether Claude Code's `CLAUDE_CONFIG_DIR` moves its global skills.
  Its documentation does not say. If it does, `--global` follows it.
- **Done when** tests with a temporary home folder cover both tools, project and
  global, `--dir`, asking and not asking, an old, edited, newer and Windows-ended
  copy, `--force`, and a global copy that wins; a test fails if the skill's text
  changes without a new revision; and both commands work from the packed package.

### WO2: the guide, and the tool we no longer name
- Rulings 11 and 12.
- Every mention of the other drawing tool goes from `docs/agents.md`,
  `docs/concept.md` and `docs/ui_spec.md`. For a single picture that never changes,
  the guide says to call U8g2 directly. The concept document keeps its argument, that
  drawing tools leave navigation and state to you, without naming one. Its idea of
  importing that tool's files goes too.
- **Done when** the guide's own test still runs every command and example in it, and
  a search of `docs/`, `landing/`, `cli/` and `designer/` finds no mention.

### WO3: the page
- Ruling 13 and the outline above. The page, the skill copy, `llms.txt`, the links
  from the home page (decision 2), the assembly script, `docs/RELEASING.md` and the
  two README files that point to the guide.
- **Done when** the site's link, brand and accessibility tests cover the page in
  Chromium, Firefox and WebKit; and tests of the assembly show it absent, links
  included, at 1.1.0-beta.1, and present at 1.1.0 and at a later beta.

### WO4: the trial, and the pull request
- Follow the page from start to finish in both tools with the packed CLI, starting
  from an empty folder and the page's own prompt. Fix what goes wrong and repeat.
- The full local suite once, then the pull request into `next`.

| | I can run | I cannot |
|---|---|---|
| Claude Code | The command line that comes with the desktop app, if it can sign in outside it | Whether the desktop app lists a global skill, without writing to the real global folder |
| Antigravity | Its command line, with the project skill | The app and IDE windows; a global skill, for the same reason |

The user's turn in the designer I will play myself, in the browser. What I could not
run goes in the pull request as a short list for the owner to try.

### Boundary
`cli/`, `docs/`, `landing/`, `scripts/hosting/`, `scripts/check-package.mjs`,
`README.md` and `ChangeLog`. Nothing in `designer/`, `src/`, the schema, `ROADMAP.md`
or the workflows. `scripts/hosting/` is run by the hosting agent, so the pull request
will point that change out.

## Risks
- **Agents may not follow the guide's new steps,** such as asking first or stopping
  while the user edits. Only WO4 can show it. If one tool cannot be made to do it, I
  will report that rather than claim it works.
- **`docs/ui_spec.md` and `ChangeLog` are also being changed** by projects 1.3 and
  1.4. My edits are a few lines, and I will merge `next` before the pull request.
- **Tools change their folders.** `--dir` is the way round it until we catch up.

## Decisions for the owner

1. **How the page is held back** (ruling 13).
   - **Recommended: the deploy leaves it out until 1.1.0 is stable.** Nobody has to
     remember anything, and you can review it on the dev site. It adds a small rule
     to the assembly script.
   - Add the page in a later pull request. Nothing new to build, but the site is
     deployed only by a CLI tag, so the page would wait for 1.1.1.
   - Let it appear with the beta. Simplest, but its commands would fail for anyone
     who does not install the beta.
2. **Where the home page mentions it.**
   - **Recommended: a link in the top menu, and a short section of its own** directly
     under "From markup to pixels to firmware". It is the pitch, so people should
     meet it early.
   - A link in the top menu only.
   - Also change the headline at the top. I would leave that until the page has
     been live for a while.
3. **What the download is.**
   - **Recommended: the plain `SKILL.md`,** with the folder to save it in. People can
     read it before they trust it, and there is no build step.
   - A ZIP that unpacks into the right folder. One step fewer, but a binary file to
     keep in step.
4. **How the skill reports its age** (ruling 10).
   - **Recommended: the revision number it passes to `agent-guide`.** It works in any
     folder.
   - Search the known folders. It would miss `--dir` and downloads saved elsewhere.
5. **When the designer is offered** (ruling 11).
   - **Recommended: once, after the first draft and before generating.**
   - After every change. More chances to adjust, but it interrupts small fixes.

## Status log

| Date | Entry |
|---|---|
| 2026-12-30 | The owner asked for this session to start now, and had already chosen: a small skill plus `agent-guide`, an install command for both tools and any folder, the designer review, the website page, and removing every mention of the other drawing tool. |
| 2026-12-30 | Plan written. Not approved yet. |
| 2026-12-30 | **Owner approved the plan.** Asked "Do you approve the 1.5 plan with its recommended choices?", the owner replied, verbatim: "Approved, build it". The five decisions above stand as recommended. |
| 2026-12-30 | **WO4 trial, from an empty folder with the packed CLI and the page's prompt.** Antigravity's command line, project skill found by itself: it asked only about what the prompt left out, drafted, looked at its pictures and corrected them, offered the designer and stopped, opened it in the background, left the files alone, read them again after the save, kept the user's change (and explained the one correction `validate` needed), generated and compiled. Claude Code did the same, but its command line cannot sign in from here: that lists the skill and `/u8g2gl`, and the conversation was held by a fresh agent inside Claude Code that was told where the skill was. The user's turn was played in the built-in browser. |
| 2026-12-30 | **Found by the trial and written down:** Antigravity's sandbox stops the designer building the project renderer, so it says "build failed" (only C++ widgets and Run are affected); the designer ends with the agent's session. Both agents also met `runtime-v1.0.0-dev.1`, which a development build of the CLI pins and nobody has published; a release pins a released one. |
