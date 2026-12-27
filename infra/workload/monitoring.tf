# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/monitoring.tf
# Purpose: Uptime checks, the alert and the dashboard (hosting_design.md 16.1).
#          Function-error alerts, sign-up and storage panels arrive with the
#          work orders that create what they watch (H4b, H6, H7).

locals {
  # Name, host and path of every uptime check. The auth handler is the path
  # Firebase Hosting reserves for sign-in (8.5); checking it proves the
  # designer's own-domain handler answers, not just the static files.
  uptime_checks = {
    landing_root  = { host = var.landing_domain, path = "/" }
    designer_root = { host = var.designer_domain, path = "/" }
    designer_auth = { host = var.designer_domain, path = "/__/auth/handler" }
  }

  # H6 and H7 append their dashboard tiles here (a list of tile objects, as
  # gridLayout widgets), so the dashboard resource itself never changes.
  extra_dashboard_widgets = []
}

resource "google_monitoring_notification_channel" "owner" {
  project      = var.project_id
  display_name = "U8G2GL ${var.environment} owner"
  type         = "email"

  labels = {
    email_address = var.alert_email
  }
}

resource "google_monitoring_uptime_check_config" "check" {
  for_each = local.uptime_checks

  project      = var.project_id
  display_name = "${var.environment} ${each.key}"
  period       = "300s"
  timeout      = "10s"

  http_check {
    path           = each.value.path
    port           = 443
    use_ssl        = true
    validate_ssl   = true
    request_method = "GET"
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project_id
      host       = each.value.host
    }
  }
}

resource "google_monitoring_alert_policy" "uptime" {
  project      = var.project_id
  display_name = "U8G2GL ${var.environment}: a site is not answering"
  combiner     = "OR"
  enabled      = var.alerts_enabled

  notification_channels = [google_monitoring_notification_channel.owner.name]

  documentation {
    mime_type = "text/markdown"
    content   = "An uptime check failed from more than one region. See docs/hosting_design.md section 16.3 for the incident steps."
  }

  dynamic "conditions" {
    # The sign-in handler answers only once Identity Platform is configured
    # (H6), so its condition waits for alert_on_auth_handler. The check itself
    # always runs and shows in the console.
    for_each = {
      for key, check in google_monitoring_uptime_check_config.check :
      key => check if key != "designer_auth" || var.alert_on_auth_handler
    }

    content {
      display_name = "${conditions.key} failing"

      condition_threshold {
        filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.label.check_id=\"${conditions.value.uptime_check_id}\" AND resource.type=\"uptime_url\""
        duration        = "300s"
        comparison      = "COMPARISON_GT"
        threshold_value = 1

        trigger {
          count = 1
        }

        aggregations {
          alignment_period     = "1200s"
          per_series_aligner   = "ALIGN_NEXT_OLDER"
          cross_series_reducer = "REDUCE_COUNT_FALSE"
          group_by_fields      = ["resource.*"]
        }
      }
    }
  }
}

resource "google_monitoring_dashboard" "overview" {
  project = var.project_id

  dashboard_json = jsonencode({
    displayName = "U8G2GL ${var.environment}: traffic and errors"
    gridLayout = {
      columns = "2"
      widgets = concat([
        {
          title = "Hosting bytes sent, by domain"
          xyChart = {
            dataSets = [{
              plotType   = "LINE"
              targetAxis = "Y1"
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = "metric.type=\"firebasehosting.googleapis.com/network/sent_bytes_count\" AND resource.type=\"firebase_domain\""
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_RATE"
                    crossSeriesReducer = "REDUCE_SUM"
                    groupByFields      = ["resource.label.domain_name"]
                  }
                }
              }
            }]
          }
        },
        {
          title = "Uptime checks passing (errors show as dips)"
          xyChart = {
            dataSets = [{
              plotType   = "LINE"
              targetAxis = "Y1"
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND resource.type=\"uptime_url\""
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_FRACTION_TRUE"
                    crossSeriesReducer = "REDUCE_MEAN"
                    groupByFields      = ["metric.label.check_id"]
                  }
                }
              }
            }]
          }
        },
      ], local.extra_dashboard_widgets)
    }
  })
}
