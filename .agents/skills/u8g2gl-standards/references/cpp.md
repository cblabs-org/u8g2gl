# C++ Standards — Runtime Library

**C++11 is the floor for everything that ships to a board**: `src/` except
`src/editor/`, and generated firmware code. Arduino's own cores compile no newer.
So no `if constexpr`, `inline` or template variables, `_v`/`_t` traits, CTAD,
structured bindings or multi-statement `constexpr` functions there, and no
braces-by-position on a struct whose members have defaults unless it has a
constructor. A `static constexpr` class member whose address is taken needs a
definition outside the class. The code must also compile as C++20; the
`u8g2gl_floor_*` targets check both ends. Never ask `__has_include(<u8g2gl.h>)` or
`__has_include(<U8g2lib.h>)` ahead of the `#include` the Arduino IDE finds that
library by: GCC before 10 then does not report it missing. The editor and the
tests are C++17.

Targets ESP32 / RP2040 / STM32 **and** a Wasm editor build ([UD-4]), plus a
native host build for tests. Code must compile clean on all three.

## 1. Naming

See [SKILL.md §2](../SKILL.md) for the full table and rationale. Summary:

```cpp
class u8g2gl_label : public u8g2gl_obj {      // lowercase_snake, matches XML tag
public:
    void set_font(const uint8_t* font);        // snake_case methods
    int16_t get_x() const;
private:
    int16_t x_ = 0;                            // trailing underscore
};

enum u8g2gl_align_t : uint8_t {                // _t suffix, explicit base type
    U8G2GL_ALIGN_LEFT = 0,                     // U8G2GL_ prefixed values
};

#define U8G2GL_DEFAULT_OBSERVERS 4             // SCREAMING_SNAKE
```

**Always give enums an explicit base type.** `enum x_t : uint8_t`. An untyped enum
is `int` — four bytes where one will do. Untyped enums once cost 16 bytes per
object before review caught them.

## 2. Memory discipline

The most important section. These rules exist because the target has no MMU, no
swap, and often no way to report an OOM other than a reboot loop.

**No heap allocation. Anywhere.**
No `new`, `malloc`, `std::vector`, `std::string`, or anything that allocates —
not merely inside `tick()`, but anywhere in the runtime. Capacities are declared
in XML and allocated statically (§9.2). Heap-free everywhere — not merely in hot
paths — is what makes the §18 budget truthful.

**Sizes are declared, not assumed.**
If storage depends on a count — observers, rows, string length — the count is a
template parameter or a declared capacity, never a global maximum. A global
constant over-allocates for every instance that needs less, and the §18 report
cannot show the waste. The generator knows these counts at build time (§13); use
that.

**No `std::function` as a stored member.**
Hidden Small Buffer Optimisation heap allocation. Use a function pointer plus a
context pointer:

```cpp
// ❌ WRONG — hidden allocation, unbounded
std::function<void()> callback_;

// ✅ CORRECT — zero-cost, deterministic
using u8g2gl_observer_cb = void(*)(void* user_data);
u8g2gl_observer_cb cb_ = nullptr;
void* user_data_ = nullptr;
```

Passing a `std::function` as a parameter and invoking it immediately is fine; the
prohibition is on *storing* one.

**Strings**

| Context | Use |
|---|---|
| Anywhere in the runtime | `const char*`, fixed `char[N]` |
| Writing a whole number in the runtime | `u8g2gl_format_signed()` or `u8g2gl_format_unsigned()` (`src/core/u8g2gl_format_private.h`), **not** `snprintf`: one call from code every program links puts all of printf in every firmware |
| A format the author or the application wrote | `snprintf`, reached only by the code that takes a format |
| Host-side tests only | `std::string` acceptable |
| Anywhere, ever | **Not** Arduino `String` |

**Link by use.** An optional feature is reached only by what uses it: a call
sets a pointer, or the generator names a class. Three compilers must agree that
nothing else names it, so never rely on one choosing to inline, or on it not
seeing through a pointer that is only ever set to one function
(`s_rounded_box` in `src/draw/u8g2gl_draw.cpp`). A new optional feature needs a
row in `docs/reference/optional-features.md`, a pattern and programs in
`test/feature_link/`, and its causes in the CLI's report
(`cli/src/core/generator/report/features.ts`).

**Pack structs deliberately.** Order members largest-alignment-first: pointers,
then 16/32-bit, then bytes and bools. Removing one redundant `bool` from
`u8g2gl_observer` saved 8 bytes per slot, because the `bool` forced padding.

