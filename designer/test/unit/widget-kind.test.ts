/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/test/unit/widget-kind.test.ts
 * Purpose: A widget's kind is read from its manifest as written: a `<view>`
 *          makes it a layout, an `extends` a C++ class, both a hybrid; and
 *          every kind has a badge and a one-sentence explanation.
 * Description: Literal manifests, and real ones parsed from text, through
 *              `widgetKind()`.
 */

import { expect, test } from '@playwright/test';
import { parseWidgetManifestFile } from '@u8g2gl/core/parser/index.js';
import { KIND_LABEL, KIND_TITLE, widgetKind } from '../../src/ui/widget-kind';

test('a <view> is a layout, an extends a C++ class, both a hybrid, neither no kind', () => {
  expect(widgetKind({ view: {} })).toBe('layout');
  expect(widgetKind({ extends: 'u8g2gl_obj' })).toBe('cpp');
  expect(widgetKind({ view: {}, extends: 'u8g2gl_obj' })).toBe('hybrid');
  expect(widgetKind({})).toBeUndefined();
  expect(widgetKind(undefined)).toBeUndefined();
});

test('the kind of a parsed manifest follows what its text declares', () => {
  const kindOf = (text: string): string | undefined => widgetKind(parseWidgetManifestFile(text, 'widgets/wd_x/wd_x.xml').value);
  expect(kindOf('<widget name="wd_x"><api/><view/></widget>')).toBe('layout');
  expect(kindOf('<widget name="wd_x" extends="u8g2gl_obj"><api/></widget>')).toBe('cpp');
  expect(kindOf('<widget name="wd_x" extends="u8g2gl_obj"><api/><view/></widget>')).toBe('hybrid');
});

test('every kind has a badge and an explanation of one sentence', () => {
  expect(KIND_LABEL).toEqual({ layout: 'layout', cpp: 'C++', hybrid: 'layout + C++' });
  for (const title of Object.values(KIND_TITLE)) expect(title.match(/\.\s/g)).toBeNull();
});
