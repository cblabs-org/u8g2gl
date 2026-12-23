/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/log-widget.test.ts
 * Purpose: `<u8g2gl_log>` reaches the designer from its manifest alone (W-3
 *          WO3, ruling 6, [D-17]): its Palette tile, and the Properties
 *          panel's fields, defaults, help and binding, are what
 *          `src/widgets/log/u8g2gl_log.xml` says. No designer source names it.
 * Description: Builds the framework registry the designer builds, then reads
 *              the log's Palette entry and its panel layout through the same
 *              functions the Palette and the panel render from.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { FRAMEWORK_MANIFESTS } from '@u8g2gl/data/manifests.js';
import { buildManifestRegistry, parseFrameworkManifests } from '@u8g2gl/core/manifest/index.js';
import { resolveIcon } from '../../src/icons/icon-names';
import { paletteGroups } from '../../src/palette/palette-entries';
import { paletteIcon } from '../../src/palette/palette-icons';
import { panelLayout, type FieldSpec } from '../../src/panel/panel-layout';

const REGISTRY = buildManifestRegistry({ framework: parseFrameworkManifests(FRAMEWORK_MANIFESTS).manifests, project: [] });
const TAG = 'u8g2gl_log';

/** The log's panel fields by key, every section's. */
function fields(): Map<string, FieldSpec> {
  const manifest = REGISTRY.get(TAG);
  if (manifest === undefined) throw new Error(`${TAG} is not in the framework registry`);
  return new Map(panelLayout(manifest).sections.flatMap((section) => section.rows.flat()).map((field) => [field.key, field]));
}

test('the Palette shows the log under Text, with its label, description and own icon', () => {
  const sections = paletteGroups(REGISTRY).flatMap((group) => group.sections);
  const section = sections.find((candidate) => candidate.entries.some((entry) => entry.tag === TAG));
  const entry = section?.entries.find((candidate) => candidate.tag === TAG);
  expect(section?.category).toBe('Text');
  expect(entry).toMatchObject({ label: 'Log', icon: 'scroll-text' });
  expect(entry?.description).toContain('scrolling text console');
  expect(resolveIcon('scroll-text')).toBe('scroll-text');
  expect(paletteIcon(entry?.icon, section?.category)).toBe('scroll-text');
});

test('the Properties panel offers its own props, as the manifest declares them', () => {
  const found = fields();
  expect(found.get('font')).toMatchObject({ kind: 'prop', type: 'font', required: true, source: TAG });
  expect(found.get('font')?.help).toContain('fixed-width');
  expect(found.get('columns')).toMatchObject({ kind: 'prop', type: 'int', default: '21', required: false, source: TAG });
  expect(found.get('rows')).toMatchObject({ kind: 'prop', type: 'int', default: '8', required: false, source: TAG });
});

test('bind_line is a binding that takes a string subject, and the box is inherited', () => {
  const found = fields();
  expect(found.get('bind_line')).toMatchObject({ kind: 'binding', subjectTypes: ['string'], source: TAG });
  expect(found.get('bind_line')?.help).toContain('notify()');
  for (const key of ['x', 'y', 'width', 'height']) {
    expect(found.get(key)?.source, key).toBe('u8g2gl_obj');
  }
});

test('no designer source names the log: it is drawn from the manifest alone ([D-17])', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
  const named: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx|css|html)$/.test(entry) && readFileSync(path, 'utf8').includes(TAG)) named.push(path);
    }
  };
  walk(root);
  expect(named).toEqual([]);
});
