# What to change before U8G2GL 1.0.0

Reviewed: the source copy (runtime 0.29.10, CLI 0.47.38, schema 0.7).
"Run" means the built CLI was run on a probe project (`a`, `b`, `c`, `d`). No C++ was compiled and nothing ran on a board: C++ consequences are read from the source.

## Summary

The biggest risk is not a bad name. It is that the CLI silently accepts many things it does not understand. Each becomes a promise at 1.0: refusing it later breaks a project that used to pass, and giving an ignored attribute a meaning later changes a design that used to work.

| # | Finding | Size | Before 1.0? |
|---|---|---|---|
| 1 | Unknown attributes are ignored in most places | medium | **Yes** |
| 2 | Two conditions on one flag: objects and drawn shapes disagree | small | **Yes** |
| 3 | An image's box may differ from the image: garbled, or reads past its data | small-medium | **Yes** |
| 4 | Numbers the C++ setter cannot hold pass validation | small | **Yes** |
| 5 | `bind_text_fmt` accepts unsafe formats | small | **Yes** |
| 6 | Undocumented second spellings; old schema versions | small | **Yes** |
| 7 | Any new `ui_...` name in 1.x can collide with a user's element | small | **Yes** |
| 8 | The npm package publishes the CLI's internals as an API | small | **Yes** |
| 9 | `--json` shapes that cannot grow; inconsistent exit codes | small | **Yes** |
| 10 | `border`, `border_width`, `frame`: three spellings of an outline | medium | **Yes** (decision) |
| 11 | `filled` defaults to true on two shapes, false on two | small | **Yes** (decision) |
| 12 | Attributes that do nothing on an element pass silently | small-medium | **Yes**, as a warning |
| 13 | C++ names and types | small | **Yes** |
| 14 | Header paths become public | none (document) | **Yes**, decide |
| 15 | Written 1.x compatibility policy and a test for it | small-medium | **Yes** |
| 16 | Initial text longer than its buffer | small | **Yes** (known) |

## Findings

### 1. Unknown attributes are ignored in most places
- **Now:** `u8g2gl.xml` and element tags refuse an unknown attribute. These do not (run `a`, `d`: 0 errors, 0 warnings, and it generates):
  - `<globals>`, its sections, and `<int>`, `<string>`, `<enum>`, `<builtin>`. `<int valeu="40">` starts at 0; `<string maxlen="24">` silently gets 32.
  - `<screen>`, `<view>`, `<focus_ring>`, `<focus>`, `<event_cb>`, `<screen_back_event>`, `<style>` children, `<bind_flag_if_*>`.
  - Widget manifests: `<widget>`, `<api>`, `<prop>`, `<bind>`, `<element>`, `<arg>`, `<event>`. `<prop defualt="3" maxx="4">` passes. `<data>`, `<field>`, `<buffer>`, `<variant>` are already strict.
  - Source: `cli/src/core/parser/parse-globals.ts`, `parse-screen.ts:39-72`, `parse-widget-tree.ts:77-103`, `parse-widget-manifest.ts` (`animated` is read and ignored, line 193).
- **After 1.0:** refusing them breaks projects with a stray attribute. Worse, every attribute added in 1.x could change the meaning of a file that already has that word in it.
- **Change:** one shared known-attributes check for every tag, reporting `U8G2GL_UNKNOWN_ATTRIBUTE` with a suggestion. Remove `animated`.
- **Size:** medium. RAM: none. **Do it before 1.0.** This is what makes the rest of the vocabulary safely extensible.

### 2. Two conditions on one flag mean different things
- **Now:** two `<bind_flag_if_*>` for `hidden` on one element pass with no diagnostic (run `c`). On a drawn shape they combine as "hidden if **either** holds": it generates `if (ui_subject_on.get() != true && ui_subject_n.get() != 1)` (`cli/src/core/generator/emit/screen.ts:486`). On an object each condition sets or clears the flag by itself (`src/core/u8g2gl_obj.cpp:813-816`), so **the last one evaluated wins**. The same two lines can hide a box and show a switch.
- The documentation does not say what several conditions do. A literal `hidden="true"` with a condition is overwritten in the same way.
- **After 1.0:** any fix changes what existing screens show.
- **Change:** either (a) refuse a second condition on the same flag, or (b) make objects match shapes: hidden if any holds, by re-evaluating all of that object's conditions for the flag. **I recommend (b)**, since "hide if A or B" is a natural need; (a) is the quick fallback and can be relaxed later.
- **Size:** (a) small, (b) small. RAM: none for either; (b) adds a little flash.

