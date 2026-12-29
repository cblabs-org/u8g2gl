/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/src/server.ts
 * Purpose: The HTTP server around the handler. Node's own, with no framework,
 *          so nothing between the two can log a request.
 *
 * Exports:
 * - createGateServer(): The server, not yet listening
 */

import http from 'node:http';
import { createHandler, type Deps } from './handler.js';

/** The server, with short timeouts: Identity Platform gives up after seven seconds. */
export function createGateServer(deps: Deps): http.Server {
  const handler = createHandler(deps);
  const server = http.createServer((request, response) => {
    void handler(request, response);
  });
  server.headersTimeout = 5000;
  server.requestTimeout = 10_000;
  server.keepAliveTimeout = 5000;
  return server;
}
