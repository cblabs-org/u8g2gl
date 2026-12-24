# The root touches only its own project: every resource names the workload
# project (hosting_design.md 11.2, 13.1). The grep half of this check, which
# also covers grants, the ops project and the folder, is no-grants.test.mjs.

mock_provider "google" {}
mock_provider "google-beta" {}
mock_provider "archive" {}

variables {
  environment     = "dev"
  project_id      = "u8g2gl-test"
  alert_email     = "alerts@example.invalid"
  landing_domain  = "dev.u8g2gl.com"
  designer_domain = "design.dev.u8g2gl.com"

  # On, so that the job's resources exist to be checked.
  analytics_export_dataset = "analytics_123456789"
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
      [for m in values(google_project_iam_member.events_build) : m.project == "u8g2gl-test"],
      [google_project_iam_member.events_build_source.project == "u8g2gl-test"],
      [google_storage_bucket.events_source.project == "u8g2gl-test"],
      [google_logging_project_exclusion.events_requests.project == "u8g2gl-test"],
      [google_cloudfunctions2_function.events.project == "u8g2gl-test"],
      [google_cloud_run_service_iam_member.events_public[0].project == "u8g2gl-test"],
      [google_bigquery_dataset.usage.project == "u8g2gl-test"],
      [google_bigquery_table.events.project == "u8g2gl-test"],
      [for t in values(google_bigquery_table.funnel) : t.project == "u8g2gl-test"],
      [google_project_service.data_transfer[0].project == "u8g2gl-test"],
      [google_service_account.strip[0].project == "u8g2gl-test"],
      [google_project_iam_member.strip_jobs[0].project == "u8g2gl-test"],
      [google_bigquery_dataset_iam_member.strip_export[0].project == "u8g2gl-test"],
      [google_bigquery_data_transfer_config.strip[0].project == "u8g2gl-test"],
    ))
    error_message = "Every resource must belong to the workload project, never ops."
  }
}
