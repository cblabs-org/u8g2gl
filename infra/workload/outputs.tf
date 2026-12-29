# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/outputs.tf
# Purpose: What the owner and the later work orders read after an apply.

output "bootstrap_dns_inputs" {
  description = "Paste into the bootstrap root's variables (hosting_a_records, additional_records) and re-apply bootstrap. Keys are this environment's only; merge them with the other environment's."
  value = {
    hosting_a_records  = local.hosting_a_records
    additional_records = local.additional_records
  }
}

output "dns_required_updates" {
  description = "Firebase's own list of the DNS records each custom domain needs, for reading."
  value = {
    for domain, d in google_firebase_hosting_custom_domain.domain :
    domain => d.required_dns_updates
  }
}

output "custom_domains" {
  description = "Each custom domain, the site it is on, what it redirects to and its verification state."
  value = {
    for domain, d in google_firebase_hosting_custom_domain.domain : domain => {
      site            = local.custom_domains[domain].site
      redirect_target = local.custom_domains[domain].redirect_target
      host_state      = d.host_state
      ownership_state = d.ownership_state
    }
  }
}

output "hosting_site_ids" {
  description = "The Hosting site IDs. H5 passes them to scripts/hosting/generate-firebase-json.mjs and to firebase deploy."
  value       = { for role, s in google_firebase_hosting_site.site : role => s.site_id }
}

output "hosting_default_urls" {
  description = "Each site's web.app address, which answers before DNS is ready."
  value       = { for role, s in google_firebase_hosting_site.site : role => s.default_url }
}

output "designer_web_app_id" {
  description = "The Firebase web app registered for the designer."
  value       = google_firebase_web_app.designer.app_id
}

output "release_archive_bucket" {
  description = "The bucket every released designer build is uploaded to (H5)."
  value       = google_storage_bucket.release_archive.name
}

output "events_url" {
  description = "The usage-events service's own address, for testing it before the Hosting rewrite is on (docs/hosting/runbook.md, \"Turn on usage events\"). Empty until events_image_digest is set."
  value       = try(google_cloud_run_v2_service.events[0].uri, "")
}

output "events_repository" {
  description = "Artifact Registry Docker repository for the usage-events container image."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.events.repository_id}"
}

output "events_build_service_account" {
  description = "Service account for building and pushing the usage-events container image."
  value       = google_service_account.events_build.email
}

output "alert_notification_channel" {
  description = "The notification channel uptime alerts use. H6 and H7 attach their own policies to it."
  value       = google_monitoring_notification_channel.owner.name
}

output "firebase_web_config" {
  description = "Public Firebase web SDK config for the designer (authDomain uses the designer's own domain). Null when enable_accounts is false."
  value = var.enable_accounts ? {
    apiKey     = data.google_firebase_web_app_config.designer[0].api_key
    authDomain = var.designer_domain
    projectId  = var.project_id
    appId      = google_firebase_web_app.designer.app_id
  } : null
}

output "firestore_rules_release" {
  description = "The Firestore rules release name (updated by the kill switch when locking Firestore)."
  value       = try(google_firebaserules_release.firestore[0].name, "")
}

output "firestore_backup_retention" {
  description = "Configured Firestore backup schedule retention durations."
  value = {
    daily  = var.firestore_daily_backup_retention
    weekly = var.firestore_weekly_backup_retention
  }
}

output "account_gate_url" {
  description = "Dev-only account-gate Cloud Run URL (must match GATE_AUDIENCE and both blocking-function triggers verbatim). Empty when disabled or on prod."
  value       = try(google_cloud_run_v2_service.account_gate[0].uri, "")
}

output "account_gate_repository" {
  description = "Artifact Registry Docker repository for the dev-only account-gate image. Empty when disabled or on prod."
  value       = local.account_gate_enabled ? "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.account_gate[0].repository_id}" : ""
}

output "account_gate_build_service_account" {
  description = "Service account for building and pushing the dev-only account-gate image. Empty when disabled or on prod."
  value       = try(google_service_account.account_gate_build[0].email, "")
}

output "account_gate_secret_id" {
  description = "Secret Manager secret ID for the dev-only invite allow-list. Empty when disabled or on prod."
  value       = try(google_secret_manager_secret.account_gate_allowed[0].secret_id, "")
}
