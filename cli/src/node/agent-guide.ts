/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/agent-guide.ts
 * Purpose: Says where the guide for coding agents is, so an agent that has
 *          only run `u8g2gl --help` can open it, with or without a network.
 * Description: The installed package carries the guide as a skill, made from
 *              docs/agents.md when it is packed (scripts/stage-package.mjs). A
 *              checkout has no staged copy, so it names docs/agents.md itself.
 *
 * Exports:
 * - AGENT_GUIDE_URL: The guide online
 * - agentGuideLine(): The one line `--help` ends with
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The guide online. */
export const AGENT_GUIDE_URL = 'https://github.com/cblabs-org/u8g2gl/blob/main/docs/agents.md';

/** The package's own folder, above dist/node/ or src/node/. */
const PACKAGE_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/**
 * @brief Where the guide for coding agents is, on disk and online, in one line.
 *
 * @param packageRoot The CLI package's folder; this CLI's own when omitted.
 * @return The line; only the address when neither copy is there.
 */
export function agentGuideLine(packageRoot: string = PACKAGE_ROOT): string {
  const places = [resolve(packageRoot, 'skills', 'u8g2gl', 'SKILL.md'), resolve(packageRoot, '..', 'docs', 'agents.md')];
  const onDisk = places.find((place) => existsSync(place));
  return `Guide for coding agents: ${onDisk === undefined ? '' : `${onDisk} or `}${AGENT_GUIDE_URL}`;
}
