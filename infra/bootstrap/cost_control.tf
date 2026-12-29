# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/cost_control.tf
# Purpose: Steps 1 and 2 of the kill-switch ladder (hosting_design.md 14): a
#          budget per workload project, usage alerts, the one topic they all
#          publish to, and the email channel to the owner. Step 3 and the
#          action itself are kill_switch.tf and services/kill-switch/.
#
# Why everything lives in the ops project: an alert policy in a workload project
# is within reach of whatever holds monitoring rights there, such as a pipeline
# that applies it (11.2). So the policies live in ops and read the workload
# projects' metrics through ops's metrics scope. The deploy accounts have no
# role on ops at all.

locals {
  budget_names = { for env in local.workload_envs : env => "${local.project_ids[env]} monthly budget" }

  # Step 1's alerts, then the two action thresholds the function listens for.
  budget_thresholds = concat(var.budget_alert_thresholds, [var.step_two_ratio, var.step_three_ratio])

  designer_sites = { for env in local.workload_envs : env => lookup(var.designer_site_ids, env, "${local.project_ids[env]}-designer") }

  # The Cloud Monitoring notification service agent, which publishes incidents.
  monitoring_notification_agent = "serviceAccount:service-${google_project.ops.number}@gcp-sa-monitoring-notification.iam.gserviceaccount.com"

  # The usage-events service (infra/workload/events.tf; a test there holds the
  # two names equal). It is left out of the function alert below, because that
  # one disables the designer: whoever floods an address that takes anonymous
  # requests must not be able to switch the site off with it. Its own alert
  # only emails. The service's fixed size is what limits its cost.
  events_service = "events"

  # Requests an hour. The service can answer about 14,400, so prod's figure is
  # a third of a flood, and far above a busy launch day.
  events_requests_per_hour = { prod = 5000, dev = 2000 }

  # The dev-only account gate (infra/workload/account_gate.tf; a test there
  # holds the two names equal). Excluded from dev's function alert so a flood
  # against its public blocking-function endpoint cannot disable the dev site.
  account_gate_service           = "account-gate"
  account_gate_requests_per_hour = 2000

  # One alert per environment and kind. Each filter names the workload project,
  # because the ops metrics scope sees both.
  usage_alerts = merge(
    { for env in local.workload_envs : "${env}/functions" => {
      env       = env
      title     = "Function requests, ${env}"
      filter    = "metric.type=\"run.googleapis.com/request_count\" AND resource.type=\"cloud_run_revision\" AND resource.label.\"project_id\"=\"${local.project_ids[env]}\" AND resource.label.\"service_name\"!=\"${local.events_service}\"${env == "dev" ? " AND resource.label.\"service_name\"!=\"${local.account_gate_service}\"" : ""}"
      aligner   = "ALIGN_SUM"
      period    = "3600s"
      threshold = var.usage_thresholds[env].function_requests_per_hour
    } },
    { for env in local.workload_envs : "${env}/storage" => {
      env       = env
      title     = "Storage bytes stored, ${env}"
      filter    = "metric.type=\"storage.googleapis.com/storage/total_bytes\" AND resource.type=\"gcs_bucket\" AND resource.label.\"project_id\"=\"${local.project_ids[env]}\""
      aligner   = "ALIGN_MAX" # a gauge, sampled about daily
      period    = "86400s"
      threshold = var.usage_thresholds[env].storage_bytes
    } },
    var.enable_hosting_usage_alert ? { for env in local.workload_envs : "${env}/hosting" => {
      env       = env
      title     = "Hosting bytes sent, ${env}"
      filter    = "metric.type=\"firebasehosting.googleapis.com/network/sent_bytes_count\" AND resource.type=\"firebase_domain\" AND resource.label.\"project_id\"=\"${local.project_ids[env]}\""
      aligner   = "ALIGN_SUM"
      period    = "3600s"
      threshold = var.usage_thresholds[env].hosting_bytes_per_hour
    } } : {},
  )
}

# ─── The topic ─────────────────────────────────────────────────────────────

resource "google_pubsub_topic" "kill_switch" {
  project = google_project.ops.project_id
  name    = "kill-switch"

  depends_on = [google_project_service.ops]
}

# ─── Budgets (step 1 alerts; the thresholds above step 2 and 3 are the function's) ─

resource "google_billing_budget" "workload" {
  for_each = local.workload_envs

  billing_account = var.billing_account_id
  display_name    = local.budget_names[each.key]

  budget_filter {
    projects        = ["projects/${google_project.workload[each.key].number}"]
    calendar_period = "MONTH"
  }

  amount {
    specified_amount {
      currency_code = var.budget_currency
      units         = tostring(var.monthly_budget_usd[each.key])
    }
  }

  dynamic "threshold_rules" {
    for_each = local.budget_thresholds
    content {
      threshold_percent = threshold_rules.value
      spend_basis       = "CURRENT_SPEND"
    }
  }

  all_updates_rule {
    pubsub_topic                     = google_pubsub_topic.kill_switch.id
    schema_version                   = "1.0"
    monitoring_notification_channels = [google_monitoring_notification_channel.owner_email.id]
  }

  depends_on = [google_project_service.ops]
}

