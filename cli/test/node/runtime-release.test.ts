/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/node/runtime-release.test.ts
 * Purpose: The runtime release a packed CLI names, and the `lib_deps` line
 *          `init --platformio` writes with and without one.
 */

import { describe, expect, it } from 'vitest';
import { layoutFiles, U8G2GL_LIB_DEP } from '../../src/core/init/init-files.js';
import { documentsRef, packedRuntimeTag } from '../../src/node/runtime-release.js';

const packed = (runtimeTag: unknown) => () => JSON.stringify({ version: '0.47.24-beta.1', u8g2gl: { runtimeTag } });

const iniWith = (tag: string | undefined): string =>
  layoutFiles('platformio', 'board', undefined, 'board', tag).find((file) => file.path === 'platformio.ini')?.text ?? '';

describe('packedRuntimeTag', () => {
  it('a checkout names no release: the committed package.json has no such field', () => {
    expect(packedRuntimeTag()).toBeUndefined();
  });

  it.each(['runtime-v0.29.10', 'runtime-v0.29.10-beta.1', 'runtime-v0.29.10-dev.12'])('reads %s', (tag) => {
    expect(packedRuntimeTag(packed(tag))).toBe(tag);
  });

  it.each(['cli-v0.47.24', 'main', '', 'runtime-v0.29', 'runtime-v0.29.10\n[env]', 7])('refuses %j, which is not a runtime release', (tag) => {
    expect(() => packedRuntimeTag(packed(tag))).toThrow(/not a release tag/);
  });
});

describe('documentsRef', () => {
  it('is the tag a packed CLI was packed as, and main from a checkout', () => {
    expect(documentsRef(packed('runtime-v0.29.10'))).toBe('cli-v0.47.24-beta.1');
    expect(documentsRef()).toBe('main');
  });
});

describe('the lib_deps line of init --platformio', () => {
  it('pins the release a packed CLI was built beside', () => {
    expect(iniWith('runtime-v0.29.10-beta.1')).toContain(`lib_deps =\n    ${U8G2GL_LIB_DEP}#runtime-v0.29.10-beta.1\n`);
  });

  it('follows the repository from a checkout', () => {
    expect(iniWith(undefined)).toContain(`lib_deps =\n    ${U8G2GL_LIB_DEP}\n`);
  });
});
