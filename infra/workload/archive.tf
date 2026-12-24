# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/archive.tf
# Purpose: The release archive (hosting_design.md 12, Q12): every released
#          designer build, kept for good so an old /vX.Y.Z/ path stays servable
#          and a rollback can redeploy from it.
#
# Deliberately absent: any lifecycle_rule. An object is never deleted by age
# or by version count. A test fails if one is added.

resource "google_storage_bucket" "release_archive" {
  project  = var.project_id
  name     = "${var.project_id}-release-archive"
  location = var.region

  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }
}
