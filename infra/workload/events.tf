# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/events.tf
# Purpose: The usage-events service (services/events, hosting_design.md 9.1):
#          a public Cloud Run function that may add rows to one table and do
#          nothing else. Its request logs, which would hold every caller's IP
#          address, are never stored, and its size is pinned, so a flood costs
#          a known amount at most (README.md, "Usage events").
#
# The table it writes is in events_data.tf. The cost control root leaves this
# service, by name, out of the alert that can disable the designer
# (infra/bootstrap/cost_control.tf); tests/no-grants.test.mjs holds the two
# names equal.

locals {
  events_service = "events"

  # What building a function needs, and nothing more. The usual single role,
  # cloudbuild.builds.builder, could also delete from the release archive.
  events_build_roles = ["roles/logging.logWriter", "roles/artifactregistry.writer"]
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

# ─── The service's one right: add rows to the events table ─────────────────

# No predefined role stops at adding: dataEditor also reads and deletes. This
# permission alone cannot read the table, and changing or deleting rows needs
# bigquery.jobs.create as well, which the account does not have.
resource "google_project_iam_custom_role" "events_writer" {
  project     = var.project_id
  role_id     = "u8g2glEventsWriter"
  title       = "U8G2GL events: add rows"
  description = "Stream rows into a table. Nothing else."
  permissions = ["bigquery.tables.updateData"]
}

resource "google_bigquery_table_iam_member" "events_writer" {
  project    = var.project_id
  dataset_id = google_bigquery_dataset.usage.dataset_id
  table_id   = google_bigquery_table.events.table_id
  role       = google_project_iam_custom_role.events_writer.name
  member     = "serviceAccount:${google_service_account.events.email}"
}

# ─── The build account ─────────────────────────────────────────────────────

resource "google_project_iam_member" "events_build" {
  for_each = toset(local.events_build_roles)

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.events_build.email}"
}

resource "google_project_iam_member" "events_build_source" {
  project = var.project_id
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:${google_service_account.events_build.email}"

  condition {
    title       = "function sources only"
    description = "The source archive, and the buckets Cloud Functions copies it to."
    expression = join(" || ", [
      for prefix in ["${google_storage_bucket.events_source.name}/", "gcf-v2-sources-", "gcf-v2-uploads-", "run-sources-"] :
      "resource.name.startsWith('projects/_/buckets/${prefix}')"
    ])
  }
}

# ─── The source archive ────────────────────────────────────────────────────

data "archive_file" "events_source" {
  type        = "zip"
  source_dir  = "${path.module}/../../services/events"
  output_path = "${path.module}/.terraform/events-source.zip"
  # The build runs npm install and tsc (gcp-build) in the cloud.
  excludes = ["node_modules", "dist", "test"]
  # The same archive from any machine, so the drift check sees no change.
  output_file_mode = "0644"
}

resource "google_storage_bucket" "events_source" {
  name     = "${var.project_id}-events-src"
  project  = var.project_id
  location = var.region

  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  # Old archives are only history: the function pins the one it was built from.
  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_object" "events_source" {
  name   = "events-${data.archive_file.events_source.output_md5}.zip"
  bucket = google_storage_bucket.events_source.name
  source = data.archive_file.events_source.output_path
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

resource "google_cloudfunctions2_function" "events" {
  project     = var.project_id
  location    = var.region
  name        = local.events_service
  description = "Anonymous usage events from the designer (hosting_design.md 9.1)"

  build_config {
    runtime         = "nodejs22"
    entry_point     = "events"
    service_account = google_service_account.events_build.id
    source {
      storage_source {
        bucket = google_storage_bucket.events_source.name
        object = google_storage_bucket_object.events_source.name
      }
    }
  }

  # The cost ceiling (README.md) is worked out from these six and from the
  # limits in services/events/src: change one and work it out again.
  service_config {
    max_instance_count               = 1
    min_instance_count               = 0
    max_instance_request_concurrency = 1
    available_cpu                    = "0.1666"
    available_memory                 = "256M"
    timeout_seconds                  = 15

    # A Hosting rewrite reaches the service from outside the project.
    ingress_settings      = "ALLOW_ALL"
    service_account_email = google_service_account.events.email
    environment_variables = {
      EVENTS_DATASET = google_bigquery_dataset.usage.dataset_id
      EVENTS_TABLE   = google_bigquery_table.events.table_id
    }
  }

  depends_on = [
    google_project_iam_member.events_build,
    google_project_iam_member.events_build_source,
    # Before the first request there is, not after.
    google_logging_project_exclusion.events_requests,
  ]
}

# Hosting calls the service as nobody in particular, so anyone may.
resource "google_cloud_run_service_iam_member" "events_public" {
  count = var.events_public_grant ? 1 : 0

  project  = var.project_id
  location = var.region
  service  = google_cloudfunctions2_function.events.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}
