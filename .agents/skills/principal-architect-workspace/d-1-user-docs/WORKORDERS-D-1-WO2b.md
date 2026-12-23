---
name: d-1-wo2b
description: Work Order 2b of D-1 — manifests declare the events an element fires; bind_text only on elements that draw text; plain-language bindings tables; runtime 0.27.1
---

# Role

You are a senior engineer and execution-focused worker, not the Principal Architect.

- Do not change the design beyond this order, create any branch, push, or start other work.

**Parent project:** `d-1-user-docs` ([PROJECT.md](PROJECT.md)). The owner's decisions on gaps 6
and 8 ("Add events to manifests", "Only text elements") and their words about the clock page are
the last rows of its status log (rule 00). This order follows on from your WO2 and WO2a reports.

# Where you work

- **Worktree:** `../U8G2GL-d1`, branch `u8g2gl-d1/wo2-element-reference` (PR #115), at its tip
  (`b5bff6cc` plus the PA records commit). The PA pushes.
- **Boundary:**
  - the manifests and their parser, schema types and validator, with tests;
  - `cli/src/data/manifests.json`;
  - the designer, read-only display of events only;
  - `scripts/gen-reference.*` and `docs/reference/`;
  - the design_spec sections named below;
  - goldens, fixtures, scenario fixtures and the tokeniser record, as these changes move them;
  - runtime and CLI version files and the ChangeLog.
  - **Not touched:** runtime C++ behaviour. `u8g2gl_obj::bind_text()` may stay where it is in C++;
    this is about what the XML vocabulary offers. The same goes for generator logic beyond what the
    moved declaration needs, and the schema version. If a committed project or scenario uses
    `bind_text` on an element that draws no text, **stop and report** before changing it.
- Same conditions as before: `npm ci` only, **suites one at a time**, branch check before every
  commit, `check-home-paths`, and the commit trailer.

# The change

1. **Gap 8, `bind_text` only where text is drawn.**
   - Move the two `bind_text` declarations (string, int) and `bind_text_fmt` from `u8g2gl_obj.xml`
     to each element that draws bound text. Check each element's C++: the label and the button at
     least. The clock draws from `bind_time`; the progress bar, switch, xbm and glyph draw no
     bound text.
   - Anywhere else, `bind_text` becomes the validator's existing unknown-binding error, or a clear
     specific one if the existing message would mislead, naming the elements that take it.
   - Regenerate everything this moves (manifests.json, editor registries, goldens, element pages)
     and explain each moved file in the report.
2. **Gap 6, events in manifests.**
   - A manifest may declare `<event name="scroll_cycle" help="…" />` for each child event its
     element fires (§6.5).
   - The parser and schema types gain it. Built-in manifests declare exactly the events their C++
     fires: check against `u8g2gl_types.h`'s trigger enum and the code that offers each event.
   - A test keeps the manifests and the runtime's events matching, both ways.
   - A custom element's manifest may declare events too. That widens what a manifest may say
     within unreleased schema 0.7, with no version bump; say so in the spec.
   - The element pages list events from the manifest, and `attributes.md#child-events` drops its
     hand-kept table for a generated one.
   - The designer shows an element's events, read-only, wherever it shows the element's bindings
     or help. Keep it small.
3. **Plain-language bindings tables.** On every element page, replace the "Drives" column, which
   shows the C++ setter, with what the binding does for an author: for example "moves the element
   horizontally", "sets the time shown", "the text shown". Take the wording from a manifest
   `help` on each `<bind>`, added where missing, so it's maintained in one place.
4. **Spec entries WO2a left out:**
   - §8.3 says `$name` outside a view is `U8G2GL_UNSUBSTITUTED_PROP`;
   - §12.2 lists `U8G2GL_INERT_FOCUS_STYLE`;
   - §6.5 and the manifest section document `<event>` and the narrowed `bind_text`.
5. **Versions.**
   - **Runtime 0.27.1:** `library.json`, `CMakeLists.txt` and `u8g2gl_version.h` must agree, and
     `cli/src/data/runtime-version.json` gets the new stamp. The manifests ship in the library's
     `include/`. Every golden's runtime floor moves with it, as rule 03 expects.
   - **CLI:** stays at **0.45.5**, already this PR's PATCH.
   - **ChangeLog:** entries for both.

# Report

- **Each change**, including which elements now take `bind_text` and why, and the events per
  element against the runtime enum.
- **Moved files:** every one, with the reason.
- **New behaviour shown:** the new error firing, and the designer showing events (describe it, or
  give a headless screenshot path in your scratchpad).
- **Suites:** every result, one at a time, including ctest and Wasm, since goldens move, and
  designer e2e and scenarios, since the designer changes.
- **Commits:** your SHAs.
