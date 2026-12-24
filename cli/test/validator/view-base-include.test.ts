/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/view-base-include.test.ts
 * Purpose: The rule that a layout + C++ widget's class header includes its
 *          generated base by a relative path that resolves
 *          (U8G2GL_VIEW_BASE_INCLUDE, A-1 WO3). With no -I in any build, a
 *          class that names its base as it did when `-I generated` was set
 *          compiles nowhere; the validator says so before the compiler does,
 *          naming the line to write.
 * Description: `checkViewBaseIncludes()` over the hybrid-project fixture's
 *              registry, with its class header's text replaced case by case.
 */

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkViewBaseIncludes } from '../../src/core/validator/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { loadProject } from '../../src/node/load-project.js';

const FIXTURE = resolve(__dirname, '../generator/fixtures/hybrid-project');
const HEADER = 'widgets/wd_meter/wd_meter.hpp';
const ORIGINAL = readFileSync(join(FIXTURE, ...HEADER.split('/')), 'utf8');
const MANIFESTS = loadProject(FIXTURE, { label: 'hybrid' }).model.manifests;

// check
// The rule over the fixture with wd_meter's header as `text`, other classes'
// headers as committed (so only wd_meter can be reported).
function check(text: string, outputDir = 'generated') {
  const sources = new Map<string, string>();
  for (const name of ['wd_meter', 'wd_pair']) {
    const path = `widgets/${name}/${name}.hpp`;
    const committed = readFileSync(join(FIXTURE, ...path.split('/')), 'utf8');
    sources.set(path, name === 'wd_meter' ? text : committed.replaceAll('../../generated/', `../../${outputDir}/`));
  }
  return checkViewBaseIncludes(sources, MANIFESTS, outputDir);
}

describe('checkViewBaseIncludes()', () => {
  it('passes the committed classes, which include ../../generated/<name>_view.hpp', () => {
    expect(ORIGINAL).toContain('#include "../../generated/wd_meter_view.hpp"');
    expect(check(ORIGINAL)).toEqual([]);
  });

  it('reports a bare include, as written when -I generated was set, at its line, with the line to write', () => {
    const text = ORIGINAL.replace('#include "../../generated/wd_meter_view.hpp"', '#include "wd_meter_view.hpp"');
    const line = text.split('\n').findIndex((l) => l === '#include "wd_meter_view.hpp"') + 1;
    const [diagnostic, ...rest] = check(text);
    expect(rest).toEqual([]);
    expect(diagnostic).toMatchObject({
      code: DIAGNOSTIC_CODES.VIEW_BASE_INCLUDE,
      severity: 'error',
      file: HEADER,
      line,
      column: 11,
      offendingText: '#include "wd_meter_view.hpp"',
      suggestions: ['#include "../../generated/wd_meter_view.hpp"'],
    });
    expect(diagnostic?.message).toContain('does not reach generated/wd_meter_view.hpp from widgets/wd_meter/');
  });

  it('reports an angled include, which is looked for only on the include path', () => {
    const text = ORIGINAL.replace('"../../generated/wd_meter_view.hpp"', '<../../generated/wd_meter_view.hpp>');
    expect(check(text).map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.VIEW_BASE_INCLUDE]);
  });

  it('reports a header with no include of its base at line 1', () => {
    const text = ORIGINAL.replace('#include "../../generated/wd_meter_view.hpp"', '');
    expect(check(text)).toEqual([
      expect.objectContaining({ line: 1, column: 1, message: expect.stringContaining('does not include its generated base wd_meter_view.hpp') }),
    ]);
  });

  it('follows the project\'s <output dir>', () => {
    const moved = ORIGINAL.replace('../../generated/', '../../out/gen/');
    expect(check(moved, 'out/gen')).toEqual([]);
    expect(check(ORIGINAL, 'out/gen')[0]?.suggestions).toEqual(['#include "../../out/gen/wd_meter_view.hpp"']);
  });

  it('says nothing of a class whose header is not among the sources', () => {
    expect(checkViewBaseIncludes(new Map(), MANIFESTS, 'generated')).toEqual([]);
  });
});
