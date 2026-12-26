/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/footprint-generate.mjs
 * Purpose: Feeds the footprint reference builds (test/footprint/, M-1 WO1).
 *          Those builds measure what the generated code and the runtime cost
 *          on real targets, so they must compile what the generator emits
 *          today from each scenario's committed project, not a copy that can
 *          drift. This script is the one step between the two: it runs the
 *          CLI built in this tree over every scenario and writes the output
 *          where the PlatformIO project looks for it.
 * Description: For each scenario (smoke, departures, settings, hybrid,
 *              greenhouse) copies
 *              the project's `widgets/` (if any) to
 *              test/footprint/generated/<s>/widgets/ and runs
 *              `cli/dist/node/cli.js generate test/scenarios/<s>/project
 *              --out test/footprint/generated/<s>/generated --json`, so the
 *              output is laid out as the project is: generated code and widget
 *              classes include each other by relative paths, with no -I
 *              (A-1 WO3). Fails (exit 1) on any refusal or error diagnostic,
 *              naming the scenario. The
 *              output folder is git-ignored (test/footprint/.gitignore); the
 *              scenarios' own committed goldens are never written. The CLI
 *              must be built first (`cd cli && npm ci && npm run build`).
 *              Usage: node scripts/footprint-generate.mjs
 */

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(REPO_ROOT, 'cli', 'dist', 'node', 'cli.js');
const OUT_ROOT = join(REPO_ROOT, 'test', 'footprint', 'generated');

// The scenarios test/footprint/platformio.ini has an env for. Listed, never
// globbed: a scenario added later needs its own env before it can be measured.
const SCENARIOS = ['smoke', 'departures', 'settings', 'hybrid', 'greenhouse'];

// --- Step 1: The built CLI must exist; this script never builds it ---
if (!existsSync(CLI)) {
  console.error(`footprint-generate: ${relative(REPO_ROOT, CLI)} not found. Build the CLI first: cd cli && npm ci && npm run build`);
  process.exit(1);
}

// --- Step 2: Generate each scenario into its own output folder ---
let failed = 0;
for (const scenario of SCENARIOS) {
  const project = join(REPO_ROOT, 'test', 'scenarios', scenario, 'project');
  const mirror = join(OUT_ROOT, scenario);
  const out = join(mirror, 'generated');
  // A project-shaped mirror: <generated>/ beside widgets/, as in the project,
  // so "../widgets/<name>/<name>.hpp" and "../../generated/<name>_view.hpp"
  // resolve. Cleared first, so a widget removed from the scenario goes too.
  rmSync(mirror, { recursive: true, force: true });
  if (existsSync(join(project, 'widgets'))) {
    cpSync(join(project, 'widgets'), join(mirror, 'widgets'), { recursive: true });
  }
  let report;
  try {
    const stdout = execFileSync(process.execPath, [CLI, 'generate', project, '--out', out, '--json'], {
      encoding: 'utf8',
    });
    report = JSON.parse(stdout);
  } catch (error) {
    // generate exits non-zero on a refusal, and still prints its JSON report.
    const stdout = error.stdout ?? '';
    console.error(`footprint-generate: ${scenario}: generate failed\n${stdout}${error.stderr ?? ''}`);
    failed += 1;
    continue;
  }

  // --- Step 3: An error diagnostic means nothing usable was written ---
  if (report.errors !== 0) {
    console.error(`footprint-generate: ${scenario}: ${report.errors} error(s)`);
    for (const d of report.diagnostics) console.error(`  ${d.code}: ${d.message}`);
    failed += 1;
    continue;
  }
  console.log(`${scenario}: ${report.files.length} files -> ${relative(REPO_ROOT, out)}`);
}

process.exit(failed === 0 ? 0 : 1);
