# Contributing to U8G2GL

Thank you for wanting to help. This page takes you from a clone to a merged
change: reporting a problem, setting up, testing, and what a pull request needs.

## Report a bug or suggest something

In the designer, **Feedback** opens a form with your version filled in. Or
[open an issue](https://github.com/cblabs-org/u8g2gl/issues/new/choose). For a bug,
these make it quick to find:

- what you did, what happened, and what you expected;
- the smallest project that shows it: `u8g2gl.xml`, `globals.xml` and the screen;
- your display, as U8g2 names it, such as `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`;
- what `u8g2gl --version` prints, and your board if it happens on one.

Remove Wi-Fi passwords and keys from a sketch before you paste it.

## Before you write code

A fix or a documentation change can go straight to a pull request. **Open an
issue first** for any of these, so that nobody builds something that can't be
merged:

- a new element, or a new attribute or file in the XML format. Projects depend on
  the format once it is out, so additions are deliberate;
- a change to the runtime's public C++ API, or to the shape of generated code;
- a new dependency.

The [design spec](docs/design_spec.md) says how things work and why. If your
change makes it wrong, update it in the same pull request.

## Set up

You need git, Node 22.12 or newer, CMake 3.16 or newer, and a C++17 compiler.
You don't need a board.

```bash
git clone https://github.com/cblabs-org/u8g2gl.git
```

```bash
cd u8g2gl
```

```bash
git submodule update --init --checkout extern/u8g2
```

Name `extern/u8g2` as shown. The other submodules hold instructions for coding
agents, one of them is private, and nothing builds against them.

Then set up the part you want to change:

| Part | Folder | Set up |
|---|---|---|
| **Runtime**: the C++ library | `src/` | `cmake -B build && cmake --build build` |
| **CLI and generator** | `cli/` | `cd cli && npm ci && npm run build` |
| **Designer** | `designer/` | The CLI, then [the designer's own steps](#the-designer) |

The first `cmake` run downloads GoogleTest.

### The designer

The designer draws with a WebAssembly build of the runtime, made with U8G2GL's own
copy of Emscripten. With the CLI built, install that copy. It asks first and gives
the size: about 1.3 GB, in your user cache folder.

```bash
node cli/dist/node/cli.js toolchain install
```

Build the renderer, then the designer:

```bash
npm run build:wasm
```

```bash
(cd designer && npm ci && npm run build)
```

To use your build in place of the released one, make `u8g2gl` run it. This lasts for
one terminal session; in another terminal, run it again from the clone:

```bash
alias u8g2gl="node $PWD/cli/dist/node/cli.js"
```

## Test your change

Run the tests for the part you changed. CI runs the rest on your pull request.

| You changed | Run |
|---|---|
| The runtime | `cmake --build build && (cd build && ctest --output-on-failure)` |
| How the runtime draws | Also `npm run build:wasm && node --test wasm/test/*.test.mjs`, which checks the designer's canvas |
| The CLI or generator | `(cd cli && npm test && npm run lint)` |
| The designer | `(cd designer && npm run test:unit)`, then the end-to-end tests in [Testing](docs/testing.md) |
| The reference | `node scripts/gen-reference.mjs --check && node --test scripts/gen-reference.test.mjs` |
| A tutorial | `node scripts/check-tutorial-anchors.mjs && node scripts/examples.mjs --check` |

Run one suite at a time. Two at once slow each other down until a wait times
out, which looks like a failure and isn't one.

A fix comes with a test that fails without it. [Testing](docs/testing.md)
describes every kind of test and what each one proves.

### Files you don't edit by hand

These are written by a script. Change the source, run the script and commit both.

| Files | Come from | Written by |
|---|---|---|
| `docs/reference/elements/` | The manifests beside each class in `src/` | `node scripts/gen-reference.mjs` |
| `examples/0*/` | The tutorials and the projects their tests build | `node scripts/examples.mjs` |
| `test/cpp_guide/` | The samples on [Customise with C++](docs/reference/customising-with-cpp.md) | `node scripts/extract-cpp-guide.mjs` |
| `test/compatibility/generated/` | The project beside it, only when a break in [compatibility](docs/reference/compatibility.md) is allowed | `node cli/dist/node/cli.js generate test/compatibility` |
| `docs/tutorials/img/` | A run of the scenario tests | [Regenerating the shots](docs/tutorials/README.md#regenerating-the-shots) |

The `node` scripts need the CLI built first.

## House rules

The full [coding standards](.agents/skills/u8g2gl-standards/SKILL.md) cover C++
and TypeScript. These are the ones that most often send a change back:

- **The runtime never allocates memory.** No `new`, no `malloc`, no `String`, no
  `std::function` member. Sizes are fixed when the code is compiled.
- **RAM matters more than flash.** Many of the boards this runs on have little of
  it. If a change adds bytes to every label or every screen, say how many.
- **Pay only for what you use.** A feature no screen uses shouldn't reach the
  firmware. [Optional features](docs/reference/optional-features.md) lists how
  that works today.
- **No compiler warnings.**
- **Every setter that changes what is drawn calls `mark_dirty()`.** Without it the
  display stays as it was until something else redraws it.
- **The same project always generates the same C++.** No timestamps, no
  unsorted lists.
- **Comments say why.** Runtime files carry a header block and a summary of each
  public symbol, which `node scripts/check-source-headers.mjs` checks.
- **The designer can do everything the XML can.** A new attribute needs its
  control in the designer too.

Text for people, in the docs or the designer, follows the
[brand guidelines](docs/brand/brand-guidelines.md#2-positioning-and-voice):
plain, exact, British spelling.

## Open a pull request

1. **For a fix, branch from `main` and open the pull request against `main`. For
   a new feature, use `next` for both.** A pull request into `next` gets no CI of
   its own: run the tests locally, and CI runs once it has merged.
2. **Keep it to one thing.** Say what changes for someone using U8G2GL, how you
   tested it, and what you couldn't test. "Not run on a board" is useful to know.
3. **Raise the version if what ships changes.** Not in a pull request into
   `next`, which already carries its release's version. In one into `main`, the
   runtime and the CLI each have their own. Raise the last number by one, once
   per pull request; a runtime change raises both. [The versioning policy](.agents/rules/03-versioning.md)
   has the details, and it's fine to ask for help with it in the pull request.
   Docs and tests alone raise nothing.
4. **Add a line to the [`ChangeLog`](ChangeLog)** when you raise a version.
5. **Into `main`, wait for CI to go green.** A pull request that only touches
   documentation skips the slow jobs.

The maintainer reviews and merges, always with a merge commit, never a squash.

### If you use a coding agent

That's welcome; much of U8G2GL is written that way. Point it at `.agents/rules/`
and the coding standards. Read what it wrote before you send it: you are the
author, and you answer the review.

## Licence

U8G2GL is [MIT licensed](LICENSE), and what you contribute is under the same
licence. Only send work that is yours to give. If you include someone else's code,
font or image, name it and its licence in the pull request so it can be checked
and listed in the [third-party notices](THIRD-PARTY-NOTICES.md).

## A bug in U8g2?

U8G2GL draws through [U8g2](https://github.com/olikraus/u8g2). If a plain U8g2
sketch shows the same fault on your display, report it
[to U8g2](https://github.com/olikraus/u8g2/issues). If only U8G2GL shows it, it's
ours.
