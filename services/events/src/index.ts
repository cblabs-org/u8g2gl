/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/index.ts
 * Purpose: The standalone Cloud Run service entry point: connects the HTTP
 *          server to the real BigQuery table, the clock and the log, listens
 *          on PORT (default 8080), and drains cleanly on SIGTERM/SIGINT.
 */

import { LIMITS } from './handler.js';
import { RateLimiter } from './rate-limit.js';
import { createEventsServer } from './server.js';
import { bigQueryTable, createStore } from './store.js';

/**
 * Rows an instance may write: 2 a second, 20 at once. That is 172,800 a day,
 * far above the demo's use. The cost ceiling (infra/workload/README.md) rests on it.
 */
const ROWS_PER_SECOND = 2;
const ROWS_AT_ONCE = 20;

const port = Number(process.env['PORT'] ?? 8080);
const server = createEventsServer({
  // Throws at start-up when the table is not named, on purpose (store.ts).
  store: createStore(bigQueryTable()),
  limiter: new RateLimiter(ROWS_PER_SECOND, ROWS_AT_ONCE),
  limits: LIMITS,
  now: () => new Date(),
  logError(message, code) {
    console.log(JSON.stringify({ severity: 'ERROR', message, code }));
  },
});

server.listen(port, '0.0.0.0', () => {
  console.log(JSON.stringify({ severity: 'INFO', message: 'events server listening', port }));
});

function shutdown(): void {
  server.close(() => process.exit(0));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
