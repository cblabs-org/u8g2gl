/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/skill-command.test.ts
 * Purpose: `skill install` writes the skill where each agent looks for it, and
 *          never over something a person wrote. The skill itself keeps to the
 *          format both agents read, and cannot change without a new revision,
 *          or every copy already installed would look edited.
 * Description: Runs the command in this process with a home folder, a project
 *              and an environment of the test's own: nothing here may touch the
 *              real `~/.claude` or `~/.gemini`. The last block runs the built
 *              CLI, with HOME set to a temporary folder.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { parseAgentGuideArgs, readAgentGuide, skillNote } from '../../src/node/agent-guide.js';
import { parseSkillArgs, runSkillCommand } from '../../src/node/skill-command.js';
import { fingerprint, identifySkill, packagedSkill, SKILL_REVISION } from '../../src/node/skill-file.js';
import { makeTempDir, removeTempDirs } from './design/temp-project.js';

const CLI = resolve(__dirname, '../../dist/node/cli.js');
const SKILL = packagedSkill() ?? '';
/** A copy from a version of u8g2gl later than this one. */
const NEWER = SKILL.replace(/--skill \d+/, `--skill ${SKILL_REVISION + 1}`);

let project = '';
let home = '';

beforeEach(() => {
  const root = makeTempDir('skill');
  [project, home] = [join(root, 'project'), join(root, 'home')];
  mkdirSync(project);
  mkdirSync(home);
});

afterAll(removeTempDirs);

/** What a run did. */
interface Ran {
  readonly status: Awaited<ReturnType<typeof runSkillCommand>>;
  readonly out: string;
  readonly err: string;
}

// install
// Runs `skill install` with the given options, words apart by a space.
//   line    — the options
//   options — an answer to the question, --json, or more environment
async function install(line = '', options: { answer?: string; json?: boolean; env?: NodeJS.ProcessEnv } = {}): Promise<Ran> {
  const args = parseSkillArgs(['install', ...line.split(' ').filter((word) => word !== '')]);
  if ('error' in args) throw new Error(args.error);
  const [out, err]: [string[], string[]] = [[], []];
  const { answer } = options;
  const status = await runSkillCommand(args, {
    out: (text) => out.push(text),
    err: (text) => err.push(text),
    cwd: project,
    home,
    env: options.env ?? {},
    json: options.json ?? false,
    choose: answer === undefined ? undefined : () => Promise.resolve(answer),
  });
  return { status, out: out.join('\n'), err: err.join('\n') };
}

