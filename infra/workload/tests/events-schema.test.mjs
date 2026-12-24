/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: infra/workload/tests/events-schema.test.mjs
 * Purpose: Holds the usage-events table to the row the service writes: a
 *          column only one of them has would lose every event (BigQuery
 *          refuses a row with an unknown field). Also holds the table to no expiry
 *          (hosting_design.md 9.2), and the views to event names on the list, since
 *          a misspelt one would count zero for ever.
 * Description: Reads the Terraform, the SQL and the service's TypeScript as
 *              text, so it needs no install. Run: node --test
 *              infra/workload/tests/events-schema.test.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const service = join(root, '..', '..', 'services', 'events', 'src');

/** The table's columns, in order. */
const columns = [...readFileSync(join(root, 'events_data.tf'), 'utf8').matchAll(/\{ name = "(\w+)", type = "\w+", mode = "(\w+)"/g)]
  .map(([, name, mode]) => ({ name, nullable: mode === 'NULLABLE' }));

test('the table has exactly the columns of the row the service writes', () => {
  const row = readFileSync(join(service, 'validate.ts'), 'utf8').match(/export interface EventRow \{([\s\S]*?)\n\}/)[1];
  const fields = [...row.matchAll(/^\s*(?:readonly )?(\w+): ([^;]+);/gm)].map(([, name, type]) => ({ name, nullable: /\bnull\b/.test(type) }));
  assert.ok(fields.length > 10, 'the row was not read');
  assert.deepEqual(columns, fields);
});

test('nothing kept here ever expires', () => {
  const code = readFileSync(join(root, 'events_data.tf'), 'utf8').replace(/^\s*#.*$/gm, '');
  assert.doesNotMatch(code, /expiration/);
});

test('the views count only events, and values, that are on the list', () => {
  const list = readFileSync(join(service, 'event-list.ts'), 'utf8');
  const sql = readFileSync(join(root, 'sql', 'funnel_daily.sql'), 'utf8').replace(/^--.*$/gm, '');
  const counted = [...sql.matchAll(/COUNTIF\((.*)\) AS/g)].flatMap(([, condition]) => condition.match(/'\w+'/g));
  assert.ok(counted.length > 8, 'the view was not read');
  for (const name of counted) assert.ok(list.includes(name.slice(1, -1)), `${name} is not on the list`);
  const events = [...list.match(/export const EVENTS = \{([\s\S]*?)\n\}/)[1].matchAll(/^  (\w+):/gm)].map(([, name]) => `'${name}'`);
  assert.ok(events.length >= 7, 'the list was not read');
  for (const name of events) assert.ok(counted.includes(name), `${name} is in no view`);
});
