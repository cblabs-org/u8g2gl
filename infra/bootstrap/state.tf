# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/state.tf
# Purpose: The Terraform state bucket in the ops project (hosting_design.md
#          13.2): versioned, uniform access, Google-managed encryption, never
#          public. The first run keeps state locally and migrates it here;
#          see README.md.

resource "google_storage_bucket" "state" {
  name     = "${google_project.ops.project_id}-tfstate"
  project  = google_project.ops.project_id
  location = var.region

  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  # Versioning keeps every state ever written. Thin the old ones, always
  # keeping the ten most recent.
  lifecycle_rule {
    condition {
      num_newer_versions = 10
      with_state         = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  # No encryption block: Google-managed keys. A key of our own would add cost
  # and an ordering problem and buy nothing here (13.2).

  depends_on = [google_project_service.ops]
}

# H1b: the backup bucket (13.1) goes here.
