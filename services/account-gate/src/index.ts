/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/src/index.ts
 * Purpose: The Cloud Run service's entry point: reads the settings, connects
 *          the handler to Google's keys and the log, listens on PORT (default
 *          8080), and drains on SIGTERM and SIGINT.
 * Description: Without GATE_PROJECT_ID or GATE_AUDIENCE it does not start, so
 *              such a deployment fails and the one before it stays. With a list
 *              it cannot use it does start, says so, and refuses everyone.
 */

import { readList } from './allow-list.js';
import { GoogleKeys } from './google-keys.js';
import type { LogLine } from './handler.js';
import { createGateServer } from './server.js';
import { createVerifier } from './token.js';

/** One line of JSON, which Cloud Logging reads. */
function log(line: LogLine | { severity: 'INFO'; message: string; port: number }): void {
  console.log(JSON.stringify(line));
}

const projectId = process.env['GATE_PROJECT_ID'];
const audience = process.env['GATE_AUDIENCE'];
if (!projectId || !audience) throw new Error('GATE_PROJECT_ID and GATE_AUDIENCE must be set');

const list = readList(process.env['GATE_ALLOWED_EMAILS']);
if ('fault' in list) {
  const where = list.fault === 'malformed' ? `, at entry ${list.entry}` : '';
  log({ severity: 'ERROR', message: `GATE_ALLOWED_EMAILS is ${list.fault}${where}, so everyone will be refused`, code: 'bad-list' });
}

const port = Number(process.env['PORT'] ?? 8080);
const server = createGateServer({ verify: createVerifier(new GoogleKeys(), { projectId, audience }), list, log });

server.listen(port, '0.0.0.0', () => {
  log({ severity: 'INFO', message: 'account gate listening', port });
});

function shutdown(): void {
  server.close(() => process.exit(0));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
