# Releasing U8G2GL

How to tag, check and publish a release of either U8G2GL component. The policy
behind every step (what the numbers mean, who may tag what, why the channel
lives in the tag) is `.agents/rules/03-versioning.md`; this document is the
procedure. [The release strategy](release_strategy.md) is the overview: branches,
channels, and every site and package a release reaches.

## The two components

| Component | What it is | Released by | Consumers get it from |
|---|---|---|---|
| **runtime** | The PlatformIO library: `src/`, `library.json`; and the same sources as an Arduino IDE library ZIP | A `runtime-v*` tag (`runtime-release.yml` opens a draft GitHub Release) | PlatformIO, pinned to the tag; the Arduino IDE, from the ZIP attached to the release |
| **cli** | The npm package `u8g2gl`: the generator, the designer, the editor Wasm and the staged framework sources | A `cli-v*` tag (`npm-release.yml` stages via OIDC + `--provenance`; manual `npm publish` is fallback) | npm (`npx u8g2gl`) |

Each has its own version. The **core**, `MAJOR.MINOR.PATCH`, is committed in
the component's files:

- runtime: `library.json`, `CMakeLists.txt` and
  `src/core/u8g2gl_version.h`, which must agree;
- cli: `cli/package.json`.

The **channel** is only in the tag:

```
<component>-v<MAJOR>.<MINOR>.<PATCH>[-<dev|beta|rc>.<N>]
```

So promoting a release from beta to stable is a new tag on the same commit.
It is never a commit.

## The tiers

| Tier | Example | Who tags | npm (`npm-release.yml` dist-tag) |
|---|---|---|---|
| dev | `runtime-v1.0.1-dev.1` | Agents, for an in-flight build or a downstream pin | Never published |
| beta | `cli-v1.0.0-beta.1` | The owner, to invite outside testers | `--tag beta` |
| rc | `cli-v1.0.0-rc.1` | The owner, optionally | `--tag rc` |
| stable | `cli-v1.0.0` | The owner, once the batch is good on dev or as a beta | `--tag latest` (or omit `--tag` manually) |

Within one PATCH, precedence is `dev < beta < rc < stable`. Once a PATCH has a
beta, its dev tags are superseded and new work targets the next PATCH.

## The tools

```bash
# The tag to create next for a component and channel, from the files at HEAD
# and the tags that exist. Refuses, with the reason, when there is none.
node scripts/release-version.mjs next <runtime|cli> <dev|beta|rc|stable>

# Check a tag at HEAD: its shape, that it is at HEAD, that its core equals the
# files, that the runtime's three files agree, that the CLI's runtime stamp
# matches the header, that a runtime's U8G2 is inside library.json's range,
# that the Arduino library.properties built at it would state the tag's core,
# and that a dev tag is not in a superseded PATCH.
node scripts/release-version.mjs check <tag>

# Pack the CLI, install it where no source tree is visible, and use it. With a
# cli-v* tag at HEAD it packs this checkout as that tag; without one it packs a
# throwaway clone tagged cli-v<core>-dev.1. Needs U8G2GL's managed Emscripten
# (`u8g2gl toolchain install`, once) and the designer's dependencies installed;
# it reaches the toolchain through scripts/with-toolchain.mjs, so none is
# needed on PATH.
node scripts/check-package.mjs

# Build the framework editor Wasm into build-wasm/ with the same toolchain.
npm run build:wasm
```

### Release workflows

Pushing a tag triggers these workflows automatically (none require stored npm tokens):

| Workflow | Trigger | What it does | Approval gate |
|---|---|---|---|
| `.github/workflows/release-tag.yml` | Any `runtime-v*` or `cli-v*` tag (including `dev`) | Runs `release-version.mjs check`, and `check-package.mjs` for `cli-v*`. Read-only; publishes nothing | None |
| `.github/workflows/runtime-release.yml` | Non-`dev` `runtime-v*` tag | Builds and host-compiles `u8g2gl-runtime-X.Y.Z.zip` and opens/updates a **draft** GitHub Release with notes from `ChangeLog` | You review and click **Publish** on GitHub |
| `.github/workflows/hosting-release.yml` | Non-`dev` `cli-v*` tag | Builds the static designer from the packed Wasm, rehearses it in the Hosting emulator, then deploys `u8g2gl.com` and `design.u8g2gl.com` | GitHub `production` environment approval |
| `.github/workflows/npm-release.yml` | Non-`dev` `cli-v*` tag | Packs and checks the tarball, verifies `https://u8g2gl.com/help`, and (with `NPM_RELEASE_ENABLED=true`) runs `npm stage publish --provenance` via OIDC | GitHub `production` environment approval, then passkey approval in npm **Staged Packages** |

