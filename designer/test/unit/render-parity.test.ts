/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/render-parity.test.ts
 * Purpose: `u8g2gl render` draws what the canvas draws: for every example and
 *          every project fixture in the repository, each screen, with and
 *          without each of its sample sets, when the screen appears and after
 *          it has scrolled, the PNG's pixels are the canvas's.
 * Description: One side is the built CLI's `render`, run as a command, and its
 *              PNG decoded here. The other is the designer itself: a real
 *              Workspace, its edit loop and its CanvasView, over the project's
 *              files, with the framework's editor Wasm, a page clock the test
 *              sets, and a stand-in for the DOM canvas that keeps the image it
 *              is given. Neither side is a stored picture. The elements that
 *              `--json` reports are compared with the rectangles the canvas
 *              selects by, and with what it hid or drew as a placeholder.
 *              Projects are found, not listed, so a new fixture is covered
 *              when it is added. One that `generate` refuses must be refused
 *              by `render` with the same problems.
 *              A screen drawn with `--focus` is compared with the designer's own
 *              input preview, moved to the same stop.
 *              Needs `build-wasm/` and `cli/dist/`, which CI's designer job
 *              builds before the unit tests.
 */

import { expect, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { wrapEditorModule, type EditorModule, type ModuleFactory } from '@u8g2gl/core/canvas/editor-module.js';
import { LIT, UNLIT } from '@u8g2gl/core/canvas/framebuffer.js';
import { InMemoryProjectFileSystem } from '@u8g2gl/core/project-fs/index.js';
import { isSampleSetPath, sampleSetName } from '@u8g2gl/core/samples/sample-set.js';
import { parseU8g2Fonts } from '../../../cli/src/node/design/builtin-fonts';
import { CanvasView } from '../../src/canvas/canvas-view';
import type { BuiltinFontAnswer } from '../../src/host/designer-host';
import { StaticHost } from '../../src/host/static-host';
import { Workspace } from '../../src/workspace';

const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CLI = join(REPOSITORY, 'cli/dist/node/cli.js');
const WASM_DIR = join(REPOSITORY, 'build-wasm/wasm');
/** When the later frame is taken: past the pause a scrolling label starts with, so it has moved. */
const LATER_MS = 5000;
/** Turns of the page, 5 ms apart, a screen always gets to settle, and the most it gets while its assets compile (10 s). */
const SETTLE_TURNS = 5;
const MAX_TURNS = 2000;
/** Where projects live, and folders in them that are not projects' own. */
const PROJECT_ROOTS = ['examples', 'test', 'cli/test'];
const SKIPPED = new Set(['node_modules', 'generated', 'generated_editor', '.pio', 'build', 'expected']);

/** `U8G2GL_EVENT_BUTTON_NEXT`. */
const BUTTON_NEXT = 7;

/** One element as `render --json` reports it. */
interface ReportedElement {
  readonly name: string;
  /** Absent for an element with no size. */
  readonly rect?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly status: string;
}
/** What the tests read of `--json`. */
interface Report {
  readonly screens: readonly { readonly name: string; readonly source: string; readonly file: string; readonly elements: readonly ReportedElement[] }[];
  readonly diagnostics: readonly { readonly code: string; readonly message: string }[];
}
/** One canvas frame: its size, its RGBA words, and what the designer knows of its elements. */
interface CanvasFrame {
  readonly width: number;
  readonly height: number;
  readonly words: readonly number[];
  readonly bounds: ReadonlyMap<string, unknown>;
  readonly hidden: ReadonlySet<string>;
  readonly placeholders: readonly string[];
}

// projectsUnder
// Every folder with a u8g2gl.xml, repository-relative, sorted.
function projectsUnder(folder: string): string[] {
  const entries = readdirSync(join(REPOSITORY, folder), { withFileTypes: true });
  const here = entries.some((entry) => entry.name === 'u8g2gl.xml') ? [folder] : [];
  const below = entries.filter((entry) => entry.isDirectory() && !SKIPPED.has(entry.name)).flatMap((entry) => projectsUnder(`${folder}/${entry.name}`));
  return [...here, ...below].sort();
}

// projectFiles
// A project's files as the designer opens them, by project path.
function projectFiles(root: string): Record<string, Uint8Array> {
  return Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
      .filter((path) => !path.split('/').some((part) => SKIPPED.has(part) || part.startsWith('.')))
      .map((path) => [path, new Uint8Array(readFileSync(join(root, path)))]),
  );
}

