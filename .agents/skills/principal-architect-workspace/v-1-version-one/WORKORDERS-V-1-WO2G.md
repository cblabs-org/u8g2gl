# WORKORDER V-1 WO2g: warn before Generate replaces an edited file

Parent: V-1 (`PROJECT.md`; the owner's request and approval are in its status log, 2026-12-29). Branch `u8g2gl-v1/wo2g-generate-warning`, on top of WO2c. CLI **0.47.45** (0.47.44 is WO2f's). No runtime or schema change.

## Goal
Nobody loses work they typed into a generated file without being asked, and nobody is asked when there is nothing to lose.

## Build
1. **A fingerprint in every generated file,** in its header, over the file's own content apart from the fingerprint. Rules: the same input gives the same bytes on every machine and in the browser; line endings don't count (git may turn LF into CRLF); no new dependency; plain, synchronous code in `cli/src/core`. JSON output that carries the marker as a key carries this too. It is there to notice edits, not to resist tampering: say so.
2. **Which files are edited:** a generated file about to be replaced, emptied or deleted, whose fingerprint does not match its content. A file that Generate would leave as it is never counts. A file from an earlier version has no fingerprint: it does not count, and the documentation says so.
3. **The designer, local and hosted folder:** before anything is written, "Replace your changes?", naming the files ("You've edited `ui.cpp` since it was generated…"), saying what to do instead (keep your code in your own files, with a link to the C++ guide), **Cancel** and **Replace**. Cancel has the focus and writes nothing. With many files, name a few and count the rest. No message when none is edited. What was true at the question is checked again at the write: a file edited in between is not lost silently. The refusal for files we did not generate stays as it is, and comes first.
4. **The CLI** still replaces, since scripts depend on it, and names each edited file it replaced, as a warning with its own code, in text and `--json`. `--check` or a dry run, if there is one, says so too. Exit codes don't change.

## Boundary
The generator's header and write plan, both writers, `designer/`, tests, goldens, `docs/reference`, spec, guides, examples' committed output if any, ChangeLog, version files. Not `src/`, the schema, the exit codes, workflows or hosting. Every golden moves by the new line and nothing else: prove it with a script, not by eye. The frozen fixture WO2c added for the compatibility test stays as it is. RAM and flash don't change. Don't push, tag or publish.

## Done
CLI suite and lint; designer typecheck and unit; browser specs for Generate in both designers: edited, not edited, Cancel, Replace, edited in between, an old file, a CRLF file; determinism; the examples compiled with the local `arduino-cli`; home paths; pictures of the message. Report what you decided and could not test.
