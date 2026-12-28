/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/scripts/accounts-emulators.mjs
 * Purpose: Runs the accounts suite (`npm run test:accounts`) with Google's own
 *          Auth and Firestore emulators beside it, holding the rules that are
 *          deployed (`infra/workload/firestore.rules`).
 * Description: The emulators come from the pinned Firebase CLI in
 *              `scripts/hosting/deploy-tools` (`npm ci` there first), and
 *              Firestore's needs Java. The CLI reads rules only from beside
 *              its configuration, so both are written to `test-results/`, the
 *              rules copied afresh each time. The project is a `demo-` one,
 *              for which the CLI never contacts a real project. Build first:
 *              `npm run build:static-e2e`. Arguments are passed to Playwright.
 *
 * Exports: none; a command.
 */

import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const designer = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(designer, '..');
const dir = join(designer, 'test-results', 'accounts-emulators');

/** Loopback ports, one of them read by e2e/accounts/accounts.emulator.ts too. */
const PORTS = { auth: 9099, firestore: 8089 };

// quoted
// One argument, whole through the shell the CLI runs its command in.
//   text — the argument
function quoted(text) {
  return `'${text.replaceAll("'", "'\\''")}'`;
}

mkdirSync(dir, { recursive: true });
copyFileSync(join(repo, 'infra', 'workload', 'firestore.rules'), join(dir, 'firestore.rules'));
writeFileSync(
  join(dir, 'firebase.json'),
  JSON.stringify({
    firestore: { rules: 'firestore.rules' },
    emulators: {
      auth: { host: '127.0.0.1', port: PORTS.auth },
      firestore: { host: '127.0.0.1', port: PORTS.firestore },
      ui: { enabled: false },
    },
  }),
);

const playwright = ['npx', 'playwright', 'test', '--config', join(designer, 'playwright.accounts.config.ts'), ...process.argv.slice(2)];
const { status } = spawnSync(
  join(repo, 'scripts', 'hosting', 'deploy-tools', 'node_modules', '.bin', 'firebase'),
  ['emulators:exec', '--only', 'auth,firestore', '--project', 'demo-u8g2gl-accounts', '--config', join(dir, 'firebase.json'), playwright.map(quoted).join(' ')],
  // Where the emulators leave their logs.
  { cwd: dir, stdio: 'inherit' },
);
process.exit(status ?? 1);
