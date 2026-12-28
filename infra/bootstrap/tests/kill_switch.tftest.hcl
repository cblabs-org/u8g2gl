# Offline tests of the kill-switch function and its identity (hosting_design.md
# 14, 11.2): the function's account holds only step 4's roles, nothing on ops,
# and the deploy accounts can touch none of it. Mock providers only.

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


run "the_function_account_holds_only_the_two_permissions_on_each_workload_project" {
  command = apply

  assert {
    condition     = toset(google_project_iam_custom_role.kill_switch_hosting["prod"].permissions) == toset(["firebasehosting.sites.update", "firebasehosting.sites.get", "resourcemanager.projects.get"])
    error_message = "The custom role is: update/read the Hosting site and read the project."
  }
  assert {
    condition     = google_project_iam_member.kill_switch_billing["prod"].role == "roles/billing.projectManager" && google_project_iam_member.kill_switch_billing["dev"].role == "roles/billing.projectManager"
    error_message = "Unlinking billing is the predefined Project Billing Manager role."
  }
  assert {
    condition     = alltrue([for m in concat(values(google_project_iam_member.kill_switch_hosting), values(google_project_iam_member.kill_switch_firestore_rules), values(google_project_iam_member.kill_switch_billing)) : m.member == "serviceAccount:kill-switch@u8g2gl-ops.iam.gserviceaccount.com"])
    error_message = "All kill-switch roles are held by the function's account."
  }
  assert {
    condition     = toset(google_project_iam_custom_role.kill_switch_firestore_rules["dev"].permissions) == toset(["firebaserules.rulesets.create", "firebaserules.rulesets.get", "firebaserules.releases.get", "firebaserules.releases.update"]) && toset(google_project_iam_custom_role.kill_switch_firestore_rules["prod"].permissions) == toset(["firebaserules.rulesets.create", "firebaserules.rulesets.get", "firebaserules.releases.get", "firebaserules.releases.update"])
    error_message = "The Firestore rules role must contain exactly the four create/get/update permissions and nothing wider."
  }
  assert {
    condition     = alltrue([for p in google_project_iam_custom_role.kill_switch_firestore_rules["dev"].permissions : !strcontains(p, "delete")])
    error_message = "The Firestore rules role must not allow deletion."
  }
}

run "the_function_account_has_nothing_on_ops_and_each_binding_stays_in_its_own_project" {
  command = apply

  assert {
    condition     = alltrue([for m in concat(values(google_project_iam_member.kill_switch_hosting), values(google_project_iam_member.kill_switch_firestore_rules), values(google_project_iam_member.kill_switch_billing)) : m.project != "u8g2gl-ops"])
    error_message = "The function must have no role on the ops project."
  }
  assert {
    condition     = google_project_iam_member.kill_switch_hosting["prod"].project == "u8g2gl-prod" && google_project_iam_member.kill_switch_hosting["dev"].project == "u8g2gl-dev" && google_project_iam_member.kill_switch_firestore_rules["prod"].project == "u8g2gl-prod" && google_project_iam_member.kill_switch_firestore_rules["dev"].project == "u8g2gl-dev" && google_project_iam_member.kill_switch_billing["prod"].project == "u8g2gl-prod" && google_project_iam_member.kill_switch_billing["dev"].project == "u8g2gl-dev"
    error_message = "Each environment's roles are on that project only."
  }
  # The trigger and build accounts are separate, so the function's own account
  # stays minimal; the function account is in none of the ops-side bindings.
  assert {
    condition     = google_project_iam_member.kill_switch_trigger_receiver.member != "serviceAccount:kill-switch@u8g2gl-ops.iam.gserviceaccount.com" && alltrue([for m in values(google_project_iam_member.kill_switch_build) : m.member != "serviceAccount:kill-switch@u8g2gl-ops.iam.gserviceaccount.com"]) && google_project_iam_member.kill_switch_build_source.member != "serviceAccount:kill-switch@u8g2gl-ops.iam.gserviceaccount.com" && google_pubsub_topic_iam_member.monitoring_publisher.member != "serviceAccount:kill-switch@u8g2gl-ops.iam.gserviceaccount.com"
    error_message = "No ops-side binding belongs to the function's own account."
  }
  assert {
    condition     = google_project_iam_member.kill_switch_trigger_receiver.role == "roles/eventarc.eventReceiver" && google_cloud_run_service_iam_member.kill_switch_trigger_invoker.role == "roles/run.invoker" && toset(keys(google_project_iam_member.kill_switch_build)) == toset(["roles/logging.logWriter", "roles/artifactregistry.writer"]) && google_project_iam_member.kill_switch_build_source.role == "roles/storage.objectViewer"
    error_message = "The trigger and build accounts hold only their least-privilege roles."
  }
  assert {
    condition     = strcontains(google_project_iam_member.kill_switch_build_source.condition[0].expression, "buckets/u8g2gl-ops-kill-switch-src/") && !strcontains(google_project_iam_member.kill_switch_build_source.condition[0].expression, "tfstate")
    error_message = "The build account may read function sources only, never the Terraform state bucket."
  }
}

