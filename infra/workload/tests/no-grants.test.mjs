/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: infra/workload/tests/no-grants.test.mjs
 * Purpose: Proves the workload root never grants a role and never mentions the
 *          ops project, the folder or the organisation. Terraform's own tests
 *          see only the resources they name; this reads every .tf file, so a
 *          new resource of any kind is covered without a test change.
 * Description: hosting_design.md 11.2 and 13.1: the deploy account has roles on
 *              its own project only, and a bad deploy must not reach the state,
 *              DNS, budgets or kill switch. Comments are stripped first so an
 *              explanation cannot trip the check; strings are not, so a
 *              reference cannot hide in one. Run: node --test infra/workload/tests/
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// terraformSources
// Every .tf file of the root, comments removed.
function terraformSources() {
  return readdirSync(root)
    .filter((name) => name.endsWith('.tf'))
    .map((name) => ({
      name,
      text: readFileSync(join(root, name), 'utf8')
        .split('\n')
        .map((line) => line.replace(/^\s*#.*$/, '').replace(/\s#\s.*$/, ''))
        .join('\n'),
    }));
}

test('no resource grants a role', () => {
  const grants = /resource\s+"google[a-z-]*_(?:[a-z_]*_iam_(?:member|binding|policy|audit_config)|project_iam[a-z_]*|folder_iam[a-z_]*|organization_iam[a-z_]*)"/;
  for (const { name, text } of terraformSources()) {
    assert.doesNotMatch(text, grants, `${name} grants a role`);
  }
});

test('nothing names the ops project, a folder or an organisation', () => {
  const reach = /resource\s+"google[a-z-]*_(?:folder|organization|project)(?:_[a-z_]*)?"|\b(?:folder_id|org_id|organization_id|ops_project)\b|u8g2gl-ops/;
  for (const { name, text } of terraformSources()) {
    assert.doesNotMatch(text, reach, `${name} reaches beyond its own project`);
  }
});

test('the root reads no other state', () => {
  for (const { name, text } of terraformSources()) {
    assert.doesNotMatch(text, /terraform_remote_state/, `${name} reads remote state`);
  }
});

test('the checker itself fires on a planted grant', () => {
  const grants = /resource\s+"google[a-z-]*_(?:[a-z_]*_iam_(?:member|binding|policy|audit_config)|project_iam[a-z_]*)"/;
  assert.match('resource "google_project_iam_member" "x" {}', grants);
  assert.match('resource "google_storage_bucket_iam_member" "x" {}', grants);
});
