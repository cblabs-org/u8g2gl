# Offline tests of cost control (hosting_design.md 14, Q4): every budget,
# threshold and usage alert exists for both environments with Q4's figures.
# Mock providers only: nothing here reaches Google.

mock_provider "google" {}
mock_provider "github" {
  mock_data "github_user" {
    defaults = { id = "12345" }
  }
}

# The mock's random values are not valid account names, so name the accounts.
mock_provider "archive" {}

override_resource {
  target = google_service_account.deploy["prod"]
  values = {
    name  = "projects/u8g2gl-prod/serviceAccounts/gha-deploy@u8g2gl-prod.iam.gserviceaccount.com"
    email = "gha-deploy@u8g2gl-prod.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.deploy["dev"]
  values = {
    name  = "projects/u8g2gl-dev/serviceAccounts/gha-deploy@u8g2gl-dev.iam.gserviceaccount.com"
    email = "gha-deploy@u8g2gl-dev.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.drift
  values = {
    name  = "projects/u8g2gl-ops/serviceAccounts/gha-drift@u8g2gl-ops.iam.gserviceaccount.com"
    email = "gha-drift@u8g2gl-ops.iam.gserviceaccount.com"
  }
}

override_resource {
  target = google_service_account.kill_switch
  values = {
    id    = "projects/u8g2gl-ops/serviceAccounts/kill-switch@u8g2gl-ops.iam.gserviceaccount.com"
    name  = "projects/u8g2gl-ops/serviceAccounts/kill-switch@u8g2gl-ops.iam.gserviceaccount.com"
    email = "kill-switch@u8g2gl-ops.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.kill_switch_trigger
  values = {
    id    = "projects/u8g2gl-ops/serviceAccounts/kill-switch-trigger@u8g2gl-ops.iam.gserviceaccount.com"
    name  = "projects/u8g2gl-ops/serviceAccounts/kill-switch-trigger@u8g2gl-ops.iam.gserviceaccount.com"
    email = "kill-switch-trigger@u8g2gl-ops.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.kill_switch_build
  values = {
    id    = "projects/u8g2gl-ops/serviceAccounts/kill-switch-build@u8g2gl-ops.iam.gserviceaccount.com"
    name  = "projects/u8g2gl-ops/serviceAccounts/kill-switch-build@u8g2gl-ops.iam.gserviceaccount.com"
    email = "kill-switch-build@u8g2gl-ops.iam.gserviceaccount.com"
  }
}

variables {
  organization_id       = "123456789012"
  billing_account_id    = "ABCDEF-123456-ABCDEF"
  github_owner          = "example-owner"
  github_repository     = "example-repo"
  github_repository_id  = "111111"
  github_owner_id       = "222222"
  github_reviewer_login = "example-reviewer"
  owner_alert_email     = "owner@example.invalid"
}


run "each_workload_project_has_a_budget_at_q4s_figures" {
  command = apply

  assert {
    condition     = google_billing_budget.workload["prod"].amount[0].specified_amount[0].units == "50" && google_billing_budget.workload["dev"].amount[0].specified_amount[0].units == "15"
    error_message = "Q4: prod $50 a month, dev $15."
  }
  assert {
    condition     = google_billing_budget.workload["prod"].display_name == "u8g2gl-prod monthly budget" && google_billing_budget.workload["dev"].display_name == "u8g2gl-dev monthly budget"
    error_message = "The display name is how the function maps a budget message to its project."
  }
  assert {
    condition     = google_billing_budget.workload["prod"].budget_filter[0].calendar_period == "MONTH" && length(google_billing_budget.workload["prod"].budget_filter[0].projects) == 1 && length(google_billing_budget.workload["dev"].budget_filter[0].projects) == 1
    error_message = "Each budget is monthly and filtered to exactly one project."
  }
  assert {
    condition     = google_billing_budget.workload["prod"].budget_filter[0].projects != google_billing_budget.workload["dev"].budget_filter[0].projects
    error_message = "The two budgets must filter to different projects."
  }
}

run "thresholds_are_50_90_100_then_120_and_200_percent" {
  command = apply

  assert {
    condition     = [for r in google_billing_budget.workload["prod"].threshold_rules : r.threshold_percent] == [0.5, 0.9, 1.0, 1.2, 2.0]
    error_message = "Q4: alerts at 50%, 90%, 100%; step 2 at 120%; step 3 at 200%."
  }
  assert {
    condition     = [for r in google_billing_budget.workload["dev"].threshold_rules : r.threshold_percent] == [0.5, 0.9, 1.0, 1.2, 2.0]
    error_message = "Dev has the same thresholds as prod."
  }
}

run "budgets_publish_to_the_one_topic_and_email_the_owner" {
  command = apply

  assert {
    condition     = google_billing_budget.workload["prod"].all_updates_rule[0].pubsub_topic == google_pubsub_topic.kill_switch.id && google_billing_budget.workload["dev"].all_updates_rule[0].pubsub_topic == google_pubsub_topic.kill_switch.id
    error_message = "Both budgets publish to the kill-switch topic."
  }
  assert {
    condition     = length(google_billing_budget.workload["prod"].all_updates_rule[0].monitoring_notification_channels) == 1
    error_message = "Budgets email the owner through the Monitoring channel."
  }
  assert {
    condition     = google_pubsub_topic.kill_switch.project == "u8g2gl-ops"
    error_message = "The topic lives in the ops project."
  }
  assert {
    condition     = google_monitoring_notification_channel.owner_email.type == "email"
    error_message = "The owner is reached by an email channel."
  }
}

run "each_environment_has_all_three_usage_alerts_publishing_to_the_topic" {
  command = apply

  assert {
    condition     = toset(keys(google_monitoring_alert_policy.usage)) == toset(["prod/functions", "prod/storage", "prod/hosting", "dev/functions", "dev/storage", "dev/hosting"])
    error_message = "Hosting, Storage and function alerts for both environments."
  }
  assert {
    condition     = alltrue([for k, p in google_monitoring_alert_policy.usage : contains(p.notification_channels, google_monitoring_notification_channel.kill_switch_topic.id) && contains(p.notification_channels, google_monitoring_notification_channel.owner_email.id)])
    error_message = "Every usage alert emails the owner and publishes to the topic."
  }
  assert {
    condition     = google_monitoring_alert_policy.usage["prod/hosting"].user_labels["u8g2gl_project"] == "u8g2gl-prod" && google_monitoring_alert_policy.usage["dev/storage"].user_labels["u8g2gl_project"] == "u8g2gl-dev"
    error_message = "The policy label names the project: it is how the function knows which."
  }
  assert {
    condition     = strcontains(google_monitoring_alert_policy.usage["prod/hosting"].conditions[0].condition_threshold[0].filter, "resource.label.\"project_id\"=\"u8g2gl-prod\"") && !strcontains(google_monitoring_alert_policy.usage["prod/hosting"].conditions[0].condition_threshold[0].filter, "u8g2gl-dev")
    error_message = "A policy's filter must select its own project only."
  }
  assert {
    condition     = google_monitoring_alert_policy.usage["prod/hosting"].conditions[0].condition_threshold[0].threshold_value == 26843545600 && google_monitoring_alert_policy.usage["dev/functions"].conditions[0].condition_threshold[0].threshold_value == 10000
    error_message = "Thresholds come from usage_thresholds."
  }
  assert {
    condition     = strcontains(google_monitoring_alert_policy.usage["dev/hosting"].conditions[0].condition_threshold[0].filter, "firebasehosting.googleapis.com/network/sent_bytes_count") && strcontains(google_monitoring_alert_policy.usage["dev/storage"].conditions[0].condition_threshold[0].filter, "storage.googleapis.com/storage/total_bytes") && strcontains(google_monitoring_alert_policy.usage["dev/functions"].conditions[0].condition_threshold[0].filter, "run.googleapis.com/request_count")
    error_message = "The three metrics are Hosting bytes sent, Storage bytes and function requests."
  }
}

run "a_flood_of_usage_events_emails_and_never_reaches_the_kill_switch" {
  command = apply

  assert {
    condition     = alltrue([for env in ["prod", "dev"] : strcontains(google_monitoring_alert_policy.usage["${env}/functions"].conditions[0].condition_threshold[0].filter, " AND resource.label.\"service_name\"!=\"events\"")])
    error_message = "The alert that can disable the designer must leave out the usage-events service."
  }
  assert {
    condition     = toset(keys(google_monitoring_alert_policy.events)) == toset(["prod", "dev"]) && alltrue([for p in google_monitoring_alert_policy.events : p.notification_channels == tolist([google_monitoring_notification_channel.owner_email.id])])
    error_message = "The usage-events alert emails the owner and does nothing else."
  }
  assert {
    condition     = google_monitoring_notification_channel.owner_email.id != google_monitoring_notification_channel.kill_switch_topic.id
    error_message = "The check above means nothing if the mock gave both channels one id."
  }
  assert {
    condition     = alltrue([for p in google_monitoring_alert_policy.events : !contains(keys(coalesce(p.user_labels, {})), "u8g2gl_project")])
    error_message = "Without the project label the kill switch could not act on it even if it were told."
  }
  assert {
    condition     = alltrue([for env, p in google_monitoring_alert_policy.events : strcontains(p.conditions[0].condition_threshold[0].filter, "resource.label.\"service_name\"=\"events\"") && strcontains(p.conditions[0].condition_threshold[0].filter, "resource.label.\"project_id\"=\"u8g2gl-${env}\"")])
    error_message = "Each alert counts that one service, in its own project."
  }
  # What the service can answer in an hour (infra/workload/README.md): a
  # threshold above it could never fire.
  assert {
    condition     = alltrue([for p in google_monitoring_alert_policy.events : p.conditions[0].condition_threshold[0].threshold_value < 14400])
    error_message = "The threshold must be below what the service can answer."
  }
}

run "a_flood_of_account_gate_requests_emails_and_never_reaches_the_kill_switch" {
  command = apply

  assert {
    condition     = strcontains(google_monitoring_alert_policy.usage["dev/functions"].conditions[0].condition_threshold[0].filter, " AND resource.label.\"service_name\"!=\"account-gate\"")
    error_message = "The dev alert that can disable the designer must leave out the account-gate service."
  }
  assert {
    condition     = !strcontains(google_monitoring_alert_policy.usage["prod/functions"].conditions[0].condition_threshold[0].filter, "account-gate")
    error_message = "Prod has no account-gate service, so its function alert should not reference it."
  }
  assert {
    condition     = google_monitoring_alert_policy.account_gate.notification_channels == tolist([google_monitoring_notification_channel.owner_email.id])
    error_message = "The account-gate alert emails the owner and does nothing else."
  }
  assert {
    condition     = !contains(keys(coalesce(google_monitoring_alert_policy.account_gate.user_labels, {})), "u8g2gl_project")
    error_message = "Without the project label the kill switch could not act on it even if it were told."
  }
  assert {
    condition     = strcontains(google_monitoring_alert_policy.account_gate.conditions[0].condition_threshold[0].filter, "resource.label.\"service_name\"=\"account-gate\"") && strcontains(google_monitoring_alert_policy.account_gate.conditions[0].condition_threshold[0].filter, "resource.label.\"project_id\"=\"u8g2gl-dev\"")
    error_message = "The account-gate alert must count only account-gate on u8g2gl-dev."
  }
}

run "the_ops_metrics_scope_reads_both_workload_projects" {
  command = apply

  assert {
    condition     = google_monitoring_monitored_project.workload["prod"].name == "u8g2gl-prod" && google_monitoring_monitored_project.workload["dev"].name == "u8g2gl-dev" && google_monitoring_monitored_project.workload["dev"].metrics_scope == "u8g2gl-ops"
    error_message = "Alert policies live in ops, so ops must see the workload projects' metrics."
  }
}

run "the_hosting_alert_can_be_left_out" {
  command = apply

  variables {
    enable_hosting_usage_alert = false
  }

  assert {
    condition     = toset(keys(google_monitoring_alert_policy.usage)) == toset(["prod/functions", "prod/storage", "dev/functions", "dev/storage"])
    error_message = "With the Hosting alert off, only Storage and function alerts remain (step 2 for Hosting is then budget-driven)."
  }
}

run "figures_follow_the_variables" {
  command = apply

  variables {
    monthly_budget_usd = { prod = 80, dev = 25 }
    step_two_ratio     = 1.5
  }

  assert {
    condition     = google_billing_budget.workload["prod"].amount[0].specified_amount[0].units == "80" && [for r in google_billing_budget.workload["dev"].threshold_rules : r.threshold_percent] == [0.5, 0.9, 1.0, 1.5, 2.0]
    error_message = "Budgets and ratios are variables."
  }
}

run "the_owners_email_is_required_and_checked" {
  command = plan

  variables {
    owner_alert_email = "not-an-email"
  }

  expect_failures = [var.owner_alert_email]
}
