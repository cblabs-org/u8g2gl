/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/integration/generate.test.ts
 * Purpose: End-to-end tests of `u8g2gl generate` through the built CLI (PR-04
 *          WO5b): it refuses what `validate` only warns about, with the same code
 *          and location; it never invents a missing name; it writes a stamped,
 *          byte-identical file set into the output directory; and `--check` is
 *          §16's CI check.
 * Description: Runs dist/node/cli.js in a child process against the committed
 *              valid-project fixture (read-only) and throwaway projects under the
 *              git-ignored cli/tmp/.
 */

import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const cliPath = resolve(__dirname, '../../dist/node/cli.js');
const validProjectDir = resolve(__dirname, 'fixtures/valid-project');
const packageVersion = (
  JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf-8')) as { version: string }
).version;

interface ExecResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

interface JsonDiagnostic {
  readonly code: string;
  readonly severity: string;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
  readonly suggestions?: string[];
}

interface JsonFigure {
  readonly kind: 'measured' | 'unmeasured';
  readonly bytes?: number;
  readonly derivation?: string;
  readonly reason?: string;
}

interface JsonBudgetLine {
  readonly item: string;
  readonly count?: number;
  readonly names?: string[];
  readonly figure: JsonFigure;
  readonly note?: string;
}

interface GenerateJson {
  readonly files: Array<{ path: string; action: string }>;
  readonly diagnostics: JsonDiagnostic[];
  readonly errors: number;
  readonly warnings: number;
  readonly budget?: {
    readonly generator: string;
    readonly target: string;
    readonly setup: string;
    readonly display?: { width: number; height: number };
    readonly flash: JsonBudgetLine[];
    readonly ram: JsonBudgetLine[];
    readonly ramDerivedBytes: number;
  };
  readonly capacity?: {
    readonly header: string;
    readonly entries: Array<{ macro: string; label: string; value: number; ceiling?: number; names: string[] }>;
  };
  readonly realisation?: {
    readonly demotion: {
      classedElementDemotionDelivered: boolean;
      objectsNotRequiredByRule: number;
      names: string[];
      statement: string;
    };
    readonly screens: Array<{
      screen: string;
      objects: number;
      drawCallElements: number;
      elements: Array<{ name: string; tag: string; realisation: string; reasons: string[] }>;
    }>;
    readonly totalObjects: number;
    readonly totalDrawCallElements: number;
  };
}

function runCli(args: readonly string[]): Promise<ExecResult> {
  return new Promise((res) => {
    execFile(process.execPath, [cliPath, ...args], { env: { ...process.env, NO_COLOR: '1' } }, (error, stdout, stderr) => {
      res({
        code: error && typeof error.code === 'number' ? error.code : 0,
        stdout: stdout.toString(),
        stderr: stderr.toString(),
      });
    });
  });
}

const tempDirs: string[] = [];

/**
 * A fresh directory under the git-ignored cli/tmp/, removed in afterAll. It
 * creates cli/tmp/ itself: a fresh checkout has none, and a test must not
 * depend on another having run first to make it.
 */
function makeTempDir(prefix: string): string {
  mkdirSync(resolve(__dirname, '../../tmp'), { recursive: true });
  const dir = mkdtempSync(resolve(__dirname, `../../tmp/${prefix}-`));
  tempDirs.push(dir);
  return dir;
}

/**
 * A generatable project: builtin font, no deferred constructs. `wideTarget` adds
 * a second, 256-wide target named `wide`; `width` sets the label's width.
 */
function createProject(options: { outputDir?: string; unnamed?: boolean; wideTarget?: boolean; width?: number } = {}): string {
  const dir = makeTempDir('generate');
  mkdirSync(join(dir, 'screens'));
  const output = options.outputDir === undefined ? '' : `\n    <output dir="${options.outputDir}" />`;
  const wide = options.wideTarget ? '\n        <target name="wide"><display setup="U8G2_SH1122_256X64_F_3W_HW_SPI" /></target>' : '';
  writeFileSync(
    join(dir, 'u8g2gl.xml'),
    `<u8g2gl schema="0.7" name="gen" version="1.0.0">
    <targets>
        <target name="primary"><display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" /></target>${wide}
    </targets>${output}
</u8g2gl>
`,
  );
  writeFileSync(join(dir, 'globals.xml'), '<globals><fonts><builtin name="u8g2_font_6x10_mr" /></fonts></globals>\n');
  const name = options.unnamed ? '' : ' name="title"';
  writeFileSync(
    join(dir, 'screens/screen_home.xml'),
    `<screen name="home">
    <view>
        <u8g2gl_label${name} x="0" y="0" width="${options.width ?? 128}" height="12" font="u8g2_font_6x10_mr" text="Hi" />
    </view>
</screen>
`,
  );
  return dir;
}