# ─── Notification channels ─────────────────────────────────────────────────

resource "google_monitoring_notification_channel" "owner_email" {
  project      = google_project.ops.project_id
  display_name = "Owner email (cost alerts)"
  type         = "email"
  labels       = { email_address = var.owner_alert_email }

  depends_on = [google_project_service.ops]
}

resource "google_monitoring_notification_channel" "kill_switch_topic" {
  project      = google_project.ops.project_id
  display_name = "Kill-switch topic"
  type         = "pubsub"
  labels       = { topic = google_pubsub_topic.kill_switch.id }

  # GCP materializes gcp-sa-monitoring-notification only after a Pub/Sub
  # notification channel is created in the project, so the IAM grant below
  # depends on this channel rather than the reverse.
  depends_on = [google_project_service.ops]
}

# Monitoring publishes incidents as its own service agent. Only it may publish
# here: the budgets publish as Cloud Billing, which needs no grant.
resource "google_pubsub_topic_iam_member" "monitoring_publisher" {
  project = google_project.ops.project_id
  topic   = google_pubsub_topic.kill_switch.name
  role    = "roles/pubsub.publisher"
  member  = local.monitoring_notification_agent

  depends_on = [google_monitoring_notification_channel.kill_switch_topic]
}

# ─── Usage alerts (step 2) ─────────────────────────────────────────────────

# The ops metrics scope reads each workload project's metrics.
resource "google_monitoring_monitored_project" "workload" {
  for_each = local.workload_envs

  metrics_scope = google_project.ops.project_id
  name          = google_project.workload[each.key].project_id

  depends_on = [google_project_service.ops, google_project_service.workload]
}

resource "google_monitoring_alert_policy" "usage" {
  for_each = local.usage_alerts

  project      = google_project.ops.project_id
  display_name = "Usage: ${each.value.title}"
  combiner     = "OR"

  # The function reads this label to know which project the incident is about.
  user_labels = {
    u8g2gl_project = local.project_ids[each.value.env]
    u8g2gl_kind    = "usage"
  }

  conditions {
    display_name = each.value.title
    condition_threshold {
      filter          = each.value.filter
      comparison      = "COMPARISON_GT"
      threshold_value = each.value.threshold
      duration        = "0s"

      aggregations {
        alignment_period     = each.value.period
        per_series_aligner   = each.value.aligner
        cross_series_reducer = "REDUCE_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = [
    google_monitoring_notification_channel.kill_switch_topic.id,
    google_monitoring_notification_channel.owner_email.id,
  ]

  # A new incident can open after a day, so a second breach is a second message.
  alert_strategy {
    auto_close = "86400s"
  }

  depends_on = [
    google_monitoring_monitored_project.workload,
    google_pubsub_topic_iam_member.monitoring_publisher,
  ]
}

# ─── Usage events: an email, and never the switch ──────────────────────────

# No topic and no u8g2gl_project label, so nothing acts on it.
resource "google_monitoring_alert_policy" "events" {
  for_each = local.workload_envs

  project      = google_project.ops.project_id
  display_name = "Usage events requests, ${each.key} (email only)"
  combiner     = "OR"

  conditions {
    display_name = "Usage events requests, ${each.key}"
    condition_threshold {
      filter          = "metric.type=\"run.googleapis.com/request_count\" AND resource.type=\"cloud_run_revision\" AND resource.label.\"project_id\"=\"${local.project_ids[each.key]}\" AND resource.label.\"service_name\"=\"${local.events_service}\""
      comparison      = "COMPARISON_GT"
      threshold_value = local.events_requests_per_hour[each.key]
      duration        = "0s"

      aggregations {
        alignment_period     = "3600s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.owner_email.id]

  documentation {
    content = "The usage-events service is being flooded, or the demo is unusually popular. Nothing is switched off, and the cost is limited by the service's size. What to do: docs/hosting/runbook.md, \"Usage events are being flooded\"."
  }

  alert_strategy {
    auto_close = "86400s"
  }

  depends_on = [google_monitoring_monitored_project.workload]
}

# ─── Account gate (dev only): an email, and never the switch ───────────────

# No topic and no u8g2gl_project label, so nothing acts on it.
resource "google_monitoring_alert_policy" "account_gate" {
  project      = google_project.ops.project_id
  display_name = "Account gate requests, dev (email only)"
  combiner     = "OR"

  conditions {
    display_name = "Account gate requests, dev"
    condition_threshold {
      filter          = "metric.type=\"run.googleapis.com/request_count\" AND resource.type=\"cloud_run_revision\" AND resource.label.\"project_id\"=\"${local.project_ids.dev}\" AND resource.label.\"service_name\"=\"${local.account_gate_service}\""
      comparison      = "COMPARISON_GT"
      threshold_value = local.account_gate_requests_per_hour
      duration        = "0s"

      aggregations {
        alignment_period     = "3600s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.owner_email.id]

  documentation {
    content = "The dev account-gate service is receiving high request volume. Nothing is switched off on the designer, and cost is bounded by max_instance_count = 1."
  }

  alert_strategy {
    auto_close = "86400s"
  }

  depends_on = [google_monitoring_monitored_project.workload]
}
