/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/catalogue/arduino-libraries.test.ts
 * Purpose: The two libraries at the top of every Arduino sketch we write:
 *          that both are named, that the link is the release's own ZIP where
 *          the release is known, and that PlatformIO's starter, whose
 *          platformio.ini fetches them, says nothing of them.
 */

import { describe, expect, it } from 'vitest';
import { arduinoLibraryLines, RUNTIME_RELEASES, runtimeVersionNeeded, runtimeZip, starterSketch } from '../../src/core/catalogue/index.js';
import { layoutFiles } from '../../src/core/init/init-files.js';

const STARTER = { record: undefined, rotation: undefined, targetName: 'main', firstScreen: 'main', uiPath: 'src/u8g2gl/generated/ui.hpp' } as const;

describe('runtimeZip()', () => {
  it("is the release's own ZIP, named for the version without the channel", () => {
    expect(runtimeZip('runtime-v1.2.3')).toEqual({ file: 'u8g2gl-runtime-1.2.3.zip', url: `${RUNTIME_RELEASES}/download/runtime-v1.2.3/u8g2gl-runtime-1.2.3.zip` });
    expect(runtimeZip('runtime-v0.29.10-beta.1').url).toBe(`${RUNTIME_RELEASES}/download/runtime-v0.29.10-beta.1/u8g2gl-runtime-0.29.10.zip`);
  });

  it('is the releases page for a build that is no release', () => {
    expect(runtimeZip(undefined)).toEqual({ file: 'u8g2gl-runtime-<version>.zip', url: RUNTIME_RELEASES });
  });
});

describe('the top of a sketch', () => {
  it('names both libraries, the version, where each comes from and how to update', () => {
    const text = arduinoLibraryLines('runtime-v1.2.3', runtimeVersionNeeded({ major: 1, minor: 2, patch: 3 })).join('\n');
    expect(text).toMatch(/1\. U8g2, by oliver\n.*Manage Libraries/);
    expect(text).toMatch(/2\. U8G2GL, version 1\.2\.3 or a later 1\.x\n.*u8g2gl-runtime-1\.2\.3\.zip/);
    expect(text).toContain('Delete the old U8G2GL folder');
    expect(text).toContain('"U8g2lib.h: No such file or directory" means 1 is missing');
  });

  it('leaves the version out for an example, which comes inside the library', () => {
    expect(arduinoLibraryLines(undefined, null)).toContain('  2. U8G2GL');
  });

  it('comes first in an .ino, all of it a comment, and not at all in main.cpp', () => {
    const ino = starterSketch({ ...STARTER, kind: 'arduino' });
    expect(ino.startsWith('// BEFORE YOU COMPILE: this sketch needs two libraries.\n')).toBe(true);
    for (const line of ino.slice(0, ino.indexOf('#include')).trimEnd().split('\n')) expect(line).toMatch(/^\/\/( .*\S)?$/);
    expect(starterSketch({ ...STARTER, kind: 'platformio' })).not.toContain('BEFORE YOU COMPILE');
  });

  it("links init's sketch to the release a packed CLI was built beside", () => {
    const ino = layoutFiles('arduino', 'clock', undefined, 'clock', 'runtime-v1.2.3').find((file) => file.path === 'clock.ino')?.text;
    expect(ino).toContain('/download/runtime-v1.2.3/u8g2gl-runtime-1.2.3.zip');
  });
});
