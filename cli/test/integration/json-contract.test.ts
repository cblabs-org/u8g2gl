/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/json-contract.test.ts
 * Purpose: Holds every command to what a script may rely on from 1.0
 *          (docs/reference/compatibility.md): with `--json`, one object and
 *          nothing else on stdout, whether it worked or not; problems always
 *          as `diagnostics` of one shape; and exit status 0 for done, 1 for
 *          the project or the work failed, 2 for a command used wrongly.
 * Description: Runs the built CLI. The commands, and `toolchain`'s verbs, are
 *              read from the source, never listed here, so a new one fails
 *              this test until CASES says how to make it work and how to make
 *              it fail. What needs no example, an unknown option, is tried on
 *              every one of them without being asked. Each answer's own fields
 *              must also be named in the command's section of
 *              docs/reference/cli.md. What each command answers is its own
 *              test's business.
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROBLEM_CODES } from '../../src/core/schema/problem-codes.js';
import { locateFrameworkWasm } from '../../src/node/render/framework-wasm.js';
import { EMSCRIPTEN_VERSION } from '../../src/node/toolchain/toolchain-paths.js';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';
import { fakeEmscripten } from '../node/toolchain/fake-host.js';

const CLI_ROOT = resolve(__dirname, '../..');
const CLI = join(CLI_ROOT, 'dist/node/cli.js');
const SETUP = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const OTHER_SETUP = 'U8G2_SH1106_128X64_NONAME_F_HW_I2C';

/** How to make a command do its work, and how to make it fail at it. */
interface Cases {
  /** Command lines that exit 0. */
  readonly done: readonly (readonly string[])[];
  /** Command lines that exit 1; `[]` for a command that cannot fail, which has to be said. */
  readonly failed: readonly (readonly string[])[];
  /** Usage errors of its own, besides the ones tried on every command. */
  readonly wrong?: readonly (readonly string[])[];
}

/**
 * Every command, `toolchain` by verb. They run in a folder with `good`, a
 * project that generates; `bad`, one with an element that has no name; `empty`;
 * and `mine`, a skills folder with a skill somebody wrote. PORT stands for a port already in use, and `+path` as the last word
 * for an Emscripten on PATH that is asked for.
 */
const CASES: Readonly<Record<string, Cases>> = {
  init: { done: [['init', 'new'], ['init', 'sketch', '--arduino', '--display', SETUP]], failed: [['init', 'good'], ['init', 'x', '--display', 'NOPE'], ['init', 'x', '--name', '9']], wrong: [['init', 'a', 'b']] },
  validate: { done: [['validate', 'good'], ['validate', 'good', '--fix-names']], failed: [['validate', 'bad'], ['validate', 'nowhere'], ['validate', 'empty']] },
  generate: { done: [['generate', 'good']], failed: [['generate', 'bad'], ['generate', 'nowhere'], ['generate', 'good', '--target', 'nope'], ['generate', 'good', '--out', 'good/u8g2gl.xml']], wrong: [['generate', '--target'], ['generate', '--target-kind', 'toaster']] },
  render: { done: [['render', 'good'], ['render', 'good', '--out', 'one.png']], failed: [['render', 'bad'], ['render', 'good', '--screen', 'nope'], ['render', 'good', '--focus', 'nope'], ['render', 'good', '--samples', 'nope']], wrong: [['render', '--scale', '99']] },
  elements: { done: [['elements'], ['elements', 'u8g2gl_label'], ['elements', 'subjects']], failed: [['elements', 'lable']] },
  fonts: { done: [['fonts'], ['fonts', '--height', '9999']], failed: [], wrong: [['fonts', '--charset', 'grek']] },
  find: { done: [['find', 'SSD1306'], ['find', 'zzzz'], ['find', '--height', '64'], ['find', '--compare', SETUP, OTHER_SETUP]], failed: [['find', '--compare', SETUP, 'NOPE']], wrong: [['find'], ['find', '--bus', 'foo'], ['find', '--compare', SETUP]] },
  catalogue: { done: [['catalogue']], failed: [], wrong: [['catalogue', 'SSD1306']] },
  display: { done: [['display', SETUP], ['display', SETUP, '--snippet']], failed: [['display', 'NOPE']], wrong: [['display'], ['display', SETUP, '--rotation', 'R9']] },
  design: { done: [['design', 'good', '--no-open', '--port', '0']], failed: [['design', 'empty', '--no-open'], ['design', 'good', '--no-open', '--port', 'PORT']], wrong: [['design', 'good', '--port', 'x'], ['design', 'good', '--no-open', '--editor', "'x"]] },
  'agent-guide': { done: [['agent-guide'], ['agent-guide', '--skill', '999']], failed: [], wrong: [['agent-guide', '--skill', 'x']] },
  skill: { done: [['skill', 'install', '--for', 'claude'], ['skill', 'install', '--for', 'antigravity', '--global']], failed: [['skill', 'install', '--dir', 'mine']], wrong: [['skill'], ['skill', 'install'], ['skill', 'install', '--for', 'x']] },
  'toolchain status': { done: [['toolchain', 'status', '+path']], failed: [['toolchain', 'status']], wrong: [['toolchain', 'status', '--toolchain', 'mine']] },
  'toolchain path': { done: [['toolchain', 'path', '+path']], failed: [['toolchain', 'path']] },
  'toolchain install': { done: [['toolchain', 'install', '+path']], failed: [['toolchain', 'install']], wrong: [['toolchain', 'install', '--toolchain', 'path']] },
};

