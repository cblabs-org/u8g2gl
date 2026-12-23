# [D-23] The runtime is laid out by module, headers beside their sources

**Status**: Decided
**Date**: 2026-12-23
**Decision**: The runtime's sources live in `src/`, grouped by area, one folder per
widget, with each header beside its `.cpp` and each element's manifest beside its
class. There is no `include/` folder. Include paths are written from `src/`
(`#include "widgets/label/u8g2gl_label.h"`). `src/u8g2gl.h` is the one umbrella
header for application code. Generated code still includes exactly the headers it
needs, and finds each one from where its manifest sits. The change is a clean break:
no forwarding headers, no compatibility include path.

## Context

Until runtime 0.28 the runtime was two flat folders: about forty headers in
`include/u8g2gl/`, their sources in `src/`, and every element manifest in
`include/u8g2gl/manifests/`. A newcomer could not tell the frame engine from the
widgets, or which manifest belonged to which class, without reading the files.

The layout was also a public contract by accident. The generator built each
include from the class name (`u8g2gl/<name>.h`), so moving any header would break
every project's committed `generated/` directory, and a fix to the layout looked
like it would need a forwarding header for every file moved.

The owner reviewed the trade-off and decided, on 2026-12-23:

> We have no users on the system today - just us in our dev projects. Let's get it
> right now.

## Decision

1. **Areas under `src/`.**

   | Folder | Holds |
   |---|---|
   | `core/` | The object model and the frame engine: `u8g2gl_obj`, the tree walk, coordinates, types, configuration, the version header, the helpers, `u8g2gl_core`, and `u8g2gl_private.h` |
   | `style/` | Styles |
   | `binding/` | Subjects and collection rows |
   | `timing/` | Timers and the wall clock |
   | `input/` | Input |
   | `draw/` | The drawing functions, and the manifests of the drawing elements they implement ([D-18]) |
   | `widgets/<name>/` | One folder per built-in widget, holding its `.h`, `.cpp` and `.xml` |
   | `editor/` | The editor registry, built only with `U8G2GL_EDITOR` |

   `src/u8g2gl.cpp` stays at the top. A new widget goes in `src/widgets/<name>/`,
   which is the same rule a project already follows for its own custom elements
   (§4).

2. **Headers sit beside their sources, as LVGL's do.** LVGL ships `src/<area>/`
   with each `.h` next to its `.c`, one folder per widget, and an umbrella
   `lvgl.h`; v9 moved its widgets into per-widget folders and user code that named
   only `lvgl.h` did not notice. U8G2GL follows the same layout. PlatformIO puts a
   library's `src/` on the include path when the library has no `include/`, and
   CMake exports `src/` as the PUBLIC include directory.

3. **Public and private are marked by name, not by folder.** With no separate
   `include/`, the split between public API and internals is the `_private.h`
   suffix: `core/u8g2gl_private.h` (formerly `u8g2gl_internal.h`) is never
   included by the umbrella, and nothing outside `src/` may include it.

4. **`src/u8g2gl.h` is the umbrella.** It includes every public header except the
   editor's. Application code that wants the whole runtime includes it alone.

5. **Generated code keeps exact includes.** `ui.hpp` deliberately includes no
   widget header (§13.7), and each screen unit includes only the classes it
   constructs, so a project does not compile every widget in the framework in
   every unit. What changed is how the generator finds a header: from the folder
   its manifest was read from, recorded in the CLI's manifest bundle, and never
   built from the class name. Moving a file later changes the bundle and the
   generator follows; no generator code names a folder.

6. **The bundle is ordered by manifest file name, not path**, so the order of
   classes in generated output does not depend on which folder a manifest sits in
   (§13.9).

## Alternatives rejected

- **Keep `include/u8g2gl/` and add subfolders under it.** It keeps the public and
  private split visible as a folder, but every module still lives in two places,
  and Arduino's library format would still not see the headers.
- **Forwarding headers at the old paths for one MINOR.** They exist only for
  consumers, and there are none outside the owner's own projects, which are
  regenerated. They would be a second set of files to keep in step, to remove
  later, for no reader.
- **Generated code includes only the umbrella.** It would make every header path
  private again, but it reverses the decision that generated code includes no
  more than it uses, and costs every generated unit the parse of every widget.
- **Namespaced include root** (`#include "u8g2gl/widgets/label/u8g2gl_label.h"`),
  with the sources under `src/u8g2gl/`. Clearer in a user's code, but an extra
  level on every path in the runtime for a prefix the file names already carry
  ([D-13]).

## Consequences

- Every include path changed, so runtime 0.28.0 and CLI 0.46.0 are a MINOR bump
  each. Generated code from an earlier CLI names headers that no longer exist and
  must be regenerated; the ChangeLog says so.
- Arduino's 1.5 library format compiles `src/` recursively and puts `src/` on the
  include path, so the layout no longer blocks an Arduino library ([Q-18] is
  narrowed to packaging).
- The element reference pages link each element's header as well as its manifest.
- `test/xtensa_control/` is a frozen copy of an old runtime and keeps the old
  layout on purpose.
