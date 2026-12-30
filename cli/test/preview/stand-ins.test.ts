/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/preview/stand-ins.test.ts
 * Purpose: What the designer draws when something a screen names is
 *          missing: a box for an element or its image, nothing for a binding,
 *          a style or a screen, 0 for a constant, the rest as it was; and that the errors, and so what `validate`
 *          and `generate` do, are exactly those of the model as written.
 * Description: Runs copies of the widget-preview fixture with one file
 *              changed, on a screen and in a widget's own preview.
 */

import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { checkProject, GENERATE_REFUSAL_POLICY } from '../../src/core/generator/index.js';
import { drawnModel, previewWidget, STAND_IN_SIZE } from '../../src/core/preview/index.js';
import { createScreenPipeline, findOrientedDisplay } from '../../src/core/resolver/index.js';
import { loadProject } from '../../src/node/load-project.js';
import { makeTempDir, removeTempDirs } from '../node/design/temp-project.js';

const FIXTURE = resolve(__dirname, 'fixtures', 'widget-preview');
const SCREEN = 'screens/screen_main.xml';
const HEADER = 'widgets/wd_header/wd_header.xml';

afterAll(removeTempDirs);

// load
// A copy of the fixture with `xml` put last in a file's <view>, and what is
// drawn for it.
async function load(file: string, xml: string) {
  const dir = makeTempDir('stand-ins');
  cpSync(FIXTURE, dir, { recursive: true });
  const path = join(dir, file);
  writeFileSync(path, readFileSync(path, 'utf8').replace('</view>', `${xml}</view>`));
  const loaded = loadProject(dir);
  const { model } = loaded;
  const target = model.project.targets[0];
  const display = findOrientedDisplay(target, model.catalogue);
  const pipeline = createScreenPipeline({ globals: model.globals, screens: model.screens, manifests: model.manifests, ...(display ? { display } : {}) });
  const assets = await compileProjectAssets({ globals: model.globals, assets: loaded.assets });
  const codes = checkProject(model, GENERATE_REFUSAL_POLICY, target, pipeline).diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
  return { model, target, assets, codes, drawn: drawnModel({ globals: model.globals, manifests: model.manifests, screens: model.screens.map((s) => s.name), expansion: pipeline.expansion, display }) };
}

// last
// The last element of the first screen, as resolved to draw.
const last = ({ drawn }: Awaited<ReturnType<typeof load>>) => drawn?.resolved[0]?.elements.at(-1);

it('a project with nothing missing is drawn as it is written', async () => {
  const project = await load(SCREEN, '');
  expect(project.codes).toEqual([]);
  expect(project.drawn).toBeUndefined();
});

it('an unknown widget is a box of its size, with nothing inside it, and still an error', async () => {
  const project = await load(SCREEN, '<wd_dial name="dial" x="2" y="3" width="20"><needle name="needle" /><u8g2gl_box name="tick" x="0" y="0" width="1" height="1" /></wd_dial>');
  expect(project.codes).toContain('U8G2GL_UNKNOWN_COMPONENT');
  const dial = last(project);
  expect(dial?.node.tag).toBe('wd_dial');
  expect(dial?.children).toEqual([]);
  expect([dial?.geometry.x?.value, dial?.geometry.y?.value, dial?.geometry.width?.value, dial?.geometry.height?.value]).toEqual([2, 3, 20, STAND_IN_SIZE.height]);
  // The project's own registry does not learn it.
  expect(project.model.manifests.get('wd_dial')).toBeUndefined();
  expect(project.drawn?.manifests.has('wd_dial')).toBe(false);
});

it('a binding and a condition on a missing subject are as if not written', async () => {
  const project = await load(SCREEN, '<u8g2gl_box name="b" x="2" y="3" bind_x="gone" width="4" height="4"><bind_flag_if_eq subject="gone" ref_value="1" flag="hidden" /></u8g2gl_box>');
  expect(project.codes.filter((code) => code === 'U8G2GL_UNKNOWN_SUBJECT')).toHaveLength(2);
  const box = last(project);
  expect(box?.node.attributes).not.toHaveProperty('bind_x');
  expect(box?.node.children).toEqual([]);
  expect(box?.geometry.x?.value).toBe(2);
  expect(project.drawn?.realisation.screens[0]?.elements.at(-1)?.bindings).toEqual([]);
});

it('a missing image is a box that names it, a missing constant is 0, and a missing style and screen are as if not written', async () => {
  const image = await load(SCREEN, '<u8g2gl_xbm name="logo" x="1" y="2" width="8" height="8" src="gone" />');
  expect(last(image)?.node.tag).toBe('u8g2gl_xbm gone');
  const other = await load(
    SCREEN,
    '<u8g2gl_button name="go" x="#gone + 4" y="#parent_height - 20" width="30" height="12" focus_style="lost"><style name="lost" /><screen_load_event trigger="press" screen="nowhere" /><screen_back_event trigger="long_press" /></u8g2gl_button>',
  );
  expect(other.codes).toEqual(expect.arrayContaining(['U8G2GL_UNKNOWN_CONSTANT', 'U8G2GL_UNKNOWN_STYLE', 'U8G2GL_UNKNOWN_SCREEN']));
  const go = last(other);
  expect(go?.geometry.x?.value).toBe(4);
  expect(go?.node.attributes).not.toHaveProperty('focus_style');
  expect(go?.node.children).toMatchObject([{ type: 'screen_back_event' }]);
});

it('a widget whose own <view> holds an unknown element still previews, and reports it', async () => {
  const { model, target, assets } = await load(HEADER, '<wd_dial name="dial" x="1" y="1" />');
  const preview = previewWidget({ model, widget: 'wd_header', frame: { width: 100, height: 20 }, target, assets });
  expect(preview.scene).toBeDefined();
  expect(preview.elements.map((element) => element.name)).toContain('dial');
  expect(preview.errors).toBeGreaterThan(0);
  expect(preview.diagnostics.map((d) => d.code)).toContain('U8G2GL_UNKNOWN_COMPONENT');
});
