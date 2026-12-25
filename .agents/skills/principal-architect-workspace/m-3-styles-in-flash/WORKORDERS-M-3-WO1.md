# M-3 WO1: styles in flash

**Parent:** M-3, [PROJECT.md](PROJECT.md), [PLAN-M-3.md](PLAN-M-3.md) (PR 1). **Branch:** `u8g2gl-m3/wo1-styles-in-flash`.
**Versions:** runtime 0.29.10 and CLI 0.47.21, once each. No schema change.

## The model

An element holds two pointers in place of its 20-byte `style_`, `base_style_` and `own_style_mask_`:

- its **look**: a complete `const` style the generator writes (`set_look()`); an element with none has the defaults;
- its **applied style**, or none: `apply_style(s)` lays `s` over the look, replacing any earlier one; `clear_style()`
  removes it.

The focus style goes over both, only while focused, read from the ring of the active screen. Only properties a style
sets are taken from it. `get_resolved_style()` still answers with the result. An element with neither an applied nor a
focus style reads its look directly. The combining code is reached through a pointer that `apply_style()` and
`set_focused()` install, so firmware using neither does not link it. A label is 36 bytes on a 32-bit target, a
scrolling label 52.

## Tasks, in this order

1. **The preview first (the main risk).** `wasm/bridge.cpp` and the editor registry set style properties through the
   setters this removes. In the editor build each object gets a variable style of its own, which the style properties
   write to. Live editing, undo, focus and named styles must behave as now. **If this cannot be done without keeping the
   setters in firmware, stop and report before doing the rest.**
2. **Runtime.** The model above. Remove `set_font`, `set_align`, `set_valign`, `set_draw_color`, `set_invert`,
   `set_padding`, `set_border`, `set_radius`, `set_font_mode` and `set_bitmap_mode` from elements. A call to one is a
   compile error whose text says to apply a style. No shim. The `u8g2gl_style` setters stay.
3. **Styles built at compile time.** One readable named call per property, usable in a `constexpr` in C++17, so a
   `const` style is in flash. A radius set this way must still draw rounded, and must not link the rounded code into
   firmware with no radius. Prove both.
4. **Variable styles.** A non-`const` style applies the same way. After changing one, applying it again redraws and
   re-measures, though the pointer is the same. Passing a temporary must not compile.
5. **The measurement bug.** A label whose font changes after it was drawn keeps its old measurement. Write the failing
   test first. Any change of look, applied or focus style re-measures whatever depends on the font, in every element
   that caches a measurement (labels, scrolling labels, the log, and any other).
6. **Generator.** Resolve each element's named styles in order, its own attributes and `style_*` overrides into one
   look; share equal looks, and use a named style where equal. Named styles stay `ui_style_<name>`, now `const`. Drop
   the merged-base code for ring members. Update the capacity and optional-feature reports where they are affected. A
   widget class's own `set_*` for a property of its own is untouched.
7. **Unused styles.** A style nothing uses, and its font, must be absent from the firmware. Hold it with a link test
   beside `test/feature_link`.
8. **#185's other half.** Move the elements' defaulted constructors out of the headers. Keep it only if the eight-screen
   app measures smaller; report both numbers.
9. **Eight-screen footprint app.** Add one to `test/footprint` and a scenario for it, written for this repository. Do
   not copy names, text or images from any other project.
10. **Everything that used the old calls:** the C++ list example, tutorial 4's text, tests, `test/xtensa` where it is
    generated, design_spec (§10, §12, §13, §18 and any size it states), `optional-features.md`, `attributes.md` on styles,
    `ChangeLog`, footprint `RESULTS.md`, and the generated reference pages. The guide itself is WO2's.

## Measuring

Build with `arduino-cli` for ESP32 and ESP32-C3, sourcing `tmp/arduino-cli/env.sh` in the main checkout and using a
private `ARDUINO_DIRECTORIES_USER` in your scratchpad, never the owner's library folder. RP2040 needs PlatformIO, only
through the PlatformIO MCP; if you do not have it, leave RP2040 to the PA and say so. Compare with `main`. The PA's
prototype script is at `/private/tmp/claude-502/s/883230158954/scratchpad/sty/mk.py`: a sketch that proved sizes and
pixels, not code to copy. Its focus lookup and shared scratch style need proper review: say how two results held at
once, and a screen left focused and returned to, behave.

## Strict boundary

`src/`, `wasm/`, `cli/src/core/generator`, `cli/src/core/resolver` if naming needs it, `cli/src/data` through its
scripts, the version files, `scripts/` only for the footprint and release scripts' data, `examples/` through their script
plus the C++ list's class, `test/`, `cli/test/`, `designer/src` and `designer/test` only where the preview needs it, the
documents named above, `ChangeLog`, this folder. Not the parser, validator, schema or CI workflows. No download beyond
`npm ci`. Never use port 5321, never flash, never run `pio` in a shell.

## Done when

- ctest with debug checks on and off, the full CLI suite and lint, designer typecheck and unit suite, the Wasm and parity
  tests, the five tutorial scenarios, the designer browser tests that touch style, focus and preview, the script tests,
  and the reference, examples, anchors and home-path checks pass.
- Every existing screen's pixels are the same as `main`'s. Show how that was compared, including focus.
- No footprint app uses more RAM; the flash change is listed for each.
- New behaviour has tests that failed before it. Tree clean, commits on the branch, nothing pushed, a PROJECT.md row
  added. Anything found outside the boundary is reported, not fixed.
