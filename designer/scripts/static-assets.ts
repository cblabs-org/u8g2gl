/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/scripts/static-assets.ts
 * Purpose: What the static designer needs beside its page that the design
 *          server would otherwise provide: every built-in U8G2 font as a
 *          file, and the bundled sample projects (hosting_design §3). Written
 *          at build time into `dist-static/`, so the static site has no
 *          server at all.
 * Description: A Vite plugin, applied only by `vite build --mode static`
 *              (vite.config.ts). In `generateBundle` it emits:
 *              - `fonts/builtin/<name>.bin`, one per font, decoded from
 *                `extern/u8g2/csrc/u8g2_fonts.c` by the very parser the design
 *                server's `/api/font/builtin` uses (`parseU8g2Fonts`), so the
 *                bytes are the ones the server would answer and the firmware
 *                links;
 *              - `samples/<id>.png`, each sample's finished screen, and
 *                `samples/index.json`, `samples/<id>.json` for each sample (a
 *                scenario project of `test/scenarios/`, all invented and in
 *                this repository), and `samples/empty.json`, the files
 *                `u8g2gl init` writes.
 *              A sample with C++ source is refused: the static designer draws
 *              built-in elements only, so a bundled sample must too. It logs
 *              the fonts' count and total size, which the PR reports.
 *
 * Exports:
 * - STATIC_SAMPLES:     The bundled samples: id, folder and description
 * - staticAssets():     The plugin
 */

import { isUtf8 } from 'node:buffer';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';
import { parseU8g2Fonts, U8G2_FONTS_FILE } from '../../cli/src/node/design/builtin-fonts.js';
import { initFiles } from '../../cli/src/core/init/init-files.js';

/** One bundled sample: its id, the name the demo gives it, its project folder and picture under the repository, and one line on what it shows. */
interface StaticSample {
  readonly id: string;
  readonly name: string;
  readonly folder: string;
  readonly picture: string;
  readonly description: string;
}

/**
 * The bundled samples, the finished projects of tutorials 1 to 3 in their order,
 * then the samples of the controls (test/samples/), in the order the demo lists
 * them. Each must use built-in elements only. The tutorials' pictures are the
 * landing page's, drawn from the runtime's own frames
 * (`landing/scripts/build-images.mjs`); the others are what `u8g2gl render`
 * draws (test/samples/README.md).
 */
export const STATIC_SAMPLES: readonly StaticSample[] = [
  {
    id: 'smoke',
    name: 'First screen',
    folder: 'test/scenarios/smoke/project',
    picture: 'landing/img/first-screen.png',
    description: 'One screen, one label bound to a subject',
  },
  {
    id: 'departures',
    name: 'Departures board',
    folder: 'test/scenarios/departures/project',
    picture: 'landing/img/departures-board.png',
    description: 'A departures board built from a layout-only widget',
  },
  {
    id: 'settings',
    name: 'Settings menu',
    folder: 'test/scenarios/settings/project',
    picture: 'landing/img/settings-menu.png',
    description: 'A three-screen settings menu with a focus ring and two sample sets',
  },
  {
    id: 'alarm',
    name: 'Alarm clock',
    folder: 'test/samples/alarm/project',
    picture: 'test/samples/alarm/picture.png',
    description: 'One focus ring through two numbers, two checkboxes and a button',
  },
  {
    id: 'sliders',
    name: 'Sliders',
    folder: 'test/samples/sliders/project',
    picture: 'test/samples/sliders/picture.png',
    description: 'Sliders and number steppers, to turn up and down',
  },
  {
    id: 'menu',
    name: 'Menu and lists',
    folder: 'test/samples/menu/project',
    picture: 'test/samples/menu/picture.png',
    description: 'A menu that opens screens of radio buttons, a selector and a list',
  },
  {
    id: 'gauges',
    name: 'Gauges',
    folder: 'test/samples/gauges/project',
    picture: 'test/samples/gauges/picture.png',
    description: 'A dashboard with a needle, a thin line, an arc and a bar',
  },
  {
    id: 'pictures',
    name: 'Imported pictures',
    folder: 'test/samples/pictures/project',
    picture: 'test/samples/pictures/picture.png',
    description: 'A logo, a C array, and one photo made 1-bit in four ways',
  },
];

/** The empty project's name, as `u8g2gl init` would take it from a folder. */
const EMPTY_PROJECT_NAME = 'my_project';

// projectFiles
// Every file of a project folder, by project-relative POSIX path, sorted: text
// as it is, and anything that is not UTF-8 (a kept picture) as base64, which
// reading it as text would corrupt.
//   root — the folder
function projectFiles(root: string): { files: Record<string, string>; binary?: Record<string, string> } {
  const files: Record<string, string> = {};
  const binary: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else {
        const bytes = readFileSync(path);
        const key = relative(root, path).split(sep).join('/');
        if (isUtf8(bytes)) files[key] = bytes.toString('utf8');
        else binary[key] = bytes.toString('base64');
      }
    }
  };
  walk(root);
  return Object.keys(binary).length === 0 ? { files } : { files, binary };
}

/**
 * @brief The plugin that writes the static designer's fonts and samples.
 *
 * @param repo The repository root.
 * @return The Vite plugin; it acts only during a build.
 */
export function staticAssets(repo: string): Plugin {
  return {
    name: 'u8g2gl-static-assets',
    apply: 'build',
    generateBundle() {
      // --- Step 1: Every built-in font, from the fonts file the server reads ---
      const index = parseU8g2Fonts(readFileSync(join(repo, U8G2_FONTS_FILE)));
      for (const [name, bytes] of index.fonts) {
        this.emitFile({ type: 'asset', fileName: `fonts/builtin/${name}.bin`, source: bytes });
      }
      this.info(`static fonts: ${index.fonts.size} built-in fonts, ${index.totalBytes} bytes uncompressed`);

      // --- Step 2: Each sample, refused if it has C++ ---
      const listed = STATIC_SAMPLES.map((sample) => {
        const project = projectFiles(join(repo, sample.folder));
        const cpp = Object.keys(project.files).filter((path) => /\.(cpp|cc|hpp|h)$/.test(path));
        if (cpp.length > 0) this.error(`static sample '${sample.id}' has C++ (${cpp.join(', ')}): a bundled sample must use built-in elements only`);
        this.emitFile({ type: 'asset', fileName: `samples/${sample.id}.json`, source: `${JSON.stringify(project)}\n` });
        const picture = `${sample.id}.png`;
        this.emitFile({ type: 'asset', fileName: `samples/${picture}`, source: readFileSync(join(repo, sample.picture)) });
        return { id: sample.id, name: sample.name, description: sample.description, picture };
      });
      this.emitFile({ type: 'asset', fileName: 'samples/index.json', source: `${JSON.stringify({ samples: listed }, null, 2)}\n` });

      // --- Step 3: The empty project: what `u8g2gl init` writes, with no display yet ---
      const empty = Object.fromEntries(initFiles(EMPTY_PROJECT_NAME, undefined).map((file) => [file.path, file.text]));
      this.emitFile({ type: 'asset', fileName: 'samples/empty.json', source: `${JSON.stringify({ files: empty })}\n` });
    },
  };
}
