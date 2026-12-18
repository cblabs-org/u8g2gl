# A-1 WO1: getting the generated capacities to the runtime without build flags

**Status:** options for the owner's decision. No code is written until the owner chooses.

## The problem, narrowed by reading the source

`u8g2gl_config.h` sets every capacity with `#ifndef` defaults; the generated
`u8g2gl_generated_config.h` overrides them when it is seen first. Almost every
capacity is read in **headers** (subject templates, styles, per-screen arrays), so
generated code, which includes the generated config first, already gets the right
values on every toolchain, the Arduino IDE included.

**Exactly one** capacity is read inside the runtime library's own compiled sources:
the static binding pool in `src/u8g2gl_obj.cpp`
(`s_binding_pool[U8G2GL_MAX_TOTAL_BINDINGS]`, plus the per-object limit
`U8G2GL_MAX_BINDINGS_PER_OBJ`). The library is compiled on its own, so it only
sees the generated values through the `U8G2GL_GENERATED_CONFIG` build flag
(design_spec §16), which PlatformIO and CMake can pass and the Arduino IDE cannot.

Without it the pool takes the default: 32 × 8 = 256 slots. One slot is **28 bytes
on 32-bit ARM** (17 on AVR), so that's **7,168 bytes** of RAM, against 420 bytes for
the departures scenario's 15 bindings. It still works; it just wastes ~7 KB, and a
project with more than 256 bindings would fail at run time.

## Options

| | Option | How | For | Against |
|---|---|---|---|---|
| **A** (recommended) | **The generated code owns the pool** | The generator emits `static u8g2gl_binding_slot ui_binding_pool[N];` in `ui.cpp` and passes it to the runtime at `ui_init()` (`u8g2gl_set_binding_pool(pool, N, per_obj_max)`), before any binding is made. The runtime keeps a pointer and two counts. | Exact RAM on **every** toolchain. Removes the build-flag requirement for PlatformIO and CMake too, so §16's trickiest setup step disappears for everyone. No platform tricks. | A runtime API change: the slot type moves to a public header (as opaque, correctly aligned storage). Hand-written code that never runs the generator must supply a pool (see Q2). |
| B | Weak default symbols | The runtime defines the pool as a weak symbol; generated code defines a strong one of the right size. | No init call. | Relies on linker behaviour that differs between toolchains (and is absent on MSVC); the weak copy's storage can survive in `.bss`; hard to test. |
| C | Copy the runtime into the sketch | `generate --arduino` copies the runtime's sources into the sketch's `src/`, compiled with the sketch so it sees the generated header. | No runtime change. | Every sketch carries its own copy of the library; versions drift; the ZIP library becomes pointless. |
| D | Accept the default on Arduino | Document the ~7 KB and move on; advanced users edit `platform.local.txt`. | Nothing to build. | Exactly the "bloat" first impression the audience is primed for; `platform.local.txt` is per board, not per sketch. |

## Decisions for the owner

- **Q1:** which option. Recommended: **A**.
- **Q2 (if A):** what a project that **doesn't** use the generator gets.
  - **Q2a (recommended):** a small built-in pool of 16 slots (448 bytes on 32-bit) that is used only until a pool is set, so hand-written examples still work out of the box; generated projects replace it at init. Its storage stays linked, so this costs every project 448 bytes.
  - **Q2b:** no built-in pool; binding without one fails with the existing "pool exhausted" result and a documented message. Saves the 448 bytes; hand-written code must declare a pool.
- **Q3 (if A):** version. It adds runtime API and changes behaviour for hand-written code (before 1.0). Under 03-versioning a MINOR bump is the owner's decision: **runtime 0.27.0** (recommended, since generated code from this CLI then needs the new call), or stay on a PATCH. The CLI takes its own bump, and the runtime floor in generated code moves with it, as every runtime change does.

## What A changes (for the work order once chosen)

- Runtime: `u8g2gl_obj.cpp` uses the supplied pool; the slot type is public opaque storage; `u8g2gl_set_binding_pool()`; tests for set, exhaustion, and the Q2 behaviour.
- Generator: emits the pool and the init call; the goldens move (a real output change, so the CLI bumps).
- Designer/editor: the editor Wasm sets its own pool the same way.
- Docs: design_spec §16 loses the "capacities must reach the runtime's compilation" section and the `U8G2GL_GENERATED_CONFIG` flag becomes optional (still harmless).
- M-1's footprint builds then measure the real pool on every board.
