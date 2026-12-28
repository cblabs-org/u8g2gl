# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/firestore.tf
# Purpose: Firestore (default) database in London (europe-west2) with deletion
#          protection, scheduled daily/weekly backups, and the deployed
#          firestore.rules security ruleset and release (B2).

resource "google_firestore_database" "default" {
  count = var.enable_accounts ? 1 : 0

  project                 = var.project_id
  name                    = "(default)"
  location_id             = var.region
  type                    = "FIRESTORE_NATIVE"
  delete_protection_state = "DELETE_PROTECTION_ENABLED"
  deletion_policy         = "ABANDON"

  depends_on = [google_firebase_project.this]
}

# Daily backups kept 7 days (default) and weekly Sunday backups kept 28 days
# (4 weeks). Privacy notice states backups age out after 28 days.
resource "google_firestore_backup_schedule" "daily" {
  count = var.enable_accounts ? 1 : 0

  project   = var.project_id
  database  = google_firestore_database.default[0].name
  retention = var.firestore_daily_backup_retention

  daily_recurrence {}
}

resource "google_firestore_backup_schedule" "weekly" {
  count = var.enable_accounts ? 1 : 0

  project   = var.project_id
  database  = google_firestore_database.default[0].name
  retention = var.firestore_weekly_backup_retention

  weekly_recurrence {
    day = "SUNDAY"
  }
}

resource "google_firebaserules_ruleset" "firestore" {
  count = var.enable_accounts ? 1 : 0

  project = var.project_id

  source {
    files {
      name    = "firestore.rules"
      content = file("${path.module}/firestore.rules")
    }
  }

  # A ruleset cannot be deleted while the active release references it.
  lifecycle {
    create_before_destroy = true
  }
}

resource "google_firebaserules_release" "firestore" {
  count = var.enable_accounts ? 1 : 0

  project      = var.project_id
  name         = "cloud.firestore"
  ruleset_name = google_firebaserules_ruleset.firestore[0].name

  depends_on = [google_firestore_database.default]
}
