/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/skill-command.ts
 * Purpose: `u8g2gl skill install` — puts the skill where a coding agent looks
 *          for it, so an agent asked for a screen knows U8G2GL and how to
 *          start.
 * Description: `parseSkillArgs` turns the command line into options.
 *              `runSkillCommand` finds the folder for each agent asked for, or
 *              takes the one `--dir` names, checks every one, and only then
 *              writes. It replaces a copy nobody has touched and refuses any
 *              other file (skill-file.ts tells them apart), so what somebody
 *              wrote into their skill is never lost without `--force`. With no
 *              agent named it asks on a terminal, and elsewhere says what the
 *              choices are. The folders are the ones each tool's own
 *              documentation gives (checked 2026-12-30).
 *
 * Exports:
 * - SkillAgent:        An agent whose folders are known
 * - SKILL_AGENTS:      Those agents, with their folders
 * - SkillArgs:         The parsed command line
 * - SkillCommandIo:    What the command needs of the machine
 * - parseSkillArgs():  Parse it, or say why it is wrong
 * - runSkillCommand(): Run it
 * - terminalChoice():  The question, asked on the terminal
 */

import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { basename, dirname, join, resolve } from 'node:path';
import { COMMAND_CODES } from '../core/schema/problem-codes.js';
import { cliCommand } from './init-command.js';
import { commandProblem, jsonFailure } from './json-diagnostics.js';
import { identifySkill, packagedSkill, SKILL_FILE, SKILL_NAME } from './skill-file.js';

/** An agent whose folders are known. */
export type SkillAgent = 'claude' | 'antigravity';

/** Where one agent looks for skills. */
interface AgentFolders {
  /** Its name, as people know it. */
  readonly label: string;
  /** Its skills folder in a project, relative to the project. */
  readonly project: readonly string[];
  /** Its skills folder for every project. */
  readonly global: (home: string, env: NodeJS.ProcessEnv) => string;
  /** Whether it takes the global copy when a project has one of the same name. */
  readonly globalWins: boolean;
}

/**
 * The agents, in the order they are offered.
 * https://code.claude.com/docs/en/skills and https://antigravity.google/docs/skills
 */
export const SKILL_AGENTS: Readonly<Record<SkillAgent, AgentFolders>> = {
  claude: {
    label: 'Claude Code',
    project: ['.claude', 'skills'],
    // CLAUDE_CONFIG_DIR takes the place of ~/.claude, skills included. Its
    // documentation does not say so of skills; tried with Claude Code 2.1.358.
    global: (home, env) => resolve(env['CLAUDE_CONFIG_DIR'] || join(home, '.claude'), 'skills'),
    globalWins: true,
  },
  antigravity: {
    label: 'Antigravity',
    project: ['.agents', 'skills'],
    global: (home) => join(home, '.gemini', 'config', 'skills'),
    globalWins: false,
  },
};

const AGENT_NAMES = Object.keys(SKILL_AGENTS) as SkillAgent[];

/** The parsed `skill` command line. */
export interface SkillArgs {
  /** `--for`, in the order given, each once; empty when none was. */
  readonly agents: readonly SkillAgent[];
  /** `--global`: the folder for every project. */
  readonly global: boolean;
  /** `--dir`: a skills folder of any other agent. */
  readonly dir: string | undefined;
  /** `--force`: replace a file that is not an untouched copy. */
  readonly force: boolean;
}

/** What the command needs of the machine; the tests give it their own. */
export interface SkillCommandIo {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  readonly cwd: string;
  readonly home: string;
  readonly env: NodeJS.ProcessEnv;
  readonly json: boolean;
  /** Asks which agents; undefined where there is nobody to ask. */
  readonly choose: ((question: string) => Promise<string>) | undefined;
}

// isAgent
// Whether a word names an agent whose folders are known.
function isAgent(value: string): value is SkillAgent {
  return (AGENT_NAMES as readonly string[]).includes(value);
}

/**
 * @brief Parses `skill install [--for <agent>]... [--global] [--dir <folder>] [--force]`.
 *
 * Strict, as `init` is: a command that writes files must not silently ignore a
 * mistyped flag.
 *
 * @param args Subcommand arguments, global flags already removed.
 * @return The options, or `{ error }` with the message for a usage error.
 */
