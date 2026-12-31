# Release builds: what the release strategy still needs

**Status: APPROVED by the owner 2026-12-31, with both decisions as recommended.**

The jobs are the list "Still to build" in `docs/release_strategy.md`. Four small
pull requests into `next`, in this order. Each runs the full local suite.

| PR | Branch | What | When |
|---|---|---|---|
| 1 | `fix/prerelease-banner` | A pre-release says so | For 1.1 |
| 2 | `fix/release-doc-links` | Links open the release's own documents | For 1.1 |
| 3 | `fix/example-runtime-pin` | The examples name a runtime release | For 1.1 |
| 4 | `fix/patch-on-dev` | A chosen branch on dev, and CI on `patch/` | Before phase 2 reaches `next` |

## 1. The pre-release banner

**What an author sees:** one slim line above the menu bar: *1.1.1 pre-release.
Things may change. Report a problem.* The link opens the bug form that Help
opens, with the same facts filled in. It cannot be dismissed: the strategy says a
pre-release says so wherever it runs.

- **One rule, in the designer's own code** (`host/build-facts.ts`): a build whose
  release is a stable version has no banner; every other build has one. A tagged
  build shows its full version (`1.1.1-beta.1`), an untagged one its number and
  the words (`1.1.1 pre-release`). About and the issue form show the same.
- **It needs nothing from the site.** A build already knows its own tag, and the
  package on someone's computer reads its stamp. `/beta/` serves the stable build
  when no beta is newer, so it then has no banner by itself.
- **The assembler's banner goes** (`addBanner`, `BETA_BANNER_TEXT`), so there are
  never two. It was only for `/` before a first stable release.
- **A checkout shows it too**, since it is not a release. The test build turns it
  off, or every tutorial picture and layout test would have it; tests of its own
  turn it on.

## 2. Links that open the release's own documents

| Build | Its links open |
|---|---|
| A release, beta included | The documents at its tag, `cli-v1.1.1` |
| The dev sites | The documents at the commit deployed |
| A checkout | `main`, as today |

- **The designer and the command line** make their links from one function in
  `cli/src/core/`, which takes the version or the commit. It replaces the four
  constants in the designer and `AGENT_GUIDE_URL`. The commit is then stamped in
  full, because GitHub's document addresses are not promised for a short one.
- **The website's source keeps `blob/main`**, so its link test still checks against
  the working tree. Staging the site rewrites the links to the newest stable
  release, or on dev to the deployed commit.
- **`/help`** goes to the same place as the website's links. A beta's brand-new
  message then opens the page of messages at its top, until that beta is stable.
- **A link must exist where it points.** A beta republishes the website, so a page
  could link a document the newest stable release does not have. The build job
  checks every rewritten link against the tag and stops the release if one is
  missing. The answer is then to hold that part back, as `agents.html` is.
- **What this costs:** a correction to a document reaches users with the next
  release, not when it merges.

## 3. The examples name a runtime release

- `scripts/examples.mjs` writes the four `platformio.ini` files, so it writes the
  pin: `u8g2gl.git#runtime-v` and the version in `library.json`.
- **The pin moves by itself.** Raising the runtime's version makes the committed
  examples out of date, and the check CI already runs refuses them until they are
  regenerated. `docs/RELEASING.md` says so.
- `compile-examples.mjs` matches the line exactly and would refuse the new one. It
  learns the pin, still refuses anything else, and still builds the checkout.
- **Between merging a new runtime version and tagging it,** the examples on `main`
  name a release that does not exist yet, so a build of them stops with a clear
  error. Naming the previous release instead would be worse: the example's code
  needs the newer runtime and would fail to compile, for good, in that tag.
- The examples' links to the tutorials, and the Arduino library's to its
  installation page, cannot name a CLI release, as they ship with the runtime.
  They go through a new address, `u8g2gl.com/docs/…`, which forwards to the
  newest stable release's documents, as `/help` does. This lands with PR 2.

## 4. A chosen branch on the dev sites, and CI on `patch/`

- `hosting-dev.yml` gains an input, `ref`, empty for `main`. It accepts `main`, a
  `patch/` branch or a `cli-v` tag and refuses anything else. The trigger, the
  permissions and "only from `main`" stay as they are.
- **Only the build job uses it.** The deploy job, which holds the credentials,
  keeps running `main`'s scripts. It takes the version and commit from the build's
  files, and checks the form of both before using them.
- **A chosen branch may read the shared Emscripten cache and never write it.** A
  run started from `main` writes to the cache that release builds read.
- A merge into `main` still deploys over a patch, as the strategy says.
- `ci.yml` runs on pushes to `patch/**` and on pull requests into them. A push
  there runs everything, as one to `main` does. The check that generated code
  changes only with the version needs no change: a patch cut from a release is
  compared with the commit where it left `main`.
- Tests: the workflow's rules are checked by a script test, as the other hosting
  scripts are. Whether a deploy works is shown by one practice run, which is the
  owner's to start.

## Decisions for the owner

1. **The banner stays put, with no way to dismiss it.** Recommended.
2. **`u8g2gl.com/docs/…` as a new public address**, which has to keep working once
   examples in the wild use it. Recommended.