Both scripts work from git and the committed files. Run them from a checkout
with the submodule checked out, including its tags:

```bash
git submodule update --init --checkout extern/u8g2
```

## Quick walkthrough: cutting a beta or stable release

1. **Prepare:** confirm `main`'s CI (`ci-gate`) is green, `ChangeLog` has entries for the PATCH(es), and you are at a clean checkout of `main`'s tip with `extern/u8g2` checked out (see "Before any release" below).
2. **Release the runtime (whenever the runtime version changed):**
   - `node scripts/release-version.mjs next runtime beta` (or `rc` / `stable` when promoting).
   - `git tag -a <tag> -m "runtime <version>" && node scripts/release-version.mjs check <tag> && git push origin <tag>`.
   - Wait for **Release tag** and **Runtime (release)** to turn green, then review and click **Publish** on the draft GitHub Release carrying `u8g2gl-runtime-X.Y.Z.zip`.
3. **Tag and push the CLI:**
   - `node scripts/release-version.mjs next cli beta` (or `rc` / `stable` when promoting).
   - `git tag -a <tag> -m "cli <version>" && node scripts/release-version.mjs check <tag> && git push origin <tag>`.
   - Wait for **Release tag**, **Hosting (release)** (`build` and `rehearsal`), and **npm (release)** (`build`).
4. **Deploy the production websites:** review the `rehearsal` job in **Hosting (release)**, approve the `production` environment, wait for the smoke test, and confirm `https://u8g2gl.com/help` responds.
5. **Stage and approve on npm:** approve the `production` environment in **npm (release)** (runs `npm stage publish --tag <beta|rc|latest> --provenance`), then approve the staged release with your passkey at <https://www.npmjs.com/settings/cblabs/staged-packages> (or `npm stage list u8g2gl` → `npm stage approve <stage-id>`). Verify with `npm view u8g2gl dist-tags`.

