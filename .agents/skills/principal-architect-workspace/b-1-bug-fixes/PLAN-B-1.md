# B-1: fixes from the open-bug review

The PA reviewed every open issue and the faults noted but not fixed, on `main` @ `981866d3`. Two PRs.

| # | Finding | Cause | PR |
|---|---|---|---|
| 1 | A repeated `<subjects>`, `<styles>`, `<consts>`, `<fonts>` or `<images>` in `globals.xml` silently replaces the first. `validate` passes and `generate` drops the first block's items | `parseGlobals()` (`cli/src/core/parser/parse-globals.ts`) assigns each section instead of refusing a second | 1 |
| 2 | An out-of-date `cli/dist` generates with old code and an old runtime floor, but stamps the new version (#183) | `dist` is git-ignored; the version comes from the committed `package.json` | 1 |
| 3 | The marker for an unknown attribute on an element sits under its value | The validators report the attribute's value location, where `parse-project.ts` uses `nameLoc` | 1 |
| 4 | An empty `globals.xml` is not reported, only the errors it causes | Not traced | 1 |
| 5 | `docs/reference/cli.md` shows an old `--version` | Hand-written | 1 |
| 6 | Nothing but tutorial 2 says a clock shows the seconds it is given, with no time zone (#180) | Docs | 2 |
| 7 | Shared firmware cannot tell whether the UI has `ui_dispatch()` (#181) | Emitted only with a ring or an event, deliberately | 2 |
| 8 | A PlatformIO pin to a commit needs its full 40 characters, and no page says so (#182) | Docs. The release tag is the owner's, with the beta | 2 |
| 9 | With `U8G2GL_DEBUG`, a full binding pool and the per-object cap say nothing | `acquire_binding` reports only a missing pool | 2 |
| 10 | Replaced kill-switch source zips are kept for ever (#173) | The rule counts newer versions of one name, and each zip has its own name | 2 |
| 11 | `npm audit` notices in the test and build tools, and in the designer's `dompurify` | Old versions | 2 |

#184 (footprint) is answered by measurement, not by these PRs.

**Versions:** PR 1 is CLI 0.47.19. PR 2 is runtime 0.29.9 and CLI 0.47.20. No schema change.
**Order:** the work orders touch separate files and run at the same time. PR 1 merges first; the PA merges it into PR 2.
