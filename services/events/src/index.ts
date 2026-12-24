/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/index.ts
 * Purpose: The Cloud Run function's entry point: connects the handler to the
 *          real BigQuery table, the clock and the log, and puts it in front of
 *          the Functions Framework. Everything with logic is in the modules it
 *          imports.
 *
 * Exports:
 * - events: The function name registered with the Functions Framework
 */

import * as functions from '@google-cloud/functions-framework';
import { installFrontDoor } from './front-door.js';
import { createHandler, LIMITS } from './handler.js';
import { RateLimiter } from './rate-limit.js';
import { bigQueryTable, createStore } from './store.js';

/**
 * Rows an instance may write: 2 a second, 20 at once. That is 172,800 a day,
 * far above the demo's use. The cost ceiling (infra/workload/README.md) rests on it.
 */
const ROWS_PER_SECOND = 2;
const ROWS_AT_ONCE = 20;

installFrontDoor(
  createHandler({
    // Throws at start-up when the table is not named, on purpose (store.ts).
    store: createStore(bigQueryTable()),
    limiter: new RateLimiter(ROWS_PER_SECOND, ROWS_AT_ONCE),
    limits: LIMITS,
    now: () => new Date(),
    logError(message, code) {
      console.log(JSON.stringify({ severity: 'ERROR', message, code }));
    },
  }),
);

// The platform needs a function by this name. The front door answers first, so
// this runs only if it has stopped working, and then it accepts nothing.
functions.http('events', (_request, response) => {
  response.status(503).end();
});