### 3. An image's box may differ from the image
- **Now:** `<u8g2gl_xbm width="32" height="32">` with an 8x8 image passes and generates (run `d`). The runtime hands the **element's** size to U8G2 (`src/widgets/xbm/u8g2gl_xbm.cpp:95`), and U8G2 works out the bytes per row from that width (`extern/u8g2-csrc/u8g2_bitmap.c:255-272`). So a wrong width garbles the picture, and a larger box reads past the array in flash (here 128 bytes from an 8-byte array). The object does not know the image's size.
- **After 1.0:** an error would break projects that pass today; centring or cropping would change their drawing.
- **Change:** require the box to match the image. At the least refuse a different bytes-per-row or a height above the image's. Later, omitted sizes, centring or cropping can be added safely.
- **Bound sizes:** `bind_width`/`bind_height` on an image has the same problem and should be refused too (by reading; not run).
- **Size:** small to medium, as the validator must read the image size. RAM: none.

### 4. Numbers the C++ setter cannot hold pass validation
- **Now:** run `b`, no diagnostic, and these calls were generated:

| Written | Setter takes | Effect |
|---|---|---|
| progress `value="256"`, `-5` | `uint8_t` (`u8g2gl_progress_bar.h:103`) | 256 shows 0; -5 shows 100. It clamps only after narrowing |
| `animate_duration_ms="70000"` | `uint16_t` (`:110`) | wraps to 4464 ms |
| `scroll_px_per_sec="-5"` | `uint8_t` (`u8g2gl_scroll_label.h:128`) | 251 |
| `initial_delay_ms="100000"`, `static_dwell_ms="-1"` | `uint16_t` (`:140`, `:159`) | wraps |
| `border_width="300"` | `uint8_t` (`u8g2gl_button.h:98`) | 44 |
| `glyph="70000"`, `-3` | `uint16_t` (`u8g2gl_glyph.h:87`) | wrong character |
| clock `time="-1"` | `uint32_t` | the "unknown time" value |
| `max_len="0"`, `100000` | `uint16_t` template parameter | 100000 cannot fit the parameter |

  The runtime clamps a **bound** progress value correctly (`u8g2gl_progress_bar.cpp:148-160`), so bound and written values disagree.
- **After 1.0:** adding limits turns passing projects into errors.
- **Change:** set the existing manifest `min`/`max` on these props (only `u8g2gl_log` uses them today, and run `d` shows they work, including for custom widgets), limit `max_len`, and refuse negative `padding`.
- **Clock:** a written `time` past 2038 is refused as too big for int32, though time subjects reach 2106. Give the prop type `time`.
- **Size:** small. RAM: none. Do **not** widen the stored fields; that would cost RAM.

### 5. `bind_text_fmt` accepts unsafe formats
- **Now:** the known `%f` case is one of several. `checkFormat` (`cli/src/core/validator/validate-types.ts:115-143`) looks only for `d i u s x X f`, and never counts them. `%5.2f %*d %n %c %lld %d %d` and a lone `%` on an int all pass (run `a`, `b`). They reach a `printf`-style call with one int, which is undefined behaviour; `%n` writes to memory. A format with no `bind_text` is also ignored.
- **After 1.0:** tightening breaks projects that "work" by luck.
- **Change:** allow exactly one of `%d %i %u %x %X` with flags, width and precision, plus `%%`. Refuse everything else, and a format without a binding. `%c` or others can be added later.
- **Size:** small. RAM: none.

### 6. Undocumented second spellings, and old schemas
- **Now, all accepted:**
  - `default` for `value` on subjects. With both, `value="1" default="2"` starts at **2** (run `a`; `parse-globals.ts:198`), the reverse of enum (`:163`).
  - `value` and `refValue` for `ref_value` (`parse-widget-tree.ts:79-82`); `<entry>` for `<focus>` (`parse-screen.ts:49`).
  - `maxLen`, `ramBudget`, `drawColor`, `fontMode`, `bitmapMode` (`globals.ts:315-323`, `project-vocabulary.ts:302-304`).
  - `setup`, `rotation` and `ram_budget` on either `<target>` or `<display>`; `<target>` outside `<targets>`.
  - `wrap` is true for anything but `false` (`parse-screen.ts:45`), so `wrap="0"` wraps. `ref_value` takes `0`/`1` for a bool, while booleans elsewhere take only `true`/`false`.
  - Schemas 0.4, 0.5 and 0.6 (`schema-version.ts:47`).
- **After 1.0:** each must be supported until 2.0, by the CLI, the designer and anyone else reading the files.
- **Change:** one spelling each, one home for each attribute. Schema 1.0 accepts only `1.0`; an older project gets a message listing what to change. `R1` and `90` for rotation are both documented, so they can stay.
- **Size:** small, plus updating the project's own fixtures. RAM: none.

