/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/server.ts
 * Purpose: Builds the standalone Node HTTP server for the usage-events Cloud
 *          Run service, bypassing any framework body parser so no malformed
 *          request body or header can ever be logged (hosting_design.md 9.1).
 *
 * Exports:
 * - createEventsServer(): Constructs the HTTP server around createHandler()
 */

import http from 'node:http';
import { createHandler, type Deps } from './handler.js';

/** Creates the HTTP server with conservative timeouts matching the cost ceiling. */
export function createEventsServer(deps: Deps): http.Server {
  const handler = createHandler(deps);
  const server = http.createServer((request, response) => {
    void handler(request, response);
  });
  server.headersTimeout = 5000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 5000;
  return server;
}
