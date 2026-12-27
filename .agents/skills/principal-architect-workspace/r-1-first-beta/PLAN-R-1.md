# R-1: the first beta release

Goal: `npx u8g2gl@beta` works for someone with nothing installed but Node, their
PlatformIO or Arduino project gets a runtime that matches, and every link the
release carries opens.

Releases: runtime 0.29.10-beta.1, CLI 0.47.24-beta.1. No MINOR, MAJOR or schema change.

## State found, 2026-12-27 (`main` at `4305f332`)
- `main`'s CI is green. The departures example runs on an ESP32-S3-Nano (M-3 log).
- No release tag exists; `u8g2gl` is not on npm (E404).
- `cli/package.json` says `node >=18`; the docs require 22.12. It has no
  `repository`, `homepage`, `bugs` or `keywords`, which npm's page shows.
- `init --platformio` writes an unpinned `lib_deps`, so a beta CLI's project
  gets whatever `main` is that day.
- u8g2gl.com and design.u8g2gl.com do not resolve; dev.u8g2gl.com is live and its
  `/help` redirects correctly. `main`'s README already links design.u8g2gl.com.
- A `cli-v*` tag other than dev starts `hosting-release.yml`, which deploys the
  production site after the owner approves. So the site must be ready first.

## WO1: make the package ready (one PR, CLI 0.47.24)
1. `package.json`: Node `>=22.12`, and the missing npm metadata.
2. `init --platformio` pins the runtime's release tag. Packing finds the
   `runtime-v*` tag for the runtime it was built beside, refuses if there is
   none, and writes it into the package. From a checkout it stays unpinned.
3. Docs: the 40-character SHA note (#182); a note that on boards with D-numbers
   (such as the Nano ESP32) pins are written `D7`, not 7; and what has now run
   on a real board. The release guide gains the site's order and the pin rule.
4. Release notes drafted for both components, from the ChangeLog.

## WO2: rehearse (no PR)
After WO1 merges: `dev` tags on the runtime and CLI (rule 03 lets an agent push
them; nothing is published and the site is not touched). The release workflow
runs for the first time. Install the packed CLI in an empty folder, make one
Arduino and one PlatformIO project with it, build both.

## WO3: the release (the owner runs it)
Exact commands supplied for each:
1. Hosting session: production set up, kill-switch drill, DNS for both names.
2. Tag and push the runtime beta; wait for green; GitHub release with the
   Arduino library ZIP.
3. Tag and push the CLI beta on the same commit; approve the production deploy.
4. Check `https://u8g2gl.com/help` opens the manual page.
5. `npm publish <tarball> --tag beta`; then `npm view u8g2gl dist-tags`. For a
   brand-new package npm may set `latest` too; unconfirmed, so check it.

## WO4: turn the docs over (one PR, after publishing)
README, quickstart and tutorials say `npx u8g2gl@beta` in place of building from
source; building from source moves to CONTRIBUTING. Then a newcomer walk-through
using only the published package. Closes #182.

## Not in scope
Stable release; the Arduino Library Manager; #184 and #186; binding records in
flash; boards other than ESP32.

## Risks
- The website is the gate and belongs to the hosting session. Alternative: point
  message links at GitHub for this beta (one constant), and publish without
  pushing the CLI tag to the site... not possible: the tag starts the deploy,
  which would then wait unapproved. Harmless, but untidy.
- npm versions cannot be reused, so the rehearsal comes before publishing.
- Only one board and one display have been run.