### 7. New `ui_...` names can collide with users' elements
- **Now:** an element's handle is `ui_<screen>_<element>`, in the same space as the project's own functions. A collision table protects today's names (`cli/src/core/resolver/mangle.ts:263`), but has one gap: screen `handler` with element `run_in_period` generates `extern u8g2gl_label& ui_handler_run_in_period;` with no diagnostic (run `c`), while the runtime declares a function of that name (`src/core/u8g2gl_core.h:706`).
- **After 1.0:** every new fixed name (say `ui_sleep_until`) can break someone's project, so "a minor version only adds" would not be safe.
- **Change:** reserve a set of screen names now, at least `handler`, `init`, `subject`, `subjects`, `set`, `get`, `screen`, `style`, `styles`, `font`, `image`, `display`, `event`, `dispatch`, and promise that new fixed names use only those prefixes. Add `ui_handler_run_in_period` to the table. The runtime's own future functions should start `u8g2gl_`.
- **Size:** small. RAM: none.

### 8. The npm package publishes the CLI's internals
- **Now:** `cli/package.json:32-40` exports `dist/core/index.js` with types. That file re-exports the parser, validator, resolver and generator. `./node` exports the command itself, which runs when imported.
- **After 1.0:** by npm's rules every internal rename would need 2.0.
- **Change:** remove `main`, `types` and `exports`, keeping `bin`. Nothing in the source copy imports the package by name; the designer uses its own alias. A small, deliberate API can be added later.
- **Size:** small. RAM: none.

### 9. CLI output that cannot grow, and exit codes
- **Now** (`cli/src/node/cli.ts`):
  - `find`, `fonts` and `catalogue --json` print a bare array (`:430`, `:616`, `:629`; `docs/reference/cli.md:686,740,807`), so no field such as `truncated` can ever be added. `find --compare` prints an object.
  - Problems come as `diagnostics` almost everywhere, but `design --json` and `toolchain path --json` print `{ "error" }` (`cli.md:249,944`).
  - An unknown command exits 1 (`:1473`); every other usage mistake exits 2 (`:981`).
  - `U8G2GL_USAGE` and `U8G2GL_USAGE_ERROR` both exist (`cli/src/core/schema/problem-codes.ts:37,39`).
- **After 1.0:** scripts and coding agents that read these break.
- **Change:** `{ "displays": [...] }` and `{ "fonts": [...] }`; always `diagnostics`; exit 2 for every usage mistake; one usage code. Document that new fields may appear, and either document `offendingText` or drop it.
- **Size:** small. RAM: none.

### 10. Three spellings of an outline
- **Now:** every object has `border` (true/false, `src/core/u8g2gl_obj.xml:15`), the button also has `border_width` (`u8g2gl_button.xml:8`), and the progress bar has `frame` (`u8g2gl_progress_bar.xml:10`).
- **After 1.0:** renaming or changing the type breaks projects, styles and C++ calls.
- **Change, in order of preference:**
  1. `border` becomes a width in pixels everywhere, 0 for none. Button's default stays 1. `border_width` and `frame` go. The style's `bool border` becomes a `uint8_t`: the same byte, so the style stays 20 bytes, and the button can drop its own width field. It must be settled how a style's 0 and the button's default combine.
  2. The minimum: rename the progress bar's `frame` to `border`, and define what `border` does on a button.
- **Size:** 1 is medium, 2 is small. RAM: none, or a small saving. **Decide before 1.0.**

### 11. `filled` defaults differ
- **Now:** true for box and triangle, false for circle and ellipse (`src/draw/u8g2gl_box.xml:8`, `triangle.xml:10`, `circle.xml:7`, `ellipse.xml:8`).
- **After 1.0:** changing a default redraws every design that left it out.
- **Change:** one default for all four. I suggest false, an outline, since it hides nothing beneath it; true would suit "box" better by U8G2's naming. Either is fine; the mixture is not.
- **Size:** small, plus the project's own fixtures. RAM: none.

### 12. Attributes that do nothing
- **Now:** no diagnostic (run `b`) for `padding` on a label or switch, `border` on a switch, `align` or `font` on a plain object, or `scroll_px_per_sec` on a label that does not scroll. The help text says some are ignored ("Other elements ignore it").
- **After 1.0:** making a label honour `padding`, a likely request, would move text in existing designs.
- **Change:** a warning like the existing `U8G2GL_INERT_FOCUS_STYLE`, and a line in the policy that an attribute reported as having no effect may gain one in a minor version. Refuse `glyph` together with `glyphs`.
- **Size:** small to medium. RAM: none.

