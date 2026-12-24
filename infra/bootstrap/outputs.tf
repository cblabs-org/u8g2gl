# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/outputs.tf
# Purpose: What the owner and the later work orders read after an apply.

output "folder_id" {
  value = google_folder.u8g2gl.name
}

output "project_ids" {
  description = "The final project IDs, with the suffix."
  value       = local.project_ids
}

output "state_bucket" {
  description = "Bucket for the gcs backend (backend.tf.example)."
  value       = google_storage_bucket.state.name
}

output "workload_identity_provider" {
  description = "Value for google-github-actions/auth workload_identity_provider."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "deploy_service_accounts" {
  description = "The deploy account email for each workload project."
  value       = { for env, sa in google_service_account.deploy : env => sa.email }
}

output "drift_service_account" {
  value = google_service_account.drift.email
}

output "name_servers" {
  description = "Point each registrar's name servers here (README step)."
  value       = { for k, z in google_dns_managed_zone.zone : local.zones[k] => z.name_servers }
}

output "ds_records" {
  description = "DS records to enter at each registrar to turn DNSSEC on."
  value = {
    for k, d in data.google_dns_keys.zone :
    local.zones[k] => [for ks in d.key_signing_keys : ks.ds_record]
  }
}
