# M-2 WO3: number formatting and asserts only where they are needed

Parent project: M-2 ([PROJECT.md](PROJECT.md), [PLAN-M-2.md](PLAN-M-2.md)). Approved by the owner on
2026-12-24, recorded word for word in PROJECT.md. WO1 merged as #155, WO2 as #157.
Branch: `u8g2gl-m2/wo3-format-assert`, from `origin/main` at `2c27e178`. Worktree: `U8G2GL-m2`.

The owner's priority: RAM before flash. This work order saves flash and may not cost RAM.

## Outcome

- `snprintf` is linked only by a binding with a format, `u8g2gl_log::printf()`, or the firmware
  itself. On RP2040 that is about 1.3 KB (M-1's attribution); on ESP32 the framework links it anyway.
- No `assert` in a normal runtime build: 432 bytes in the PA's one-label ESP32 trial.

## Design

1. **One integer routine**, internal to the runtime, writing a signed or unsigned 32-bit value into a
   caller's buffer with an optional minimum digit count. It always terminates, and truncates as
   `snprintf` did. Test it against `snprintf` over the edges (0, -1, `INT32_MIN`, `INT32_MAX`,
   `UINT32_MAX`), a wide random sample, and every small capacity. Mind `long` on the 64-bit host, where
   `u8g2gl_log::print(long)` takes 64-bit values: its output must not change.
2. **Its users:** an int text binding with no format, the clock's two-digit fields, the progress bar's
   percentage, and `u8g2gl_log::print()` of a number.
3. **A binding with a format, at no RAM cost.** For a text binding, a slot's `cb` always holds the same
   function, `on_text_bound`. Let that field hold the binding's formatter instead (null for a string
   subject) and use the known callback where the observer is removed. The slot stays 20 bytes.
   `bind_text(subject)` installs the integer routine; `bind_text(subject, fmt)` installs the one that
   calls `snprintf`. Choose in the header, so that a call without a format does not refer to
   `snprintf`. A null `fmt` passed at run time still means "%d". No global hook pointer.
4. **The observer-pool `assert`** joins the debug facility A-1 WO1c added: under `U8G2GL_DEBUG` it
   prints which limit was hit and aborts; otherwise the registration returns false, as a release build
   does now. Remove `<cassert>` from the runtime. The editor's asserts are Wasm only and stay.
   Our own test and CI builds must still fail loudly on an overflow: show how they do.
5. Weak symbols and build flags are not allowed as mechanisms, as in WO2.

## Boundary

`src` (binding, core, the four widgets named above, config), `cli/src/core/generator` and `wasm` only if
the binding call changes shape, their tests and goldens, `test/footprint`, `ChangeLog`,
`docs/design_spec.md`, the docs that describe `U8G2GL_DEBUG`, generated reference pages, version files,
this project's `PROJECT.md`. Nothing else without asking.

## Stop and report if

- a pixel, a drawn character or a timing would have to change;
- RAM rises in any footprint build, by any amount;
- flash rises by more than 60 bytes in any footprint build;
- `snprintf` still links on RP2040 in a build that uses no format, whatever pulls it in: name the caller;
- a schema change looks necessary.

## Versions

Runtime 0.29.6, CLI 0.47.10. ChangeLog: say what changes for firmware that relied on the `assert`.

## Checks

In parallel where independent, at most 5 jobs in all: ctest, also once with `U8G2GL_DEBUG` defined; CLI
suite and lint; scripts' tests; Wasm build and tests; designer typecheck, unit, scenarios and Chromium
end-to-end; static checks (home paths, source headers, `gen-reference --check`, tutorial anchors). Then
the 18 footprint envs through the PlatformIO MCP, before (0.29.5) and after, with `RESULTS.md`,
`footprint.json` and `footprint-attribute --check` updated. The reference apps may use no int binding,
clock or percentage, so also build throwaway RP2040 variants: an int binding with no format, one with a
format, a clock, a percentage bar. Show from the symbol table that only the one with a format links
`snprintf`.

House rules: load `u8g2gl-standards` before writing code. Never push, merge, make other branches, flash
a board or run `pio` in a shell. Commit on this branch only, checking it first. Delete your build output.