// run
// The built CLI, as an author runs it.
function run(args: readonly string[]): { readonly status: number | null; readonly report: Report } {
  const { status, stdout } = spawnSync(process.execPath, [CLI, ...args, '--json'], { cwd: REPOSITORY, encoding: 'utf8', maxBuffer: 1 << 28 });
  return { status, report: JSON.parse(stdout) as Report };
}

// decodePng
// A 1-bit palette PNG as the canvas's RGBA words.
function decodePng(file: string): { width: number; height: number; words: number[] } {
  const bytes = readFileSync(file);
  const chunks = new Map<string, Buffer>();
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    chunks.set(bytes.toString('latin1', at + 4, at + 8), bytes.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const header = chunks.get('IHDR') as Buffer;
  const palette = chunks.get('PLTE') as Buffer;
  const rows = inflateSync(chunks.get('IDAT') as Buffer);
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  const stride = 1 + Math.ceil(width / 8);
  const words: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const entry = 3 * (((rows[y * stride + 1 + (x >> 3)] as number) >> (7 - (x & 7))) & 1);
      const [red, green, blue] = [...palette.subarray(entry, entry + 3)] as [number, number, number];
      words.push(((0xff << 24) | (blue << 16) | (green << 8) | red) >>> 0);
    }
  }
  return { width, height, words };
}

// fakeCanvas
// Enough of a DOM canvas for CanvasView: it keeps the last image put, and every
// other drawing call (the overlay's) does nothing.
function fakeCanvas(): { element: HTMLCanvasElement; image: () => ImageData | undefined } {
  let put: ImageData | undefined;
  const methods: Record<string, unknown> = {
    createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: (image: ImageData) => {
      put = image;
    },
  };
  const context = new Proxy(methods, { get: (target, key) => target[String(key)] ?? (() => undefined), set: () => true });
  const element = { width: 0, height: 0, style: {}, getContext: () => context } as unknown as HTMLCanvasElement;
  return { element, image: () => put };
}

/** The page's clock and animation frames, which the test turns by hand. */
class Page {
  private clock = 0;
  private callbacks: FrameRequestCallback[] = [];
  private readonly real = { now: performance.now, request: globalThis.requestAnimationFrame, cancel: globalThis.cancelAnimationFrame };

  install(): void {
    performance.now = () => this.clock;
    globalThis.requestAnimationFrame = (callback) => this.callbacks.push(callback);
    globalThis.cancelAnimationFrame = () => undefined;
    // CanvasView reads the pixel ratio to size the canvas on the page.
    Object.assign(globalThis, { window: { devicePixelRatio: 1 } });
  }

  restore(): void {
    performance.now = this.real.now;
    globalThis.requestAnimationFrame = this.real.request;
    globalThis.cancelAnimationFrame = this.real.cancel;
    Reflect.deleteProperty(globalThis, 'window');
  }

  /** One animation frame at a time on the page's clock. */
  frame(ms: number): void {
    this.clock = ms;
    for (const callback of this.callbacks.splice(0)) callback(ms);
  }
}

/** The hosted designer's host, with U8G2's fonts from the source rather than a server. */
class FontHost extends StaticHost {
  override async builtinFont(name: string): Promise<BuiltinFontAnswer> {
    const bytes = builtinFonts.get(name);
    return bytes === undefined ? { ok: false, kind: 'refused', reason: 'no such font' } : { ok: true, bytes };
  }
}

