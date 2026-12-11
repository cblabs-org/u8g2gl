---
name: db-2-wo1e
description: Work Order 1e of DB-2 — valign becomes a style property, like align
---

# Role

You are a senior engineer and execution-focused worker, **not** the Principal Architect. Do not
change the design, create branches, push, or start other work. Same rules as
[WORKORDERS-DB-2-WO1.md](WORKORDERS-DB-2-WO1.md) ("Where you work": install, managed Emscripten
only, suites one at a time, standards, headless browsers, ports 5430–5439, never 5321/5399/5401/
5402), except where this file says otherwise.

**Parent project:** `db-2-exemplar` ([PROJECT.md](PROJECT.md)). The owner's approval of this fix
is in its status log (rule 00).

# Where you work

- **Worktree:** `../U8G2GL-db2wo1`, on `u8g2gl-db2/wo1e-valign-style` (already created), from
  `u8g2gl-fix/type-limits` @ `b04ad1b`, which holds #77 and WO1 (#79, merged into it).
- **Boundary:** as WO1. Not touched: `extern/`, other repositories.

# Why

WO1a made `valign` a property of `u8g2gl_label` alone, so a `<style>` cannot set it. But `align`,
its pair, **is** a style property (`u8g2gl_style`, `STYLE_PROPERTIES` in
`cli/src/core/schema/globals.ts`). Schema 0.7 is unreleased, so this is the cheap moment to make
them consistent.

# The change

- **Runtime:** `valign` joins `u8g2gl_style` exactly as `align` is there: a field, a new
  `U8G2GL_STYLE_VALIGN` bit (use the next free bit; leave bit 7 unused as documented), its setter,
  and its handling everywhere `align` is handled (`merge_from()`, defaults, `clear_except()`,
  `u8g2gl_obj`'s style equality and its `set_align()`-style setter, the state saver if `align` is
  there). Default `center`. Field order keeps the struct's largest-first rule.
  - `u8g2gl_label` reads its vertical placement from its resolved style; drop its own `valign_`
    member. `set_valign()`/`get_valign()` keep working for C++ callers, and the manifest's
    `setter="set_valign"` keeps emitting the same call. Pixels must not change for any value.
  - Only the label honours `valign`; other widgets ignore it, as boxes ignore `align`. Say so in
    the docs.
- **CLI:** `valign` in `STYLE_PROPERTIES`, and wherever the vocabulary lists `align` for styles
  (`project-vocabulary.ts`, value rules from the manifest, `style_valign` inline overrides). Fix
  every "nine" in comments and messages to the new count, derived where possible.
- **Editor Wasm:** `wasm/bridge.cpp`'s style decoding handles `valign` as it does `align`.
- **Designer:** wherever a style's properties are shown or edited (`designer/src/forms/style-facts.ts`
  and anything that reads it), `valign` appears as `align` does (owner principle: every schema
  capability in the UI).
- **Tests:** a `<style>` setting `valign` changes a label's pixels; an element's own `valign`
  overrides the style's; `style_valign` works inline; merge and `clear_except()` handle the bit;
  CLI parse/validate/emit of a style with `valign`; a designer unit or e2e test for the style UI.
- **Memory:** report `sizeof(u8g2gl_style)` and `sizeof(u8g2gl_obj)` before and after, for the host
  and for the xtensa build if `SizeOfReport` or the cross-compile gives it. Do not reorder fields
  beyond the existing rule to hide a change.
- **Versions:** none. This stays within runtime 0.20.0 and CLI 0.34.0, which have not been
  released. If a golden moves other than the `valign` fixture and editor registries, stop and
  report. Add a line to the existing 0.34.xx and 0.20.xx ChangeLog entries, and update design_spec
  §10's style list and the label's `valign` paragraph.

# Report

Tip commit; every suite's count before and after (one at a time) and every failure seen; goldens
moved and why; the sizes; each choice this work order did not settle.
