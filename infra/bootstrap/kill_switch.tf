# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/kill_switch.tf
# Purpose: The kill-switch function, built from services/kill-switch/, and its
#          three service accounts (hosting_design.md 14, 11.2). The function's
#          own account holds only the two permissions the actions need, on each
#          workload project; the build and trigger accounts exist because a
#          Cloud Run function cannot be built or invoked without one, and each
#          holds only that.
#
# The deploy accounts of identity.tf hold nothing here: no role on ops, none on
# the topic, the function or these accounts.

locals {
  # What the function may do to a workload project, and nothing else.
  # Firebase Hosting IAM exposes sites.* rather than releases.* permissions.
  kill_switch_hosting_permissions = [
    "firebasehosting.sites.update", # publish the SITE_DISABLE release
    "firebasehosting.sites.get",    # read releases and resolve the site before releasing
    "resourcemanager.projects.get", # read billingInfo before unlinking
  ]

  # B2: lets the kill switch create and activate a locked-down Firestore
  # ruleset release on each workload project, and nothing wider (no delete, no
  # document access, no roles/firebaserules.admin).
  kill_switch_firestore_rules_permissions = [
    "firebaserules.rulesets.create", # upload the locked-down Firestore ruleset
    "firebaserules.rulesets.get",    # inspect active ruleset for idempotence
    "firebaserules.releases.get",    # read the current cloud.firestore release
    "firebaserules.releases.update", # point cloud.firestore to the locked-down ruleset
  ]

  # Least-privilege build roles: avoids cloudbuild.builds.builder, which can
  # write/delete objects in the ops Terraform state bucket.
  kill_switch_build_roles = ["roles/logging.logWriter", "roles/artifactregistry.writer"]

  kill_switch_config = {
    opsProjectId   = google_project.ops.project_id
    stepTwoRatio   = var.step_two_ratio
    stepThreeRatio = var.step_three_ratio
    targets = [for env in sort(tolist(local.workload_envs)) : {
      env            = env
      projectId      = google_project.workload[env].project_id
      designerSiteId = local.designer_sites[env]
      budgetName     = local.budget_names[env]
      dryRun         = var.kill_switch_dry_run[env]
    }]
  }
}

# ─── Accounts ──────────────────────────────────────────────────────────────

resource "google_service_account" "kill_switch" {
  project      = google_project.ops.project_id
  account_id   = "kill-switch"
  display_name = "Kill-switch function (runs as)"

  depends_on = [google_project_service.ops]
}

resource "google_service_account" "kill_switch_trigger" {
  project      = google_project.ops.project_id
  account_id   = "kill-switch-trigger"
  display_name = "Kill-switch Eventarc trigger (invokes the function)"

  depends_on = [google_project_service.ops]
}

resource "google_service_account" "kill_switch_build" {
  project      = google_project.ops.project_id
  account_id   = "kill-switch-build"
  display_name = "Kill-switch build (Cloud Build)"

  depends_on = [google_project_service.ops]
}

# ─── The function's roles: on each workload project, and only these ────────

resource "google_project_iam_custom_role" "kill_switch_hosting" {
  for_each = local.workload_envs

  project     = google_project.workload[each.key].project_id
  role_id     = "u8g2glKillSwitchHosting"
  title       = "U8G2GL kill switch: disable a Hosting site"
  description = "Publish a SITE_DISABLE release and read the site and project. Nothing else."
  permissions = local.kill_switch_hosting_permissions
}

resource "google_project_iam_member" "kill_switch_hosting" {
  for_each = local.workload_envs

  project = google_project.workload[each.key].project_id
  role    = google_project_iam_custom_role.kill_switch_hosting[each.key].name
  member  = "serviceAccount:${google_service_account.kill_switch.email}"
}

resource "google_project_iam_custom_role" "kill_switch_firestore_rules" {
  for_each = local.workload_envs

  project     = google_project.workload[each.key].project_id
  role_id     = "u8g2glKillSwitchFirestoreRules"
  title       = "U8G2GL kill switch: replace Firestore rules"
  description = "Create and activate a Firestore security ruleset release. Nothing wider."
  permissions = local.kill_switch_firestore_rules_permissions
}

resource "google_project_iam_member" "kill_switch_firestore_rules" {
  for_each = local.workload_envs

  project = google_project.workload[each.key].project_id
  role    = google_project_iam_custom_role.kill_switch_firestore_rules[each.key].name
  member  = "serviceAccount:${google_service_account.kill_switch.email}"
}

# resourcemanager.projects.deleteBillingAssignment, the one permission that
# unlinks billing, plus the matching create. Predefined, on that project only.
resource "google_project_iam_member" "kill_switch_billing" {
  for_each = local.workload_envs

  project = google_project.workload[each.key].project_id
  role    = "roles/billing.projectManager"
  member  = "serviceAccount:${google_service_account.kill_switch.email}"
}

# ─── The trigger and build accounts, on ops ────────────────────────────────

