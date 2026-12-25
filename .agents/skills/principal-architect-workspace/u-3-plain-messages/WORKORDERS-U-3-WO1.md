# U-3 WO1: messages and help text in plain words

**Parent:** U-3, [PROJECT.md](PROJECT.md) (the owner's approval is in its status log). **Branch:** `u8g2gl-u3/wo1-messages`.
**Version:** CLI to the next unreleased PATCH, 0.47.15, once. Runtime and schema unchanged.

## Tasks

1. Every string a user can read, in `cli/src/**` and `designer/src/**`, loses its design-spec sections (`§7.2`,
   `design_spec §6.5`) and decision ids (`[D-18]`, `[UD-5]`, `[Q-19]`). That covers diagnostics, thrown refusals
   (including those in `cli/src/core/generator/emit/`), suggestions, vocabulary `help`, and designer notes, tooltips
   and disabled reasons.
2. Where a sentence leaned on the citation ("§7.2 requires every…", "§8.4's variants are…", "limited to §10's style
   properties", "§13.10 generates only into…", "§13.4 fixes every…"), state the rule itself. **Lose no fact.** Where a
   list was implied ("§10's style properties"), name its members if the code has them to hand.
3. In those same strings, replace internal jargon that would stop an author: "over-constrain", "before emission",
   "effective clip", "realise". No other rewording.
4. Codes, severities, positions, conditions and the order of diagnostics do not change.
5. A guard test: read every string literal, template part and JSX text in both trees with the TypeScript parser, and
   fail naming file and line for any citation. The strings the generator writes as comments into generated code are
   WO2's: exempt them by an explicit list of files with a reason, which WO2 removes. Prove the guard fails on a
   planted citation.
6. Update tests that pin old text, by the new full text, not by loosening the match. Regenerate `docs/reference/`
   with its script. Update any output quoted in `docs/` and `examples/` by running the command and copying it.
7. ChangeLog entry under CLI 0.47.x; a PROJECT.md row.
8. Write `messages-before-after.md` in the scratchpad folder you are given: every changed string, old above new, by
   file. The PA reads all of it.

## Strict boundary

`cli/src`, `cli/test`, `cli/package.json` and its lock, `designer/src`, `designer/test`, `designer/e2e` (pinned text
only), `docs/reference/`, quoted output in `docs/`, `ChangeLog`, this project's folder. **Not** the comments the
generator emits, goldens, fixtures, `src/`, `include/`, source comments, `docs/design_spec.md`, or `docs/ui_spec.md`
beyond text it quotes. If a tutorial picture shows a changed string, list it in your report; do not retake it.

## Done when

CLI suite and lint, designer unit, the e2e specs whose text changed, reference, tutorial, example, home-path and
header checks pass; no golden moved (`git diff --stat` shows none); tree clean, commits on the branch, nothing pushed.
