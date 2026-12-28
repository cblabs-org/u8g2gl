/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/data/element-help.test.ts
 * Purpose: Holds src/data/element-help.json to the reference it is copied
 *          from, so `u8g2gl elements` never says what the manual no longer does.
 * Description: Runs the build script's own function and compares.
 */

import { describe, expect, it } from 'vitest';
import bundled from '../../src/data/element-help.json' with { type: 'json' };
import { FRAMEWORK_MANIFESTS } from '../../src/data/manifests.js';
import { buildElementHelp } from '../../src/node/build-element-help.js';

describe('element-help.json', () => {
  it('is what the reference says (run `npm run build:element-help` if not)', async () => {
    expect(bundled).toEqual(JSON.parse(JSON.stringify(await buildElementHelp())));
  });

  it('has an example of every built-in element', () => {
    const tags = FRAMEWORK_MANIFESTS.map(({ path }) => path.slice(path.lastIndexOf('/') + 1, -'.xml'.length));
    expect(Object.keys(bundled.elementExamples).sort()).toEqual(tags.sort());
  });
});
