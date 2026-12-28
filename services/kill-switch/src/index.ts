/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/kill-switch/src/index.ts
 * Purpose: The Cloud Run function entry point: registers the CloudEvent handler
 *          the Pub/Sub topic triggers, wiring real Google clients and the
 *          environment's configuration into handleMessage(). Everything with
 *          logic is in the modules it imports; this file only connects them.
 *
 * Exports:
 * - killSwitch: The function name registered with the Functions Framework
 */

import * as functions from '@google-cloud/functions-framework';
import { loadConfig } from './config.js';
import { createAuthRequester, createBillingClient, createHostingClient, createRulesClient } from './google-api.js';
import { handleMessage, type Logger } from './handler.js';

/** Structured logs: Cloud Logging reads severity and message from JSON on stdout. */
const logger: Logger = {
  log(severity, message, fields = {}) {
    console.log(JSON.stringify({ severity, message, ...fields }));
  },
};

// Throws at cold start on a bad configuration, on purpose (see config.ts).
const config = loadConfig();
const send = createAuthRequester();
const deps = { config, hosting: createHostingClient(send), rules: createRulesClient(send), billing: createBillingClient(send), logger };

interface PubSubEventData {
  readonly message?: { readonly data?: string };
}

functions.cloudEvent<PubSubEventData>('killSwitch', async (event: functions.CloudEvent<PubSubEventData>) => {
  await handleMessage(event.data?.message?.data, deps);
});
