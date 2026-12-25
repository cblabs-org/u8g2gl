# Uptime checks on both sites and on the designer's sign-in handler, an alert
# to the owner's channel, and a dashboard (hosting_design.md 16.1).

mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  environment     = "prod"
  project_id      = "u8g2gl-test"
  alert_email     = "alerts@example.invalid"
  landing_domain  = "u8g2gl.com"
  designer_domain = "design.u8g2gl.com"
}

run "there_is_an_uptime_check_for_each_site_and_the_auth_handler" {
  command = apply

  assert {
    condition     = toset(keys(google_monitoring_uptime_check_config.check)) == toset(["landing_root", "designer_root", "designer_auth"])
    error_message = "Three checks: landing /, designer /, designer sign-in handler."
  }
  assert {
    condition     = google_monitoring_uptime_check_config.check["landing_root"].monitored_resource[0].labels.host == "u8g2gl.com" && google_monitoring_uptime_check_config.check["landing_root"].http_check[0].path == "/"
    error_message = "The landing check hits https://u8g2gl.com/."
  }
  assert {
    condition     = google_monitoring_uptime_check_config.check["designer_root"].monitored_resource[0].labels.host == "design.u8g2gl.com" && google_monitoring_uptime_check_config.check["designer_root"].http_check[0].path == "/"
    error_message = "The designer check hits https://design.u8g2gl.com/."
  }
  assert {
    condition     = google_monitoring_uptime_check_config.check["designer_auth"].monitored_resource[0].labels.host == "design.u8g2gl.com" && startswith(google_monitoring_uptime_check_config.check["designer_auth"].http_check[0].path, "/__/auth/")
    error_message = "The sign-in check hits the designer's /__/auth/ handler."
  }
  assert {
    condition     = alltrue([for c in values(google_monitoring_uptime_check_config.check) : c.http_check[0].use_ssl && c.http_check[0].validate_ssl && c.http_check[0].port == 443])
    error_message = "Every check uses and validates TLS."
  }
}

run "an_alert_goes_to_the_owner_and_covers_every_check" {
  command = apply

  assert {
    condition     = length(google_monitoring_alert_policy.uptime.conditions) == 2
    error_message = "Until H6, the two site checks alert and the sign-in handler check does not."
  }
  assert {
    condition     = google_monitoring_alert_policy.uptime.enabled
    error_message = "The alert is on by default."
  }
  assert {
    condition     = length(google_monitoring_alert_policy.uptime.notification_channels) == 1
    error_message = "The alert notifies the owner's channel."
  }
  assert {
    condition     = google_monitoring_notification_channel.owner.type == "email"
    error_message = "The owner's channel is an email channel."
  }
}

run "the_sign_in_handler_alerts_once_enabled" {
  command = apply

  variables {
    alert_on_auth_handler = true
  }

  assert {
    condition     = length(google_monitoring_alert_policy.uptime.conditions) == 3
    error_message = "With the handler on, there is one condition per uptime check."
  }
}

run "the_alert_can_be_switched_off_for_the_first_apply" {
  command = apply

  variables {
    alerts_enabled = false
  }

  assert {
    condition     = google_monitoring_alert_policy.uptime.enabled == false
    error_message = "alerts_enabled = false must turn the policy off."
  }
}

run "the_dashboard_is_valid_json_with_traffic_and_error_tiles" {
  command = apply

  assert {
    condition     = length(jsondecode(google_monitoring_dashboard.overview.dashboard_json).gridLayout.widgets) >= 2
    error_message = "The dashboard needs a traffic tile and an uptime tile."
  }
  assert {
    condition     = strcontains(google_monitoring_dashboard.overview.dashboard_json, "firebasehosting.googleapis.com/network/sent_bytes_count") && strcontains(google_monitoring_dashboard.overview.dashboard_json, "resource.label.domain_name") && !strcontains(google_monitoring_dashboard.overview.dashboard_json, "total_sent_bytes_count")
    error_message = "The Hosting chart must query sent_bytes_count grouped by resource.label.domain_name."
  }
}

run "a_bad_alert_address_is_refused" {
  command = plan

  variables {
    alert_email = "not-an-address"
  }

  expect_failures = [var.alert_email]
}
