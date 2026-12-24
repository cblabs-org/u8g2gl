/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/front-door.ts
 * Purpose: Puts our handler in front of the Functions Framework's own request
 *          parsing. The framework reads and parses every body, up to 1 GB,
 *          before it calls a function, and when a body does not parse it
 *          writes that body into the logs. The logs must never contain a
 *          request (hosting_design.md 9.1), and no option turns that off.
 * Description: The framework loads the function's module and only then calls
 *              `http.createServer(app)`. installFrontDoor() replaces that one
 *              function, so the server it gets answers with our handler and
 *              never reaches `app`. The framework is still what the platform
 *              starts, and its version is pinned exactly;
 *              test/framework.test.ts starts the real one and fails if this
 *              ever stops working. If it did stop, index.ts's registered
 *              function would answer 503 and write nothing.
 *
 * Exports:
 * - installFrontDoor(): Make every HTTP server created from now on use a handler
 */

import http, { type IncomingMessage, type ServerResponse } from 'node:http';

/**
 * Every HTTP server this process creates from now on answers with `handler`.
 * @param handler The request handler
 * @returns A function that puts Node's own back, for tests
 */
export function installFrontDoor(handler: (request: IncomingMessage, response: ServerResponse) => Promise<void>): () => void {
  const original = http.createServer;
  const replacement = (): http.Server =>
    original((request, response) => {
      void handler(request, response);
    });
  http.createServer = replacement as typeof http.createServer;
  return () => {
    http.createServer = original;
  };
}