/** Every file under a directory with its bytes, sorted by path. */
function snapshot(dir: string): Array<[string, string]> {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e): [string, string] => {
      const full = join(e.parentPath, e.name);
      return [full.slice(dir.length + 1), readFileSync(full, 'utf-8')];
    })
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('u8g2gl generate (PR-04 WO5b)', () => {
  it('warns where validate warns — same code, file, line, column and message — and builds the ring', async () => {
    // valid-project's <focus_ring> builds (§12). Its one member is a label
    // with no events, a highlight-only stop, so both journeys warn about it the
    // same way. Run on a copy: generating writes into the project.
    const dir = makeTempDir('generate-valid');
    cpSync(validProjectDir, dir, { recursive: true });
    const validated = JSON.parse((await runCli(['validate', dir, '--json'])).stdout) as GenerateJson;
    const res = await runCli(['generate', dir, '--json']);
    const generated = JSON.parse(res.stdout) as GenerateJson;

    const located = (ds: JsonDiagnostic[]): string[] =>
      ds.map((d) => `${d.severity} ${d.code} ${d.file}:${d.line}:${d.column} ${d.message}`);

    expect(res.code).toBe(0);
    expect(located(validated.diagnostics)).toHaveLength(1);
    expect(validated.diagnostics[0]?.code).toBe('U8G2GL_INERT_FOCUS_STOP');
    expect(located(generated.diagnostics)).toEqual(located(validated.diagnostics));
    expect(generated.errors).toBe(0);
    expect(readFileSync(join(dir, 'generated/ui_screen_home.cpp'), 'utf-8')).toContain(
      'static const u8g2gl_focus_stop ui_screen_home_ring[] = {',
    );
  });

  it('prints a refusal with its source lines, and says nothing was written', async () => {
    const res = await runCli(['generate', createProject({ unnamed: true })]);

    expect(res.code).toBe(1);
    expect(res.stderr).toContain('<u8g2gl_label x="0"');
    expect(res.stderr).toContain('Generation refused: 1 error(s), 0 warning(s). Nothing was written.');
  });

  it('fails on a missing name with the same diagnostic validate reports, inventing no name', async () => {
    const dir = createProject({ unnamed: true });
    const validated = JSON.parse((await runCli(['validate', dir, '--json'])).stdout) as GenerateJson;
    const res = await runCli(['generate', dir, '--json']);
    const generated = JSON.parse(res.stdout) as GenerateJson;

    const missing = (ds: JsonDiagnostic[]): JsonDiagnostic[] => ds.filter((d) => d.code === 'U8G2GL_MISSING_NAME');
    expect(res.code).toBe(1);
    expect(missing(validated.diagnostics)).toHaveLength(1);
    expect(missing(generated.diagnostics)).toEqual(missing(validated.diagnostics));
    expect(generated.files).toEqual([]);
    expect(existsSync(join(dir, 'generated'))).toBe(false);
    expect(readFileSync(join(dir, 'screens/screen_home.xml'), 'utf-8')).not.toContain('name="label');
  });

  it('writes stamped files into generated/ and reports them in the --json contract', async () => {
    const dir = createProject();
    const res = await runCli(['generate', dir, '--json']);
    const parsed = JSON.parse(res.stdout) as GenerateJson;

    expect(res.code).toBe(0);
    // The whole [D-16] contract, in order: PR-04 WO12 added the last three.
    expect(Object.keys(parsed)).toEqual([
      'files',
      'diagnostics',
      'errors',
      'warnings',
      'budget',
      'capacity',
      'realisation',
    ]);
    expect(parsed.files).toEqual(
      [
        'u8g2gl_generated_config.h',
        'ui.hpp',
        'ui_subjects.cpp',
        'ui_styles.cpp',
        'ui_fonts.cpp',
        'ui_images.cpp',
        'ui.cpp',
        'ui_screen_home.cpp',
      ].map((path) => ({ path, action: 'created' })),
    );
    // The stamp is pinned exactly; since PR-04 WO10 the screen's objects, tables
    // and functions follow it, so the unit starts with the stamp rather than
    // being only the stamp.
    const screenUnit = readFileSync(join(dir, 'generated/ui_screen_home.cpp'), 'utf-8');
    expect(
      screenUnit.startsWith(
        "// GENERATED by u8g2gl. Do not edit: regenerate with 'u8g2gl generate'.\n" +
          '// source: screens/screen_home.xml\n' +
          '// schema: 0.7\n' +
          `// generator: ${packageVersion}\n` +
          '// target: primary\n',
      ),
    ).toBe(true);
    expect(screenUnit).toContain('void ui_screen_home_render(U8G2& display) {');
  });

  it("uses the project's <output dir>, and --out over it", async () => {
    const dir = createProject({ outputDir: 'build_ui' });
    expect((await runCli(['generate', dir])).code).toBe(0);
    expect(existsSync(join(dir, 'build_ui/ui.hpp'))).toBe(true);

    const elsewhere = join(dir, 'elsewhere');
    expect((await runCli(['generate', dir, '--out', elsewhere])).code).toBe(0);
    expect(existsSync(join(elsewhere, 'ui.hpp'))).toBe(true);
  });

  it('produces byte-identical output on two runs', async () => {
    const dir = createProject();
    await runCli(['generate', dir, '--out', join(dir, 'first')]);
    await runCli(['generate', dir, '--out', join(dir, 'second')]);
    const rerun = JSON.parse((await runCli(['generate', dir, '--out', join(dir, 'first'), '--json'])).stdout) as GenerateJson;

    expect(snapshot(join(dir, 'second'))).toEqual(snapshot(join(dir, 'first')));
    expect(rerun.files.every((f) => f.action === 'unchanged')).toBe(true);
  });

  it('--check exits 0 when up to date, and non-zero listing a hand-edited file, writing nothing', async () => {
    const dir = createProject();
    await runCli(['generate', dir]);

    const clean = await runCli(['generate', dir, '--check']);
    expect(clean.code).toBe(0);
    expect(clean.stdout).toContain('are up to date');

    const edited = `${readFileSync(join(dir, 'generated/ui.hpp'), 'utf-8')}// hand edit\n`;
    writeFileSync(join(dir, 'generated/ui.hpp'), edited);
    const drift = await runCli(['generate', dir, '--check']);
    expect(drift.code).toBe(1);
    expect(drift.stdout).toContain('would update: ui.hpp');
    expect(readFileSync(join(dir, 'generated/ui.hpp'), 'utf-8')).toBe(edited);

    const json = JSON.parse((await runCli(['generate', dir, '--check', '--json'])).stdout) as GenerateJson;
    expect(json.files.filter((f) => f.action !== 'unchanged')).toEqual([{ path: 'ui.hpp', action: 'updated' }]);
  });

  it('replaces an edited generated file as before, and warns by name, in text and --json, with the same exit status', async () => {
    const dir = createProject();
    await runCli(['generate', dir]);
    const header = join(dir, 'generated/ui.hpp');
    const generated = readFileSync(header, 'utf-8');
    const stale = join(dir, 'generated/ui_screen_gone.cpp');
    const edit = (): void => {
      writeFileSync(header, `${generated}// hand edit\n`);
      writeFileSync(stale, `${generated}// hand edit\n`);
    };
    const warnings = (json: GenerateJson): unknown => json.diagnostics.map(({ code, severity, file, message }) => ({ code, severity, file, message }));
    const warning = (file: string, message: string): unknown => ({ code: 'U8G2GL_EDITED_FILE_REPLACED', severity: 'warning', file, message: expect.stringContaining(message) });

    // --- --check says it before it happens ---
    edit();
    const check = await runCli(['generate', dir, '--check', '--json']);
    expect(check.code).toBe(1);
    const planned = JSON.parse(check.stdout) as GenerateJson;
    expect(planned.warnings).toBe(2);
    expect(warnings(planned)).toEqual([
      warning('generated/ui.hpp', "'generated/ui.hpp' has been edited since it was generated, and 'generate' would replace it."),
      warning('generated/ui_screen_gone.cpp', "'generate' would delete it."),
    ]);

    // --- generate does it, and says so ---
    const json = await runCli(['generate', dir, '--json']);
    expect(json.code).toBe(0);
    expect(warnings(JSON.parse(json.stdout) as GenerateJson)).toEqual([
      warning('generated/ui.hpp', "'generate' has replaced it."),
      warning('generated/ui_screen_gone.cpp', "'generate' has deleted it."),
    ]);
    expect(readFileSync(header, 'utf-8')).toBe(generated);
    expect(existsSync(stale)).toBe(false);
    edit();
    const text = await runCli(['generate', dir]);
    expect(text.code).toBe(0);
    expect(text.stdout).toContain('https://u8g2gl.com/help#edited_file_replaced');
    expect(text.stdout).toContain("'generated/ui.hpp' had been edited since it was generated, and 'generate' has replaced it.");

    // --- And with nothing edited, says nothing: an older file and a CRLF one among them ---
    writeFileSync(header, `${generated.replace(/^\/\/ fingerprint: .*\n/m, '')}// hand edit\n`);
    const fonts = join(dir, 'generated/ui_fonts.cpp');
    writeFileSync(fonts, readFileSync(fonts, 'utf-8').replaceAll('\n', '\r\n'));
    const quiet = JSON.parse((await runCli(['generate', dir, '--json'])).stdout) as GenerateJson;
    expect(quiet.warnings).toBe(0);
    expect(quiet.files.filter(({ action }) => action === 'updated').map(({ path }) => path)).toEqual(['ui.hpp', 'ui_fonts.cpp']);
  });

  it('--check on a never-generated project exits non-zero and creates nothing', async () => {
    const dir = createProject();
    const res = await runCli(['generate', dir, '--check']);

    expect(res.code).toBe(1);
    expect(existsSync(join(dir, 'generated'))).toBe(false);
  });

  it('leaves a hand-written file in the output directory alone', async () => {
    const dir = createProject();
    mkdirSync(join(dir, 'generated'));
    writeFileSync(join(dir, 'generated/app_glue.cpp'), '// mine\n');

    expect((await runCli(['generate', dir])).code).toBe(0);
    expect(readFileSync(join(dir, 'generated/app_glue.cpp'), 'utf-8')).toBe('// mine\n');
  });

  it('checks bounds for the target it builds: a 128-wide and a 256-wide target differ, past the narrow panel a warning (PR-04 WO7b)', async () => {
    const dir = createProject({ wideTarget: true, width: 200 });

    const wide = await runCli(['generate', dir, '--target', 'wide', '--json']);
    const wideJson = JSON.parse(wide.stdout) as GenerateJson;
    expect(wide.code).toBe(0);
    expect(wideJson.errors).toBe(0);
    expect(wideJson.files.length).toBeGreaterThan(0);

    // Past the narrow panel's right edge: a warning, and the code is generated ([D-20]).
    const narrow = await runCli(['generate', dir, '--target', 'primary', '--json']);
    const narrowJson = JSON.parse(narrow.stdout) as GenerateJson;
    expect(narrow.code).toBe(0);
    expect(narrowJson.errors).toBe(0);
    expect(narrowJson.files.length).toBeGreaterThan(0);
    expect(narrowJson.diagnostics.map((d) => `${d.code} ${d.severity} ${d.file}:${d.line}`)).toEqual([
      'U8G2GL_OFF_PANEL warning screens/screen_home.xml:3',
    ]);
    expect(narrowJson.diagnostics[0]?.message).toContain('display is 128px wide');
  });

  it('refuses an unknown --target with a structured suggestion', async () => {
    const res = await runCli(['generate', createProject(), '--target', 'primry', '--json']);
    const parsed = JSON.parse(res.stdout) as GenerateJson;

    expect(res.code).toBe(1);
    expect(parsed.diagnostics.map((d) => [d.code, d.suggestions])).toEqual([['U8G2GL_UNKNOWN_TARGET', ['primary']]]);
  });

  it('rejects an unknown option as a usage error', async () => {
    const res = await runCli(['generate', createProject(), '--fix-names']);

    expect(res.code).toBe(2);
    expect(res.stderr).toContain('Unknown option for generate: --fix-names');
  });

  it('prints the §18 budget, §18.1 capacities and §13.5 realisation on every run', async () => {
    const dir = createProject();
    const res = await runCli(['generate', dir]);

    expect(res.code).toBe(0);
    expect(res.stdout).toContain(`u8g2gl ${packageVersion} — target 'primary' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C 128x64)`);
    expect(res.stdout).toContain('  FLASH');
    expect(res.stdout).toContain('  RAM (static)');
    expect(res.stdout).toContain('  CAPACITY (generated — see u8g2gl_generated_config.h)');
    expect(res.stdout).toContain('objects, busiest screen');
    expect(res.stdout).toContain('  REALISATION (what each element became, and why)');
    // The fixture's one label is a classed element with no binding, so it is an
    // object only because its class makes it one ([D-18]'s amendment) — and the
    // report says so.
    expect(res.stdout).toContain('title');
    expect(res.stdout).toContain('class_backed  [object not needed]');
    expect(res.stdout).toContain('An element with a C++ class always becomes an object');
  });

  it('reports every unmeasurable cost as unmeasured, with its reason, and estimates nothing', async () => {
    const dir = createProject();
    const res = await runCli(['generate', dir, '--json']);
    const parsed = JSON.parse(res.stdout) as GenerateJson;
    const budget = parsed.budget;
    expect(budget).toBeDefined();

    // Not one flash cost is claimed for this project except the image and
    // compiled-font arrays, which are the only flash bytes the generator
    // writes itself — and it declares no <xbm> or <bdf>, so both lines are an
    // exact 0 rather than a guess.
    for (const line of budget!.flash) {
      if (line.item === 'image data (bitmap arrays)' || line.item === 'fonts (compiled bdf)') {
        expect(line.figure).toMatchObject({ kind: 'measured', bytes: 0 });
        continue;
      }
      expect(line.figure.kind, line.item).toBe('unmeasured');
      expect(line.figure.reason).toBeTruthy();
      expect(line.figure.bytes).toBeUndefined();
    }
    // The framebuffer, by contrast, *is* reported: §18 asks for it and the
    // catalogue holds it exactly for this target's setup. Its caveat rides beside
    // the figure as a note rather than replacing it (WO12 follow-up).
    const framebuffer = budget!.ram.find((l) => l.item.startsWith('framebuffer'));
    expect(framebuffer?.item).toBe('framebuffer (128x64)');
    expect(framebuffer?.figure.kind).toBe('measured');
    expect(framebuffer?.figure.bytes).toBe(1024);
    expect(framebuffer?.figure.derivation).toContain('u8g2_m_16_8_f');
    expect(framebuffer?.note).toContain("the application constructs the U8G2 instance and owns its buffer");
    // This project declares no string subject, so the framebuffer is the whole of
    // what the report can derive.
    expect(budget!.ramDerivedBytes).toBe(1024);
    expect(res.stdout).not.toMatch(/\d+ ?% of/);
  });

  it('reports capacities that match the header it just wrote, byte for byte', async () => {
    const dir = createProject();
    const res = await runCli(['generate', dir, '--json']);
    const parsed = JSON.parse(res.stdout) as GenerateJson;
    const header = readFileSync(join(dir, 'generated/u8g2gl_generated_config.h'), 'utf-8');

    expect(parsed.capacity?.header).toBe('u8g2gl_generated_config.h');
    expect(parsed.capacity?.entries.length).toBe(4);
    // Two of the four size storage and are macros; the others are figures only.
    const defined = parsed.capacity!.entries.filter(({ macro }) => macro !== '');
    expect(defined).toHaveLength(2);
    for (const entry of defined) {
      const match = new RegExp(`^#define ${entry.macro} (\\d+)$`, 'm').exec(header);
      expect(match, `${entry.macro} missing from the emitted header`).not.toBeNull();
      // One deliberate divergence, and the emitted header states it in full:
      // U8G2GL_MAX_TOTAL_BINDINGS sizes an array, and a zero-length array is
      // ill-formed in standard C++, so the *define* is floored at 1 while the
      // budget reports the true figure. §1.3 is why it is this way round: the
      // report must not inherit a C++ constraint as if it were a cost.
      const floored = entry.macro === 'U8G2GL_MAX_TOTAL_BINDINGS' ? Math.max(entry.value, 1) : entry.value;
      expect(Number(match?.[1])).toBe(floored);
    }
    // This project binds nothing, so it is the floored case, and the header says so.
    expect(parsed.capacity?.entries.find((e) => e.macro === 'U8G2GL_MAX_TOTAL_BINDINGS')?.value).toBe(0);
    expect(header).toContain('the budget still reports the true figure, 0');
    // Names are the author's — 'home', never 'ui_screen_home' or 'ui_obj_title'.
    expect(parsed.capacity?.entries[0]?.names).toEqual(['home']);
    expect(parsed.capacity?.entries[0]?.ceiling).toBe(254);
  });

  it('states what classed elements cost in JSON as well as in the human report ([D-18])', async () => {
    const dir = createProject();
    const parsed = JSON.parse((await runCli(['generate', dir, '--json'])).stdout) as GenerateJson;
    const demotion = parsed.realisation?.demotion;

    expect(demotion?.classedElementDemotionDelivered).toBe(false);
    expect(demotion?.statement).toContain('always becomes an object');
    expect(demotion?.names).toEqual(['title']);
    expect(parsed.realisation?.screens[0]?.screen).toBe('home');
    expect(parsed.realisation?.screens[0]?.elements[0]).toMatchObject({
      name: 'title',
      tag: 'u8g2gl_label',
      realisation: 'object',
      reasons: ['class_backed'],
    });
  });

  it('carries the budget under --check too, where nothing was written', async () => {
    const dir = createProject();
    await runCli(['generate', dir]);
    const res = await runCli(['generate', dir, '--check', '--json']);
    const parsed = JSON.parse(res.stdout) as GenerateJson;

    expect(res.code).toBe(0);
    expect(parsed.files.every((f) => f.action === 'unchanged')).toBe(true);
    // The figures describe the output the check just verified, so withholding
    // them would make --check the one journey with no cost statement (§1.3).
    expect(parsed.budget).toBeDefined();
    expect(parsed.capacity).toBeDefined();
    expect(parsed.realisation).toBeDefined();
  });

  it('omits the budget when the build was refused, as it empties files', async () => {
    const parsed = JSON.parse((await runCli(['generate', createProject({ unnamed: true }), '--json'])).stdout) as GenerateJson;

    expect(parsed.files).toEqual([]);
    // A report for code that was not written would describe nothing.
    expect(Object.keys(parsed)).toEqual(['files', 'diagnostics', 'errors', 'warnings']);
  });

  it('stamps the package version into a freshly generated project', async () => {
    // Proves the stamp is plumbed through: a fresh project's header and
    // `--version` both carry package.json's version, and the goldens, which are
    // pinned, do not. It cannot prove a bump happened. Whether a change to
    // generated output needs a new generator version (§13.9) is a review rule,
    // and the golden diff in the pull request is what makes each such change visible.
    const dir = createProject();
    expect((await runCli(['generate', dir])).code).toBe(0);
    const header = readFileSync(join(dir, 'generated/u8g2gl_generated_config.h'), 'utf-8');
    expect(header).toContain(`// generator: ${packageVersion}`);
    expect((await runCli(['--version'])).stdout.trim()).toBe(packageVersion);
    expect(header).not.toContain('0.0.0-golden');
  });

  describe('usage errors under --json ([D-16], PR-04 WO5b carry)', () => {
    it('reports an unknown flag as JSON on stdout with a stable code, exit 2', async () => {
      const res = await runCli(['generate', '.', '--nonsense', '--json']);
      const parsed = JSON.parse(res.stdout) as GenerateJson;

      expect(res.code).toBe(2);
      expect(res.stderr).toBe('');
      expect(parsed.files).toEqual([]);
      expect(parsed.errors).toBe(1);
      expect(parsed.diagnostics).toEqual([
        {
          code: 'U8G2GL_USAGE',
          severity: 'error',
          file: '',
          line: 1,
          column: 1,
          message: 'Unknown option for generate: --nonsense',
          help: 'https://u8g2gl.com/help#usage',
        },
      ]);
    });

    it('reports a flag with no value, and two paths, the same way', async () => {
      const missingValue = await runCli(['generate', '--target', '--json']);
      expect(missingValue.code).toBe(2);
      expect((JSON.parse(missingValue.stdout) as GenerateJson).diagnostics[0]?.code).toBe('U8G2GL_USAGE');

      const twoPaths = await runCli(['generate', 'a', 'b', '--json']);
      expect(twoPaths.code).toBe(2);
      expect((JSON.parse(twoPaths.stdout) as GenerateJson).diagnostics[0]?.message).toContain('takes one path');
    });

    it('still prints prose on stderr without --json, at the same exit status', async () => {
      const res = await runCli(['generate', '.', '--nonsense']);
      expect(res.code).toBe(2);
      expect(res.stderr).toContain('Error: Unknown option for generate: --nonsense');
      expect(res.stdout).toBe('');
    });

    it('reports an unknown command and a missing command as JSON too', async () => {
      const unknown = await runCli(['nonsense', '--json']);
      expect(unknown.code).toBe(1);
      expect((JSON.parse(unknown.stdout) as GenerateJson).diagnostics[0]?.code).toBe('U8G2GL_USAGE');

      const none = await runCli(['--json']);
      expect(none.code).toBe(2);
      expect((JSON.parse(none.stdout) as GenerateJson).diagnostics[0]?.code).toBe('U8G2GL_USAGE');
    });
  });

  it('is listed in --help with its --json contract', async () => {
    const res = await runCli(['--help']);

    expect(res.stdout).toContain('generate   Validate a project and write its generated C++ files');
    // PR-04 WO12 added the §18 report to the contract, so the help states all
    // seven keys, that a cost figure is a tagged union, and that codes are stable.
    expect(res.stdout).toContain('{ "files": [{ "path", "action" }], "diagnostics": [...], "errors": N,');
    expect(res.stdout).toContain('"warnings": N, "budget": {...}, "capacity": {...}, "realisation": {...} }');
    expect(res.stdout).toContain('{ "kind": "unmeasured", "reason" }');
    expect(res.stdout).toContain('Diagnostic "code" values are a public, stable API: renaming one is a\n          breaking change.');
    // Help is for authors: no design-spec section or decision id in it.
    expect(res.stdout).not.toMatch(/§|\bsection \d|\[[A-Z]+-\d+\]/);
  });
});

