/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/agent-guide.ts
 * Purpose: `u8g2gl agent-guide` — prints the guide for coding agents. An
 *          installed skill only sends its agent here, so the guide an agent
 *          follows is always the one for the version it is about to run, and
 *          updating the npm package updates it.
 * Description: The package carries docs/agents.md as it is (staged by
 *              scripts/stage-package.mjs); a checkout reads the page itself.
 *              A skill passes its own revision, `--skill 1`, and when that is
 *              not this version's the guide starts with a note saying what to
 *              update. The revision comes from the skill, not from a search for
 *              it, so it works for one in any folder. With `--json` the
 *              guide and the note are two fields of one object.
 *
 * Exports:
 * - agentGuideLine():      The last line of `--help`, which names the command
 * - AgentGuideArgs:        The parsed command line
 * - parseAgentGuideArgs(): Parse it, or say why it is wrong
 * - readAgentGuide():      The guide's text, or undefined when this copy lacks it
 * - skillNote():           What to tell an agent whose skill is not this version's
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { documentUrl, MAIN } from '../core/version/documents.js';
import { CLI_PACKAGE_ROOT } from './design/package-copy.js';
import { cliCommand } from './init-command.js';
import { documentsRef } from './runtime-release.js';
import { SKILL_NAME, SKILL_REVISION } from './skill-file.js';

/** The guide, in the repository. */
const GUIDE = 'docs/agents.md';

/** @brief The last line of `--help`: what an agent that has read only the help should do. */
export function agentGuideLine(): string {
  return `Coding agents: run 'u8g2gl agent-guide' and follow it (online: ${documentUrl(GUIDE, documentsRef())})`;
}

/** The parsed `agent-guide` command line. */
export interface AgentGuideArgs {
  /** The revision of the skill that sent the agent here; undefined when none did. */
  readonly skill: number | undefined;
}

/**
 * @brief Parses `agent-guide [--skill <revision>]`.
 *
 * @param args Subcommand arguments, global flags already removed.
 * @return The options, or `{ error }` with the message for a usage error.
 */
export function parseAgentGuideArgs(args: readonly string[]): AgentGuideArgs | { readonly error: string } {
  let skill: number | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg !== '--skill') {
      return { error: arg.startsWith('-') ? `Unknown option for agent-guide: ${arg}` : `agent-guide takes no names; got '${arg}'.` };
    }
    const value = args[++i];
    if (value === undefined || !/^[1-9]\d{0,5}$/.test(value)) {
      return { error: `--skill takes the number the installed skill gives, such as 1; got '${value ?? ''}'.` };
    }
    skill = Number(value);
  }
  return { skill };
}

/**
 * @brief The guide's text.
 *
 * @param packageRoot The CLI package's folder; this CLI's own when omitted.
 * @return The text, or undefined when neither copy is there: a broken install.
 */
export function readAgentGuide(packageRoot: string = CLI_PACKAGE_ROOT): string | undefined {
  // The package's copy first, then the page itself, beside the CLI in a checkout.
  for (const place of [resolve(packageRoot, 'docs', 'agents.md'), resolve(packageRoot, '..', 'docs', 'agents.md')]) {
    try {
      // Its links open the documents of the release it came in.
      return readFileSync(place, 'utf8').replaceAll(documentUrl('', MAIN), documentUrl('', documentsRef()));
    } catch {
      // Not there: try the next.
    }
  }
  return undefined;
}

/**
 * @brief What to tell an agent whose skill is not the one this version carries.
 *
 * @param skill The revision it passed, or undefined for none.
 * @return One paragraph, or undefined when there is nothing to say.
 */
export function skillNote(skill: number | undefined): string | undefined {
  if (skill === undefined || skill === SKILL_REVISION) return undefined;
  if (skill > SKILL_REVISION) {
    return (
      `The ${SKILL_NAME} skill that sent you here is newer than this u8g2gl. Tell the user, and offer to update the command: ` +
      '`npm install -g u8g2gl@latest`. The guide below is for the version installed, so it is safe to follow.'
    );
  }
  return (
    `The ${SKILL_NAME} skill that sent you here is out of date. Tell the user, and offer to update it: ` +
    `\`${cliCommand()} skill install --dir <folder>\`, where <folder> is the one that holds the \`${SKILL_NAME}/\` folder you read the skill from. ` +
    'The guide below is current, so carry on with it.'
  );
}