export function parseSkillArgs(args: readonly string[]): SkillArgs | { readonly error: string } {
  const agents: SkillAgent[] = [];
  let verb: string | undefined;
  let global = false;
  let force = false;
  let dir: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '--global') {
      global = true;
    } else if (arg === '--force') {
      force = true;
    } else if (arg === '--for' || arg === '--dir') {
      const value = args[++i];
      if (value === undefined || value.startsWith('-')) return { error: `${arg} needs a value.` };
      if (arg === '--dir') {
        dir = value;
      } else if (!isAgent(value)) {
        return { error: `--for takes ${AGENT_NAMES.join(' or ')}; got '${value}'. For any other agent, name its skills folder with --dir.` };
      } else if (!agents.includes(value)) {
        agents.push(value);
      }
    } else if (arg.startsWith('-')) {
      return { error: `Unknown option for skill: ${arg}` };
    } else if (verb === undefined) {
      verb = arg;
    } else {
      return { error: `skill install takes no names; got '${arg}'.` };
    }
  }
  if (verb !== 'install') return { error: verb === undefined ? 'skill needs a verb: skill install.' : `Unknown verb for skill: '${verb}'. There is one: install.` };
  if (dir !== undefined && (global || agents.length > 0)) {
    return { error: '--dir names the folder itself, so it goes with neither --for nor --global.' };
  }
  return { agents, global, dir, force };
}

/** A file the command would write. */
interface Place {
  /** The agent it is for; undefined with `--dir`. */
  readonly agent: SkillAgent | undefined;
  readonly path: string;
}

/** A place, and what would be done there. */
interface Planned extends Place {
  readonly action: 'created' | 'updated' | 'unchanged';
}

/** Something at a place that this command may not replace. */
class InTheWayError extends Error {}

/**
 * @brief Runs `u8g2gl skill install`.
 *
 * Every place is checked before any is written, so a refusal writes nothing.
 *
 * @param args From {@link parseSkillArgs}.
 * @param io   The machine, or a test's stand-in for it.
 * @return The exit status, or `{ usage }` when no agent was named and there was
 *         nobody to ask: a command used wrongly, which the caller reports.
 */
export async function runSkillCommand(args: SkillArgs, io: SkillCommandIo): Promise<number | { readonly usage: string }> {
  // --- Step 1: Which agents ---
  let agents = args.agents;
  if (args.dir === undefined && agents.length === 0) {
    const chosen = io.json || io.choose === undefined ? undefined : agentsOf(await io.choose(question(args.global)));
    if (chosen === undefined) return { usage: choices(args.global) };
    agents = chosen;
  }

  // --- Step 2: What would be done, everywhere, before anything is ---
  const text = packagedSkill();
  if (text === undefined) return refuse(io, COMMAND_CODES.BROKEN_INSTALL, 'This copy of u8g2gl has no skill in it. Install it again: npm install -g u8g2gl.');
  const places: readonly Place[] =
    args.dir === undefined
      ? agents.map((agent) => ({ agent, path: skillPath(args.global ? globalFolder(agent, io) : projectFolder(agent, io)) }))
      : [{ agent: undefined, path: dirPath(resolve(io.cwd, args.dir)) }];
  let planned: readonly Planned[];
  try {
    planned = places.map((place) => ({ ...place, action: actionAt(place.path, text, args.force) }));
  } catch (error) {
    if (error instanceof InTheWayError) return refuse(io, COMMAND_CODES.SKILL_FILE_IN_THE_WAY, error.message);
    throw error;
  }

  // --- Step 3: Write ---
  for (const { path, action } of planned) {
    if (action === 'unchanged') continue;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }

  // --- Step 4: Report ---
  const notes = args.global ? [] : planned.flatMap(({ agent, path }) => (agent === undefined ? [] : hiddenBy(agent, path, io)));
  if (io.json) {
    const files = planned.map(({ agent, path, action }) => ({ ...(agent === undefined ? {} : { agent }), path, action }));
    io.out(JSON.stringify({ files, notes }, null, 2));
    return 0;
  }
  for (const { path, action } of planned) io.out(`  ${action}: ${path}`);
  for (const note of notes) io.out(`\nNote: ${note}`);
  io.out(`\nStart a new conversation with your agent and ask for a screen, or type /${SKILL_NAME}.`);
  return 0;
}

// refuse
// Reports why nothing was written, and gives the exit status.
//   io      — where to
//   code    — the problem's code
//   message — what is wrong, and what to do
function refuse(io: SkillCommandIo, code: string, message: string): number {
  if (io.json) io.out(JSON.stringify(jsonFailure([commandProblem(code, message)], { files: [] }), null, 2));
  else io.err(`Error: ${message}`);
  return 1;
}

