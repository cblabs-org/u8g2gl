# CLI reference

`u8g2gl` is U8G2GL's command-line tool. It starts a project, validates it,
generates the C++ your firmware compiles, serves the designer, and answers
questions about U8G2's displays. This page covers every command and every
option. For why the tool behaves as it does, follow the links to the
[design spec](../design_spec.md).

Run it with `npx u8g2gl`, or install it once with
`npm install -g u8g2gl` and type `u8g2gl`. In a project with its own
`package.json`, `npm install -D u8g2gl` keeps everyone on one version. The examples below are real runs. Long output is trimmed where
marked `…`, and home-directory paths and session tokens are shortened.

| Command | What it is for |
|---|---|
| [`init`](#u8g2gl-init) | Start a new project |
| [`design`](#u8g2gl-design) | Open a project in the designer, in your browser |
| [`validate`](#u8g2gl-validate) | Check a project and report every problem |
| [`generate`](#u8g2gl-generate) | Validate, then write the generated C++ |
| [`render`](#u8g2gl-render) | Draw a project's screens to PNG files |
| [`elements`](#u8g2gl-elements) | What a screen can hold, and what each element takes |
| [`fonts`](#u8g2gl-fonts) | U8G2's built-in fonts, by height and character set |
| [`find`](#u8g2gl-find) | Search U8G2's displays by name or by constraint |
| [`catalogue`](#u8g2gl-catalogue) | Summarise every display U8G2 supports |
| [`display`](#u8g2gl-display) | One display's record, or the board code that constructs it |
| [`toolchain`](#u8g2gl-toolchain) | Show, locate or install the Emscripten the designer builds with |
| [`agent-guide`](#u8g2gl-agent-guide) | Print the guide a coding agent follows |
| [`skill`](#u8g2gl-skill) | Install the skill that sends a coding agent to that guide |

```
u8g2gl [global options] <command> [command options]
```

## Global options

These work with every command and may appear anywhere on the command line.

| Option | Effect |
|---|---|
| `--json` | Print one JSON object on stdout and nothing else there, for scripts, CI and agents. See [JSON output](#json-output-and-diagnostics). |
| `--no-color` | No ANSI colour. Colour is also off when stdout is not a terminal, under `--json`, or when `NO_COLOR` is set. |
| `--version`, `-v` | Print the CLI's version and exit. With `--json`, `{ "version" }`. |
| `--help`, `-h` | Print the usage summary and exit. With `--json`, `{ "usage" }`, the same text. |

```console
$ u8g2gl --version
<version>
```

If you run the CLI from a source checkout, build it again after you update the
checkout. A build made from another version refuses every command, exit status
1, and says to run `npm run build` in `cli/`. `--help` and `--version` still
work, and `--version` adds a warning. An installed CLI is never checked.

### Exit status

Every command uses the same scheme:

| Status | Meaning |
|---|---|
| `0` | Done. |
| `1` | The project or the work failed: the project has errors, `generate --check` found stale files, a file could not be written, or a name you gave (a display, a screen, a new project's `--name`) is not there or cannot be used. |
| `2` | The command was used wrongly, whatever the project: an unknown command, a misspelt option, a value it cannot read, a missing argument, or one it does not take. Every command refuses these rather than ignoring them. |

### JSON output and diagnostics

Under `--json` every command prints one object on stdout, whether it worked or
not. Anything else it has to say goes to stderr. Each command's own fields are
in its section below; a `?` marks one that is not always there. **A field with
nothing to say is left out:** it is never `null` or an empty text. An empty list
means none.

A command that fails always says why in `diagnostics`, with `errors` and
`warnings` counts. The commands that check a project (`init`, `validate`,
`generate`, `render`) have the three when they succeed too, since there may be
warnings. Each diagnostic is:

```json
{ "code": "U8G2GL_…", "severity": "error", "file": "screens/screen_main.xml",
  "line": 4, "column": 9, "message": "…", "suggestions": ["…"],
  "help": "https://u8g2gl.com/help#…" }
```

| Field | What it holds |
|---|---|
| `code` | Which problem it is. Branch on this: a code never changes. |
| `severity` | `error` or `warning`. |
| `file`, `line`, `column` | Where it is, both numbers from 1. All three are absent when the problem is in no file, such as a misspelt option. |
| `message` | What is wrong, in words that may change. |
| `suggestions` | What you may have meant, nearest first. Absent when there is nothing to offer. |
| `help` | The address of the code's entry in [Messages explained](messages.md), which says what the problem means and how to fix it. |

A usage error is `{ "diagnostics", "errors", "warnings" }` from every command,
with the one code `U8G2GL_USAGE` and exit status 2. No other problem has that
code or that status.

New fields may appear in any object, so ignore the ones you do not know. What
will not change is in [Compatibility](compatibility.md#your-scripts). See design spec
[§15](../design_spec.md#15-diagnostics--developer-experience) and
[§15.3](../design_spec.md#153-every-command-is-machine-readable--d-16).

Without `--json`, the same address ends a problem, as `= more: https://…`. Each
code's is printed once in a run, on the first problem that has it. A problem that
suggests a fix (`= did you mean …`) has none, and neither has a usage error.

### Environment variables

| Variable | Read by | Effect |
|---|---|---|
| `NO_COLOR` | every command | Set to anything to turn colour off. |
| `U8G2GL_EDITOR` | `design` | The editor the designer's **Open in editor** starts, such as `code` or `subl --wait`. `--editor` overrides it. |
| `U8G2GL_TOOLCHAIN` | `design`, `toolchain` | `managed` (the default) or `path`: which Emscripten to use. `--toolchain` overrides it. Any other value is a usage error. |
| `CLAUDE_CONFIG_DIR` | `skill` | Where Claude Code keeps its own folder, in place of `~/.claude`. `skill install --for claude --global` writes to its `skills/`. |
| `XDG_CACHE_HOME` (Linux), `LOCALAPPDATA` (Windows) | `toolchain`, `design` | Where the managed Emscripten is installed: `$XDG_CACHE_HOME/u8g2gl` (else `~/.cache/u8g2gl`), `%LOCALAPPDATA%\u8g2gl`, or on macOS `~/Library/Caches/u8g2gl`. |
| `PATH` | `toolchain`, `design` | Searched for `em++` only when the `path` toolchain is asked for. |

## `u8g2gl init`

Starts a new project: three files that validate as they stand, at the
folder's root, or inside an Arduino sketch or a PlatformIO project.

```
u8g2gl init [dir] [--name <name>] [--display <setup>] [--arduino | --platformio]
```

| Option | Default | Effect |
|---|---|---|
| `dir` | `.` | The folder to write into. It is created if it does not exist. |
| `--name <name>` | the folder's name, made valid (lower case, other characters `_`) | The project's name. |
| `--display <setup>` | none | The target's display, a U8G2 setup name as [`display`](#u8g2gl-display) takes it. Without it, choose the display in the designer's picker. Until a display is chosen, `validate` warns and `generate` refuses. |
| `--arduino` | off | An Arduino IDE sketch: `<dir>/<dir>.ino`, a complete starter, with the project in `<dir>/src/u8g2gl/`. The folder's name must be one the IDE opens as a sketch (letters, digits, `_`, `-`, `.`). |
| `--platformio` | off | A PlatformIO project: `platformio.ini` (ESP32 on the pinned pioarduino platform, U8G2GL in `lib_deps`, at the runtime release the CLI was published beside, or following the repository when the CLI runs from a checkout), `src/main.cpp`, the same starter, and the project in `src/u8g2gl/`. Not with `--arduino`. |

`init` writes `u8g2gl.xml` (one target, `main`), `globals.xml` (one font) and
`screens/screen_main.xml` (an empty screen). It never overwrites anything: a
folder that already holds `u8g2gl.xml` or `src/u8g2gl/u8g2gl.xml`, or any file
init would write, is refused and nothing is written.

### Sketch layouts: `--arduino` and `--platformio`

The Arduino IDE compiles a sketch's root and everything under its `src/`, with
no include path of the sketch's own; PlatformIO compiles `src/`. So both
layouts put the project in `src/u8g2gl/`, and its generated code lands in
`src/u8g2gl/generated/`. Generated code and widget classes include each other
by relative paths, so neither build needs a flag.

```
MyBoard/                         pio-board/
  MyBoard.ino                      platformio.ini
  src/u8g2gl/                      src/main.cpp
    u8g2gl.xml                     src/u8g2gl/
    globals.xml                      u8g2gl.xml
    screens/screen_main.xml          globals.xml
    generated/   (u8g2gl generate)   screens/screen_main.xml
    widgets/     (New widget…)       generated/   (u8g2gl generate)
```

The starter is the code [`display --snippet`](#u8g2gl-display) prints, with
`ui.hpp` included by its path (`"src/u8g2gl/generated/ui.hpp"` from the `.ino`,
`"u8g2gl/generated/ui.hpp"` from `main.cpp`). It includes `<u8g2gl.h>` before
`ui.hpp`: the Arduino IDE picks a sketch's libraries from the headers the
sketch includes, matched against the headers at the root of each library's
`src/`, and `u8g2gl.h` is U8G2GL's. Before both comes the project's own
`u8g2gl_generated_config.h`, so its sizes are set before the library's
defaults. The `__has_include` round it keeps it out until the IDE has found the
library, which that header needs. Without `--display`, the starter constructs
`FILL_IN_DISPLAY`, which stops the build by name until you paste the
constructor `display --snippet` prints. `init` writes the starter once and never
touches it again. An `.ino` starts with the two libraries to install, U8g2 and
U8G2GL, and where each comes from; for PlatformIO, `platformio.ini` lists them.

The hosted designer writes the same files from **New project in a folder…**, and
its **Download Arduino sketch** gives the project you have open in the
`--arduino` layout, generated code included.

Given the sketch folder, or run inside it, `design`, `validate` and `generate`
find `src/u8g2gl/` on their own ([below](#finding-the-project)).

**Exit status:** 0 when written; 1 when refused; 2 on a usage error.

**`--json`:** `{ "files": [{ "path", "action" }], "diagnostics", "errors",
"warnings", "project": { "dir", "name", "display"?, "layout" }, "next" }`.
`display` is absent without `--display`; `layout` is `plain`, `arduino` or
`platformio`. When refused, `files` is `[]`.

```console
$ u8g2gl init board --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C
Created U8G2GL project 'board' in board:
  created: u8g2gl.xml
  created: globals.xml
  created: screens/screen_main.xml

Target 'main' uses U8G2_SSD1306_128X64_NONAME_F_HW_I2C.
Next: u8g2gl design board

$ u8g2gl init board
u8g2gl init: 'board' is already a U8G2GL project: it has a u8g2gl.xml. init never overwrites.
```

```console
$ u8g2gl init MyBoard --arduino --display U8G2_SSD1306_128X64_NONAME_F_HW_I2C
Created U8G2GL project 'myboard' in MyBoard:
  created: src/u8g2gl/u8g2gl.xml
  created: src/u8g2gl/globals.xml
  created: src/u8g2gl/screens/screen_main.xml
  created: MyBoard.ino

Target 'main' uses U8G2_SSD1306_128X64_NONAME_F_HW_I2C.
Next: u8g2gl design MyBoard
Then: u8g2gl generate MyBoard, and open MyBoard.ino in the Arduino IDE.
```

```console
$ u8g2gl init board2 --json
{
  "files": [
    { "path": "u8g2gl.xml", "action": "created" },
    { "path": "globals.xml", "action": "created" },
    { "path": "screens/screen_main.xml", "action": "created" }
  ],
  "diagnostics": [],
  "errors": 0,
  "warnings": 0,
  "project": { "dir": "board2", "name": "board2", "layout": "plain" },
  "next": "u8g2gl design board2"
}
```

(JSON reflowed here; the CLI prints one key per line.)

## `u8g2gl design`

Serves a project to the designer: a browser editor with the XML beside a live,
pixel-exact canvas.

```
u8g2gl design [path] [--port <n>] [--no-open] [--editor <command>] [--toolchain <managed|path>]
```

| Option | Default | Effect |
|---|---|---|
| `path` | `.` ([how the project is found](#finding-the-project)) | The project directory, which must contain `u8g2gl.xml`. |
| `--port <n>` | 28264, or any free port if that is taken | The port to listen on, 0–65535; 0 is any free port. A port you name is never swapped for another: if it is taken, the command fails. |
| `--no-open` | opens the browser | Print the URL without opening a browser. |
| `--editor <command>` | `U8G2GL_EDITOR`, else the app your system associates with the file | The editor **Open in editor** starts, such as `code` or `'subl --wait'`. `code`, `code-insiders` and `cursor` are opened at the line. |
| `--toolchain <managed\|path>` | `U8G2GL_TOOLCHAIN`, else `managed` | The Emscripten this session builds with. See [`toolchain`](#u8g2gl-toolchain). |

The server listens on `127.0.0.1` only. The URL it prints carries a session
token, and requests without the token are refused. While it runs, the server
keeps `.u8g2gl-design.lock` (which holds the token) at the project root. Add
that file to your `.gitignore`: `design` warns you if git would offer it for
commit. Running `design` a second time on the same project attaches to the
running server and prints its URL, so a lost tab is one command away. Ctrl-C
stops the server and removes the lock.

Your browser remembers how you arranged the designer's panels, and its other
view settings, by the server's address, port included. That is why `design`
uses the same port each time. A second project open at once gets another port, so
its designer starts with the default arrangement. To have it remembered there
too, give that project a `--port` of its own.

**Generate**, in the designer's side bar and its **File** menu, writes what
[`u8g2gl generate`](#u8g2gl-generate) writes for the first target, byte for
byte, into the project's output directory. It saves your edits first. The status
bar says how many files it wrote, and **Output** what became of each. It is stricter than the command: it
writes nothing if a file in its way has no `GENERATED` header, and names the
file; and it refuses an output directory that a symlink takes outside the
project, or that is in `.git` or `node_modules`. For another target, `--out` or
`--check`, and in scripts and CI, use the command.

**Exit status:** 0 when stopped by Ctrl-C or after attaching; 1 when the folder
is not a project or the server cannot start; 2 on a usage error.

**`--json`:** `{ "url", "port", "pid", "attached" }`, on one line, so you can
read it while the server runs.

```console
$ u8g2gl design board --no-open --port 5430
u8g2gl design · …/board
  → http://127.0.0.1:5430/?token=9c97…4789
  Ctrl-C to stop.
```

```console
$ u8g2gl design board --no-open --port 5431 --json
{"url":"http://127.0.0.1:5431/?token=b14f…60c3","port":5431,"pid":3758,"attached":false}

$ u8g2gl design empty-dir --json
{
  "diagnostics": [
    {
      "code": "U8G2GL_MISSING_FILE",
      "severity": "error",
      "file": "u8g2gl.xml",
      "line": 1,
      "column": 1,
      "message": "'empty-dir' is not a U8G2GL project: it has no u8g2gl.xml. Start one with: u8g2gl init empty-dir",
      "help": "https://u8g2gl.com/help#missing_file"
    }
  ],
  "errors": 1,
  "warnings": 0
}
```

### How `design` and `toolchain` relate

The designer draws the built-in elements without any compiler. For your
project's **own** C++ widgets, and for the **Run** test (the generated
firmware run frame by frame against the canvas), it compiles C++ to
WebAssembly with [Emscripten](https://emscripten.org/), at exactly the
version the CLI pins. `design --toolchain` and `U8G2GL_TOOLCHAIN` choose which
Emscripten that is, the same way `toolchain status` reports it. If there is
none, the designer offers to install it after showing the size, source and
destination. `u8g2gl toolchain install` does the same from a terminal.

### Finding the project

`design`, `validate`, `generate` and `render` use the folder you name, or the
current one with no `path`, when it has a `u8g2gl.xml`. When it has none but has
`src/u8g2gl/u8g2gl.xml`, as a sketch from `init --arduino` or `--platformio`
does, they use that folder and say so in one line on stderr (so `--json` output
is still one object):

```console
$ u8g2gl generate MyBoard
Using the U8G2GL project in MyBoard/src/u8g2gl/ (there is no u8g2gl.xml in MyBoard).
Generated 8 firmware file(s) in MyBoard/src/u8g2gl/generated for target 'main':
…

$ cd MyBoard && u8g2gl generate
Using the U8G2GL project in src/u8g2gl/ (there is no u8g2gl.xml here).
Generated 8 firmware file(s) in src/u8g2gl/generated for target 'main':
…
```

A folder with neither is refused, and so is a path that does not exist. A path
to a file is used as it is.

## `u8g2gl validate`

Checks a project, or one XML file, and reports every problem with its file,
line, column and code.

```
u8g2gl validate [path] [--fix-names]
```

| Option | Default | Effect |
|---|---|---|
| `path` | `.` ([how the project is found](#finding-the-project)) | A project directory, or a single XML file. |
| `--fix-names` | off | Give every unnamed element a generated name, write the names into the source files, then validate again. |

Every element needs a name, because names become identifiers in the generated
C++ and the build never invents them (design spec
[§13.4](../design_spec.md#134-identifier-mangling)). `validate` runs exactly
the checks `generate` does, with one difference: a construct that `generate`
cannot build yet is a warning here and an error there. Geometry is checked
against the first target's display, and the last lines name that target.

An unknown option or a second path is a usage error, so a misspelt
`--fix-names` is refused rather than passing without fixing anything:

```console
$ u8g2gl validate board --fixnames
Error: Unknown option for validate: --fixnames
Run 'u8g2gl --help' for validate's options.
```

**Exit status:** 0 when there are no errors (warnings allowed); 1 on any error
or a missing path; 2 on a usage error.

**`--json`:** `{ "diagnostics", "errors", "warnings", "target"?,
"fixedNames"? }`. `target` (`{ "name", "setup", "display": { "width",
"height" } }`) is present when the project declares a target. `fixedNames`
(`[{ "file", "names" }]`) is present with `--fix-names`.

```console
$ u8g2gl validate board
Geometry checked against target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C, 128x64); 'generate --target' checks the target it builds.
Validation passed: 0 errors, 0 warnings.
```

The same project with an unnamed label added to its screen:

```console
$ u8g2gl validate bad
error: screens/screen_main.xml:4:9
   Element <u8g2gl_label> is missing a required 'name' attribute. Add an explicit name, or run 'u8g2gl validate --fix-names' to write generated names into the source.
   |
 4 |         <u8g2gl_label x="4" y="4" text="Hello" font="u8g2_font_6x10_tr" />
   |         ^^^^^^^^^^^^
   = more: https://u8g2gl.com/help#missing_name

Geometry checked against target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C, 128x64); 'generate --target' checks the target it builds.
Validation failed: 1 error(s), 0 warning(s).

$ u8g2gl validate bad --fix-names
Wrote 1 generated name(s) into 1 file(s):
  screens/screen_main.xml: label_0

error: screens/screen_main.xml:4:9
   <u8g2gl_label> 'label_0' has no 'width': it is not written, no anchor settles it, and no binding supplies it (bind_width). Every element must end up fully sized.
…
Validation failed: 2 error(s), 0 warning(s).
```

```console
$ u8g2gl validate board --json
{
  "diagnostics": [],
  "errors": 0,
  "warnings": 0,
  "target": {
    "name": "main",
    "setup": "U8G2_SSD1306_128X64_NONAME_F_HW_I2C",
    "display": { "width": 128, "height": 64 }
  }
}
```

## `u8g2gl generate`

Validates a project, then writes the C++ your firmware compiles, and reports
what it costs.

```
u8g2gl generate [path] [--target <name>] [--out <dir>] [--check] [--target-kind <firmware|editor>]
```

| Option | Default | Effect |
|---|---|---|
| `path` | `.` ([how the project is found](#finding-the-project)) | The project directory. |
| `--target <name>` | the first `<target>` in `u8g2gl.xml` | The target to generate for. |
| `--out <dir>` | the project's `<output dir="…">`, else `generated/` in the project | The output directory. `--out` is relative to where you run the command; `<output dir>` is relative to the project. |
| `--check` | off | Write nothing, and exit 1 if any file would change. Use it in CI. |
| `--target-kind <firmware\|editor>` | `firmware` | `editor` writes the designer's class registry (`ui_editor_registry.cpp`) and scene description (`ui_scene.json`) instead of the firmware sources, by default into `<output dir>_editor`. You rarely need it: the designer runs it for you. |

`generate` is strict: any error means nothing is written. It writes only inside
the output directory, and deletes only files that carry its `GENERATED`
header, so your own files there are safe. The output is deterministic, so
commit it: an unchanged project regenerates to an empty diff, and
`generate --check` fails when the committed code is stale (design spec
[§13.9](../design_spec.md#139-determinism)). How the generated files reach your
build is in [§16](../design_spec.md#16-build-integration).

Every run ends with a report: the memory budget
([§18](../design_spec.md#18-memory-budget-reporting)), the generated capacities
([§18.1](../design_spec.md#181-capacity-reporting--d-21)), and what each element
was realised as. A cost the generator cannot know is shown as `unmeasured`,
with the reason, and is never estimated
([§1.3](../design_spec.md#13-honest-cost-statement)). When an element is an
object only because it has a C++ class, the report marks it `[object not needed]`
and a note at the end says what that costs.

The budget's `OPTIONAL FEATURES` section lists the parts of the runtime that are
in your firmware only if something uses them, says whether this design links
each one, and names what does: an element as `screen.name`, a style by its name.
It shows the first three causes and a count; `--json` has them all. It covers
the design only, since your C++ can link more. What each feature costs is in
[Optional features](optional-features.md).

A generated file you have edited is replaced like any other. A warning names it,
[`U8G2GL_EDITED_FILE_REPLACED`](messages.md#edited_file_replaced), and `--check`
gives the same warning before it happens. It does not change the exit status.

In the designer that [`design`](#u8g2gl-design) serves, **Generate** in the side
bar writes the same files, and asks before it replaces one you have edited. In
scripts and CI, use this command.

Like every command, `generate` refuses an unknown option rather than ignoring
a typo.

**Exit status:** 0 on success (with `--check`, only if nothing would change);
1 if refused, or with `--check` if any file would change; 2 on a usage error.

**`--json`:** `{ "files": [{ "path", "action" }], "diagnostics", "errors",
"warnings", "budget", "capacity", "realisation" }`. `action` is `created`,
`updated`, `unchanged` or `deleted`: what was done, or with `--check` what
would be done. When refused, `files` is `[]` and `budget`, `capacity` and
`realisation` are absent. Each cost figure in `budget` is either `{ "kind":
"measured", "bytes", "derivation" }` or `{ "kind": "unmeasured", "reason" }`,
so branch on `kind`. `budget.optionalFeatures` is `{ "scope", "reference",
"features" }`, where `features` always holds every feature as `{ "id", "name",
"linked", "causes" }`, some with a `"note"`. Each cause is `{ "kind", "name",
"reason", "file", "line", "column" }`, in document order, and `kind` is
`element`, `style` or `binding`. An `id` does not change; the prose may.
`capacity.entries` gives each figure as `{ "macro"?, "label", "value",
"ceiling"?, "names" }`: `macro` is its name in the generated header, for a
figure that is defined there.

```console
$ u8g2gl generate bad
Generated 8 firmware file(s) in bad/generated for target 'main':
  created: u8g2gl_generated_config.h
  created: ui.hpp
  created: ui_subjects.cpp
  created: ui_styles.cpp
  created: ui_fonts.cpp
  created: ui_images.cpp
  created: ui.cpp
  created: ui_screen_main.cpp

u8g2gl 1.0.0 — target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C 128x64)

  FLASH
    runtime core                          unmeasured
    …
  RAM (static)
    framebuffer (128x64)                  1024 bytes
    element objects (1)                   unmeasured
    …
  OPTIONAL FEATURES (code that is in your firmware only if something uses it)
    scrolling labels          not linked
    rounded shapes            not linked
    …
  CAPACITY (generated — see u8g2gl_generated_config.h)
    objects, busiest screen         1 / 254   main
    bindings, busiest object              0
    bindings, total                       0
    styles                                0

  REALISATION (what each element became, and why)
    screen 'main': 1 object(s), 0 element(s) as draw calls
      label_0                 u8g2gl_label          object     class_backed  [object not needed]
    1 object(s) and 0 draw-call element(s) across 1 screen(s).

  NOTE — objects nothing in the design needs:
    An element with a C++ class always becomes an object, which costs RAM, even when
    nothing in the design needs one and it could be drawn directly. The generator cannot
    save that RAM yet, so this report is not the least the design could cost.
    1 object(s) here are like that, marked [object not needed] above: label_0.
```

After the label's text is edited and the project is not regenerated:

```console
$ u8g2gl generate bad --check
Generated files in bad/generated are out of date (target 'main'):
  would update: ui_screen_main.cpp

u8g2gl 1.0.0 — target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C 128x64)
…
```

A misspelt option:

```console
$ u8g2gl generate bad --taget main
Error: Unknown option for generate: --taget
Run 'u8g2gl --help' for generate's options.

$ u8g2gl generate bad --taget main --json
{
  "diagnostics": [
    {
      "code": "U8G2GL_USAGE",
      "severity": "error",
      "message": "Unknown option for generate: --taget",
      "help": "https://u8g2gl.com/help#usage"
    }
  ],
  "errors": 1,
  "warnings": 0
}
```

## `u8g2gl render`

Draws a project's screens to PNG files, exactly as the designer's canvas shows
them. It needs no browser, no compiler and no network, so a script, a code
review or an AI agent can see a screen in well under a second.

Nothing has the focus in these pictures, as on the canvas, unless you ask with
`--focus`. A device highlights the first item of a screen's focus ring as soon as
the screen appears.

```
u8g2gl render [path] [--screen <name>] [--focus <element>] [--samples <set>] [--at <ms>] [--scale <n>] [--out <path>] [--target <name>]
```

| Option | Default | Effect |
|---|---|---|
| `path` | `.` ([how the project is found](#finding-the-project)) | The project directory. |
| `--screen <name>` | every screen | Draw only this screen, by its `name`. |
| `--focus <element>` | none | Draw one screen with the focus on this element, by its `name`: the screen whose focus ring has it, or the one `--screen` names. |
| `--samples <set>` | none | Draw with the sample set `samples/<set>.json`: its values, and its rows on the screens it has rows for. Without it, each subject has the value `globals.xml` declares, and lists have no rows. |
| `--at <ms>` | `0` | How long after the screen appears to draw it, in milliseconds, at most 600000 (ten minutes). |
| `--scale <n>` | `4` | How many image pixels each display pixel is, across and down: a whole number from 1 to 16. Nothing is smoothed. |
| `--out <path>` | `u8g2gl-render/` | Where to write, relative to where you run the command: a folder, which gets one `<screen>.png` for each screen, or one `.png` file when one screen is drawn. |
| `--target <name>` | the first `<target>` in `u8g2gl.xml` | The target to draw for. |

`render` runs the same checks as [`generate`](#u8g2gl-generate) and refuses what
it refuses, with the same messages. A target needs a display: choose one in the
designer's display picker, or write its `setup` in `u8g2gl.xml`
([`display`](#u8g2gl-display) and [`find`](#u8g2gl-find) help you pick). A sample
set that cannot be read is refused too. A value in it that does not fit the
project is a warning, and that value is left out.

**Your own C++.** An element drawn by a class you wrote is an empty box here,
because drawing it takes a compiler. `render` names each one. The designer draws
them once its [toolchain](#u8g2gl-toolchain) is installed.

**Focus.** `--focus` moves the focus as a device does, so the element has its
`focus_style`, or is inverted without one. A widget made of other elements draws
nothing itself, so it shows the focus only with a `focus_style` that has a
`border`. Nothing is pressed, so no value
changes. It is refused for an element that is not in the screen's `<focus_ring>`,
or that is hidden or disabled with the values being drawn. When several screens
have the name in their rings, add `--screen`.

**Time.** `--at` never reads your computer's clock. `render` draws the screen at
0 ms and then at every millisecond up to the one you ask for, as a device does
when it runs the screen each time something is due. So a scrolling label
and a clock are where a device has them that long after the screen appears. A clock starts at the value its subject has, and a scrolling
label waits a moment before it moves. A long time takes longer to draw: a second
or two for each minute on a busy screen.

**Files.** `render` replaces only PNG files that it made, which it marks, and
refuses to replace anything else or to write through a symbolic link. It checks
every file before it writes the first, and never deletes one. The same project
and options always give the same bytes.

**Exit status:** 0 when every image was written; 1 if refused; 2 on a usage
error, which includes one `.png` for several screens, and a `--focus` name that several
screens have.

**`--json`:**

```json
{ "target": "main", "samples": "morning_peak", "at": 0, "scale": 4,
  "screens": [
    { "name": "main", "source": "screens/screen_main.xml",
      "file": "u8g2gl-render/main.png", "action": "created",
      "width": 256, "height": 64,
      "elements": [
        { "name": "label_1", "tag": "u8g2gl_label",
          "rect": { "x": 0, "y": 0, "width": 200, "height": 10 },
          "status": "drawn" }
      ],
      "notes": [] }
  ],
  "diagnostics": [], "errors": 0, "warnings": 0 }
```

| Member | What it holds |
|---|---|
| `target` | The target drawn for. |
| `focus` | The element with the focus. Absent without `--focus`. |
| `samples` | The sample set. Absent without `--samples`. |
| `at`, `scale` | The time in milliseconds, and the scale. |
| `screens[].name`, `source` | The screen, and the project file it is in. |
| `screens[].file` | The image, relative to where the command ran. |
| `screens[].action` | `created`, `updated` or `unchanged`. |
| `screens[].width`, `height` | The display's size in pixels. The image is this times `scale`. |
| `screens[].elements` | Each element written in the screen, in the order drawn. A widget made of other elements is one entry. |
| `elements[].rect` | Where the element is, in display pixels from the top left, as the designer outlines it. It can reach past the display. Absent for an element with no size. |
| `elements[].status` | `drawn`; `hidden`, when the data hides it; or `placeholder`, when your own C++ draws all or part of it, so an empty box stands in. |
| `screens[].notes` | Sentences about what the image does not show as a device would: boxes in place of your own C++, a font that could not be loaded, or rows that were not applied. |

When refused, `screens` is `[]`, `errors` is not 0, and the other members before
`diagnostics` are absent.

```console
$ u8g2gl render examples/02_DeparturesBoard/src/u8g2gl --samples morning_peak
Drew 1 screen(s) for target 'main' at 0 ms, with the sample set 'morning_peak':
  created: u8g2gl-render/main.png (screen 'main', 256x64, image 1024x256)
```

## `u8g2gl elements`

Says what you can write, from the installed package: the same facts as
[the element pages](elements/README.md), with no manual open.

```
u8g2gl elements [name]
```

With no name it lists every element a screen can hold, then the other things
you write: events, conditions and the focus ring in a screen, a widget's file
(`widgets`), a set of sample values (`samples`), the sections of `globals.xml`,
and those of `u8g2gl.xml`. With a name it gives that one's
attributes, each with its type, its default or that it is required, and what it
does; the bindings and events it takes; what may go inside it; and a short
example that validates. A name is an element (`u8g2gl_label`), a section
(`subjects`) or any tag in one (`event_cb`).

Run it in a project's folder ([how the project is found](#finding-the-project))
and it includes the project's own widgets, with their properties. The example
of a widget is the first place your screens use it.

**Exit status:** 0; 1 for a name nothing has, with the nearest ones; 2 on a
usage error.

**`--json`:** without a name,
`{ "elements": [{ "name", "origin", "description" }], "parts": [{ "name", "file", "description", "tags" }] }`,
where `origin` is `framework`, or `project` for your own widgets. With a name,
`{ "element": { … } }`, or `{ "parts": [ … ] }` for something that is not an
element: a tag can be in two sections, as `<string>` is.

```console
$ u8g2gl elements progres_bar
Error: Nothing is named 'progres_bar'. Did you mean: u8g2gl_progress_bar?
```

## `u8g2gl fonts`

Lists the fonts built into U8G2, so that you can choose one that fits.

```
u8g2gl fonts [--height <px>|<min>-<max>] [--charset <name>]
```

| Option | Default | Effect |
|---|---|---|
| `--height <px>` | any | Only fonts this tall, or in a range such as `8-12`. |
| `--charset <name>` | any | Only fonts with this character set: `full` (characters 32 to 255, with accents and `°`), `reduced` (ASCII only), `uppercase`, `numbers` or `extended`, or one such as `greek` or `cyrillic`. A wrong name lists them all. |

With neither option it shows a short list of good fonts to start with. `--json`
always gives every match.

**Height** is in pixels, from the top of the font's tallest character to the
bottom of its lowest. A label at least that tall cuts none of them off. The number
in a font's name is often smaller: `u8g2_font_logisoso24_tn` is 29 pixels tall.

**Fixed width** says whether every character is equally wide. It is measured from the
font, because the name often does not say. The character set does come from the name,
and is not guessed when the name does not say.

**`--json`:** `{ "fonts": [{ "name", "height", "charset"?, "fixedWidth", "large" }] }`.
`charset` is absent when the name does not say. `fixedWidth` is `true` or `false`. `large` marks a font that needs
`U8G2_USE_LARGE_FONTS` defined in your build.

```console
$ u8g2gl fonts --height 10 --charset full
8 font(s):

Height  Font                        Character set  Fixed width
10      u8g2_font_6x10_mf           full           yes
10      u8g2_font_6x10_tf           full           yes
…
```

## `u8g2gl find`

Searches U8G2's display catalogue. It has three modes.

```
u8g2gl find <query>                                   identify: free-text search
u8g2gl find [constraints…]                            source: displays meeting every constraint
u8g2gl find --compare <setup1> <setup2> [<setup>…]    compare: the fields that differ
```

| Option | Effect |
|---|---|
| `--compare` | Compare mode: the setups that follow are compared field by field. At least two are needed. |
| `--min-width <pixels>` | Source mode: at least this wide. |
| `--max-width <pixels>` | Source mode: at most this wide. |
| `--height <pixels>` | Source mode: exactly this high. |
| `--bus <i2c\|spi\|parallel>` | Source mode: this bus family. |
| `--max-framebuffer <bytes>` | Source mode: a full framebuffer no larger than this. |
| `--controller-family <name>` | Source mode: controllers starting with this, such as `SSD13`. |
| `--fits <board\|bytes>` | Source mode: rate each display's framebuffer against this much SRAM. Takes a board (`esp32dev`, `esp32`, `esp8266`, `uno`, `atmega328p`, `mega`, `atmega2560`, `rp2040`, `pico`, `stm32f103`, `bluepill`) or a size (`532480`, `520kb`, `1mb`). |

Any constraint selects source mode. There are no defaults: a constraint you
leave out does not filter anything. In identify mode, a controller, a `WxH`
size and a bus family (`i2c`, `spi`, `parallel`) named in the query narrow
the result to displays that have them; the other words only rank it. A
misspelt controller is matched to the nearest one, and the output says so.

`find` refuses what it cannot read: an unknown option, a constraint with no
value, a `--bus` other than `i2c`, `spi` or `parallel`, a `--fits` that is
neither a board nor a size, a width, height or framebuffer that is not a whole
number above zero, a query together with constraints, and `--compare` together
with a constraint. Each is a usage error. In compare mode, a setup that is not
in the catalogue is refused as [`display`](#u8g2gl-display) refuses one, with
the nearest names, and nothing is compared.

**Exit status:** 0 when the search ran, even when nothing matched; 1 when a
`--compare` setup is not in the catalogue; 2 on a usage error, including no
query in identify mode and fewer than two setups in compare mode.

**`--json`:** identify and source modes print `{ "displays": [ … ] }`, each the
record [`display --json`](#u8g2gl-display) gives. Compare mode prints
`{ "setups", "displays", "differences" }`. When a setup is not found, it prints
`{ "setups", "notFound" }` and a `U8G2GL_UNKNOWN_DISPLAY` for each, with
`suggestions`.

```console
$ u8g2gl find "SSD1306 128x64 i2c"
Found 9 matching displays:

  U8G2_SSD1306_128X64_ALT0_F_2ND_HW_I2C    128x64  I2C (2nd_hardware)
  U8G2_SSD1306_128X64_ALT0_F_HW_I2C        128x64  I2C (hardware)
  U8G2_SSD1306_128X64_ALT0_F_SW_I2C        128x64  I2C (software)
  U8G2_SSD1306_128X64_NONAME_F_2ND_HW_I2C  128x64  I2C (2nd_hardware)
  U8G2_SSD1306_128X64_NONAME_F_HW_I2C      128x64  I2C (hardware)
  …

$ u8g2gl find "GP1247AI i2c"
GP1247AI has no i2c setup. Buses it has: spi.

Suggestions: spi
```

```console
$ u8g2gl find --height 64 --bus spi --controller-family SSD13 --fits esp32dev
Found 80 matching displays:

SETUP                                            GEOMETRY  RAM     HEADROOM
------------------------------------------------------------------------------
U8G2_SSD1305_128X64_ADAFRUIT_F_2ND_4W_HW_SPI     128x64    1.0 KB  comfortable
U8G2_SSD1305_128X64_ADAFRUIT_F_4W_HW_SPI         128x64    1.0 KB  comfortable
…

$ u8g2gl find --bus foo
Error: --bus 'foo' is not a bus family; expected i2c, spi or parallel.
Run 'u8g2gl --help' for find's options.
```

```console
$ u8g2gl find --compare U8G2_SSD1306_128X64_NONAME_F_HW_I2C U8G2_SH1106_128X64_NONAME_F_HW_I2C
Comparison of 2 displays (showing differing fields):

FIELD             U8G2_SSD1306_128X64_NONAME_F_HW_I2C  U8G2_SH1106_128X64_NONAME_F_HW_I2C
-----------------------------------------------------------------------------------------
controller        SSD1306                              SH1106
driver            u8x8_d_ssd1306_128x64_noname         u8x8_d_sh1106_128x64_noname
setup             U8G2_SSD1306_128X64_NONAME_F_HW_I2C  U8G2_SH1106_128X64_NONAME_F_HW_I2C
xOffset.default   0                                    2
xOffset.flipmode  0                                    2

$ u8g2gl find --compare U8G2_SSD1306_128X64_NONAME_F_HW_I2C U8G2_SSD1306_128X64_NONAM_F_HW_I2C
Error: Unknown display setup 'U8G2_SSD1306_128X64_NONAM_F_HW_I2C': not in the U8G2 display catalogue. Did you mean: U8G2_SSD1306_128X64_NONAME_F_HW_I2C, U8G2_SSD1306_128X64_NONAME_F_SW_I2C, U8G2_SSD1309_128X64_NONAME0_F_HW_I2C, U8G2_SSD1309_128X64_NONAME2_F_HW_I2C, U8G2_SSD1312_128X64_NONAME_F_HW_I2C, U8G2_SSD1315_128X64_NONAME_F_HW_I2C?
```

## `u8g2gl catalogue`

Summarises every display in the catalogue, one row per controller: its bus
families, how many setups it has, and every size it comes in. It takes no
arguments beyond the global options; anything else is a usage error. To
search, use [`find`](#u8g2gl-find).

```
u8g2gl catalogue
```

**Exit status:** 0; 2 on a usage error.

**`--json`:** `{ "displays": [ … ] }`, every display's record, not the
per-controller summary.

```console
$ u8g2gl catalogue
U8G2 Display Catalogue (1637 displays across 81 controllers)

CONTROLLER   BUSES               TOTAL  GEOMETRIES
------------------------------------------------------------------------------------------------------------------------
CH1120       i2c, parallel, spi     10  128x160
GP1247AI     spi                     3  253x63
…
```

## `u8g2gl display`

One display's record, or the board-side code that constructs it.

```
u8g2gl display <setup> [--snippet] [--rotation <r>] [--target <name>] [--screen <name>]
```

| Option | Default | Effect |
|---|---|---|
| `setup` | required | A U8G2 setup name, such as `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`. [`find`](#u8g2gl-find) searches for one. |
| `--snippet` | off | Print only the board-side code: includes, a `FILL_IN_PIN` placeholder per pin, the constructor with `U8G2GL_TARGET_ROTATION`, a tick callback over `millis()`, a complete `setup()` (`begin()`, the display check, `ui_init()`, the first screen made active) and `loop()` (`ui_handler()`). The designer's target section shows the same text, and it is the starter [`init --arduino`](#sketch-layouts---arduino-and---platformio) writes. |
| `--rotation <r>` | `R0` | The rotation the snippet's comment names, in any spelling the schema accepts. |
| `--target <name>` | `main` | The target the snippet's comments name. |
| `--screen <name>` | `main` | The screen the snippet's `setup()` makes active. |

U8G2GL describes the panel. Its pins and bus belong to your firmware's board,
so the snippet is a starting point for your sketch or `main.cpp`, not
generated code. It includes the project's `u8g2gl_generated_config.h`, then
`<u8g2gl.h>`, then `ui.hpp`, for the reasons given under
[sketch layouts](#sketch-layouts---arduino-and---platformio).

**Exit status:** 0; 1 for an unknown setup, which lists the nearest catalogued
names; 2 on a usage error.

**`--json`:** `{ "display": {…}, "snippet": "…" }`, with both present whether
or not `--snippet` is given.

```console
$ u8g2gl display U8G2_SSD1306_128X64_NONAME_F_HW_I2C
U8G2_SSD1306_128X64_NONAME_F_HW_I2C
controller   SSD1306
size         128x64 (native, before rotation)
bus          i2c, HW_I2C (hardware)
pins         reset (optional: U8X8_PIN_NONE), clock (optional: U8X8_PIN_NONE), data (optional: U8X8_PIN_NONE)
framebuffer  1024 bytes (16x8 tiles)

Pins and bus are configured by your firmware's board; U8G2GL describes the panel.
Board-side code: u8g2gl display U8G2_SSD1306_128X64_NONAME_F_HW_I2C --snippet [--rotation <r>] [--target <name>]
```

```console
$ u8g2gl display U8G2_SSD1306_128X64_NONAME_F_HW_I2C --snippet --rotation R2
// Board-side code for U8G2_SSD1306_128X64_NONAME_F_HW_I2C, target 'main':
// a starting point for your sketch or main.cpp, not generated code. U8G2GL
// describes the panel; the pins and bus are your board's.

#include <Arduino.h>
#include <U8g2lib.h>
#if __has_include(<u8g2gl.h>)  // no, while the Arduino IDE is still finding the library
#include "u8g2gl_generated_config.h"  // this project's sizes, before the defaults
#endif
#include <u8g2gl.h>  // the U8G2GL runtime; before ui.hpp, so the Arduino IDE finds the library
#include "ui.hpp"    // generated by u8g2gl, in the project's output directory

// Replace each FILL_IN_PIN with your board's pin; the build stops until you do.
#define DISPLAY_RESET FILL_IN_PIN  // GPIO wired to the panel's RESET, or U8X8_PIN_NONE (U8G2's default)
#define DISPLAY_CLOCK FILL_IN_PIN  // GPIO wired to the panel's CLOCK, or U8X8_PIN_NONE (U8G2's default)
#define DISPLAY_DATA  FILL_IN_PIN  // GPIO wired to the panel's DATA, or U8X8_PIN_NONE (U8G2's default)

// U8G2GL_TARGET_ROTATION comes from ui.hpp; at this target's rotation it is U8G2_R2.
U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2GL_TARGET_ROTATION, DISPLAY_RESET, DISPLAY_CLOCK, DISPLAY_DATA);

// The runtime asks for the time through this; on Arduino it is millis().
static uint32_t now_ms() {
    return millis();
}

void setup() {
    // U8G2 can't know your panel's I2C address. If it isn't U8G2's default,
    // set it before begin(), in U8G2's 8-bit form (the 7-bit address * 2):
    // display.setI2CAddress(0x3C * 2);
    display.begin();
    if (!ui_display_matches(display)) {
        /* the panel or rotation differs from target 'main' */
    }
    u8g2gl_set_tick_cb(now_ms);
    ui_init();
    u8g2gl_set_active_screen(&ui_screen_main);
}

// ui_handler() draws the whole screen if anything changed, and returns the ms it can wait.
void loop() {
    ui_handler(display);
}
```

```console
$ u8g2gl display U8G2_SSD1306_128X64_NONAM_F_HW_I2C
Error: Unknown display setup 'U8G2_SSD1306_128X64_NONAM_F_HW_I2C': not in the U8G2 display catalogue. Did you mean: U8G2_SSD1306_128X64_NONAME_F_HW_I2C, U8G2_SSD1306_128X64_NONAME_F_SW_I2C, U8G2_SSD1309_128X64_NONAME0_F_HW_I2C, U8G2_SSD1309_128X64_NONAME2_F_HW_I2C, U8G2_SSD1312_128X64_NONAME_F_HW_I2C, U8G2_SSD1315_128X64_NONAME_F_HW_I2C?
```

## `u8g2gl toolchain`

Shows, locates or installs the Emscripten the designer compiles your widgets
and the Run test with. See [How `design` and `toolchain`
relate](#how-design-and-toolchain-relate).

```
u8g2gl toolchain status  [--toolchain <managed|path>]
u8g2gl toolchain path    [--toolchain <managed|path>]
u8g2gl toolchain install [--yes]
```

| Verb or option | Effect |
|---|---|
| `u8g2gl toolchain status` | Which Emscripten the designer would use, and why. |
| `u8g2gl toolchain path` | Print what to use: the managed install's env script, or the `em++` on `PATH`. |
| `u8g2gl toolchain install` | Install the pinned Emscripten into your user cache. It asks first and states the size: about 1.3 GB installed, about 2 GB once in use. |
| `--yes`, `-y` | `install` only: install without asking. Without a terminal to ask on, `install` installs nothing unless `--yes` is given. |
| `--toolchain <managed\|path>` | `status` and `path` only: which Emscripten to look for. Default: `U8G2GL_TOOLCHAIN`, else `managed`. |

The managed install, U8G2GL's own, is the default. An `em++` on `PATH` is used
only when `--toolchain path` or `U8G2GL_TOOLCHAIN=path` asks for it, and only
at exactly the pinned version. Neither falls back to the other. An emsdk you
installed yourself is never modified.

**Exit status:** 0 when the toolchain asked for is usable (or `install`
installed it, or it was already there); 1 when it is missing, you declined, or
the install failed; 2 on a usage error.

**`--json`:** one line.
- `status`: `{ "required", "request", "selected"?, "reason"?, "path"?, "managed", "notes" }`. `selected` is the toolchain it would use and `reason` why; `path` is the `em++` on `PATH`, if there is one.
- `path`: `{ "source", "version", "emxx", "envScript"? }`.
- `install`: `{ "outcome": "already" | "installed" | "declined" | "failed", "toolchain"? }`.

Exit status 1 adds the diagnostics, with code `U8G2GL_NO_TOOLCHAIN`; `path` then
prints nothing else.

```console
$ u8g2gl toolchain status
Emscripten 5.0.3: using the managed install, ~/Library/Caches/u8g2gl/emsdk-5.0.3/emsdk_env.sh
  why:     the default; an em++ on PATH is used only when U8G2GL_TOOLCHAIN=path or --toolchain path asks for it
  PATH:    no em++
  managed: installed (~/Library/Caches/u8g2gl/emsdk-5.0.3)

$ u8g2gl toolchain path
~/Library/Caches/u8g2gl/emsdk-5.0.3/emsdk_env.sh

$ u8g2gl toolchain status --toolchain path
Emscripten 5.0.3: none available. --toolchain path asks for Emscripten 5.0.3 on PATH, and there is no em++ on PATH. Put Emscripten 5.0.3's em++ on PATH, or drop --toolchain path to use U8G2GL's own install ('u8g2gl toolchain install' installs it).
  PATH:    no em++
  managed: installed (~/Library/Caches/u8g2gl/emsdk-5.0.3)

$ u8g2gl toolchain install
Emscripten 5.0.3 is already available (the managed install, ~/Library/Caches/u8g2gl/emsdk-5.0.3/emsdk_env.sh); nothing to install.
```

```console
$ u8g2gl toolchain path --json
{"source":"managed","version":"5.0.3","emxx":"~/Library/Caches/u8g2gl/emsdk-5.0.3/upstream/emscripten/em++","envScript":"~/Library/Caches/u8g2gl/emsdk-5.0.3/emsdk_env.sh"}
```

(The CLI prints absolute paths; `~` here stands for your home directory.)

## `u8g2gl agent-guide`

Prints the [guide for coding agents](../agents.md) for the version you have
installed, as Markdown. An agent runs this; the skill below tells it to.

```
u8g2gl agent-guide [--skill <number>]
```

| Option | Default | Effect |
|---|---|---|
| `--skill <number>` | none | The revision of the skill that sent the agent here. The skill gives its own. When this version of `u8g2gl` carries another, the guide starts with a note saying which of the two to update. |

**`--json`:** `{ "guide", "note"? }`. `note` is there only when the skill is of
another revision.

## `u8g2gl skill`

Puts a small skill where a coding agent looks for it. The skill tells the agent
when to use U8G2GL and to run [`agent-guide`](#u8g2gl-agent-guide), so updating
`u8g2gl` updates what the agent follows, with nothing to install again.

```
u8g2gl skill install [--for <agent>]... [--global] [--force]
u8g2gl skill install --dir <folder> [--force]
```

| Option | Default | Effect |
|---|---|---|
| `--for <agent>` | asks, on a terminal | `claude` or `antigravity`. Give it twice for both. Without a terminal, or with `--json`, leaving it out is a usage error that lists the choices. |
| `--global` | this folder | Install it for every project, not only the one in this folder. |
| `--dir <folder>` | none | The skills folder of any other agent. Writes `<folder>/u8g2gl/SKILL.md`. Not with `--for` or `--global`. |
| `--force` | off | Replace a skill that has been edited. |

| Agent | In this folder | With `--global` |
|---|---|---|
| Claude Code | `.claude/skills/u8g2gl/` | `~/.claude/skills/u8g2gl/` |
| Antigravity | `.agents/skills/u8g2gl/` | `~/.gemini/config/skills/u8g2gl/` |

Run it again to update the skill. **It replaces only a copy nobody has edited.**
Any other file there is refused, exit status 1, and nothing is written for any
agent. To remove the skill, delete its `u8g2gl` folder.

Claude Code uses a global skill before a project's one of the same name. If you
have both, the command says so.

**`--json`:** `{ "files": [{ "agent"?, "path", "action" }], "notes" }`. `action` is
`created`, `updated` or `unchanged`. `notes` is a list of sentences, such as the
one about a global copy. When it is refused, `files` is empty and `diagnostics`
says why.

```console
$ u8g2gl skill install --for claude
  created: …/board/.claude/skills/u8g2gl/SKILL.md

Start a new conversation with your agent and ask for a screen, or type /u8g2gl.
```