// put
// Writes a file and the folders above it.
function put(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const read = (path: string): string => readFileSync(path, 'utf8');
const claudeCopy = (): string => join(project, '.claude/skills/u8g2gl/SKILL.md');

describe('the skill', () => {
  it('keeps to the format both agents read', () => {
    expect(SKILL).toMatch(/^---\nname: u8g2gl\ndescription: "[^"\n]{1,1024}"\n---\n\n# /);
    expect(SKILL.split('\n').length).toBeLessThan(500);
  });

  it('sends its agent to the guide, with its own revision', () => {
    expect(SKILL).toContain(`\nu8g2gl agent-guide --skill ${SKILL_REVISION}\n`);
  });

  it('changes only with a new revision', () => {
    // On failure: add this fingerprint to SHIPPED in src/node/skill-file.ts and
    // raise the number in the skill. Replace the last one only if no beta or
    // stable release has carried it.
    expect(identifySkill(SKILL), fingerprint(SKILL)).toBe('current');
  });
});

describe('skill install', () => {
  it.each([
    ['--for claude', () => join(project, '.claude/skills')],
    ['--for claude --global', () => join(home, '.claude/skills')],
    ['--for antigravity', () => join(project, '.agents/skills')],
    ['--for antigravity --global', () => join(home, '.gemini/config/skills')],
    ['--dir elsewhere/skills', () => join(project, 'elsewhere/skills')],
  ])('%s writes the skill there, and nowhere else', async (line, folder) => {
    const { status, out } = await install(line);
    const path = join(folder(), 'u8g2gl/SKILL.md');
    expect(status).toBe(0);
    expect(out).toContain(`created: ${path}`);
    expect(read(path)).toBe(SKILL);
    const written = [project, home].flatMap((root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()));
    expect(written).toHaveLength(1);
  });

  it('writes for both agents when both are named', async () => {
    await install('--for claude --for antigravity --for claude');
    expect(read(claudeCopy())).toBe(SKILL);
    expect(read(join(project, '.agents/skills/u8g2gl/SKILL.md'))).toBe(SKILL);
  });

  it("follows Claude Code's CLAUDE_CONFIG_DIR", async () => {
    await install('--for claude --global', { env: { CLAUDE_CONFIG_DIR: join(home, 'conf') } });
    expect(read(join(home, 'conf/skills/u8g2gl/SKILL.md'))).toBe(SKILL);
    expect(existsSync(join(home, '.claude'))).toBe(false);
  });

  it.each([
    ['1', ['.claude']],
    [' 2 ', ['.agents']],
    ['3', ['.agents', '.claude']],
  ])('with no agent named it asks, and %j installs for %j', async (answer, folders) => {
    expect((await install('', { answer })).status).toBe(0);
    expect(readdirSync(project).sort()).toEqual(folders);
  });

  it.each([
    ['nobody to ask', {}],
    ['--json, whoever is there', { answer: '1', json: true }],
    ['an answer that is none of them', { answer: 'yes' }],
    ['no answer', { answer: '' }],
  ])('with %s it lists the choices and writes nothing', async (_, options) => {
    const { status } = await install('', options);
    expect(status).toEqual({ usage: expect.stringMatching(/--for claude\n.*--for antigravity\n.*--dir /) as string });
    expect(readdirSync(project)).toEqual([]);
  });

  it('leaves a current copy alone, with either line ending', async () => {
    for (const text of [SKILL, SKILL.replaceAll('\n', '\r\n')]) {
      put(claudeCopy(), text);
      expect((await install('--for claude')).out).toContain('unchanged: ');
      expect(read(claudeCopy())).toBe(text);
    }
  });

  it.each([
    ['edited', `${SKILL}\nAlways use the big font.\n`, 'has been edited'],
    ["somebody's own", 'my notes', 'has been edited'],
    ['newer', NEWER, 'later version'],
  ])('refuses a copy that is %s, and writes nothing at all', async (_, text, why) => {
    put(claudeCopy(), text);
    const { status, err } = await install('--for antigravity --for claude');
    expect(status).toBe(1);
    expect(err).toContain(claudeCopy());
    expect(err).toContain(why);
    expect(read(claudeCopy())).toBe(text);
    expect(existsSync(join(project, '.agents'))).toBe(false);

    expect((await install('--for claude --force')).out).toContain('updated: ');
    expect(read(claudeCopy())).toBe(SKILL);
  });

  it('refuses a folder and a dangling link in its place, --force or not', async () => {
    mkdirSync(claudeCopy(), { recursive: true });
    expect((await install('--for claude --force')).status).toBe(1);
    mkdirSync(join(project, '.agents/skills/u8g2gl'), { recursive: true });
    symlinkSync(join(project, 'gone'), join(project, '.agents/skills/u8g2gl/SKILL.md'));
    expect((await install('--for antigravity --force')).status).toBe(1);
  });

  it("--dir takes the skill's own folder too, to update what is in it", async () => {
    put(join(project, 'skills/u8g2gl/SKILL.md'), 'old');
    await install('--dir skills/u8g2gl --force');
    expect(read(join(project, 'skills/u8g2gl/SKILL.md'))).toBe(SKILL);
    expect(existsSync(join(project, 'skills/u8g2gl/u8g2gl'))).toBe(false);
  });

  it('says when Claude Code will use the global copy and not this one', async () => {
    await install('--for claude --global');
    expect((await install('--for claude')).out).toContain(`Note: Claude Code uses the copy you have for every project before this one: ${join(home, '.claude/skills')}`);
    await install('--for antigravity --global');
    expect((await install('--for antigravity')).out).not.toContain('Note:');
  });

  it.each([
    [[], 'needs a verb'],
    [['remove'], 'Unknown verb'],
    [['install', 'claude'], 'takes no names'],
    [['install', '--for', 'cursor'], '--dir'],
    [['install', '--for'], 'needs a value'],
    [['install', '--dir', 'x', '--global'], 'neither'],
    [['install', '--dir', 'x', '--for', 'claude'], 'neither'],
    [['install', '--globl'], 'Unknown option'],
  ])('is used wrongly as %j', (args, why) => {
    expect(parseSkillArgs(args)).toEqual({ error: expect.stringContaining(why) as string });
  });
});

describe('agent-guide', () => {
  it('reads the package\'s own copy first', () => {
    const root = makeTempDir('guide-package');
    expect(readAgentGuide(root)).toBeUndefined();
    put(join(root, 'docs/agents.md'), 'packed\n');
    expect(readAgentGuide(root)).toBe('packed\n');
  });

  it('has something to say only about a skill that is not its own', () => {
    expect(skillNote(undefined)).toBeUndefined();
    expect(skillNote(SKILL_REVISION)).toBeUndefined();
    expect(skillNote(SKILL_REVISION - 1)).toContain('skill install --dir <folder>');
    expect(skillNote(SKILL_REVISION + 1)).toContain('npm install -g u8g2gl@latest');
  });

  it.each([[['--skill']], [['--skill', 'one']], [['--skill', '0']], [['guide']], [['--skil', '1']]])('is used wrongly as %j', (args) => {
    expect(parseAgentGuideArgs(args)).toHaveProperty('error');
  });
});

describe('the built CLI', () => {
  // run
  // The built CLI in the project, with the test's home folder.
  function run(...args: string[]): { status: number | null; stdout: string; stderr: string } {
    const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home };
    delete env['CLAUDE_CONFIG_DIR'];
    return spawnSync(process.execPath, [CLI, ...args], { cwd: project, env, encoding: 'utf8' });
  }

  it('installs into the home folder', () => {
    expect(run('skill', 'install', '--for', 'claude', '--for', 'antigravity', '--global').status).toBe(0);
    expect(read(join(home, '.claude/skills/u8g2gl/SKILL.md'))).toBe(SKILL);
    expect(read(join(home, '.gemini/config/skills/u8g2gl/SKILL.md'))).toBe(SKILL);
  });

  it('exits 2 with the choices where there is no terminal', () => {
    const { status, stderr } = run('skill', 'install', '--global');
    expect(status).toBe(2);
    expect(stderr).toContain('skill install --for antigravity --global');
  });

  it('prints the guide alone, and a note first for a skill of another revision', () => {
    const guide = readAgentGuide() ?? '';
    expect(run('agent-guide').stdout).toBe(guide);
    expect(run('agent-guide', '--skill', String(SKILL_REVISION)).stdout).toBe(guide);
    const noted = run('agent-guide', '--skill', '999').stdout;
    expect(noted).toMatch(/^> The u8g2gl skill .*\n\n# /);
    expect(noted.endsWith(guide)).toBe(true);
  });
});
