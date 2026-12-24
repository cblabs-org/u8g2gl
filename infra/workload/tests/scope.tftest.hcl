# The root touches only its own project: every resource names the workload
# project, and none grants a role (hosting_design.md 11.2, 13.1). The grep
# half of this check, which also covers the ops project and the folder, is
# no-grants.test.mjs.

mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  environment     = "dev"
  project_id      = "u8g2gl-test"
  alert_email     = "alerts@example.invalid"
  landing_domain  = "dev.u8g2gl.com"
  designer_domain = "design.dev.u8g2gl.com"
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
    ))
    error_message = "Every resource must belong to the workload project, never ops."
  }
}
