/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/cli-reference.test.ts
 * Purpose: Keeps the CLI's three descriptions of itself in step: the commands
 *          and options the code actually dispatches and parses, what
 *          `u8g2gl --help` prints, and docs/reference/cli.md. Before D-1 the
 *          README and --help had drifted apart, and a reference written by hand
 *          would drift next; this test is what stops it.
 * Description: The lists come from the code, never from a copy kept here:
 *              the commands from cli.ts's KNOWN_COMMANDS and its
 *              `subcommand === '…'` dispatch, and each command's options from
 *              the string literals its own parser compares arguments with.
 *              cli.ts runs the CLI when it is imported, so its source is read
 *              as text rather than imported. The only table here says where each
 *              command's parser lives; a dispatched command missing from it
 *              fails the test, so a new command cannot slip past. --help is the
 *              built CLI's (dist/node/cli.js, as test/integration/init.test.ts
 *              runs it), and each option must appear in its own command's
 *              section of the help and of the reference, not merely somewhere.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CLI_ROOT = resolve(__dirname, '../..');
const CLI = resolve(CLI_ROOT, 'dist/node/cli.js');
const REFERENCE = resolve(CLI_ROOT, '../docs/reference/cli.md');

/** The pseudo-command the global flags are listed under, in the help and the reference. */
const GLOBAL = 'global';

/**
 * Where each command's arguments are parsed: a source file under src/node and
 * the top-level function that compares them. `catalogue` takes no options, so
 * it has no parser. Every option a command accepts is a quoted literal in that
 * function; that is what the house parsers look like, and the test fails
 * loudly rather than quietly finding nothing if one stops looking like it.
 */
const PARSERS: Readonly<Record<string, { readonly file: string; readonly fn: string } | null>> = {
  [GLOBAL]: { file: 'cli.ts', fn: 'runCli' },
  init: { file: 'init-command.ts', fn: 'parseInitArgs' },
  validate: { file: 'cli.ts', fn: 'parseValidateArgs' },
  generate: { file: 'cli.ts', fn: 'parseGenerateArgs' },
  render: { file: 'render/render-command.ts', fn: 'parseRenderArgs' },
  elements: { file: 'elements-command.ts', fn: 'parseElementsArgs' },
  fonts: { file: 'fonts-command.ts', fn: 'parseFontsArgs' },
  find: { file: 'cli.ts', fn: 'parseFindArgs' },
  catalogue: null,
  display: { file: 'cli.ts', fn: 'parseDisplayArgs' },
  design: { file: 'design/design-command.ts', fn: 'parseDesignArgs' },
  toolchain: { file: 'toolchain/toolchain-command.ts', fn: 'parseToolchainArgs' },
  'agent-guide': { file: 'agent-guide.ts', fn: 'parseAgentGuideArgs' },
  skill: { file: 'skill-command.ts', fn: 'parseSkillArgs' },
};

// source
// One file under src/node, as text.
function source(file: string): string {
  return readFileSync(resolve(CLI_ROOT, 'src/node', file), 'utf8');
}

// functionBody
// A top-level function's text, from its signature to the `}` closing it in
// column 0, the way every function in these files ends.
function functionBody(text: string, fn: string): string {
  const start = text.search(new RegExp(`function ${fn}\\(`));
  expect(start, `function ${fn} not found`).toBeGreaterThanOrEqual(0);
  const end = text.indexOf('\n}\n', start);
  expect(end, `end of ${fn} not found`).toBeGreaterThan(start);
  return text.slice(start, end);
}

// quotedFlags
// Every single-quoted option literal ('--x' or '-x') in a piece of source.
function quotedFlags(text: string): string[] {
  return [...new Set([...text.matchAll(/'(--?[a-z][a-z0-9-]*)'/g)].map((m) => m[1] as string))].sort();
}

// arrayLiteral
// The quoted strings of `const NAME … = [ … ]` in a source file.
function arrayLiteral(text: string, name: string): string[] {
  const match = new RegExp(`const ${name}\\b[^=]*=\\s*\\[([^\\]]*)\\]`).exec(text);
  expect(match, `${name} not found`).not.toBeNull();
  return [...(match?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] as string);
}

