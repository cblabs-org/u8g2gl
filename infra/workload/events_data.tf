# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/events_data.tf
# Purpose: Where usage events are kept (hosting_design.md 9.2, 9.3): the
#          dataset and its one table, kept for good; the two funnel views the
#          owner's Looker Studio report reads; and the daily job that removes
#          identifiers from Google Analytics' export after 13 months, off
#          until the export's dataset is named.
#
# Our own events carry no identifier, so nothing is ever removed from them. If
# one is added (a signed-in user's ID, H6), it needs a job here first.

locals {
  # Column for column, services/events/src/validate.ts's EventRow; a test
  # compares the two (tests/events-schema.test.mjs).
  events_columns = [
    { name = "hour", type = "TIMESTAMP", mode = "REQUIRED", description = "When the service received the event, cut to the hour, UTC." },
    { name = "event", type = "STRING", mode = "REQUIRED", description = "The event's name, from services/events/src/event-list.ts." },
    { name = "version", type = "STRING", mode = "REQUIRED", description = "The designer's version." },
    { name = "browser", type = "STRING", mode = "REQUIRED", description = "Browser family." },
    { name = "screen", type = "STRING", mode = "REQUIRED", description = "Screen width band." },
    { name = "referrer_host", type = "STRING", mode = "NULLABLE", description = "The referring site's host name; other when it is an address or a private name." },
    { name = "utm_source", type = "STRING", mode = "NULLABLE", description = "Campaign tag, from the allow-list; other for anything else." },
    { name = "utm_medium", type = "STRING", mode = "NULLABLE", description = "Campaign tag, as utm_source." },
    { name = "utm_campaign", type = "STRING", mode = "NULLABLE", description = "Campaign tag, as utm_source." },
    { name = "utm_content", type = "STRING", mode = "NULLABLE", description = "Campaign tag, as utm_source." },
    { name = "sample", type = "STRING", mode = "NULLABLE", description = "demo_opened and sample_opened: which sample." },
    { name = "result", type = "STRING", mode = "NULLABLE", description = "project_downloaded and project_opened: ok or refused." },
    { name = "reason", type = "STRING", mode = "NULLABLE", description = "handoff_shown: cpp_widget or run." },
  ]

  strip_enabled = var.analytics_export_dataset != ""
}

resource "google_bigquery_dataset" "usage" {
  project     = var.project_id
  dataset_id  = "usage"
  location    = var.region
  description = "Anonymous usage events from the hosted designer. Kept indefinitely (hosting_design.md 9.2)."

  # No default expiry, for tables or partitions: the history is the point.
  delete_contents_on_destroy = false
}

resource "google_bigquery_table" "events" {
  project     = var.project_id
  dataset_id  = google_bigquery_dataset.usage.dataset_id
  table_id    = "events"
  description = "One row per event. No identifier, no IP address, nothing finer than the hour."

  time_partitioning {
    type  = "DAY"
    field = "hour"
  }

  schema              = jsonencode(local.events_columns)
  deletion_protection = true
}

# ─── The funnel, for the Looker Studio report ──────────────────────────────

moved {
  from = google_bigquery_table.funnel["funnel_daily"]
  to   = google_bigquery_table.funnel_daily
}

moved {
  from = google_bigquery_table.funnel["funnel_steps"]
  to   = google_bigquery_table.funnel_steps
}

resource "google_bigquery_table" "funnel_daily" {
  project     = var.project_id
  dataset_id  = google_bigquery_dataset.usage.dataset_id
  table_id    = "funnel_daily"
  description = "Counts of each step, a row per day, campaign and version."

  view {
    query = templatefile("${path.module}/sql/funnel_daily.sql", {
      usage = "${var.project_id}.${google_bigquery_dataset.usage.dataset_id}"
    })
    use_legacy_sql = false
  }

  # A view holds no data, so replacing one loses nothing.
  deletion_protection = false

  depends_on = [google_bigquery_table.events]
}

resource "google_bigquery_table" "funnel_steps" {
  project     = var.project_id
  dataset_id  = google_bigquery_dataset.usage.dataset_id
  table_id    = "funnel_steps"
  description = "The same counts, a row per step, with each step's share of page loads."

  view {
    query = templatefile("${path.module}/sql/funnel_steps.sql", {
      usage = "${var.project_id}.${google_bigquery_dataset.usage.dataset_id}"
    })
    use_legacy_sql = false
  }

  # A view holds no data, so replacing one loses nothing.
  deletion_protection = false

  # funnel_steps queries funnel_daily, so it must wait for it.
  depends_on = [google_bigquery_table.funnel_daily]
}

# ─── Identifiers in Google Analytics' export, removed after 13 months ──────

# The bootstrap's API list predates this job.
data "google_project" "this" {
  count      = local.strip_enabled ? 1 : 0
  project_id = var.project_id
}

resource "google_project_service" "data_transfer" {
  count = local.strip_enabled ? 1 : 0

  project            = var.project_id
  service            = "bigquerydatatransfer.googleapis.com"
  disable_on_destroy = false
}

resource "google_service_account" "strip" {
  count = local.strip_enabled ? 1 : 0

  project      = var.project_id
  account_id   = "strip-identifiers"
  display_name = "Removes identifiers from the Analytics export"
}

resource "google_service_account_iam_member" "strip_token_minter" {
  count = local.strip_enabled ? 1 : 0

  service_account_id = google_service_account.strip[0].name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:service-${data.google_project.this[0].number}@gcp-sa-bigquerydatatransfer.iam.gserviceaccount.com"
}

resource "google_project_iam_member" "strip_jobs" {
  count = local.strip_enabled ? 1 : 0

  project = var.project_id
  role    = "roles/bigquery.jobUser"
  member  = "serviceAccount:${google_service_account.strip[0].email}"
}

resource "google_bigquery_dataset_iam_member" "strip_export" {
  count = local.strip_enabled ? 1 : 0

  project    = var.project_id
  dataset_id = var.analytics_export_dataset
  role       = "roles/bigquery.dataEditor"
  member     = "serviceAccount:${google_service_account.strip[0].email}"
}

resource "google_bigquery_data_transfer_config" "strip" {
  count = local.strip_enabled ? 1 : 0

  project              = var.project_id
  location             = var.region
  display_name         = "Remove identifiers after 13 months"
  data_source_id       = "scheduled_query"
  schedule             = "every day 04:00"
  service_account_name = google_service_account.strip[0].email

  params = {
    query = templatefile("${path.module}/sql/strip_identifiers.sql", {
      export = "${var.project_id}.${var.analytics_export_dataset}"
    })
  }

  email_preferences {
    enable_failure_email = true
  }

  depends_on = [
    google_project_service.data_transfer,
    google_service_account_iam_member.strip_token_minter,
    google_project_iam_member.strip_jobs,
    google_bigquery_dataset_iam_member.strip_export,
  ]
}
