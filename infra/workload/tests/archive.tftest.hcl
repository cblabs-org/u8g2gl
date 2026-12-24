# The release archive keeps every released build for good (hosting_design.md
# 12, Q12): versioned, private, in europe-west2, and never deleted by rule.

mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  environment     = "prod"
  project_id      = "u8g2gl-test"
  alert_email     = "alerts@example.invalid"
  landing_domain  = "u8g2gl.com"
  designer_domain = "design.u8g2gl.com"
}

run "the_archive_is_versioned_private_and_regional" {
  command = apply

  assert {
    condition     = google_storage_bucket.release_archive.versioning[0].enabled
    error_message = "The archive must be versioned."
  }
  assert {
    condition     = google_storage_bucket.release_archive.uniform_bucket_level_access
    error_message = "The archive must use uniform access."
  }
  assert {
    condition     = google_storage_bucket.release_archive.public_access_prevention == "enforced"
    error_message = "The archive must not be public."
  }
  assert {
    condition     = google_storage_bucket.release_archive.location == "europe-west2"
    error_message = "The archive lives in europe-west2 (Q10)."
  }
  assert {
    condition     = google_storage_bucket.release_archive.force_destroy == false
    error_message = "A non-empty archive must refuse to be destroyed."
  }
  assert {
    condition     = google_storage_bucket.release_archive.name == "u8g2gl-test-release-archive"
    error_message = "The archive is named for its project."
  }
}

run "no_lifecycle_rule_deletes_anything" {
  command = apply

  assert {
    condition     = length(google_storage_bucket.release_archive.lifecycle_rule) == 0
    error_message = "A lifecycle rule would delete old /vX.Y.Z/ builds."
  }
  assert {
    condition     = length(google_storage_bucket.release_archive.retention_policy) == 0
    error_message = "No retention policy: that would block the owner's own corrections."
  }
}
