# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/account_gate.tf
# Purpose: Dev-only invite allow-list blocking function (services/account-gate,
#          docs/hosting_design.md 8.3, V-1 WO1). Prod gets no service, no
#          secret, and no triggers, which keeps it open to everyone.
#
# The cost control root leaves this service, by name, out of dev's alert that
# can disable the designer (infra/bootstrap/cost_control.tf);
# tests/no-grants.test.mjs holds the two names equal.

locals {
  account_gate_service          = "account-gate"
  account_gate_enabled          = var.environment == "dev" && var.enable_account_gate
  account_gate_service_enabled  = local.account_gate_enabled && var.account_gate_image_digest != ""
  account_gate_triggers_enabled = local.account_gate_service_enabled && var.enable_account_gate_triggers
  account_gate_image            = local.account_gate_service_enabled ? "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.account_gate[0].repository_id}/account-gate@${var.account_gate_image_digest}" : ""
}

# ─── Stage A: accounts, registry, secret container, and least-privilege IAM ─

resource "google_service_account" "account_gate" {
  count = local.account_gate_enabled ? 1 : 0

  project      = var.project_id
  account_id   = "account-gate"
  display_name = "Account gate (runs as)"
}

resource "google_service_account" "account_gate_build" {
  count = local.account_gate_enabled ? 1 : 0

  project      = var.project_id
  account_id   = "account-gate-build"
  display_name = "Account gate build (Cloud Build)"
}

resource "google_artifact_registry_repository" "account_gate" {
  count = local.account_gate_enabled ? 1 : 0

  project       = var.project_id
  location      = var.region
  repository_id = local.account_gate_service
  description   = "Container images for the dev-only account-gate Cloud Run service."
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

# Holds the invite allow-list (one Google email or github:<id> per line).
# Secret versions are added out of band so the list never enters repo or state.
resource "google_secret_manager_secret" "account_gate_allowed" {
  count = local.account_gate_enabled ? 1 : 0

  project   = var.project_id
  secret_id = var.account_gate_secret_id

  replication {
    auto {}
  }
}

# The runtime service account can read only the one allow-list secret.
resource "google_secret_manager_secret_iam_member" "account_gate_secret" {
  count = local.account_gate_enabled ? 1 : 0

  project   = var.project_id
  secret_id = google_secret_manager_secret.account_gate_allowed[0].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.account_gate[0].email}"
}

resource "google_project_iam_member" "account_gate_build" {
  count = local.account_gate_enabled ? 1 : 0

  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.account_gate_build[0].email}"
}

resource "google_artifact_registry_repository_iam_member" "account_gate_build" {
  count = local.account_gate_enabled ? 1 : 0

  project    = var.project_id
  location   = var.region
  repository = google_artifact_registry_repository.account_gate[0].repository_id
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.account_gate_build[0].email}"
}

resource "google_project_iam_member" "account_gate_build_source" {
  count = local.account_gate_enabled ? 1 : 0

  project = var.project_id
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:${google_service_account.account_gate_build[0].email}"

  condition {
    title       = "cloudbuild source only"
    description = "Only the Cloud Build staging bucket for this project."
    expression  = "resource.name.startsWith('projects/_/buckets/${var.project_id}_cloudbuild/')"
  }
}

# ─── Stage B: Cloud Run v2 service (dev only, max 1 instance) ──────────────

resource "google_cloud_run_v2_service" "account_gate" {
  count = local.account_gate_service_enabled ? 1 : 0

  project             = var.project_id
  location            = var.region
  name                = local.account_gate_service
  description         = "Dev-only invite allow-list blocking function (hosting_design.md 8.3)"
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false

  template {
    service_account                  = google_service_account.account_gate[0].email
    timeout                          = "10s"
    max_instance_request_concurrency = 80

    scaling {
      min_instance_count = 0
      max_instance_count = 1
    }

    containers {
      image = local.account_gate_image

      ports {
        container_port = 8080
      }

      # Whole CPU with start-up boost so cold starts fit Identity Platform's
      # 7-second blocking-function timeout (OPS-NOTES-WO1.md).
      resources {
        limits = {
          cpu    = "1"
          memory = "256Mi"
        }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      env {
        name  = "GATE_PROJECT_ID"
        value = var.project_id
      }

      env {
        name  = "GATE_AUDIENCE"
        value = var.account_gate_audience
      }

      env {
        name = "GATE_ALLOWED"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.account_gate_allowed[0].secret_id
            version = var.account_gate_secret_version
          }
        }
      }
    }
  }

  # Cloud Run v2 API populates a top-level scaling block with zeros even when
  # unset; revision-level template.scaling remains managed and drift-checked.
  lifecycle {
    ignore_changes = [scaling]

    precondition {
      condition     = var.account_gate_audience != ""
      error_message = "account_gate_audience must be set when account_gate_image_digest is set."
    }
  }

  depends_on = [
    google_secret_manager_secret_iam_member.account_gate_secret,
  ]
}

# Identity Platform calls the blocking function endpoint directly; the JWT
# verifier inside services/account-gate protects it.
resource "google_cloud_run_v2_service_iam_member" "account_gate_public" {
  count = local.account_gate_service_enabled && var.account_gate_public_grant ? 1 : 0

  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.account_gate[0].name
  role     = "roles/run.invoker"
  member   = "allUsers"
}
