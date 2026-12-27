/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/folder.test.ts
 * Purpose: The rules of opening a folder that need no browser (H-1 B1): which
 *          hosts offer it, the page's addresses, which assets Generate reads,
 *          and what the hand-off says to an author whose project is already in
 *          a folder.
 * Description: Pure functions.
 *
 * Exports: none; Playwright runner tests.
 */

import { expect, test } from '@playwright/test';
import { assetPaths } from '../../src/static/demo-generate';
import { foldersOffered } from '../../src/static/folder-switch';
import { asksForFolder, asksForZip, openFolderUrl, openZipUrl, sampleUrl } from '../../src/static/static-start';
import { handOffText } from '../../src/ui/hand-off';

test('only this computer and the development site offer folders', () => {
  for (const host of ['localhost', '127.0.0.1', 'design.dev.u8g2gl.com']) expect(foldersOffered(host), host).toBe(true);
  for (const host of ['design.u8g2gl.com', 'u8g2gl.com', 'dev.u8g2gl.com', 'design.dev.u8g2gl.com.example.org', 'xlocalhost', '']) {
    expect(foldersOffered(host), host).toBe(false);
  }
});

test('the folder page has an address, which replaces the sample and keeps campaign tags', () => {
  const url = openFolderUrl('https://design.example/?sample=smoke&utm_source=x#chosen');
  expect(url).toBe('https://design.example/?utm_source=x&open=folder');
  expect(asksForFolder(url)).toBe(true);
  expect(asksForZip(url)).toBe(false);
  expect(asksForFolder(openZipUrl(url))).toBe(false);
  expect(sampleUrl(url, 'smoke')).toBe('https://design.example/?utm_source=x&sample=smoke');
});

test('assetPaths() names each declared file inside the project', () => {
  const globals = `<globals>
    <images><xbm name="a" src="images/./a.xbm"/><xbm name="b" src="../outside.xbm"/></images>
    <fonts><bdf name="f" src="fonts/f.bdf"/><builtin name="u8g2_font_6x10_tr"/></fonts>
  </globals>`;
  expect(assetPaths(globals)).toEqual(['images/a.xbm', 'fonts/f.bdf']);
  expect(assetPaths('')).toEqual([]);
});

test('the hand-off asks nobody to download a project already in their folder', () => {
  expect(handOffText('run', 'p').steps).toContain('Download the project');
  expect(handOffText('run', 'p', true).steps).not.toContain('Download');
});
