# Offline tests of the usage-events resources (hosting_design.md 9): the
# service is pinned to the size its cost ceiling is worked out from, can add
# rows and nothing else, and keeps no request log; the table is kept for good;
# and the job that strips the Analytics export is off until it is named.
# Mock providers only: nothing here reaches Google, so the SQL itself is
# checked on dev (README.md, "Check it on dev").

mock_provider "google" {}
mock_provider "google-beta" {}
mock_provider "archive" {}

override_resource {
  target = google_service_account.events
  values = {
    email = "events@u8g2gl-test.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.events_build
  values = {
    id    = "projects/u8g2gl-test/serviceAccounts/events-build@u8g2gl-test.iam.gserviceaccount.com"
    email = "events-build@u8g2gl-test.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.strip
  values = {
    email = "strip-identifiers@u8g2gl-test.iam.gserviceaccount.com"
  }
}

variables {
  environment     = "dev"
  project_id      = "u8g2gl-test"
  alert_email     = "alerts@example.invalid"
  landing_domain  = "dev.u8g2gl.com"
  designer_domain = "design.dev.u8g2gl.com"
}

run "the_service_is_the_size_its_cost_ceiling_assumes" {
  command = apply

  assert {
    condition = (
      google_cloudfunctions2_function.events.service_config[0].max_instance_count == 1 &&
      google_cloudfunctions2_function.events.service_config[0].min_instance_count == 0 &&
      google_cloudfunctions2_function.events.service_config[0].max_instance_request_concurrency == 1 &&
      google_cloudfunctions2_function.events.service_config[0].available_cpu == "0.1666" &&
      google_cloudfunctions2_function.events.service_config[0].available_memory == "256M" &&
      google_cloudfunctions2_function.events.service_config[0].timeout_seconds == 15
    )
    error_message = "The cost ceiling in README.md is worked out from these. Change one and work it out again."
  }
  assert {
    condition     = google_cloudfunctions2_function.events.name == "events" && google_cloudfunctions2_function.events.location == "europe-west2" && google_cloudfunctions2_function.events.service_config[0].ingress_settings == "ALLOW_ALL"
    error_message = "The Hosting rewrite names this service and region, and arrives from outside the project."
  }
}

run "the_service_can_add_rows_to_one_table_and_nothing_else" {
  command = apply

  assert {
    condition     = google_project_iam_custom_role.events_writer.permissions == toset(["bigquery.tables.updateData"])
    error_message = "One permission: it adds rows and reads none."
  }
  assert {
    condition     = google_bigquery_table_iam_member.events_writer.table_id == "events" && google_bigquery_table_iam_member.events_writer.dataset_id == "usage" && google_bigquery_table_iam_member.events_writer.member == "serviceAccount:events@u8g2gl-test.iam.gserviceaccount.com"
    error_message = "Granted on the one table, to the service's own account."
  }
  assert {
    condition     = google_cloudfunctions2_function.events.service_config[0].service_account_email == "events@u8g2gl-test.iam.gserviceaccount.com"
    error_message = "The service runs as that account, not the project's default one."
  }
  assert {
    condition     = google_cloudfunctions2_function.events.service_config[0].environment_variables["EVENTS_DATASET"] == "usage" && google_cloudfunctions2_function.events.service_config[0].environment_variables["EVENTS_TABLE"] == "events"
    error_message = "The service is told the table it may write to."
  }
  assert {
    condition     = google_cloudfunctions2_function.events.build_config[0].service_account == "projects/u8g2gl-test/serviceAccounts/events-build@u8g2gl-test.iam.gserviceaccount.com" && toset(keys(google_project_iam_member.events_build)) == toset(["roles/logging.logWriter", "roles/artifactregistry.writer"])
    error_message = "The build has its own account, with no role that can delete an object."
  }
  assert {
    condition     = strcontains(google_project_iam_member.events_build_source.condition[0].expression, "buckets/u8g2gl-test-events-src/") && !strcontains(google_project_iam_member.events_build_source.condition[0].expression, "release-archive")
    error_message = "The build reads function sources, not every bucket."
  }
}

run "no_request_log_with_an_address_in_it_is_kept" {
  command = apply

  assert {
    condition     = google_logging_project_exclusion.events_requests.filter == "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"events\" AND log_id(\"run.googleapis.com/requests\")"
    error_message = "The exclusion must drop this service's request log, all of it."
  }
  assert {
    condition     = google_logging_project_exclusion.events_requests.disabled != true
    error_message = "The exclusion is on."
  }
}

run "anyone_may_send_unless_the_grant_is_turned_off" {
  command = apply

  assert {
    condition     = google_cloud_run_service_iam_member.events_public[0].member == "allUsers" && google_cloud_run_service_iam_member.events_public[0].role == "roles/run.invoker" && google_cloud_run_service_iam_member.events_public[0].service == "events"
    error_message = "Hosting calls the service unauthenticated."
  }
}

run "the_public_grant_can_be_left_out" {
  command = apply

  variables {
    events_public_grant = false
  }

  assert {
    condition     = length(google_cloud_run_service_iam_member.events_public) == 0
    error_message = "For an organisation whose policy refuses allUsers."
  }
}

run "events_are_partitioned_by_day_and_protected" {
  command = apply

  assert {
    condition     = google_bigquery_table.events.time_partitioning[0].type == "DAY" && google_bigquery_table.events.time_partitioning[0].field == "hour"
    error_message = "Partitioned by the event's own day."
  }
  # That nothing expires is events-schema.test.mjs's: a mock provider fills an
  # unset expiry with a made-up number.
  assert {
    condition     = google_bigquery_table.events.deletion_protection && !google_bigquery_dataset.usage.delete_contents_on_destroy
    error_message = "Terraform must not be able to delete the history."
  }
  assert {
    condition     = google_bigquery_dataset.usage.location == "europe-west2"
    error_message = "London, where the privacy notice says it is."
  }
}

run "the_funnel_views_read_this_projects_table" {
  command = apply

  assert {
    condition     = toset(keys(google_bigquery_table.funnel)) == toset(["funnel_daily", "funnel_steps"]) && strcontains(google_bigquery_table.funnel["funnel_daily"].view[0].query, "FROM `u8g2gl-test.usage.events`") && strcontains(google_bigquery_table.funnel["funnel_steps"].view[0].query, "FROM `u8g2gl-test.usage.funnel_daily`")
    error_message = "Two views, one on the table and one on the other view."
  }
  assert {
    condition     = alltrue([for v in values(google_bigquery_table.funnel) : v.view[0].use_legacy_sql == false])
    error_message = "Standard SQL."
  }
}

run "the_identifier_job_is_off_until_the_export_is_named" {
  command = apply

  assert {
    condition     = length(google_bigquery_data_transfer_config.strip) == 0 && length(google_service_account.strip) == 0 && length(google_project_iam_member.strip_jobs) == 0 && length(google_bigquery_dataset_iam_member.strip_export) == 0 && length(google_project_service.data_transfer) == 0
    error_message = "No export, no job, no account and no grants."
  }
}

run "naming_the_export_turns_the_job_on" {
  command = apply

  variables {
    analytics_export_dataset = "analytics_123456789"
  }

  assert {
    condition     = google_bigquery_data_transfer_config.strip[0].schedule == "every day 04:00" && google_bigquery_data_transfer_config.strip[0].data_source_id == "scheduled_query" && google_bigquery_data_transfer_config.strip[0].service_account_name == "strip-identifiers@u8g2gl-test.iam.gserviceaccount.com"
    error_message = "Daily, as its own account."
  }
  assert {
    condition     = google_bigquery_data_transfer_config.strip[0].email_preferences[0].enable_failure_email
    error_message = "A job that stops working must say so."
  }
  assert {
    condition     = google_bigquery_dataset_iam_member.strip_export[0].dataset_id == "analytics_123456789"
    error_message = "The job may edit the export, and nothing else: not our own events."
  }
  assert {
    condition     = strcontains(google_bigquery_data_transfer_config.strip[0].params.query, "UPDATE `u8g2gl-test.analytics_123456789.%s`") && strcontains(google_bigquery_data_transfer_config.strip[0].params.query, "INTERVAL 13 MONTH") && !strcontains(google_bigquery_data_transfer_config.strip[0].params.query, "$${")
    error_message = "The query names the export, and 13 months, with nothing left unfilled."
  }
  assert {
    condition = alltrue([for column in [
      "user_pseudo_id = NULL", "user_id = NULL", "user_first_touch_timestamp = NULL", "user_properties = []",
      "device.advertising_id = NULL", "device.vendor_id = NULL", "event_bundle_sequence_id = NULL",
      "collected_traffic_source.gclid = NULL", "'ga_session_id'",
    ] : strcontains(google_bigquery_data_transfer_config.strip[0].params.query, column)])
    error_message = "Every identifier 9.2 names, and the rest the export's schema has."
  }
}

run "the_export_dataset_must_look_like_one" {
  command = plan

  variables {
    analytics_export_dataset = "usage"
  }

  expect_failures = [var.analytics_export_dataset]
}