/** The designer, open on a project, with a canvas to read. */
class Designer {
  private readonly canvas = fakeCanvas();
  private readonly workspace: Workspace;

  constructor(
    private readonly page: Page,
    private readonly module: EditorModule,
    files: Record<string, Uint8Array>,
  ) {
    const fs = new InMemoryProjectFileSystem(files);
    this.workspace = new Workspace(fs, new FontHost(fs));
  }

  async open(): Promise<void> {
    await this.workspace.documents.load();
    const container = { classList: { toggle: () => undefined }, style: {} } as unknown as HTMLElement;
    this.workspace.loop.attachCanvas(new CanvasView(this.canvas.element, fakeCanvas().element, container));
    this.workspace.loop.start();
    this.workspace.wasm.module.set(this.module);
  }

  /** The canvas showing a screen with a set, or none: when it appears, then after `LATER_MS`. */
  async frames(screenFile: string, set: string | undefined): Promise<readonly [CanvasFrame, CanvasFrame]> {
    await this.show(screenFile, set);
    return this.firstAndLater(0);
  }

  /**
   * The same with the input preview running, moved on until an element has the
   * focus. The preview starts on a screen already drawn at 0 ms, so its first
   * frame is at 1 ms: a second one at 0 would start a scrolling label early.
   */
  async focused(screenFile: string, set: string | undefined, element: string): Promise<readonly [CanvasFrame, CanvasFrame]> {
    await this.show(screenFile, set);
    const { loop } = this.workspace;
    expect(loop.startPreview()).toBe(true);
    for (let moves = 0; moves < 20 && loop.preview.get()?.focused !== element; moves++) loop.dispatch(BUTTON_NEXT);
    // Moving focus calls nothing: at most, opening the screen called its own function.
    const callbacks = loop.preview.get()?.callbacks.filter(({ trigger }) => trigger !== 'open');
    expect({ ...loop.preview.get(), callbacks }).toMatchObject({ focused: element, depth: 0, callbacks: [] });
    this.page.frame(1);
    const frames = this.firstAndLater(1);
    loop.stopPreview();
    return frames;
  }

  // show
  // Puts a screen with a set, or none, on the canvas at 0 ms.
  private async show(screenFile: string, set: string | undefined): Promise<void> {
    const { loop, activeFile, activeSampleSet } = this.workspace;
    activeFile.set(screenFile);
    activeSampleSet.showScreen(screenFile);
    activeSampleSet.choose(set);
    // Fonts and compiled assets arrive between frames, each booking a run. The
    // frame is stale until the last has: at once here, much later on a busy
    // machine. One still stale at the limit is reported by read().
    for (let turns = 0; turns < SETTLE_TURNS || (loop.frameState.get().stale && turns < MAX_TURNS); turns++) {
      loop.requestRun();
      this.page.frame(0);
      await new Promise((done) => setTimeout(done, 5));
    }
    loop.requestRun();
    this.page.frame(0);
  }

  // firstAndLater
  // The frame there is, drawn at `drawn` ms, and the one after `LATER_MS`.
  private firstAndLater(drawn: number): readonly [CanvasFrame, CanvasFrame] {
    const first = this.read();
    for (let ms = drawn + 1; ms <= LATER_MS; ms++) this.page.frame(ms);
    return [first, this.read()];
  }

  close(): void {
    this.workspace.loop.dispose();
  }

  private read(): CanvasFrame {
    const image = this.canvas.image();
    const { loop } = this.workspace;
    const state = loop.frameState.get();
    expect(state.stale, state.stale ? JSON.stringify(state) : '').toBe(false);
    if (image === undefined) throw new Error('nothing was drawn on the canvas');
    return {
      width: image.width,
      height: image.height,
      words: [...new Uint32Array(image.data.buffer)],
      bounds: new Map(loop.bounds.get()),
      hidden: loop.runtimeHidden.get().names,
      placeholders: state.placeholders.map((placeholder) => placeholder.name),
    };
  }
}

