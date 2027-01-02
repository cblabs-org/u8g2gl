# Writing the tutorials

How the tutorials are tied to the scenario tests they are written from. This page
is for whoever writes or changes a tutorial; the tutorials themselves are for
authors.

## A tutorial is a scenario

Each tutorial follows one scenario test in `designer/e2e/scenarios/`, step by
step. The scenario builds a real project from nothing through the designer, so
every step a tutorial describes is one a test takes on every pull request. Its
screenshots come from the same run. A designer change that breaks a step breaks
the scenario before anyone reads an out-of-date tutorial.

| Tutorial | Scenario |
|---|---|
| [`01-first-screen.md`](01-first-screen.md): your first screen | `smoke` |
| [`02-departures-board.md`](02-departures-board.md): a departures board | `departures` |
| [`03-settings-menu.md`](03-settings-menu.md): a settings menu | `settings` |
| [`04-layout-cpp-widget.md`](04-layout-cpp-widget.md): a layout + C++ widget | `hybrid` |
| [`05-ask-a-question.md`](05-ask-a-question.md): ask a question and act on the answer | `question` |

**The rule: a tutorial step exists only where a scenario step does.** If a tutorial
needs a step the scenario doesn't take, add the step to the scenario first, then
anchor it. Don't write around the gap. If the designer can't take the step through
its UI, that's a finding for the owner, as `docs/testing.md` describes.

## In the browser

Tutorials 1 to 3, and 5, can be followed in the online designer too, and their scenarios
are run there as well: the same files, step for step, from the hosted demo's
empty project to the zip a reader downloads, which is held to the same project
and final frames. From `designer/`, with the CLI and the framework Wasm built:

```sh
npm run build:static-e2e && npm run test:scenarios:online
```

It needs no Emscripten to run, and takes no pictures: those come from the served
run. Where a step reads differently online, the tutorial says so in the step, or
once in tutorial 1's *In your browser, or on your own machine*. Tutorial 4 is
local only, because the online designer can't compile a widget's C++.

## Anchors: the scenario side

A scenario marks each step a tutorial illustrates with an **anchor**, placed once
the step's result is visible:

```ts
await declareSubject(page, 'bind_text', 'greeting', 'string');
await tutorialShot(scenario, 'declare-subject', { region: 'properties' });
```

- **The id** is lowercase words and digits joined by hyphens, and it is unique in
  its scenario. A duplicate fails the run, whether shots are on or off.
- **Write it as a literal**, in the test's own body, in the order the steps run.
  It can't go in a loop or a helper. The check reads the ids from the file, and an
  anchor's place in the file sets its image's number.
- **The region** crops the shot: `window` (the default), `canvas`, `sidebar`,
  `properties`, `editor`, `problems` or `status`. Pass an array of regions to crop
  to the box round all of them. Show the whole window when the window says
  something, and crop to what changed when a full window would only repeat the
  last shot.

With shots off, which is how every normal run and CI run works, an anchor checks
its id and nothing else. It reads and writes nothing.

## Markers: the tutorial side

Each tutorial step is marked with the anchor it shows, directly before the step:

```markdown
<!-- step: smoke/declare-subject -->
### Declare a subject from the binding

![The Properties panel, bind_text set to greeting](img/smoke/04-declare-subject.png)
```

The marker names `<scenario>/<anchor>`. The scenario name is its file's name
without `.scenario.ts`.

## Board sections

Each tutorial ends with *Run it on your board*. No scenario covers it. CI
compiles its code, as the finished example it makes (below), but nothing checks
its prose: when the section or the starter sketch changes, follow the text by
hand from an empty folder, for the Arduino IDE and for PlatformIO. In tutorials
2 to 5 a comment such as `<!-- board: display -->`
marks each block of code with where it goes in the starter: `display`,
`above-setup`, `end-of-setup` or `loop`. Tutorial 1 gives the whole file,
marked `sketch`. The examples' sketches are made from these blocks, so the
marker goes directly above its `cpp` block, and the block holds exactly what a
reader pastes.

## The finished examples

`examples/` holds each tutorial's finished project, which the Arduino IDE lists
under **File › Examples › U8G2GL**. Nothing in an example folder is written by
hand. `node scripts/examples.mjs` writes each part from the thing it must agree
with:

| In the example | Comes from |
|---|---|
| The project, `src/u8g2gl/` | The scenario's finished project, `test/scenarios/<scenario>/project/` |
| `src/u8g2gl/generated/` | What the CLI generates from that project now |
| The sketch, `<name>.ino` | The starter `init --arduino` writes, with the tutorial's board blocks in place |
| `platformio.ini` | The environment `init --platformio` writes, building the same sketch |

So a tutorial, its scenario and its example can't say different things.
`node scripts/examples.mjs --check` runs in CI. It fails, naming the file, when
any of them has moved without the others. To fix it, build the CLI
(`cd cli && npm run build`), run `node scripts/examples.mjs`, and commit the
result with the change that caused it.