describe('a project file discovery skips is named, never silent (design_spec §19)', () => {
  /** A generatable project whose only screen is misnamed, plus a stray root file. */
  function misnamedProject(): string {
    const dir = createProject();
    renameSync(join(dir, 'screens/screen_home.xml'), join(dir, 'screens/home.xml'));
    writeFileSync(join(dir, 'stray.xml'), '<screen/>\n');
    return dir;
  }

  const skipped = (ds: JsonDiagnostic[]): string[] =>
    ds.filter((d) => d.code === 'U8G2GL_SCREEN_FILE_SKIPPED').map((d) => `${d.severity} ${d.file}:${d.line}:${d.column}`);

  it('validate --json warns for each skipped file and still exits 0', async () => {
    const res = await runCli(['validate', misnamedProject(), '--json']);
    const parsed = JSON.parse(res.stdout) as GenerateJson;

    expect(res.code).toBe(0);
    expect(skipped(parsed.diagnostics)).toEqual(['warning screens/home.xml:1:1', 'warning stray.xml:1:1']);
    expect(parsed.errors).toBe(0);
    expect(parsed.warnings).toBe(2);
  });

  it('validate prints each warning with its rename and counts it in the summary', async () => {
    const res = await runCli(['validate', misnamedProject()]);

    expect(res.code).toBe(0);
    expect(res.stdout).toContain("'screens/home.xml' was not read");
    expect(res.stdout).toContain('rename to screens/screen_home.xml');
    expect(res.stdout).toContain('rename to screens/screen_stray.xml');
    expect(res.stdout).toContain('Validation passed: 0 errors, 2 warning(s).');
  });

  it('generate --json reports the same warnings, and exits 0', async () => {
    const res = await runCli(['generate', misnamedProject(), '--json']);
    const parsed = JSON.parse(res.stdout) as GenerateJson;

    expect(res.code).toBe(0);
    expect(skipped(parsed.diagnostics)).toEqual(['warning screens/home.xml:1:1', 'warning stray.xml:1:1']);
    expect(parsed.warnings).toBe(2);
  });

  it('generate prints the warnings before the file list', async () => {
    const res = await runCli(['generate', misnamedProject()]);

    expect(res.code).toBe(0);
    expect(res.stdout).toContain('rename to screens/screen_home.xml');
    expect(res.stdout.indexOf('was not read')).toBeLessThan(res.stdout.indexOf('Generated '));
  });

  it('a correctly named project reports no skipped files', async () => {
    const parsed = JSON.parse((await runCli(['generate', createProject(), '--json'])).stdout) as GenerateJson;

    expect(skipped(parsed.diagnostics)).toEqual([]);
    expect(parsed.warnings).toBe(0);
  });
});