**Report sizes.** `Core.SizeOfReport` prints every key `sizeof` so reviews can see
memory cost without reading code. Add to it when adding a type that is
instantiated per object or per subject.

## 3. Files and layout

The runtime is laid out by module, headers beside their sources, as LVGL's is
([D-23]). There is no `include/` folder.

```
src/u8g2gl.h                       // the umbrella: every public header but the editor's
src/u8g2gl.cpp                     // the library's top-level unit
src/core/                          // object model, tree walk, frame engine, coords, types,
                                   //   config, version, helpers, u8g2gl_private.h
src/style/                         // styles
src/binding/                       // subjects, collection rows
src/timing/                        // timers, wall clock
src/input/                         // input
src/draw/                          // drawing functions + the drawing elements' manifests
src/widgets/<name>/                // one folder per widget:
    u8g2gl_<name>.h / .cpp / .xml  //   header, implementation, manifest
src/editor/                        // the editor registry (U8G2GL_EDITOR builds only)
test/test_<stem>.cpp               // tests, flat, named for the stem they test
test/stubs/U8G2lib.h               // the single authoritative U8G2 stub
```

- **Where a new file goes.** A new widget is a new `src/widgets/<name>/` holding
  its `.h`, `.cpp` and manifest. A drawing element's manifest goes in `draw/`
  beside `u8g2gl_draw.h`, because its implementation is a free function there
  ([D-18]). Anything else goes in the area that owns the concern; a new area is a
  design decision, not a convenience.
- **The file stem is the class name** ([D-12]), and the manifest has the same stem.
  The generator finds a framework class's header from its manifest's folder, so a
  header and its manifest must never be separated.
- **Include paths are written from `src/`**: `#include "core/u8g2gl_obj.h"`, also
  between files in the same folder. One spelling everywhere means a grep for a
  header finds every user of it.
- **Public and private are marked by name.** A header that is not public API ends
  in `_private.h` (`core/u8g2gl_private.h`). The umbrella never includes one, and
  nothing outside `src/` may.
- **The umbrella lists every public header.** Adding a public header means adding
  it to `src/u8g2gl.h`; `test/test_umbrella.cpp` reaches every widget through it.
- Header guards are `#ifndef U8G2GL_OBJ_H`, matching the filename. Not `#pragma once`
  — the runtime must build under toolchains we do not control.
- **One authoritative stub.** Native test stubs are defined in exactly one header
  and forward-declared elsewhere. Redefinition across stubs is a build failure
  that is tedious to diagnose.
- Include what you use. A header must compile standalone.

## 4. File headers

Every `.h` and `.cpp` begins with a header block: a `Purpose:`, a `Description:`,
and a summary of every symbol the file exports (`.h`) or implements (`.cpp`). The
one specification and the one template are in
[documentation.md §1](documentation.md); this file deliberately carries no copy,
because two templates drift.

## 5. Documentation

Doxygen `/** ... */` on public declarations. `@brief` always; `@param` and
`@return` where a signature is not self-evident. A single-line `@brief` is enough
for a simple accessor.

Document **why**, not what. `set_parent_index()` does not need explaining;
*why the hierarchy is a flat array with parent indices rather than a tree* does —
and that belongs in a comment pointing at [A-3].

## 6. Testing

GoogleTest, host build, no hardware. `cmake -S . -B build -DU8G2GL_BUILD_TESTS=ON`.

- **Every behavioural change gets a test.** Sizing changes get a `sizeof`
  assertion, so a regression is caught rather than discovered in a budget report.
- **Do not weaken an existing test to make a change pass.** If one legitimately
  must change, say which and why in the commit message.
- Tests must pass on a **clean clone** of the branch, not merely in a working
  tree. A commit whose tests only pass with uncommitted changes present is
  broken — this happened once and was repaired by squashing.

## 7. Portability

The runtime builds for embedded, Wasm and host. Therefore:

- No platform headers outside a guard. U8G2 is reached through the stub on host
  builds.
- No assumption that `int` is 32-bit, or that a pointer is 4 or 8 bytes. Size
  reports state which host produced them.
- The editor build compiles extra machinery under `#ifdef U8G2GL_EDITOR`
  ([UD-4]) — a class registry and property thunks. **Firmware must pay nothing
  for it.** If a change makes editor support cost firmware bytes, it is wrong.
