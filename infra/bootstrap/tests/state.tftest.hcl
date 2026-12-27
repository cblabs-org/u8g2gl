# The state bucket (hosting_design.md 13.2) and the environments (13.1).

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

run "the_state_bucket_is_versioned_and_not_public" {
  command = apply

  assert {
    condition     = google_storage_bucket.state.versioning[0].enabled
    error_message = "The state bucket must be versioned."
  }
  assert {
    condition     = google_storage_bucket.state.public_access_prevention == "enforced"
    error_message = "The state bucket must prevent public access."
  }
  assert {
    condition     = google_storage_bucket.state.uniform_bucket_level_access
    error_message = "The state bucket must use uniform access."
  }
  assert {
    condition     = length(google_storage_bucket.state.encryption) == 0
    error_message = "The state bucket must use Google-managed encryption."
  }
  assert {
    condition     = google_storage_bucket.state.project == google_project.ops.project_id && google_storage_bucket.state.location == "europe-west2"
    error_message = "The state bucket belongs in the ops project, in the default region."
  }
}

run "three_projects_in_one_folder_each_billed" {
  command = apply

  assert {
    condition     = google_project.ops.folder_id == google_folder.u8g2gl.name && alltrue([for p in values(google_project.workload) : p.folder_id == google_folder.u8g2gl.name])
    error_message = "Every project belongs in the u8g2gl folder."
  }
  assert {
    condition     = google_project.ops.billing_account == "ABCDEF-123456-ABCDEF" && alltrue([for p in values(google_project.workload) : p.billing_account == "ABCDEF-123456-ABCDEF"])
    error_message = "Every project is linked to the billing account."
  }
  assert {
    condition     = toset(keys(output.project_ids)) == toset(["ops", "prod", "dev"])
    error_message = "The projects are ops, prod and dev."
  }
  assert {
    condition     = output.project_ids.ops == "u8g2gl-ops" && output.project_ids.prod == "u8g2gl-prod" && output.project_ids.dev == "u8g2gl-dev"
    error_message = "Without a suffix the IDs are the plain names."
  }
}

run "the_deploy_accounts_cannot_enable_apis_so_the_workload_ones_are_on" {
  command = apply

  assert {
    condition     = contains([for s in values(google_project_service.workload) : s.service], "firebasehosting.googleapis.com")
    error_message = "The workload projects need Firebase Hosting enabled."
  }
  assert {
    # firebasehosting is the one exception: the kill-switch function calls it as
    # an ops account, and a call needs the API enabled in the caller's project
    # (H1b, kill_switch.tf). Enabling an API creates nothing.
    condition     = length(setintersection(toset([for s in values(google_project_service.ops) : s.service]), toset(["firebaserules.googleapis.com", "firebaseappcheck.googleapis.com", "identitytoolkit.googleapis.com", "firestore.googleapis.com", "firebase.googleapis.com"]))) == 0
    error_message = "Ops must not get workload APIs."
  }
}

run "github_environments" {
  command = apply

  assert {
    condition     = length(github_repository_environment.production.reviewers[0].users) == 1
    error_message = "production needs the owner as required reviewer."
  }
  assert {
    condition     = github_repository_environment_deployment_policy.production_tags.tag_pattern == "cli-v*"
    error_message = "production accepts only cli-v* tags."
  }
  assert {
    condition     = length(github_repository_environment.dev.reviewers) == 0 && github_repository_environment_deployment_policy.dev_main.branch_pattern == "main"
    error_message = "dev has no reviewer and accepts only main."
  }
}

run "github_main_ruleset" {
  command = apply

  assert {
    condition     = github_repository_ruleset.main.target == "branch" && github_repository_ruleset.main.enforcement == "active"
    error_message = "protect-main must be an active branch ruleset."
  }
  assert {
    condition     = contains(github_repository_ruleset.main.conditions[0].ref_name[0].include, "~DEFAULT_BRANCH")
    error_message = "protect-main must target the default branch."
  }
  assert {
    condition     = github_repository_ruleset.main.rules[0].deletion && github_repository_ruleset.main.rules[0].non_fast_forward
    error_message = "protect-main must block deletion and force-push."
  }
  assert {
    condition     = github_repository_ruleset.main.rules[0].pull_request[0].required_approving_review_count == 0
    error_message = "protect-main must not require a second reviewer for a solo owner."
  }
  assert {
    condition     = tolist(github_repository_ruleset.main.rules[0].pull_request[0].allowed_merge_methods) == tolist(["merge"])
    error_message = "protect-main must allow merge commits only."
  }
  assert {
    condition     = one([for c in github_repository_ruleset.main.rules[0].required_status_checks[0].required_check : c.context]) == "ci-gate"
    error_message = "protect-main must require the ci-gate status check."
  }
  assert {
    condition     = length(github_repository_ruleset.main.bypass_actors) == 0
    error_message = "protect-main must have no bypass actors."
  }
}