/** Command lines that are wrong before there is a command, or whichever it is. */
const WRONG_ALWAYS: readonly (readonly string[])[] = [[], ['nonsense'], ['--nonsense'], ['toolchain'], ['toolchain', 'nonsense']];

// arrayLiteral
// The quoted strings of `const NAME … = [ … ]` in a source file.
function arrayLiteral(file: string, name: string): string[] {
  const text = readFileSync(join(CLI_ROOT, 'src/node', file), 'utf8');
  const body = new RegExp(`const ${name}\\b[^=]*=\\s*\\[([^\\]]*)\\]`).exec(text)?.[1] ?? '';
  return [...body.matchAll(/'([^']+)'/g)].map((match) => match[1] as string);
}

/** Every command there is, `toolchain` by verb, from the CLI's own lists. */
const COMMANDS = arrayLiteral('cli.ts', 'KNOWN_COMMANDS').flatMap((command) =>
  command === 'toolchain' ? arrayLiteral('toolchain/toolchain-command.ts', 'VERBS').map((verb) => `toolchain ${verb}`) : [command],
);

/** What a command did. */
interface Outcome {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

let cwd: string;
let env: NodeJS.ProcessEnv;
let onPath: string;
let taken: Server;

beforeAll(async () => {
  // A home of its own, so what this machine has installed changes nothing.
  cwd = makeTempDir('json-contract');
  const home = join(cwd, 'home');
  env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CACHE_HOME: join(home, 'cache'), LOCALAPPDATA: join(home, 'local'), PATH: '/usr/bin:/bin' };
  delete env.U8G2GL_TOOLCHAIN;
  delete env.U8G2GL_EDITOR;
  delete env.CLAUDE_CONFIG_DIR; // Or `skill install --global` would leave the home above.
  onPath = fakeEmscripten(join(cwd, 'emscripten'), EMSCRIPTEN_VERSION);
  mkdirSync(join(cwd, 'empty'));
  for (const name of ['good', 'bad']) spawnSync(process.execPath, [CLI, 'init', name, '--display', SETUP], { cwd });
  const screen = join(cwd, 'bad/screens/screen_main.xml');
  writeFileSync(screen, readFileSync(screen, 'utf8').replace('<view>', '<view>\n<u8g2gl_box x="0" y="0" width="4" height="4" />'));
  mkdirSync(join(cwd, 'mine/u8g2gl'), { recursive: true });
  writeFileSync(join(cwd, 'mine/u8g2gl/SKILL.md'), 'mine');
  taken = createServer();
  await new Promise<void>((listening) => taken.listen(0, '127.0.0.1', listening));
});

afterAll(() => {
  taken.close();
  removeTempDirs();
});

