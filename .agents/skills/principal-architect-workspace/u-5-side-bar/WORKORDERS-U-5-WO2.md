---
name: u-5-wo2
description: Work Order 2 of U-5 — Generate in the local designer, writing what `u8g2gl generate` writes
complexity: architect
---

**Parent project:** `u-5-side-bar`; approval in [PROJECT.md](PROJECT.md). Role, limits and reporting
as WO1. **Starts after WO1 merges**, on branch `u8g2gl-u5/wo2-local-generate`. CLI 0.47.28.

# The change
- A JSON route on the design server, behind its existing token and Host checks, that runs the CLI's own
  `generate` for the open target and writes through its own write plan. No second implementation.
- Like the folder's Generate, it refuses to replace a file with no GENERATED marker and names it.
- The Project menu's **Generate** in the local designer: saves first, stops on a conflict before any
  write, says what was created, updated, unchanged and deleted, and shows a refusal in Output.
- One at a time, and never while a test run is reading the same output.
- `ui_spec.md`, the CLI reference and the tutorials' generate step mention it; the command stays the
  documented way for CI.

# Tests
Byte for byte with `u8g2gl generate`; refused with a missing or wrong token; unmarked file kept;
conflict; an invalid project writes nothing; the watcher doesn't loop on generated files.
