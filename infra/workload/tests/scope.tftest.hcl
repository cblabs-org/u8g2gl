# The root touches only its own project: every resource names the workload
# project (hosting_design.md 11.2, 13.1). The grep half of this check, which
# also covers grants, the ops project and the folder, is no-grants.test.mjs.

mock_provider "google" {
  mock_data "google_project" {
    defaults = {
      number = "123456789012"
    }
  }
  mock_data "google_secret_manager_secret_version" {
    defaults = {
      secret_data = "mock-secret"
    }
  }
}
mock_provider "google-beta" {
  mock_data "google_firebase_web_app_config" {
    defaults = {
      api_key = "mock-api-key"
    }
  }
}

override_resource {
  target = google_service_account.strip
  values = {
    name  = "projects/u8g2gl-test/serviceAccounts/strip-identifiers@u8g2gl-test.iam.gserviceaccount.com"
    email = "strip-identifiers@u8g2gl-test.iam.gserviceaccount.com"
  }
}

variables {
  environment         = "dev"
  project_id          = "u8g2gl-test"
  alert_email         = "alerts@example.invalid"
  landing_domain      = "dev.u8g2gl.com"
  designer_domain     = "design.dev.u8g2gl.com"
  events_image_digest = "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

  # On, so that the job's and account resources exist to be checked.
  analytics_export_dataset = "analytics_123456789"
  enable_accounts          = true
  github_oauth_client_id   = "gh-client-id"
  google_oauth_client_id   = "google-client-id"
}

run "every_resource_is_in_the_workload_project" {
  command = apply

  assert {
    condition = alltrue(concat(
      [google_firebase_project.this.project == "u8g2gl-test"],
      [google_firebase_web_app.designer.project == "u8g2gl-test"],
      [for s in values(google_firebase_hosting_site.site) : s.project == "u8g2gl-test"],
      [for d in values(google_firebase_hosting_custom_domain.domain) : d.project == "u8g2gl-test"],
      [google_storage_bucket.release_archive.project == "u8g2gl-test"],
      [google_monitoring_notification_channel.owner.project == "u8g2gl-test"],
      [for c in values(google_monitoring_uptime_check_config.check) : c.project == "u8g2gl-test"],
      [google_monitoring_alert_policy.uptime.project == "u8g2gl-test"],
      [google_monitoring_dashboard.overview.project == "u8g2gl-test"],
      [google_service_account.events.project == "u8g2gl-test"],
      [google_service_account.events_build.project == "u8g2gl-test"],
      [google_project_iam_custom_role.events_writer.project == "u8g2gl-test"],
      [google_bigquery_table_iam_member.events_writer.project == "u8g2gl-test"],
      [google_project_iam_custom_role.events_dataset.project == "u8g2gl-test"],
      [google_bigquery_dataset_iam_member.events_dataset.project == "u8g2gl-test"],
      [google_project_iam_member.events_build.project == "u8g2gl-test"],
      [google_artifact_registry_repository.events.project == "u8g2gl-test"],
      [google_artifact_registry_repository_iam_member.events_build.project == "u8g2gl-test"],
      [google_project_iam_member.events_build_source.project == "u8g2gl-test"],
      [google_logging_project_exclusion.events_requests.project == "u8g2gl-test"],
      [google_cloud_run_v2_service.events[0].project == "u8g2gl-test"],
      [google_cloud_run_v2_service_iam_member.events_public[0].project == "u8g2gl-test"],
      [google_bigquery_dataset.usage.project == "u8g2gl-test"],
      [google_bigquery_table.events.project == "u8g2gl-test"],
      [google_bigquery_table.funnel_daily.project == "u8g2gl-test"],
      [google_bigquery_table.funnel_steps.project == "u8g2gl-test"],
      [google_project_service.data_transfer[0].project == "u8g2gl-test"],
      [google_service_account.strip[0].project == "u8g2gl-test"],
      [google_project_iam_member.strip_jobs[0].project == "u8g2gl-test"],
      [google_bigquery_dataset_iam_member.strip_export[0].project == "u8g2gl-test"],
      [google_bigquery_data_transfer_config.strip[0].project == "u8g2gl-test"],
      [google_identity_platform_config.this[0].project == "u8g2gl-test"],
      [google_identity_platform_default_supported_idp_config.github[0].project == "u8g2gl-test"],
      [google_identity_platform_default_supported_idp_config.google[0].project == "u8g2gl-test"],
      [google_firestore_database.default[0].project == "u8g2gl-test"],
      [google_firestore_backup_schedule.daily[0].project == "u8g2gl-test"],
      [google_firestore_backup_schedule.weekly[0].project == "u8g2gl-test"],
      [google_firebaserules_ruleset.firestore[0].project == "u8g2gl-test"],
      [google_firebaserules_release.firestore[0].project == "u8g2gl-test"],
    ))
    error_message = "Every resource must belong to the workload project, never ops."
  }
}