### 13. C++ names and types
- `set_w`, `get_w`, `set_h`, `get_h` sit beside `bind_width`, `bind_height` and XML's `width`, `height` (`src/core/u8g2gl_obj.h:323-338`, `:589-592`). Rename to `set_width` and so on.
- `u8g2gl_progress_bar::set_value(uint8_t)` turns 256 into 0. Take `int32_t` and clamp; storage stays one byte.
- `ui_handler_run_in_period()` returns 0 when it skips, so a loop that sleeps for the returned time spins (`u8g2gl_core.cpp:646-651` admits this). Return the time left, or drop the function. Changing the return value later is a behaviour change.
- Remove what 1.0 would otherwise fix in place: `U8G2GL_MAX_STYLES` ("sizes nothing") and `U8G2GL_MAX_OBJECTS_PER_SCREEN`, used only in another default (`u8g2gl_config.h:103-109`); `U8G2GL_REQUIRE_RUNTIME_VERSION` (`u8g2gl_version.h:201`), only for code from CLI 0.15.1 and earlier; and the "Removed: one style property at a time" stubs.
- **Breaks after 1.0:** sketches and custom widgets. **Size:** small each. RAM: none.

### 14. Header paths become public
- **Now:** generated files, which users commit, and custom widgets include `core/u8g2gl_obj.h`, `widgets/label/u8g2gl_label.h`, `binding/u8g2gl_rows.h` (`docs/reference/customising-with-cpp.md`, `examples/04*`). Moving a header in 1.x breaks both.
- **Change:** either say the folder layout is fixed until 2.0, or have widgets include only `<u8g2gl.h>` and generated code a single header. I recommend **documenting the layout as fixed**: free, and it keeps builds small. Say too that `*_private.h` and `src/editor/` are not covered.
- Custom widgets also use the protected fields `x_`, `y_`, `w_`, `h_`. List them as supported, or point authors to the getters.

### 15. A written compatibility policy, and a test for it
The rule "a minor version may only add" leaves these open. I suggest writing down:
- **Validation:** a new error for a project that used to pass is breaking. New checks arrive as warnings, unless the generated code could not have compiled or was unsafe.
- **Generated code from any 1.x CLI compiles with any later 1.x runtime.** Generated code fills some structures by position (`u8g2gl_screen_desc`, `u8g2gl_core.h:122`; the focus and event tables), so fields may only be added at the end, with defaults. New virtual functions on `u8g2gl_obj` must have a body.
- **Not covered:** the exact text of generated files, message wording, RAM and flash figures, the editor interface.
- **Enums and triggers** only grow at the end; user `switch` statements need a `default`.
- **Test:** keep one project generated by 1.0.0, with a custom widget, and compile it against every later runtime in CI.
- The project's versioning rules still describe the 0.x case and need the 1.x case added. **Size:** small to medium.

### 16. Initial text longer than its buffer (known)
- A 52-character `value` with no `max_len` passes and is cut to 32 bytes (run `a`). With `max_len` it is an error (`cli/src/core/validator/validate-schema.ts`, `U8G2GL_STRING_TOO_LONG`). Check against the default as well, for globals and samples. Small, no RAM. Raising the default of 32 later costs every user RAM, so treat 32 as fixed.

## Can wait: safe to add in a 1.x

These need findings 1 and 7 done first.
- `>=` and `<=` conditions; more triggers, enum values and events.
- 12-hour clock; progress `min`/`max`; decimal-number subjects; hexadecimal numbers.
- `draw_color` or styles on drawn shapes; image cropping or centring.
- A `user_data` version of the wall-clock callback, which the timer callback already has.
- `validate --target`: today only the first target's geometry is checked.
- A supported library API in the npm package.
- One observer slot is allocated even for a subject nothing binds. Removing it saves RAM without changing the vocabulary.

**Leave alone:** `x1,y1,x2,y2` on a line against `x0..x2` on a triangle mirrors U8G2. The limits of 254 objects per screen and time to 2106 suit these devices; raising them costs RAM.

## Checked and found sound

- `u8g2gl.xml`: refuses unknown attributes and elements.
- Element attributes: unknown names, types and enum values are refused. `min`/`max` in a manifest is enforced.
- Subject starting values: bad ints, bools, times and enum values are refused. Time subjects reach 2106.
- Binding a subject of the wrong type is refused, except for the format string (finding 5).
- Naming rules and the collision table, apart from finding 7's gap. Callback names are checked.
- Arc angles and widths.
- Version guards: the schema must match on its major number, and the runtime must be at least the version the code was generated for. Both behave correctly at 1.x. The CLI refuses a newer schema, and the designer opens such a project read-only.
- Sample sets carry their own format number.
- The row-data and screen structures. The 8-byte screen and 20-byte style limits are enforced at compile time.
- `init` does not overwrite files; `generate` deletes only files it generated. Diagnostic codes are documented as stable.

## Not checked

The designer's own behaviour, the hosted service, compiling the generated C++, and anything on a board.
