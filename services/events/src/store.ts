/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/store.ts
 * Purpose: The only code that talks to BigQuery: adds one row to the one
 *          table the service's identity may add to.
 * Description: One attempt and no retry: an event is worth less than the
 *              instance time a retry costs. No insert ID is made, because an
 *              event carries no identifier, not even in transit.
 *
 * Exports:
 * - EventStore:     What the handler needs: add a row
 * - InsertTable:    The part of BigQuery's Table that is used, for a fake
 * - createStore():  The store over a table
 * - bigQueryTable(): The real table, from EVENTS_DATASET and EVENTS_TABLE
 */

import { BigQuery } from '@google-cloud/bigquery';
import type { EventRow } from './validate.js';

export interface EventStore {
  /** Adds one row. Rejects when BigQuery does not take it. */
  add(row: EventRow): Promise<void>;
}

/** The one method of BigQuery's Table the service calls. */
export interface InsertTable {
  insert(rows: EventRow[], options: { createInsertId: boolean; partialRetries: number }): Promise<unknown>;
}

/** A store that adds rows to `table`. */
export function createStore(table: InsertTable): EventStore {
  return {
    async add(row) {
      await table.insert([row], { createInsertId: false, partialRetries: 0 });
    },
  };
}

/**
 * The table named by the environment (infra/workload/events.tf), as the
 * service's own account.
 * @throws Error when either name is missing, so a bad deploy does not start
 */
export function bigQueryTable(env: NodeJS.ProcessEnv = process.env): InsertTable {
  const dataset = env['EVENTS_DATASET'];
  const table = env['EVENTS_TABLE'];
  if (!dataset || !table) throw new Error('EVENTS_DATASET and EVENTS_TABLE must be set');
  return new BigQuery({ autoRetry: false, maxRetries: 0 }).dataset(dataset).table(table);
}