const builtinFonts = parseU8g2Fonts(new Uint8Array(readFileSync(join(REPOSITORY, 'extern/u8g2/csrc/u8g2_fonts.c')))).fonts;
const PROJECTS = PROJECT_ROOTS.flatMap(projectsUnder);

// newModule
// A fresh instance of the framework's editor Wasm. Its loader is imported
// from a copy named .mjs: Playwright would load a .js file as CommonJS.
//   folder — where the copy goes
async function newModule(folder: string): Promise<EditorModule> {
  const copy = join(folder, 'u8g2gl_editor.mjs');
  copyFileSync(join(WASM_DIR, 'u8g2gl_editor.js'), copy);
  const loader = (await import(pathToFileURL(copy).href)) as { readonly default: ModuleFactory };
  const bytes = new Uint8Array(readFileSync(join(WASM_DIR, 'u8g2gl_editor.wasm')));
  return wrapEditorModule(await loader.default({ wasmBinary: bytes.buffer, locateFile: (path) => path }));
}

// open
// Runs a test's body with the designer open on a project, and a folder for PNGs.
async function open(project: string, body: (designer: Designer, folder: string) => Promise<void>): Promise<void> {
  const page = new Page();
  const folder = mkdtempSync(join(tmpdir(), 'u8g2gl-render-'));
  const modules = mkdtempSync(join(tmpdir(), 'u8g2gl-module-'));
  page.install();
  try {
    const designer = new Designer(page, await newModule(modules), projectFiles(join(REPOSITORY, project)));
    await designer.open();
    await body(designer, folder);
    designer.close();
  } finally {
    page.restore();
    for (const made of [folder, modules]) rmSync(made, { recursive: true, force: true });
  }
}

// expectSame
// The PNG is the canvas's frame, pixel for pixel, and the report says of each
// element what the designer knows.
function expectSame(canvas: CanvasFrame, screen: Report['screens'][number], what: string): void {
  const png = decodePng(resolve(REPOSITORY, screen.file));
  expect([png.width, png.height], what).toEqual([canvas.width, canvas.height]);
  const differing = png.words.filter((word, i) => word !== canvas.words[i]).length;
  expect(differing, `${what}: differing pixels`).toBe(0);
  for (const element of screen.elements) {
    expect(element.rect, `${what}: ${element.name}`).toEqual(canvas.bounds.get(element.name) ?? undefined);
    if (canvas.placeholders.includes(element.name)) expect(element.status, `${what}: ${element.name}`).not.toBe('drawn');
    if (canvas.hidden.has(element.name)) expect(element.status, `${what}: ${element.name}`).toBe('hidden');
  }
}

// Each project is on its own, and starts the CLI several times.
test.describe.configure({ mode: 'parallel' });

test('the projects are found: every example, and fixtures', () => {
  const examples = readdirSync(join(REPOSITORY, 'examples'), { withFileTypes: true }).filter((entry) => entry.isDirectory());
  for (const { name } of examples) expect(PROJECTS.some((project) => project.startsWith(`examples/${name}`)), name).toBe(true);
  expect(PROJECTS.length).toBeGreaterThan(30);
});

