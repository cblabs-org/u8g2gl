/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/generator/schema-guard.test.ts
 * Purpose: The generated schema guard asserts the schema the generator wrote
 *          for, not the one the project declares (rules/03-versioning.md).
 *          Every version the validator accepts is the current schema or an
 *          older, additive minor of it, so a project still declaring an older
 *          one must generate code the current runtime accepts; otherwise an
 *          additive bump breaks every project that has not re-declared.
 * Description: Generates the emit-project fixture declared as 1.0, and as
 *              superseded versions, which write nothing: the guard reads
 *              the current schema, and each file's `// schema` stamp keeps the
 *              declared version. Also checks the CLI's current schema against
 *              the runtime header in the same tree, which is the pairing the
 *              guard relies on.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProjectAssets } from '../../src/core/assets/index.js';
import { generate } from '../../src/core/generator/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import { CURRENT_SCHEMA, CURRENT_SCHEMA_VERSION } from '../../src/core/schema/schema-version.js';
import { loadProject } from '../../src/node/load-project.js';

const fixtureDir = resolve(__dirname, 'fixtures/emit-project');
const versionHeader = resolve(__dirname, '../../../src/core/u8g2gl_version.h');

/** The fixture generated as if its `u8g2gl.xml` declared `schema`. */
async function generateAs(schema: string): Promise<ReturnType<typeof generate>> {
  const loaded = loadProject(fixtureDir);
  const compiledAssets = await compileProjectAssets({ globals: loaded.model.globals, assets: loaded.assets });
  return generate({
    ...loaded.model,
    project: { ...loaded.model.project, schema },
    generatorVersion: '0.0.0-golden',
    compiledAssets,
  });
}

describe('the generated schema guard is the generator’s schema', () => {
  it('generates REQUIRE_SCHEMA_VERSION(1, 2), and stamps what the project declared', async () => {
    const result = await generateAs('1.0');
    expect(result.errors, JSON.stringify(result.diagnostics.slice(0, 2))).toBe(0);

    const config = result.files.find((file) => file.path === 'u8g2gl_generated_config.h')?.content ?? '';
    expect(config).toContain('U8G2GL_REQUIRE_SCHEMA_VERSION(1, 2);');
    // Provenance: every file records what it was generated from.
    for (const file of result.files.filter((f) => f.path.endsWith('.cpp') || f.path.endsWith('.h') || f.path.endsWith('.hpp'))) {
      expect(file.content, file.path).toContain('// schema: 1.0\n');
    }
  });

  it.each(['0.4', '0.5', '0.6', '0.7'])('writes nothing for a project declaring %s', async (schema) => {
    const result = await generateAs(schema);
    expect(result.diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.DEPRECATED_SCHEMA_VERSION]);
    expect(result.files).toEqual([]);
  });

  it('is the schema the runtime in this tree implements', () => {
    const header = readFileSync(versionHeader, 'utf-8');
    const macro = (name: string): number => Number(new RegExp(`#define ${name} +(\\d+)`).exec(header)?.[1]);
    expect(CURRENT_SCHEMA).toEqual({
      major: macro('U8G2GL_SCHEMA_VERSION_MAJOR'),
      minor: macro('U8G2GL_SCHEMA_VERSION_MINOR'),
    });
    expect(CURRENT_SCHEMA_VERSION).toBe('1.2');
  });
});
