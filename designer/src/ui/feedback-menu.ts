/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/feedback-menu.ts
 * Purpose: What the Help menu holds for feedback (ui_spec §6): a bug to report or
 *          a feature to suggest, each a GitHub issue form with the build's
 *          facts filled in, so that nobody has to look them up.
 * Description: Links, each to a new tab, so nothing is sent until the author
 *              submits the form on GitHub. An issue is public: the facts are
 *              all a link carries, and nothing here is given the project to
 *              take anything from. The forms are `.github/ISSUE_TEMPLATE/`, and
 *              a link fills a field in by its id
 *              (test/unit/feedback-menu.test.ts holds the two together).
 *
 * Exports:
 * - REPOSITORY:      The project on GitHub
 * - FEEDBACK_NOTE:   What the menu says under its entries
 * - DETAILS_FIELD:   The field of both forms that takes the facts
 * - bugReportUrl():  A new bug report, the facts filled in
 * - feedbackMenu():  The entries
 */

import { factsText, type BuildFact } from '../host/build-facts';
import type { MenuItem } from './menu-item';

/** The project on GitHub, whose docs/ is the manual. */
export const REPOSITORY = 'https://github.com/cblabs-org/u8g2gl';

/** Said under the entries, before anybody follows one. */
export const FEEDBACK_NOTE = 'Issues are public, and need a GitHub account.';

/** The id of the field, in both forms, that takes the facts. */
export const DETAILS_FIELD = 'details';

// issueUrl
// A new issue on one of the forms, the facts filled in.
//   form  — the form's file name
//   facts — the build's facts
function issueUrl(form: string, facts: readonly BuildFact[]): string {
  return `${REPOSITORY}/issues/new?${new URLSearchParams({ template: form, [DETAILS_FIELD]: factsText(facts) })}`;
}

/** @brief A new bug report on GitHub, a build's facts filled in. */
export function bugReportUrl(facts: readonly BuildFact[]): string {
  return issueUrl('bug.yml', facts);
}

/** @brief Feedback's entries, for a build's facts. */
export function feedbackMenu(facts: readonly BuildFact[]): readonly MenuItem[] {
  return [
    { id: 'bug', label: 'Report a bug', href: bugReportUrl(facts) },
    { id: 'feature', label: 'Suggest a feature', href: issueUrl('feature.yml', facts) },
  ];
}