CI also compiles every example for an ESP32, with `arduino-cli` from the library
ZIP and with PlatformIO against the checkout's runtime. Either fails on an error,
or on a compiler warning that isn't from U8g2 or the ESP32 core. The list is the
folder itself, so a new example is compiled without being added anywhere.
[RELEASING.md](../RELEASING.md#compiling-the-examples) says how to run the same
checks by hand.

The generated code is committed with the version `0.0.0-golden`, as the
scenarios' is, so a CLI release doesn't rewrite every example. The library ZIP
carries the real version. The comment at the top of each sketch is in
`scripts/examples.mjs`, and [`examples/README.md`](../../examples/README.md) is
the one file there written by hand.

Examples 5 to 10 have no tutorial: they show the controls, the gauges, the charts and an icon
menu. Their projects
and sketches come from [`test/samples/`](../../test/samples/README.md) in the same
way.

## Images

A shot is saved as `docs/tutorials/img/<scenario>/<nn>-<anchor>.png`. `nn` is the
anchor's place among its scenario's anchors, counting from `01`. Renaming,
adding or removing an anchor renumbers the images after it, so regenerate them
and update the tutorial's image links in the same change.

Every shot is taken the same way, so that two runs on one machine save identical
bytes:

- the suite's 1400×820 viewport, at one image pixel per CSS pixel;
- the light colour scheme, pinned (the designer is dark throughout, ui_spec §8);
- CSS animations finished, transitions cut, no text caret and Monaco's cursor
  hidden;
- the mouse parked in the window's bottom right corner, so no control shows its
  tooltip or its hover look;
- taken only once the designer has settled: no editor build in flight, and the
  canvas not stale.

Parking the mouse presses nothing, and waiting to settle only reads the page, so
a run with shots on makes the same edits as a run without. The shot is kept only when two screenshots in a row
agree.

Chromium's default rasteriser can shift a few anti-aliased pixels from run to
run, so a shot run launches the scenarios' Chromium with software,
single-threaded raster flags (`designer/playwright.config.ts`, set only when
`U8G2GL_TUTORIAL_SHOTS=1`; normal runs and CI don't get them). With them, two
runs of a scenario save byte-identical images.

A canvas in live mode with something moving, such as a scrolling label, has no
fixed phase. Anchor that step after the canvas is frozen (the end state freezes
it), or after a step that shows nothing moving.

## Step vignettes

A step's main image shows its result. Its **vignettes** show the controls used
to get there: a small crop of the panel or toolbar round one control, with the
control outlined.

The steps take them, not the scenario. With shots on, each step in
`designer/e2e/support/scenario-steps.ts` photographs the control it is about to
use, just before using it. For a field, that is after the value is typed or
chosen, so the vignette shows it. For a drag on the canvas it is the point
pressed, such as an arc's handle. The outline is CSS applied to that one
screenshot only, so nothing a later shot sees is touched, and a step takes
exactly the same actions with shots on or off. The vignettes taken between one
anchor and the next belong to the next anchor. They are saved beside its shot as
`img/<scenario>/<anchor>.v<N>.png`, numbered from 1 in the order taken. They are
taken under the same fixed conditions as a shot, so two runs save the same
bytes.

Every step takes one, so a run takes far more than a tutorial shows. **A run
keeps only the vignettes a tutorial references**, and removes each anchor's old
ones first, so the folder holds exactly what the tutorials use. To choose
vignettes while writing, run with `U8G2GL_TUTORIAL_VIGNETTES=all` beside the
shots flag, which keeps every one. Pick from those, reference them, then run
again without it to prune the rest.

In a tutorial, put a row of two to four vignettes under a step's **How**, and
only where the control isn't obvious from the step's main image and its text.
Show each one at 240 pixels wide, linked to the full image, with alt text that
names the control:

```markdown
<a href="img/smoke/add-label.v2.png"><img src="img/smoke/add-label.v2.png" width="240" alt="1. The Label item in the Add panel, outlined"></a>
```

Vignette numbers follow the steps a scenario takes, so a change to a step
helper or to the scenario between two anchors renumbers that anchor's
vignettes. So can a change to a panel's text or layout: a control that is used
without a click gets no vignette while it is scrolled out of its panel, so one
that comes into view adds a vignette. Re-check the rows after either.

## Regenerating the shots

From `designer/`, with the CLI and the end-to-end designer build in place (see
`designer/e2e/scenarios/README.md`):

```sh
U8G2GL_TUTORIAL_SHOTS=1 node ../scripts/with-toolchain.mjs npx playwright test --config playwright.config.ts --project=scenarios smoke
```

This rewrites that scenario's images, and the vignettes its tutorial references
(see [Step vignettes](#step-vignettes) for choosing new ones). Leave off the
scenario name to rewrite all of them. Look at every changed image before committing it. An image that
changed without a reason in the change is a bug, just like a moved golden.
Commit the images with the tutorial that uses them.

## The check

`scripts/check-tutorial-anchors.mjs` runs first in `npm run test:scenarios`,
after its own tests (`scripts/check-tutorial-anchors.test.mjs`). It fails when:

- a marker names a scenario or anchor that doesn't exist, is marked twice, is
  malformed, or its image isn't there;
- **any** anchor of a scenario that has a tutorial isn't marked in it;
- an anchor id is not a literal, is malformed or appears twice, or a scenario's
  `initProject` name is not its file's name;
- an image in a scenario's folder isn't any anchor's shot, which happens when an
  anchor is renamed or removed;
- a vignette a tutorial references isn't in the folder, isn't of an anchor the
  scenario has, or sits outside that anchor's step;
- a vignette in the folder isn't referenced by any tutorial: a run with
  `U8G2GL_TUTORIAL_VIGNETTES=all` left it, and a run without that flag removes it.

A scenario with no tutorial yet can carry anchors freely. The check pairs both
ways only once a tutorial marks one of its steps.