run "the_deploy_accounts_cannot_touch_the_budgets_topic_function_or_identity" {
  command = apply

  # Every deploy-account role is bound in a workload project, never in ops, where
  # the budgets, topic, function, its archive and its accounts all live.
  assert {
    condition     = alltrue([for m in values(google_project_iam_member.deploy) : m.project != "u8g2gl-ops"])
    error_message = "A deploy account must hold no role on the ops project."
  }
  # Nothing of H1b's grants anything to a deploy account.
  assert {
    condition = !anytrue([
      for m in concat(
        [google_project_iam_member.kill_switch_trigger_receiver.member, google_project_iam_member.kill_switch_build_source.member],
        [for x in values(google_project_iam_member.kill_switch_build) : x.member],
        [google_cloud_run_service_iam_member.kill_switch_trigger_invoker.member, google_pubsub_topic_iam_member.monitoring_publisher.member],
        [for x in values(google_project_iam_member.kill_switch_hosting) : x.member],
        [for x in values(google_project_iam_member.kill_switch_firestore_rules) : x.member],
        [for x in values(google_project_iam_member.kill_switch_billing) : x.member],
      ) : strcontains(m, "gha-deploy")
    ])
    error_message = "A deploy account appears in a kill-switch binding."
  }
  # Impersonating a deploy account does not let anyone become a kill-switch account, and
  # no deploy account may impersonate one.
  assert {
    condition = !anytrue([
      for m in values(google_service_account_iam_member.deploy_impersonation) :
      contains([google_service_account.kill_switch.id, google_service_account.kill_switch_trigger.id, google_service_account.kill_switch_build.id], m.service_account_id)
    ]) && !contains([google_service_account.kill_switch.id, google_service_account.kill_switch_trigger.id, google_service_account.kill_switch_build.id], google_service_account_iam_member.drift_impersonation.service_account_id)
    error_message = "Only the pool may impersonate deploy accounts, and none of them reaches the kill-switch accounts."
  }
  # The deploy roles that could edit alerts or functions stay on the workload projects only, so the
  # usage alert policies (which live in ops for exactly this reason) are out of their reach.
  assert {
    condition     = google_monitoring_alert_policy.usage["prod/hosting"].project == "u8g2gl-ops" && google_cloudfunctions2_function.kill_switch.project == "u8g2gl-ops" && google_pubsub_topic.kill_switch.project == "u8g2gl-ops" && google_billing_budget.workload["prod"].billing_account == "ABCDEF-123456-ABCDEF"
    error_message = "The alerts, topic and function must be in ops."
  }
}

run "the_function_is_capped_and_runs_as_its_own_account" {
  command = apply

  assert {
    condition     = google_cloudfunctions2_function.kill_switch.service_config[0].max_instance_count == 1 && google_cloudfunctions2_function.kill_switch.service_config[0].min_instance_count == 0
    error_message = "A maximum instance count of one."
  }
  assert {
    condition     = google_cloudfunctions2_function.kill_switch.service_config[0].service_account_email == "kill-switch@u8g2gl-ops.iam.gserviceaccount.com" && google_cloudfunctions2_function.kill_switch.service_config[0].ingress_settings == "ALLOW_INTERNAL_ONLY"
    error_message = "It runs as its own account, reachable only internally."
  }
  assert {
    condition     = google_cloudfunctions2_function.kill_switch.event_trigger[0].pubsub_topic == google_pubsub_topic.kill_switch.id && google_cloudfunctions2_function.kill_switch.event_trigger[0].event_type == "google.cloud.pubsub.topic.v1.messagePublished"
    error_message = "It is triggered by the one topic."
  }
  assert {
    condition     = google_cloudfunctions2_function.kill_switch.build_config[0].runtime == "nodejs22" && google_cloudfunctions2_function.kill_switch.build_config[0].entry_point == "killSwitch"
    error_message = "Built from services/kill-switch/ with its entry point."
  }
}

run "the_functions_configuration_is_the_allow_list" {
  command = apply

  assert {
    condition     = jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).opsProjectId == "u8g2gl-ops"
    error_message = "The function is told which project is ops."
  }
  assert {
    condition     = [for t in jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).targets : t.projectId] == ["u8g2gl-dev", "u8g2gl-prod"]
    error_message = "The allow-list is exactly the two workload projects, never ops."
  }
  assert {
    condition     = [for t in jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).targets : t.dryRun] == [true, false]
    error_message = "Dry run is on in dev and off in prod by default."
  }
  assert {
    condition     = [for t in jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).targets : t.designerSiteId] == ["u8g2gl-dev-designer", "u8g2gl-prod-designer"]
    error_message = "The designer site, never the landing site, is the one disabled."
  }
  assert {
    condition     = [for t in jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).targets : t.budgetName] == ["u8g2gl-dev monthly budget", "u8g2gl-prod monthly budget"]
    error_message = "Budget names must equal the budgets' display names."
  }
  assert {
    condition     = jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).stepTwoRatio == 1.2 && jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).stepThreeRatio == 2
    error_message = "Step 2 at 120% and step 3 at 200%."
  }
}

run "the_source_bucket_keeps_live_objects_and_prunes_archived_versions" {
  command = apply

  assert {
    condition     = google_storage_bucket.kill_switch_source.versioning[0].enabled
    error_message = "The kill-switch source bucket must be versioned."
  }
  assert {
    condition     = alltrue([for r in google_storage_bucket.kill_switch_source.lifecycle_rule : alltrue([for c in r.condition : c.with_state == "ARCHIVED" && c.age == null])])
    error_message = "Lifecycle rules must only prune ARCHIVED versions, never live source archives."
  }
}

run "dry_run_and_site_ids_are_variables" {
  command = apply

  variables {
    kill_switch_dry_run = { prod = true, dev = false }
    designer_site_ids   = { prod = "designer-prod-x" }
  }

  assert {
    condition     = [for t in jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).targets : t.dryRun] == [false, true]
    error_message = "Dry run follows the variable."
  }
  assert {
    condition     = [for t in jsondecode(google_cloudfunctions2_function.kill_switch.service_config[0].environment_variables["KILL_SWITCH_CONFIG"]).targets : t.designerSiteId] == ["u8g2gl-dev-designer", "designer-prod-x"]
    error_message = "A site ID can be overridden per environment."
  }
}
