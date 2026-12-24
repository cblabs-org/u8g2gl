# Project IDs are global (Q18), so the suffix must reach every one of them.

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

run "no_suffix" {
  command = apply

  assert {
    condition     = google_project.ops.project_id == "u8g2gl-ops" && google_project.workload["prod"].project_id == "u8g2gl-prod" && google_project.workload["dev"].project_id == "u8g2gl-dev"
    error_message = "Plain IDs expected with no suffix."
  }
}

run "a_suffix_changes_every_project_id" {
  command = apply

  variables {
    project_id_suffix = "x7k2"
  }

  assert {
    condition     = google_project.ops.project_id == "u8g2gl-ops-x7k2"
    error_message = "ops did not take the suffix."
  }
  assert {
    condition     = google_project.workload["prod"].project_id == "u8g2gl-prod-x7k2" && google_project.workload["dev"].project_id == "u8g2gl-dev-x7k2"
    error_message = "A workload project did not take the suffix."
  }
  assert {
    condition     = alltrue([for id in values(output.project_ids) : endswith(id, "-x7k2")])
    error_message = "The project_ids output must carry the suffix on every project."
  }
  assert {
    condition     = google_storage_bucket.state.name == "u8g2gl-ops-x7k2-tfstate"
    error_message = "The state bucket name follows the ops project ID."
  }
}

run "a_bad_suffix_is_refused" {
  command = plan

  variables {
    project_id_suffix = "Bad_Suffix"
  }

  expect_failures = [var.project_id_suffix]
}
