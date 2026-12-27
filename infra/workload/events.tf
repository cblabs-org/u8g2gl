# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/events.tf
# Purpose: The usage-events service (services/events, hosting_design.md 9.1):
#          a public standalone Cloud Run service that may add rows to one table
#          and do nothing else. Its request logs, which would hold every
#          caller's IP address, are never stored, and its size is pinned, so a
#          flood costs a known amount at most (README.md, "Usage events").
#
# The table it writes is in events_data.tf. The cost control root leaves this
# service, by name, out of the alert that can disable the designer
# (infra/bootstrap/cost_control.tf); tests/no-grants.test.mjs holds the two
# names equal.

locals {
  events_service = "events"
  events_enabled = var.events_image_digest != ""
  events_image   = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.events.repository_id}/events@${var.events_image_digest}"
}

# ─── Accounts ──────────────────────────────────────────────────────────────

resource "google_service_account" "events" {
  project      = var.project_id
  account_id   = "events"
  display_name = "Usage events (runs as)"
}

resource "google_service_account" "events_build" {
  project      = var.project_id
  account_id   = "events-build"
  display_name = "Usage events build (Cloud Build)"
}

# ─── Container registry ────────────────────────────────────────────────────

resource "google_artifact_registry_repository" "events" {
  project       = var.project_id
  location      = var.region
  repository_id = local.events_service
  description   = "Container images for the standalone usage-events Cloud Run service."
  format        = "DOCKER"

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }

  cleanup_policies {
    id     = "delete-older"
    action = "DELETE"
    condition {
      tag_state = "ANY"
    }
  }
}

# ─── The service's one right: add rows to the events table ─────────────────

# No predefined role stops at adding: dataEditor also reads and deletes.
# tabledata.insertAll requires bigquery.tables.get (schema metadata only, NOT
# row data — reading rows needs bigquery.tables.getData) alongside
# bigquery.tables.updateData. Changing or deleting rows needs
# bigquery.jobs.create as well, which the account does not have.
resource "google_project_iam_custom_role" "events_writer" {
  project     = var.project_id
  role_id     = "u8g2glEventsWriter"
  title       = "U8G2GL events: add rows"
  description = "Stream rows into a table (and read its schema metadata). Nothing else."
  permissions = ["bigquery.tables.updateData", "bigquery.tables.get"]
}

resource "google_bigquery_table_iam_member" "events_writer" {
  project    = var.project_id
  dataset_id = google_bigquery_dataset.usage.dataset_id
  table_id   = google_bigquery_table.events.table_id
  role       = google_project_iam_custom_role.events_writer.name
  member     = "serviceAccount:${google_service_account.events.email}"
}

# tabledata.insertAll also requires bigquery.datasets.get on the parent dataset
# (metadata only; cannot list or read table rows).
resource "google_project_iam_custom_role" "events_dataset" {
  project     = var.project_id
  role_id     = "u8g2glEventsDataset"
  title       = "U8G2GL events: dataset metadata"
  description = "Read dataset metadata required by tabledata.insertAll. Nothing else."
  permissions = ["bigquery.datasets.get"]
}

resource "google_bigquery_dataset_iam_member" "events_dataset" {
  project    = var.project_id
  dataset_id = google_bigquery_dataset.usage.dataset_id
  role       = google_project_iam_custom_role.events_dataset.name
  member     = "serviceAccount:${google_service_account.events.email}"
}

# ─── The build account ─────────────────────────────────────────────────────

resource "google_project_iam_member" "events_build" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.events_build.email}"
}

resource "google_artifact_registry_repository_iam_member" "events_build" {
  project    = var.project_id
  location   = var.region
  repository = google_artifact_registry_repository.events.repository_id
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.events_build.email}"
}

resource "google_project_iam_member" "events_build_source" {
  project = var.project_id
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:${google_service_account.events_build.email}"

  condition {
    title       = "cloudbuild source only"
    description = "Only the Cloud Build staging bucket for this project."
    expression  = "resource.name.startsWith('projects/_/buckets/${var.project_id}_cloudbuild/')"
  }
}

# ─── No request logs ───────────────────────────────────────────────────────

# Cloud Run logs every request with the caller's IP address and user agent,
# and the service cannot turn that off. This keeps them out of the project's
# _Default bucket, the only place they would go.
resource "google_logging_project_exclusion" "events_requests" {
  project     = var.project_id
  name        = "events-request-logs"
  description = "The usage-events service's request logs hold IP addresses, which are never kept (hosting_design.md 9.1)."
  filter      = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${local.events_service}\" AND log_id(\"run.googleapis.com/requests\")"
}

# ─── The service ───────────────────────────────────────────────────────────

resource "google_cloud_run_v2_service" "events" {
  count = local.events_enabled ? 1 : 0

  project             = var.project_id
  location            = var.region
  name                = local.events_service
  description         = "Anonymous usage events from the designer (hosting_design.md 9.1)"
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false

  # The cost ceiling (README.md) is worked out from these limits and from
  # services/events/src: change one and work it out again.
  template {
    service_account                  = google_service_account.events.email
    timeout                          = "15s"
    max_instance_request_concurrency = 1

    scaling {
      min_instance_count = 0
      max_instance_count = 1
    }

    containers {
      image = local.events_image

      resources {
        limits = {
          cpu    = "0.167"
          memory = "256Mi"
        }
        # Explicit request-based billing: Cloud Run v2 defaults cpu_idle to
        # false whenever a resources block is set.
        cpu_idle          = true
        startup_cpu_boost = false
      }

      env {
        name  = "EVENTS_DATASET"
        value = google_bigquery_dataset.usage.dataset_id
      }

      env {
        name  = "EVENTS_TABLE"
        value = google_bigquery_table.events.table_id
      }
    }
  }

  # Cloud Run v2 API populates a top-level scaling block with zeros even when
  # unset; revision-level template.scaling remains managed and drift-checked.
  lifecycle {
    ignore_changes = [scaling]
  }

  depends_on = [
    # Before the first request there is, not after.
    google_logging_project_exclusion.events_requests,
    google_bigquery_table_iam_member.events_writer,
  ]
}

# Hosting calls the service as nobody in particular, so anyone may.
resource "google_cloud_run_v2_service_iam_member" "events_public" {
  count = local.events_enabled && var.events_public_grant ? 1 : 0

  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.events[0].name
  role     = "roles/run.invoker"
  member   = "allUsers"
}