// sections
// Splits text into named sections: each line `heading(line)` names starts one,
// and its section runs to the next. Text before the first heading is dropped.
function sections(text: string, heading: (line: string) => string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  let current: string | undefined;
  for (const line of text.split('\n')) {
    const name = heading(line);
    if (name !== undefined) {
      current = name;
      out.set(current, '');
    } else if (current !== undefined) {
      out.set(current, `${out.get(current) ?? ''}${line}\n`);
    }
  }
  return out;
}

/** The commands cli.ts accepts, from its own list. */
const cliSource = source('cli.ts');
const KNOWN = arrayLiteral(cliSource, 'KNOWN_COMMANDS');
/** The commands cli.ts actually dispatches. */
const DISPATCHED = [...cliSource.matchAll(/subcommand === '([a-z-]+)'/g)].map((m) => m[1] as string);
/** The verbs `toolchain` takes, from its own list. */
const TOOLCHAIN_VERBS = arrayLiteral(source('toolchain/toolchain-command.ts'), 'VERBS');

/** Each command's options, read from its parser. */
function optionsOf(command: string): string[] {
  const parser = PARSERS[command];
  return parser ? quotedFlags(functionBody(source(parser.file), parser.fn)) : [];
}

const help = spawnSync(process.execPath, [CLI, '--help'], {
  encoding: 'utf8',
  env: { ...process.env, NO_COLOR: '1' },
}).stdout;

// "Init Options:" starts init's section of the help; "Global Options:" the globals'.
const helpSections = sections(help, (line) => /^([A-Z][a-z-]+) Options:$/.exec(line)?.[1]?.toLowerCase());

// "## `u8g2gl init`" starts init's section of the reference; "## Global options" the globals'.
const reference = readFileSync(REFERENCE, 'utf8');
const referenceSections = sections(reference, (line) => {
  if (/^## Global options\s*$/.test(line)) return GLOBAL;
  return /^## `u8g2gl ([a-z-]+)`\s*$/.exec(line)?.[1];
});

// mentions
// Whether a section names a flag as a whole word: `--target` must not be
// satisfied by `--target-kind`.
function mentions(text: string, flag: string): boolean {
  return new RegExp(`(^|[^a-z-])${flag}(?![a-z-])`, 'm').test(text);
}

describe('the CLI reference, --help and the code agree', () => {
  it('reads the code it checks', () => {
    // Guards the scan itself: if a refactor moved the lists, every test below
    // would pass vacuously.
    expect(KNOWN.length).toBeGreaterThanOrEqual(8);
    expect(optionsOf('generate')).toContain('--target-kind');
    expect(optionsOf(GLOBAL)).toContain('--json');
    expect(TOOLCHAIN_VERBS).toContain('install');
  });

  it('dispatches exactly the commands it lists, and says where each parses', () => {
    expect([...DISPATCHED].sort()).toEqual([...KNOWN].sort());
    expect(Object.keys(PARSERS).filter((c) => c !== GLOBAL).sort()).toEqual([...KNOWN].sort());
  });

  it.each(KNOWN)('--help lists %s, with a section of its own', (command) => {
    expect(help).toMatch(new RegExp(`^  ${command} +\\S`, 'm'));
    expect(helpSections.has(command), `no "${command[0]?.toUpperCase()}${command.slice(1)} Options:" section`).toBe(true);
  });

  it.each(KNOWN)('the reference has a section for %s', (command) => {
    expect(referenceSections.has(command), `no "## \`u8g2gl ${command}\`" heading`).toBe(true);
  });

  it.each([GLOBAL, ...KNOWN])('every option %s parses is in its --help section and its reference section', (command) => {
    const options = optionsOf(command);
    const missingFromHelp = options.filter((o) => !mentions(helpSections.get(command) ?? '', o));
    const missingFromReference = options.filter((o) => !mentions(referenceSections.get(command) ?? '', o));
    expect({ missingFromHelp, missingFromReference }).toEqual({ missingFromHelp: [], missingFromReference: [] });
  });

  it('every toolchain verb is in the help and the reference', () => {
    for (const verb of TOOLCHAIN_VERBS) {
      expect(helpSections.get('toolchain')).toContain(`u8g2gl toolchain ${verb}`);
      expect(referenceSections.get('toolchain')).toContain(`u8g2gl toolchain ${verb}`);
    }
  });

  it('the --version example shows no version, which every release would make wrong', () => {
    const example = /^\$ u8g2gl --version\n(.*)$/m.exec(referenceSections.get(GLOBAL) ?? '')?.[1];
    expect(example).toBe('<version>');
  });
});