// run
// The built CLI, to its end. A server that has answered is stopped as Ctrl-C
// stops it, so what it printed is all of it.
//   args — as CASES gives them
function run(args: readonly string[]): Promise<Outcome> {
  const asksPath = args.at(-1) === '+path';
  const line = (asksPath ? args.slice(0, -1) : args).map((arg) => (arg === 'PORT' ? String((taken.address() as AddressInfo).port) : arg));
  const child = spawn(process.execPath, [CLI, ...line, '--json'], {
    cwd,
    env: asksPath ? { ...env, U8G2GL_TOOLCHAIN: 'path', PATH: `${onPath}:${env.PATH}` } : env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((done) => {
    let [stdout, stderr] = ['', ''];
    child.stdout.on('data', (chunk) => {
      stdout += String(chunk);
      if (line[0] === 'design' && stdout.includes('"url"')) child.kill('SIGINT');
    });
    child.stderr.on('data', (chunk) => (stderr += String(chunk)));
    child.on('close', (code) => done({ code, stdout, stderr }));
  });
}

/** An attribute's default can be an empty text, which is not the same as none. */
const MAY_BE_EMPTY = /\.default$/;

// emptyFields
// The path of every field that is there with nothing to say. An empty list is
// an answer, "none", so it is not one of them.
function emptyFields(value: unknown, path = ''): string[] {
  if (value === null || value === '') return MAY_BE_EMPTY.test(path) ? [] : [path];
  if (typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, field]) => emptyFields(field, `${path}.${key}`));
}

/** The fields of a diagnostic, as docs/reference/cli.md gives them. */
const DIAGNOSTIC_FIELDS = ['code', 'severity', 'file', 'line', 'column', 'message', 'suggestions', 'help'];

// brokenRules
// Which of the rules an answer breaks, in words; none for a good one.
//   outcome — what the command did
//   status  — the exit status it should have had
function brokenRules({ code, stdout, stderr }: Outcome, status: 0 | 1 | 2): string[] {
  const broken: string[] = [];
  const rule = (holds: boolean, what: string): void => void (holds || broken.push(what));
  rule(code === status, `exit ${code}, not ${status}: ${stderr}`);

  // --- One object, and nothing else ---
  let answer: Record<string, unknown>;
  try {
    answer = JSON.parse(stdout) as Record<string, unknown>;
  } catch {
    return [...broken, `stdout is not one piece of JSON: ${stdout.slice(0, 200)}`];
  }
  if (answer === null || typeof answer !== 'object' || Array.isArray(answer)) return [...broken, 'stdout is not an object'];
  rule(!('error' in answer), 'a problem is in `error`');
  broken.push(...emptyFields(answer).map((path) => `${path} is there with nothing to say`));

  // --- Problems, always the same way ---
  const { diagnostics, errors, warnings } = answer as { diagnostics?: Record<string, unknown>[]; errors?: number; warnings?: number };
  if (diagnostics === undefined) {
    rule(status === 0 && errors === undefined && warnings === undefined, 'no diagnostics');
    return broken;
  }
  const count = (severity: string): number => diagnostics.filter((diagnostic) => diagnostic.severity === severity).length;
  rule(errors === count('error') && warnings === count('warning'), 'errors and warnings do not count the diagnostics');
  rule((status === 0) === (errors === 0), `${errors} errors at exit ${status}`);
  for (const diagnostic of diagnostics) {
    const which = JSON.stringify(diagnostic);
    const fields = Object.keys(diagnostic);
    rule(fields.join() === DIAGNOSTIC_FIELDS.filter((field) => fields.includes(field)).join(), `other fields, or another order: ${which}`);
    rule(['code', 'severity', 'message', 'help'].every((field) => typeof diagnostic[field] === 'string'), `a field is missing: ${which}`);
    rule(PROBLEM_CODES.has(String(diagnostic.code)), `not a known code: ${which}`);
    const place = ['file', 'line', 'column'].filter((field) => fields.includes(field)).length;
    rule(place === 0 || place === 3, `part of a place: ${which}`);
    rule((diagnostic.code === 'U8G2GL_USAGE') === (status === 2), `U8G2GL_USAGE goes with exit 2 alone: ${which}`);
  }
  if (status === 2) rule(Object.keys(answer).join() === 'diagnostics,errors,warnings', 'a usage error has one shape');
  return broken;
}

/** Whether this checkout has the module that draws, which `render` needs; CI's cli job builds none. */
const canDraw = ((): boolean => {
  try {
    locateFrameworkWasm();
    return true;
  } catch {
    return false;
  }
})();

const reference = readFileSync(resolve(CLI_ROOT, '../docs/reference/cli.md'), 'utf8');