resource "google_project_iam_member" "kill_switch_trigger_receiver" {
  project = google_project.ops.project_id
  role    = "roles/eventarc.eventReceiver"
  member  = "serviceAccount:${google_service_account.kill_switch_trigger.email}"
}

resource "google_cloud_run_service_iam_member" "kill_switch_trigger_invoker" {
  project  = google_project.ops.project_id
  location = var.region
  service  = google_cloudfunctions2_function.kill_switch.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.kill_switch_trigger.email}"
}

resource "google_project_iam_member" "kill_switch_build" {
  for_each = toset(local.kill_switch_build_roles)

  project = google_project.ops.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.kill_switch_build.email}"
}

resource "google_project_iam_member" "kill_switch_build_source" {
  project = google_project.ops.project_id
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:${google_service_account.kill_switch_build.email}"

  condition {
    title       = "function sources only"
    description = "The kill-switch source archive, and the buckets Cloud Functions copies it to."
    expression = join(" || ", [
      for prefix in ["${google_storage_bucket.kill_switch_source.name}/", "gcf-v2-sources-", "gcf-v2-uploads-", "run-sources-"] :
      "resource.name.startsWith('projects/_/buckets/${prefix}')"
    ])
  }
}

# ─── The source archive ────────────────────────────────────────────────────

data "archive_file" "kill_switch_source" {
  type        = "zip"
  source_dir  = "${path.module}/../../services/kill-switch"
  output_path = "${path.module}/.terraform/kill-switch-source.zip"
  # The build runs npm install and tsc (gcp-build) in the cloud.
  excludes = ["node_modules", "dist", "test", ".DS_Store"]
  # The same archive from any machine, so the drift check sees no change.
  output_file_mode = "0644"
}

resource "google_storage_bucket" "kill_switch_source" {
  name     = "${google_project.ops.project_id}-kill-switch-src"
  project  = google_project.ops.project_id
  location = var.region

  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  # Both rules delete archived versions only, never the live source zip, or the
  # drift check would report it gone. Each source change has a new object name,
  # so a replaced zip has no newer version of its own name: the first rule only
  # prunes repeated uploads of one name, and the second deletes a replaced zip,
  # 30 days after Terraform's delete archived it.
  lifecycle_rule {
    condition {
      num_newer_versions = 3
      with_state         = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  lifecycle_rule {
    condition {
      days_since_noncurrent_time = 30
      with_state                 = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.ops]
}

resource "google_storage_bucket_object" "kill_switch_source" {
  name   = "kill-switch-${data.archive_file.kill_switch_source.output_md5}.zip"
  bucket = google_storage_bucket.kill_switch_source.name
  source = data.archive_file.kill_switch_source.output_path
}

# ─── The function ──────────────────────────────────────────────────────────

resource "google_cloudfunctions2_function" "kill_switch" {
  project     = google_project.ops.project_id
  location    = var.region
  name        = "kill-switch"
  description = "Cost kill switch (hosting_design.md 14)"

  build_config {
    runtime         = "nodejs22"
    entry_point     = "killSwitch"
    service_account = google_service_account.kill_switch_build.id
    source {
      storage_source {
        bucket = google_storage_bucket.kill_switch_source.name
        object = google_storage_bucket_object.kill_switch_source.name
      }
    }
  }

  service_config {
    # One instance at most, so it can never fan out and the cost has a ceiling.
    max_instance_count    = var.kill_switch_max_instances
    min_instance_count    = 0
    available_memory      = "256M"
    timeout_seconds       = 120
    ingress_settings      = "ALLOW_INTERNAL_ONLY"
    service_account_email = google_service_account.kill_switch.email
    environment_variables = {
      KILL_SWITCH_CONFIG = jsonencode(local.kill_switch_config)
    }
  }

  event_trigger {
    trigger_region        = var.region
    event_type            = "google.cloud.pubsub.topic.v1.messagePublished"
    pubsub_topic          = google_pubsub_topic.kill_switch.id
    retry_policy          = "RETRY_POLICY_RETRY"
    service_account_email = google_service_account.kill_switch_trigger.email
  }

  depends_on = [
    google_project_iam_member.kill_switch_build,
    google_project_iam_member.kill_switch_build_source,
    google_project_iam_member.kill_switch_trigger_receiver,
    google_project_service.ops,
  ]
}

output "kill_switch_topic" {
  description = "The topic the budgets and usage alerts publish to; the drill publishes test messages here."
  value       = google_pubsub_topic.kill_switch.id
}

output "kill_switch_service_account" {
  description = "The function's own account."
  value       = google_service_account.kill_switch.email
}

output "kill_switch_budget_names" {
  description = "Budget display names, which is how a budget message names its project."
  value       = local.budget_names
}

output "kill_switch_firestore_rules_roles" {
  description = "Custom IAM role names granting the kill switch permission to replace Firestore rules."
  value       = { for env, r in google_project_iam_custom_role.kill_switch_firestore_rules : env => r.name }
}
