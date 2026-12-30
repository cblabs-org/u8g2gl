/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/skill-file.ts
 * Purpose: Knows the skill this package carries, and tells a copy of it that
 *          nobody has touched from one somebody has made their own, so
 *          `skill install` can update the first and never lose the second.
 * Description: The skill is `skills/u8g2gl/SKILL.md`: a few lines that send a
 *              coding agent to `u8g2gl agent-guide`. Its text has a revision,
 *              which it passes to that command (`--skill 1`), so the command
 *              can say that a copy is out of date wherever it was put. The
 *              fingerprint of every revision ever shipped is kept here: a copy
 *              that matches one is ours, whichever version wrote it. Line
 *              endings are not part of a fingerprint, because git may change
 *              them on Windows.
 *
 * Exports:
 * - SKILL_NAME:        The skill's name, and its folder's
 * - SKILL_FILE:        The file inside that folder
 * - SKILL_REVISION:    The revision this package carries
 * - fingerprint():     What identifies a skill's text
 * - packagedSkill():   The skill's text, or undefined when this copy lacks it
 * - SkillCopy:         What an installed copy is
 * - identifySkill():   Which of those a text is
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLI_PACKAGE_ROOT } from './design/package-copy.js';

/** The skill's name. The format wants its folder to have the same one. */
export const SKILL_NAME = 'u8g2gl';

/** The file inside the skill's folder. */
export const SKILL_FILE = 'SKILL.md';

/**
 * The fingerprint of every revision shipped, the first being revision 1.
 * **Only ever add to this, once a revision has been released**: a copy of a
 * revision that is missing here is taken for one the user edited.
 */
const SHIPPED: readonly string[] = [
  'd46997f68c0eec3d74dd347b8ca9c9cd3fe0a7e73d9d9db1df84faa8ec46391d',
];

/** The revision this package carries. The skill's text names it (`--skill 1`). */
export const SKILL_REVISION = SHIPPED.length;

/**
 * @brief What identifies a skill's text, whatever its line endings are.
 *
 * @param text The whole file.
 */
export function fingerprint(text: string): string {
  return createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex');
}

/**
 * @brief The text of the skill this package carries.
 *
 * @param packageRoot The CLI package's folder; this CLI's own when omitted.
 * @return The text, or undefined when the file is missing: a broken install.
 */
export function packagedSkill(packageRoot: string = CLI_PACKAGE_ROOT): string | undefined {
  try {
    return readFileSync(resolve(packageRoot, 'skills', SKILL_NAME, SKILL_FILE), 'utf8');
  } catch {
    return undefined;
  }
}

/**
 * What an installed copy is: the text this package carries (`current`), an
 * earlier revision as it was shipped (`older`), one from a later version of
 * u8g2gl (`newer`), or anything else (`edited`).
 */
export type SkillCopy = 'current' | 'older' | 'newer' | 'edited';

/**
 * @brief Which kind of copy a text is.
 *
 * @param text The whole of the installed file.
 */
export function identifySkill(text: string): SkillCopy {
  const revision = SHIPPED.indexOf(fingerprint(text)) + 1;
  if (revision > 0) return revision === SKILL_REVISION ? 'current' : 'older';
  // Its fingerprint is not known here, but a later revision still says its number.
  const claimed = Number(/agent-guide --skill (\d+)/.exec(text)?.[1] ?? 0);
  return claimed > SKILL_REVISION ? 'newer' : 'edited';
}
