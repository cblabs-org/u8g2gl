# U-4 WO2: "Learn more" in the designer

**Parent:** U-4, [PROJECT.md](PROJECT.md). **Branch:** `u8g2gl-u4/wo2-designer-links`, from WO1's tip. **Version:** CLI 0.47.18, once.

## Tasks

1. A "Learn more" link beside each row of the Problems panel (`designer/src/ui/problems-panel.tsx`) whose code has an
   entry, using WO1's function. Beside the row's button, not inside it; reachable by keyboard; its accessible name says
   which problem it explains; new tab, `rel="noreferrer noopener"`.
2. The row keeps its behaviour, and the panel does not scroll sideways at its narrowest.
3. Unit tests, and an e2e test in three browsers of the address and that the row still opens its file. Do not fetch the address.
4. Check it works in the static build under the hosted designer's security headers.
5. ui_spec's Problems section, ChangeLog, a PROJECT.md row. List tutorial pictures that show the panel; the PA retakes them.

## Strict boundary

`designer/src`, `designer/test`, `designer/e2e*`, `docs/ui_spec.md`'s Problems section, `cli/package.json` and its lock,
`ChangeLog`, this project's folder.

## Done when

Designer unit, the touched e2e specs in three browsers, static and production suites, lint and the script checks pass;
tree clean, commits on the branch, nothing pushed.