for (const project of PROJECTS) {
  test(`${project}: render draws the canvas's frame, or refuses what generate refuses`, async () => {
    test.setTimeout(120_000);
    const scratch = mkdtempSync(join(tmpdir(), 'u8g2gl-generate-'));
    const generated = run(['generate', project, '--out', join(scratch, 'out')]);
    rmSync(scratch, { recursive: true, force: true });
    await open(project, async (designer, folder) => {
      if (generated.status !== 0) {
        const refused = run(['render', project, '--out', folder]);
        expect(refused.status).toBe(1);
        expect(refused.report.screens).toEqual([]);
        expect(refused.report.diagnostics).toEqual(generated.report.diagnostics);
        expect(readdirSync(folder)).toEqual([]);
        return;
      }
      const sets = Object.keys(projectFiles(join(REPOSITORY, project))).filter(isSampleSetPath).map(sampleSetName);
      for (const set of [undefined, ...sets]) {
        const options = ['--scale', '1', ...(set === undefined ? [] : ['--samples', set])];
        const reports = [0, LATER_MS].map((at) => {
          const { status, report } = run(['render', project, ...options, '--at', String(at), '--out', join(folder, `${set ?? ''}-${at}`)]);
          expect(status, JSON.stringify(report.diagnostics)).toBe(0);
          return report;
        });
        for (const [i, screen] of (reports[0] as Report).screens.entries()) {
          const [first, later] = await designer.frames(screen.source, set);
          const what = `${screen.name}, ${set ?? 'no set'}`;
          expectSame(first, screen, `${what}, 0 ms`);
          expectSame(later, (reports[1] as Report).screens[i] as Report['screens'][number], `${what}, ${LATER_MS} ms`);
        }
      }
    });
  });
}

/** A list with no rows until the sketch adds them: it has the focus, and no row to highlight. */
const EMPTY_LISTS: readonly string[] = ['found'];

// Rings that wrap and do not; styles named and default; a switch; a stop of each kind.
for (const [project, least] of [
  ['test/input_menu', 5],
  ['test/scenarios/greenhouse/project', 14],
  ['examples/03_SettingsMenu/src/u8g2gl', 4],
  ['test/samples/alarm/project', 5],
  ['test/samples/sliders/project', 4],
  ['test/samples/menu/project', 8],
] as const) {
  test(`${project}: --focus draws the input preview's frame, at every stop`, async () => {
    test.setTimeout(120_000);
    await open(project, async (designer, folder) => {
      const { screens } = run(['render', project, '--scale', '1', '--out', join(folder, 'none')]).report;
      let stops = 0;
      for (const { name, source, file } of screens) {
        const xml = readFileSync(join(REPOSITORY, project, source), 'utf8');
        for (const [, element = ''] of xml.matchAll(/<focus name="(\w+)"/g)) {
          stops++;
          const frames = await designer.focused(source, undefined, element);
          for (const [i, at] of [1, LATER_MS].entries()) {
            const { status, report } = run(['render', project, '--scale', '1', '--screen', name, '--focus', element, '--at', String(at), '--out', join(folder, `${element}-${at}`)]);
            expect(status, JSON.stringify(report.diagnostics)).toBe(0);
            expectSame(frames[i] as CanvasFrame, report.screens[0] as Report['screens'][number], `${name}, ${element}, ${at} ms`);
            if (at === 1) expect(readFileSync(resolve(REPOSITORY, report.screens[0]?.file ?? '')).equals(readFileSync(resolve(REPOSITORY, file))), `${element} is highlighted`).toBe(EMPTY_LISTS.includes(element));
          }
        }
      }
      expect(stops).toBeGreaterThanOrEqual(least);
    });
  });
}

test('the comparison fails for the wrong data, and for the wrong time', async () => {
  test.setTimeout(120_000);
  await open('examples/02_DeparturesBoard/src/u8g2gl', async (designer, folder) => {
    const draw = (name: string, ...options: string[]): Report['screens'][number] =>
      run(['render', 'examples/02_DeparturesBoard', '--scale', '1', '--out', join(folder, name), ...options]).report.screens[0] as Report['screens'][number];
    const wrongData = draw('none');
    const [first, later] = await designer.frames(wrongData.source, 'morning_peak');
    expectSame(first, draw('right', '--samples', 'morning_peak'), 'the right data');
    expect(() => expectSame(first, wrongData, 'the wrong data')).toThrow(/differing pixels/);
    expect(() => expectSame(later, draw('early', '--samples', 'morning_peak'), 'the wrong time')).toThrow(/differing pixels/);
    // The colours are compared too, not only which pixels are lit.
    expect(new Set(first.words)).toEqual(new Set([LIT, UNLIT]));
  });
});