// globalFolder
// An agent's skills folder for every project.
function globalFolder(agent: SkillAgent, io: SkillCommandIo): string {
  return SKILL_AGENTS[agent].global(io.home, io.env);
}

// projectFolder
// An agent's skills folder in the project the command is run in.
function projectFolder(agent: SkillAgent, io: SkillCommandIo): string {
  return resolve(io.cwd, ...SKILL_AGENTS[agent].project);
}

// skillPath
// The skill's file in a skills folder.
function skillPath(folder: string): string {
  return join(folder, SKILL_NAME, SKILL_FILE);
}

// dirPath
// The skill's file for `--dir`. That names a skills folder, but somebody
// updating a copy may well name the skill's own folder, and a second one
// inside it would never be read. The name alone does not tell the two apart (a
// checkout of this repository has it too), so the file has to be there.
//   dir — the folder, absolute
function dirPath(dir: string): string {
  const own = join(dir, SKILL_FILE);
  return basename(dir) === SKILL_NAME && lstatSync(own, { throwIfNoEntry: false }) !== undefined ? own : skillPath(dir);
}

// actionAt
// What installing at a path would do; throws InTheWayError when what is there
// may not be replaced. A link is followed, as people keep their skills in one
// folder and link to it: what matters is whether the text is an untouched copy.
//   path  — the skill's file
//   text  — what would be written
//   force — whether another file may be replaced
function actionAt(path: string, text: string, force: boolean): Planned['action'] {
  let there: string;
  try {
    there = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' && lstatSync(path, { throwIfNoEntry: false }) === undefined) return 'created';
    if (code === 'ENOENT' || code === 'EISDIR') throw new InTheWayError(`'${path}' is not a file that can be replaced. Move it, then run this again.`);
    throw error;
  }
  const copy = identifySkill(there);
  if (copy === 'current') return 'unchanged';
  if (copy === 'older' || force) return there === text ? 'unchanged' : 'updated';
  throw new InTheWayError(
    copy === 'newer'
      ? `'${path}' is from a later version of u8g2gl than this one. Update u8g2gl instead: npm install -g u8g2gl@latest. Or replace the file with --force.`
      : `'${path}' has been edited, or is not U8G2GL's. Nothing was written. Keep what you need from it, then replace it with --force.`,
  );
}

// hiddenBy
// A note when the copy just put in a project will not be the one its agent
// reads, because there is one for every project and that agent prefers it.
//   agent — whose
//   path  — the project's copy
//   io    — where the home folder is
function hiddenBy(agent: SkillAgent, path: string, io: SkillCommandIo): string[] {
  const { label, globalWins } = SKILL_AGENTS[agent];
  const other = skillPath(globalFolder(agent, io));
  if (!globalWins || other === path || lstatSync(other, { throwIfNoEntry: false }) === undefined) return [];
  return [`${label} uses the copy you have for every project before this one: ${other}. Keep it up to date with: ${cliCommand()} skill install --for ${agent} --global`];
}

// question
// What to ask on a terminal.
//   global — whether --global was given
function question(global: boolean): string {
  const options = AGENT_NAMES.map((agent, i) => `  ${i + 1}  ${SKILL_AGENTS[agent].label}`);
  const where = global ? 'for every project' : 'in this folder';
  return `Install the U8G2GL skill ${where}, for which agent?\n${options.join('\n')}\n  ${AGENT_NAMES.length + 1}  Both\nNumber: `;
}

// agentsOf
// The agents an answer to question() names; undefined for any other answer.
function agentsOf(answer: string): readonly SkillAgent[] | undefined {
  const index = Number(answer.trim()) - 1;
  if (index === AGENT_NAMES.length) return AGENT_NAMES;
  const agent = AGENT_NAMES[index];
  return agent === undefined ? undefined : [agent];
}

// choices
// The usage error for a command that names no agent: the commands to choose from.
//   global — whether --global was given
function choices(global: boolean): string {
  const command = `${cliCommand()} skill install`;
  const lines = AGENT_NAMES.map((agent) => `  ${command} --for ${agent}${global ? ' --global' : ''}`);
  return `Say which agent the skill is for. Nothing was written.\n${lines.join('\n')}\n  ${command} --dir <its skills folder>   (any other agent)`;
}

/**
 * @brief Asks a question on the terminal.
 *
 * @param text What to ask.
 * @return The answer as typed; empty when the terminal was closed.
 */
export function terminalChoice(text: string): Promise<string> {
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((answer) => {
    terminal.on('close', () => answer(''));
    terminal.question(text, (typed) => {
      answer(typed);
      terminal.close();
    });
  });
}
