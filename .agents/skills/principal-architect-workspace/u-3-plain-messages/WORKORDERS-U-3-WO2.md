# U-3 WO2: comments in generated code in plain words

**Parent:** U-3, [PROJECT.md](PROJECT.md) (the owner's approval is in its status log). **Branch:** `u8g2gl-u3/wo2-generated-comments`,
from WO1's tip. **Version:** CLI PATCH after WO1's, once: a changed golden requires it (03-versioning). Runtime unchanged.

## Tasks

1. The comments the generator writes, firmware and editor targets, lose their spec sections and decision ids. Reword
   only those that leaned on one. The strings are in `cli/src/core/generator/emit/`.
2. Regenerate every golden, fixture and example with the repository's own scripts; edit none by hand.
3. **Prove only comments changed:** compare every regenerated C++ file with its version on the base commit, with
   comments and blank space removed. They must be identical. Report the count of files compared. Any that differ: stop.
4. Extend `cli/test/generator/no-ticket-numbers.test.ts` to refuse citations in generated output, both targets, and
   remove WO1's exemption list. Prove the new check fails on a planted citation.
5. Update generated code quoted in `docs/` and the tests that pin it. ChangeLog entry; a PROJECT.md row.

## Strict boundary

`cli/src/core/generator/emit/` (comment text only), `cli/test`, `cli/package.json` and its lock, generated fixtures and
goldens under `test/` and `cli/test/`, `examples/**/generated/`, quoted code in `docs/`, `ChangeLog`, this folder.
**Not** `src/`, `include/`, or any emitted statement.

## Done when

CLI suite and lint, ctest, Wasm tests, designer unit, reference, tutorial, example, home-path and header checks pass;
the comparison in task 3 is clean; tree clean, commits on the branch, nothing pushed.
