/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: infra/workload/tests/no-grants.test.mjs
 * Purpose: Proves the workload root grants only the roles listed here, all to
 *          the usage-events service and its helpers on this project, and never
 *          mentions the ops project, the folder or the organisation; and that
 *          the cost control root calls that service by its real name.
 *          Terraform's own tests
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

/** Any resource that grants or defines a role: its type and name are captured. */
const GRANTS = /resource\s+"(google[a-z-]*_(?:[a-z0-9_]*_)?iam_[a-z_]+)"\s+"([a-z_]+)"/g;

/**
 * Every grant the root may make (H4b), file by file. Adding one is a decision
 * about who can do what, so it is made here, in review, as well as there.
 */
const ALLOWED_GRANTS = {
  'events.tf': [
    'google_project_iam_custom_role.events_writer', // add rows + table schema metadata, nothing else
    'google_bigquery_table_iam_member.events_writer', // that role, on the one table
    'google_project_iam_custom_role.events_dataset', // dataset metadata required by tabledata.insertAll
    'google_bigquery_dataset_iam_member.events_dataset', // that role, on the usage dataset
    'google_project_iam_member.events_build', // logs
    'google_artifact_registry_repository_iam_member.events_build', // push to the events image repo only
    'google_project_iam_member.events_build_source', // read Cloud Build staging bucket only
    'google_cloud_run_v2_service_iam_member.events_public', // anyone may send an event
  ],
  'events_data.tf': [
    'google_service_account_iam_member.strip_token_minter', // BQ DTS agent mints tokens for strip-identifiers
    'google_project_iam_member.strip_jobs', // run queries
    'google_bigquery_dataset_iam_member.strip_export', // edit the Analytics export
  ],
  'account_gate.tf': [
    'google_secret_manager_secret_iam_member.account_gate_secret', // read only the one allow-list secret
    'google_project_iam_member.account_gate_build', // logs
    'google_artifact_registry_repository_iam_member.account_gate_build', // push to the account-gate repo only
    'google_project_iam_member.account_gate_build_source', // read Cloud Build staging bucket only
    'google_cloud_run_v2_service_iam_member.account_gate_public', // Identity Platform calls it; JWT check protects it
  ],
};

/** Every role those grants may name. None can grant a role or reach Hosting. */
const ALLOWED_ROLES = [
  'roles/artifactregistry.writer', 'roles/bigquery.dataEditor', 'roles/bigquery.jobUser',
  'roles/iam.serviceAccountTokenCreator', 'roles/logging.logWriter',
  'roles/run.invoker', 'roles/secretmanager.secretAccessor', 'roles/storage.objectViewer',
];

test('the only roles granted are the usage-events service\'s own', () => {
  const roles = new Set();
  for (const { name, text } of terraformSources()) {
    const found = [...text.matchAll(GRANTS)].map((match) => `${match[1]}.${match[2]}`);
    assert.deepEqual(found.sort(), [...(ALLOWED_GRANTS[name] ?? [])].sort(), name);
    for (const role of text.match(/roles\/[A-Za-z.]+/g) ?? []) roles.add(role);
  }
  assert.deepEqual([...roles].sort(), ALLOWED_ROLES);
});

test('the cost control root leaves out the events service by its real name', () => {
  const named = (path) => readFileSync(path, 'utf8').match(/^\s*events_service\s*=\s*"([^"]+)"/m)?.[1];
  assert.equal(named(join(root, 'events.tf')), 'events');
  assert.equal(named(join(root, '..', 'bootstrap', 'cost_control.tf')), named(join(root, 'events.tf')));
});

test('the cost control root leaves out the account-gate service by its real name', () => {
  const named = (path) => readFileSync(path, 'utf8').match(/^\s*account_gate_service\s*=\s*"([^"]+)"/m)?.[1];
  assert.equal(named(join(root, 'account_gate.tf')), 'account-gate');
  assert.equal(named(join(root, '..', 'bootstrap', 'cost_control.tf')), named(join(root, 'account_gate.tf')));
});

test('nothing names the ops project, a folder or an organisation', () => {
  // An API switch and the grants listed above are the project's own.
  const reach = /resource\s+"google[a-z-]*_(?:folder|organization|project)(?!_service"|_iam_)(?:_[a-z_]*)?"|\b(?:folder_id|org_id|organization_id|ops_project)\b|u8g2gl-ops/;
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
  for (const type of [
    'google_project_iam_member', 'google_storage_bucket_iam_member', 'google_folder_iam_binding', 'google_project_iam_policy',
    'google_project_iam_custom_role', 'google-beta_project_iam_member', 'google_cloud_run_v2_service_iam_member',
  ]) {
    assert.equal([...`resource "${type}" "x" {}`.matchAll(GRANTS)].length, 1, type);
  }
});