**When the website describes a new command, do step 5 before step 4** for the stable
release, so that `npx u8g2gl` has the command when the page appears. 1.1 is one:
its deploy publishes `u8g2gl.com/agents.html`, which a beta leaves out
([landing/README.md](../landing/README.md#changing-it)).

Push release tags one at a time and let each run finish. GitHub keeps only one `production`
job waiting per workflow; a third cancels the second.

## Before any release

1. The PR from `next` is merged to `main`, and `main`'s CI is green
   (`.agents/rules/04-branch-hygiene.md`).
2. From the **repository root** (not inside a subdirectory such as `infra/bootstrap`),
   you are at `main`'s tip, with a clean tree:

   ```bash
   git checkout main && git pull --ff-only
   git status --short            # must print nothing
   git submodule update --init --checkout extern/u8g2
   ```

3. The `ChangeLog` entry for the component's MINOR lists what this PATCH adds
   (see "The ChangeLog" below). If it does not, add it in a PR first, because a
   tag must be at the commit it describes.

## Releasing the runtime

The PlatformIO examples name the runtime release in `library.json`. So the pull
request that raises the runtime's version also runs `node scripts/examples.mjs`,
and CI fails until it has. **Tag that version stable soon after it reaches `main`:**
until `runtime-vX.Y.Z` exists, building an example from `main`, or from a beta of
that version, stops because the release it names is not there.

1. **Choose and check the tag:**

   ```bash
   node scripts/release-version.mjs next runtime beta     # prints runtime-vX.Y.Z-beta.N
   git tag -a runtime-vX.Y.Z-beta.N -m "runtime X.Y.Z-beta.N"
   node scripts/release-version.mjs check runtime-vX.Y.Z-beta.N
   ```

   `check` prints the U8G2 release the runtime was built and tested against, as
   `built against U8G2 2.36.18`. Record it in the release notes.

2. **Push the tag, and wait for CI:**

   ```bash
   git push origin runtime-vX.Y.Z-beta.N
   ```

   The "Release tag" workflow must be green before anything pins the tag.

3. **Consumers pin the tag** in `platformio.ini`:

   ```ini
   lib_deps =
       https://github.com/cblabs-org/u8g2gl.git#runtime-vX.Y.Z-beta.N
   ```

   Pin a release tag, not a branch. A commit can be pinned the same way, but
   only by its full 40 characters: GitHub refuses a short one.

   PlatformIO fetches the library without its tags. That is why the core is
   in `library.json`: the consumer's build sees `X.Y.Z`, and the channel is
   only in the ref they pinned.

4. **Build the Arduino library ZIP at the tag, and attach it** (see "The
   Arduino library ZIP" below). Pushing any non-`dev` `runtime-v*` tag runs
   `.github/workflows/runtime-release.yml` automatically, which verifies the
   tag, builds and host-compiles `u8g2gl-runtime-X.Y.Z.zip`, and opens (or
   updates) a **draft** GitHub Release with generated notes from `ChangeLog`
   for you to review and click Publish.

   To build and attach it by hand instead:

   ```bash
   node scripts/build-arduino-library.mjs --host-compile
   #   build/arduino-library/u8g2gl-runtime-X.Y.Z.zip: … entries, … bytes (runtime X.Y.Z)
   #   host compile: N/N units compiled
   gh release create runtime-vX.Y.Z-beta.N --prerelease --verify-tag \
       --title "runtime X.Y.Z-beta.N" --notes-file <notes> \
       build/arduino-library/u8g2gl-runtime-X.Y.Z.zip
   ```

   For a stable release, leave out `--prerelease`. To add the ZIP to a release
   that already exists, `gh release upload <tag> <zip>`.

## The Arduino library ZIP

The Arduino IDE does not read `library.json`. It installs a ZIP holding one
folder in Arduino's 1.5 library format, and compiles that folder's `src/`
recursively with only `src/` on the include path.
`scripts/build-arduino-library.mjs` writes that ZIP from the working tree:

- `library.properties`, **generated, never committed**: `name=U8G2GL`, the
  runtime's core as `version=` (read from the three version files, refused if
  they disagree), the author names and URL from `library.json`,
  `architectures=esp32,rp2040,mbed_rp2040,samd`, `depends=U8g2` and
  `includes=u8g2gl.h`. `release-version.mjs check` writes it the same way from
  the tagged commit, and refuses a runtime tag whose `library.properties`
  would state another version, or could not be written.
- `src/`: the runtime's `src/` as it is, since its includes are already
  written from `src/`, less the element manifests (`*.xml`, read only by the
  CLI and designer) and `src/editor/` (the designer's Wasm build only).
- `examples/`: each tutorial's finished project. The script writes the CLI's
  version (`cli/package.json`) into their generated code, in place of the
  `0.0.0-golden` the repository commits, and prints that it did. A local
  PlatformIO build's `.pio/` stays out. `scripts/examples.mjs --check` proves
  in CI that the examples are current.
- `LICENSE`, `THIRD-PARTY-NOTICES.md` and a short `README.md`.

The ZIP is named `u8g2gl-runtime-X.Y.Z.zip`, by the core, as the CLI tarball
is: the channel is in the tag and the release, not in the file. It is
deterministic (fixed order, timestamps and modes), so two builds of one
commit give identical bytes.

`--host-compile` then compiles every library `.cpp` and the test sketch
`test/arduino_library/HostSketch/` in C++11 with only the built library's
`src/`, U8g2's headers in its Arduino layout and a stub core
(`test/arduino_library/stub/`, `test/real_u8g2/`) on the include path, so a
header the copy misses fails here. It needs `extern/u8g2` checked out. Its
tests, including the two deliberately broken copies that must fail, are
`node --test scripts/build-arduino-library.test.mjs`.

### Compiling the examples

The host compile follows the IDE's include rule; it is not the IDE. So on every
change that isn't documentation only, CI compiles every example with
`scripts/compile-examples.mjs`, in two jobs:

- `examples-arduino` builds the ZIP, installs it with `arduino-cli` and compiles
  the installed examples, and a sketch that includes only `<u8g2gl.h>`. It does so
  once for each board in the script's `ARDUINO_BOARDS`: an ESP32 with Espressif's
  core, and a board of Arduino's own ESP32, SAMD and Mbed cores, whose older
  compilers hold the library to C++11.
- `examples-platformio` builds copies of the examples whose `lib_deps` names the
  checkout instead of GitHub's `main`, and checks that the firmware was built
  from it.

Both fail on an error, and on any compiler warning that isn't from U8g2 or the
core and its toolchain. Before tagging a runtime release, check that both
passed on the commit you tag.

To run the Arduino one by hand, with the directories kept under `tmp/`, away
from any Arduino IDE installation (the first run downloads the ESP32 core, about
1.6 GB):

```bash
export ARDUINO_DIRECTORIES_DATA="$PWD/tmp/arduino-cli/data"
export ARDUINO_DIRECTORIES_DOWNLOADS="$PWD/tmp/arduino-cli/downloads"
export ARDUINO_DIRECTORIES_USER="$PWD/tmp/arduino-cli/user"

node scripts/compile-examples.mjs pins               # the versions to install
arduino-cli core update-index
arduino-cli core install esp32:esp32@3.3.8
arduino-cli lib install U8g2@2.36.18

node scripts/compile-examples.mjs arduino
```

For another board, add `--board arduino-samd` (or `arduino-esp32`, `arduino-mbed`)
to both of the script's commands, and install the core that `pins` names.

The script refuses any other version of the core or U8g2. To move to a newer
one, change `ARDUINO_PINS` or `ARDUINO_BOARDS` in the script; CI's cache follows it.
`node scripts/compile-examples.mjs platformio` runs the other, with `pio` on the
`PATH`.

One check is still by hand, when `library.properties` changes. With the AVR core
installed (`arduino-cli core install arduino:avr`), `arduino-cli compile --fqbn
arduino:avr:uno test/arduino_library/HostSketch` must print the "claims to
run on esp32, rp2040, mbed_rp2040, samd architecture(s)" warning before it fails,
as `docs/reference/arduino-library.md` says.

## Releasing the CLI

**The runtime first.** The package pins the projects `init --platformio` starts
to a runtime release: the highest tag of the runtime version in the files, at
or before the commit being packed. Packing refuses when that version has no
tag, or only one on a lower channel than the CLI's.

**A CLI tag also releases the website.** Any `cli-v*` tag but a `dev` one starts
`.github/workflows/hosting-release.yml`, which waits for your approval and then
deploys the production site (`docs/hosting/runbook.md`, "The first release").
Problem messages link to `https://u8g2gl.com/help`, so check that address opens
before publishing to npm. A normal release requires no Terraform apply or
drift-secret updates; see `docs/hosting/runbook.md` ("Quick reference: which
procedure do I follow?") for when infrastructure or secret updates apply.

1. **Choose and check the tag:**

   ```bash
   node scripts/release-version.mjs next cli beta         # prints cli-vX.Y.Z-beta.N
   git tag -a cli-vX.Y.Z-beta.N -m "cli X.Y.Z-beta.N"
   node scripts/release-version.mjs check cli-vX.Y.Z-beta.N
   ```

2. **Push the tag, and wait for CI:**

   ```bash
   git push origin cli-vX.Y.Z-beta.N
   ```

   The "Release tag" workflow checks the tag, then packs the CLI as it and
   checks the installed package.

3. **Check the package locally, at the tag *(optional when using `npm-release.yml`, required before a manual publish)*.**
   Both `release-tag.yml` and `npm-release.yml` run `check-package.mjs` in CI. To run it
   locally, the script finds U8G2GL's managed Emscripten itself through
   `scripts/with-toolchain.mjs`; nothing is sourced and nothing need be on `PATH`. If
   `node cli/dist/node/cli.js toolchain status` says there is none, run `toolchain install`
   once first.

   ```bash
   node scripts/check-package.mjs
   ```

   It must print `packing as cli-vX.Y.Z-beta.N`, `the installed CLI reports
   X.Y.Z-beta.N` and `generate stamps X.Y.Z-beta.N`, and end in `PASS`.

4. **Publish via `npm-release.yml` (standard path):** pushing any non-`dev` `cli-v*` tag
   starts `.github/workflows/npm-release.yml`, which packs and checks the tarball as the tag
   and uploads it as a workflow artifact. With npm Trusted Publishing configured on `npmjs.com`
   (`cblabs-org/u8g2gl`, workflow `npm-release.yml`, environment `production`, **Allow npm
   publish** left unchecked) and `NPM_RELEASE_ENABLED` set to `true` (already configured), the
   `publish` job waits for your `production` environment approval, confirms
   `https://u8g2gl.com/help` responds, and runs `npm stage publish` via OIDC with
   `--provenance` (no stored `NPM_TOKEN`). You then approve the staged package with your passkey
   at <https://www.npmjs.com/settings/cblabs/staged-packages> (or `npm stage list u8g2gl` →
   `npm stage approve <stage-id>`), and verify with `npm view u8g2gl dist-tags`.

   When running manual npm CLI dist-tag commands with 2FA/passkey, authenticate via
   `npm login --auth-type=web`. As an explicit-owner-approval exception only (for example,
   when moving `latest` off an older beta that carries a security fault):

   ```bash
   npm dist-tag add u8g2gl@<version> latest
   npm deprecate u8g2gl@<old-version> "Please use a newer beta"
   npm view u8g2gl dist-tags
   ```

   **Manual fallback** (only if `npm-release.yml` is disabled or unavailable):

   ```bash
   mkdir -p tmp/release
   (cd cli && npm pack --pack-destination ../tmp/release)
   tar -xOzf tmp/release/u8g2gl-X.Y.Z.tgz package/package.json | grep '"version"'
   #   "version": "X.Y.Z-beta.N"
   npm publish tmp/release/u8g2gl-X.Y.Z.tgz --tag beta
   npm view u8g2gl dist-tags
   ```

   For the very first publish, read the last line's answer: a new package has no
   `latest` yet, and npm may set it to this version as well.

   **Publish the tarball, never the directory.** Packing writes the tag's full
   version into the packed `package.json` and restores the committed one
   afterwards. A directory `npm publish` reads `package.json` again after that
   restore, so it would register the core version for a tarball that says the
   full one. `prepack` therefore refuses under `npm publish`. Publishing a
   tarball reads the version from inside it and runs no scripts.

   The tarball is named by the core (`u8g2gl-X.Y.Z.tgz`), because npm names it
   before `prepack` runs. Its contents carry the full version, as the `tar`
   line shows.

   **The `--tag` is not optional for a pre-release.** Without it, a beta would
   become `latest` for everyone running `npx u8g2gl`. Use `--tag rc` for an rc.
   A dev tag is never published.

## Promoting to stable

Promotion is a new tag on the commit that carries the beta. Nothing is
committed.

```bash
git checkout --detach runtime-vX.Y.Z-beta.N          # or cli-vX.Y.Z-beta.N
git submodule update --checkout extern/u8g2
node scripts/release-version.mjs next runtime stable  # prints runtime-vX.Y.Z
git tag -a runtime-vX.Y.Z -m "runtime X.Y.Z"
node scripts/release-version.mjs check runtime-vX.Y.Z
git push origin runtime-vX.Y.Z
```

- Pushing `runtime-vX.Y.Z` triggers **Runtime (release)**, which opens a **draft** stable
  GitHub Release (no `--prerelease`) with `u8g2gl-runtime-X.Y.Z.zip`. Review and click
  **Publish**.
- For the CLI, tag and push `cli-vX.Y.Z` the same way. **Hosting (release)** deploys the
  production sites after approval, and **npm (release)** stages the freshly packed stable
  tarball to `latest` via `npm stage publish --tag latest --provenance` after approval; approve
  it with your passkey on npmjs.com (**Staged Packages**) and verify with
  `npm view u8g2gl dist-tags`.

**Manual fallback for npm** (if `npm-release.yml` is unavailable — npm versions are immutable
and the channel is in the version string, so the stable package is a fresh pack of the same
commit, without `--tag`):

```bash
node scripts/check-package.mjs        # packing as cli-vX.Y.Z
rm -rf tmp/release && mkdir -p tmp/release
(cd cli && npm pack --pack-destination ../tmp/release)
npm publish tmp/release/u8g2gl-X.Y.Z.tgz
npm view u8g2gl dist-tags
```

With both tags at the commit, packing chooses the higher one by precedence,
so it packs as stable.

## A fix before stable

A fault found on the dev sites or in a beta is fixed in the next batch from `next`,
which has the next PATCH. If testers are still wanted, that number gets its own
`-beta.1`. `-beta.2` is only for tagging the same number again.

A stable release does not need a beta first. Tag the good batch's commit:
`node scripts/release-version.mjs next <component> stable` prints the tag.

## Dev tags and downstream pins

A downstream project that needs an unreleased commit pins a `dev` tag, never a
bare SHA (`.agents/rules/04-branch-hygiene.md`):

```bash
node scripts/release-version.mjs next runtime dev     # e.g. runtime-v1.0.1-dev.1
git tag runtime-v1.0.1-dev.1
node scripts/release-version.mjs check runtime-v1.0.1-dev.1
git push origin runtime-v1.0.1-dev.1
```

Agents may do this without asking, but only in a PATCH that has no beta, rc or
stable tag yet; `next` and `check` both refuse otherwise.

To tag an older commit, such as one a downstream branch already pins, run
`check` with that commit checked out. The script itself is newer than the
commit, so run the current copy from the old commit's directory:

```bash
git worktree add --detach ../u8g2gl-pin 82ec83f
git -C ../u8g2gl-pin submodule update --init --checkout extern/u8g2
git -C ../u8g2gl-pin tag runtime-v0.7.0-dev.1
(cd ../u8g2gl-pin && node "$OLDPWD/scripts/release-version.mjs" check runtime-v0.7.0-dev.1)
git worktree remove ../u8g2gl-pin
```

## The ChangeLog

The root `ChangeLog` follows U8G2's own form, per MINOR. Each MINOR has a dated
`vX.Y.xx` entry for each component, and each PATCH adds a line saying what it
added. Add the line in the PR that bumps the PATCH, so the entry is at the
commit the tag points to. A new MINOR starts a new entry. Entries name the
project, never a person's email address.

## Release notes

Each release's notes, wherever they are published, state:

- the component and full version (`runtime 1.0.0-beta.1`);
- the U8G2 release it was built and tested against, from `check`'s output;
- for the CLI, the runtime version it was built beside, which it requires
  (`cli/src/data/runtime-version.json`);
- the `ChangeLog` lines for the PATCH.

A GitHub Release is made for a runtime tag only to carry the Arduino library
ZIP ("Releasing the runtime", step 4); the CLI has none yet.

## Worked example: cutting a pre-release

From a clean checkout of `main`'s tip (for example, the `1.0.0` pre-releases):

```bash
git checkout main && git pull --ff-only
git submodule update --init --checkout extern/u8g2

# The runtime
node scripts/release-version.mjs next runtime beta    # runtime-v1.0.0-beta.1
git tag -a runtime-v1.0.0-beta.1 -m "runtime 1.0.0-beta.1"
node scripts/release-version.mjs check runtime-v1.0.0-beta.1

# The CLI
node scripts/release-version.mjs next cli beta        # cli-v1.0.0-beta.1
git tag -a cli-v1.0.0-beta.1 -m "cli 1.0.0-beta.1"
node scripts/release-version.mjs check cli-v1.0.0-beta.1

# Push the runtime tag first; wait for "Release tag" and "Runtime (release)" to go green,
# then review and publish the draft GitHub Release carrying the Arduino ZIP.
git push origin runtime-v1.0.0-beta.1

# Then push the CLI tag; wait for "Release tag", "Hosting (release)" and "npm (release)".
# Approve "production" in both Hosting (release) and npm (release), then approve the
# staged package with your passkey at https://www.npmjs.com/settings/cblabs/staged-packages.
git push origin cli-v1.0.0-beta.1
npm view u8g2gl dist-tags

# Manual fallback for npm (only if npm-release.yml is unavailable):
# node scripts/check-package.mjs
# mkdir -p tmp/release
# (cd cli && npm pack --pack-destination ../tmp/release)
# tar -xOzf tmp/release/u8g2gl-1.0.0.tgz package/package.json | grep '"version"'
# npm publish tmp/release/u8g2gl-1.0.0.tgz --tag beta
# npm view u8g2gl dist-tags
```

A PlatformIO consumer then pins:

```ini
lib_deps =
    https://github.com/cblabs-org/u8g2gl.git#runtime-v1.0.0-beta.1
```

## Worked example: promotion to stable

When both betas are validated:

```bash
# The runtime
git checkout --detach runtime-v1.0.0-beta.1
git submodule update --checkout extern/u8g2
git tag -a runtime-v1.0.0 -m "runtime 1.0.0"
node scripts/release-version.mjs check runtime-v1.0.0

# The CLI
git checkout --detach cli-v1.0.0-beta.1
git tag -a cli-v1.0.0 -m "cli 1.0.0"
node scripts/release-version.mjs check cli-v1.0.0

# Push runtime first (publish the draft stable GitHub Release), then CLI (approve
# "production" in Hosting (release) and npm (release), then approve the staged
# package on npmjs.com to move "latest").
git push origin runtime-v1.0.0
git push origin cli-v1.0.0
npm view u8g2gl dist-tags

# Manual fallback for npm (only if npm-release.yml is unavailable):
# node scripts/check-package.mjs
# rm -rf tmp/release && mkdir -p tmp/release
# (cd cli && npm pack --pack-destination ../tmp/release)
# npm publish tmp/release/u8g2gl-1.0.0.tgz
# npm view u8g2gl dist-tags

git checkout main
```

The two betas are at the same commit, so the two checkouts above land on one
commit. They are written separately because the components are promoted
separately in general.