// undocumented
// The fields of an answer its command's section of the reference does not name.
function undocumented(command: string, stdout: string): string[] {
  const section = reference.split(/^## /m).find((text) => text.startsWith(`\`u8g2gl ${command.split(' ')[0]}\``)) ?? '';
  return Object.keys(JSON.parse(stdout) as object).filter((field) => !section.includes(`"${field}"`));
}

describe('with --json, every command', () => {
  it('is covered here, with a way to make it work and a way to make it fail', () => {
    expect(COMMANDS.length).toBeGreaterThanOrEqual(13); // The scan itself still finds them.
    expect(Object.keys(CASES).sort()).toEqual([...COMMANDS].sort());
    expect(COMMANDS.filter((command) => CASES[command]?.done.length === 0)).toEqual([]);
  });

  const each = (kind: 'done' | 'failed' | 'wrong'): [string, readonly string[]][] =>
    Object.entries(CASES).flatMap(([command, cases]) => (cases[kind] ?? []).map((args): [string, readonly string[]] => [command, args]));

  // Without the module `render` can still be held to how it fails, and
  // designer/test/unit/render-command.test.ts pins its answer in full.
  it.each(each('done').filter(([command]) => command !== 'render' || canDraw))('%s answers with one object, exit 0: %j', async (command, args) => {
    const outcome = await run(args);
    expect(brokenRules(outcome, 0)).toEqual([]);
    expect(undocumented(command, outcome.stdout)).toEqual([]);
  });

  it.each(each('failed'))('%s says why it failed in diagnostics, exit 1: %j', async (command, args) => {
    const outcome = await run(args);
    expect(brokenRules(outcome, 1)).toEqual([]);
    expect(undocumented(command, outcome.stdout).filter((field) => !['diagnostics', 'errors', 'warnings'].includes(field))).toEqual([]);
  });

  it.each([...COMMANDS.map((command) => [...command.split(' '), '--no-such-option']), ...WRONG_ALWAYS, ...each('wrong').map(([, args]) => args)].map((args) => [args]))(
    'used wrongly is U8G2GL_USAGE, exit 2: %j',
    async (args) => {
      expect(brokenRules(await run(args), 2)).toEqual([]);
    },
  );

  it.each([[['--version']], [['--help']], [['find', '--help']]])('and %j is one object too', async (args) => {
    expect(brokenRules(await run(args), 0)).toEqual([]);
  });

  it('exits 1 with no error only for generate --check, which says which files are stale', async () => {
    const { code, stdout } = await run(['generate', 'good', '--check', '--out', 'fresh']);
    const { errors, files } = JSON.parse(stdout) as { errors: number; files: { action: string }[] };
    expect([code, errors, files[0]?.action]).toEqual([1, 0, 'created']);
  });
});

describe('the rules themselves', () => {
  const outcome = (code: number, answer: unknown): Outcome => ({ code, stdout: typeof answer === 'string' ? answer : JSON.stringify(answer), stderr: '' });
  const usage = { code: 'U8G2GL_USAGE', severity: 'error', message: 'wrong', help: 'https://u8g2gl.com/help#usage' };

  it('pass a good answer and catch each kind of bad one', () => {
    expect(brokenRules(outcome(2, { diagnostics: [usage], errors: 1, warnings: 0 }), 2)).toEqual([]);
    expect(brokenRules(outcome(0, []), 0)).toEqual(['stdout is not an object']);
    expect(brokenRules(outcome(0, 'Hello\n{}'), 0)[0]).toMatch(/not one piece of JSON/);
    expect(brokenRules(outcome(1, { error: 'wrong' }), 1)).toEqual(['a problem is in `error`', 'no diagnostics']);
    expect(brokenRules(outcome(0, { display: null, macro: '' }), 0)).toEqual(['.display is there with nothing to say', '.macro is there with nothing to say']);
    expect(brokenRules(outcome(1, { diagnostics: [usage], errors: 1, warnings: 0 }), 2)[0]).toMatch(/^exit 1, not 2/);
    expect(brokenRules(outcome(1, { diagnostics: [], errors: 0, warnings: 0 }), 1)).toEqual(['0 errors at exit 1']);
    expect(brokenRules(outcome(2, { files: [], diagnostics: [{ ...usage, offendingText: 'x' }], errors: 1, warnings: 0 }), 2)).toHaveLength(2);
  });
});
