/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/test/config.test.ts
 * Purpose: The allow-list cannot be misconfigured into touching the ops project,
 *          and anything unclear defaults to a dry run.
 */

import { describe, expect, it } from 'vitest';
import { parseConfig } from '../src/config.js';

const target = (over: Record<string, unknown> = {}) => ({
  env: 'dev', projectId: 'u8g2gl-dev', designerSiteId: 'u8g2gl-dev-designer', budgetName: 'dev budget', ...over,
});
const text = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ opsProjectId: 'u8g2gl-ops', targets: [target()], ...over });

describe('parseConfig', () => {
  it('accepts a good config and defaults the ratios to 120% and 200%', () => {
    const c = parseConfig(text());
    expect(c.stepTwoRatio).toBe(1.2);
    expect(c.stepThreeRatio).toBe(2);
  });

  it('treats a missing or non-false dryRun as a dry run', () => {
    expect(parseConfig(text()).targets[0]?.dryRun).toBe(true);
    expect(parseConfig(text({ targets: [target({ dryRun: 'no' })] })).targets[0]?.dryRun).toBe(true);
    expect(parseConfig(text({ targets: [target({ dryRun: false })] })).targets[0]?.dryRun).toBe(false);
  });

  it('refuses a config whose target is the ops project', () => {
    expect(() => parseConfig(text({ targets: [target({ projectId: 'u8g2gl-ops' })] }))).toThrow(/ops project/);
  });

  it.each([
    ['unset', undefined],
    ['not JSON', '{'],
    ['no targets', text({ targets: [] })],
    ['bad project id', text({ targets: [target({ projectId: 'X' })] })],
    ['duplicate budget', text({ targets: [target(), target({ projectId: 'u8g2gl-prod' })] })],
    ['ratios out of order', text({ stepTwoRatio: 2, stepThreeRatio: 1.5 })],
  ])('throws on %s', (_l, t) => {
    expect(() => parseConfig(t)).toThrow(/KILL_SWITCH_CONFIG/);
  });
});
