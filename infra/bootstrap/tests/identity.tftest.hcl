# Offline tests of the deploy identities (hosting_design.md 11.2, 13.1).
# Mock providers only: nothing here reaches Google or GitHub.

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

run "each_account_trusts_exactly_one_channel" {
  command = apply

  assert {
    condition     = endswith(google_service_account_iam_member.deploy_impersonation["prod"].member, "/attribute.channel/prod")
    error_message = "prod must be impersonable only by the prod channel."
  }
  assert {
    condition     = endswith(google_service_account_iam_member.deploy_impersonation["dev"].member, "/attribute.channel/dev")
    error_message = "dev must be impersonable only by the dev channel."
  }
  assert {
    condition     = google_service_account_iam_member.deploy_impersonation["prod"].role == "roles/iam.workloadIdentityUser" && google_service_account_iam_member.deploy_impersonation["dev"].role == "roles/iam.workloadIdentityUser"
    error_message = "Impersonation must be the only access the pool gets."
  }
}

# The channel is computed by the provider's mapping, which only Google can
# evaluate, so these tests pin its exact text. Each refusal below is a
# property of that text: the only arm that yields a channel names exactly one
# workflow file, at exactly one kind of ref.

run "prod_is_one_workflow_at_a_release_tag_in_the_production_environment" {
  command = apply

  assert {
    condition = google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"] == join("", [
      "(assertion.job_workflow_ref.startsWith('example-owner/example-repo/.github/workflows/hosting-release.yml@refs/tags/cli-v')",
      " && assertion.ref.startsWith('refs/tags/cli-v')",
      " && assertion.sub.endsWith(':environment:production'))",
      " ? 'prod' : ((assertion.job_workflow_ref == 'example-owner/example-repo/.github/workflows/hosting-dev.yml@refs/heads/main'",
      " && assertion.ref == 'refs/heads/main') ? 'dev' : 'none')",
    ])
    error_message = "The channel mapping changed: prod must be hosting-release.yml at a cli-v tag in production, dev hosting-dev.yml on main, else none."
  }
}

run "prod_from_another_workflow_on_a_release_tag_is_refused" {
  command = apply

  # Another file (say ci.yml) on a cli-v tag in production: its
  # job_workflow_ref cannot start with the release workflow's path, so the
  # prod arm is false, and it is not the dev workflow, so the result is none.
  assert {
    condition     = !strcontains(google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"], "ci.yml") && length(regexall("\\? 'prod'", google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"])) == 1 && length(regexall("startsWith\\('example-owner/example-repo/\\.github/workflows/hosting-release\\.yml@refs/tags/cli-v'\\)", google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"])) == 1
    error_message = "prod must be reachable only through the release workflow file."
  }
  # The binding trusts the prod channel only.
  assert {
    condition     = endswith(google_service_account_iam_member.deploy_impersonation["prod"].member, "/attribute.channel/prod")
    error_message = "The prod account must trust only the prod channel."
  }
}

run "dev_from_another_workflow_on_main_is_refused" {
  command = apply

  assert {
    condition     = strcontains(google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"], "assertion.job_workflow_ref == 'example-owner/example-repo/.github/workflows/hosting-dev.yml@refs/heads/main'")
    error_message = "dev must be exactly the dev workflow at main, an equality that no other file satisfies."
  }
  assert {
    condition     = endswith(google_service_account_iam_member.deploy_impersonation["dev"].member, "/attribute.channel/dev")
    error_message = "The dev account must trust only the dev channel."
  }
}

run "dev_workflow_on_a_release_tag_cannot_reach_prod_or_dev" {
  command = apply

  # hosting-dev.yml on a tag: not the release workflow (prod arm false) and
  # its ref is not refs/heads/main with an exact equality (dev arm false).
  assert {
    condition     = !strcontains(google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"], "hosting-dev.yml@refs/tags")
    error_message = "The dev workflow must never match a tag."
  }
}

run "the_workflow_files_are_inputs_and_flow_into_the_mapping" {
  command = apply

  variables {
    release_workflow_path = ".github/workflows/other-release.yml"
    dev_workflow_path     = ".github/workflows/other-dev.yml"
  }

  assert {
    condition     = strcontains(google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"], "other-release.yml@refs/tags/cli-v") && strcontains(google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"], "other-dev.yml@refs/heads/main") && !strcontains(google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.channel"], "hosting-")
    error_message = "The workflow paths must come from the variables."
  }
}

run "a_wrong_repository_or_owner_id_is_refused" {
  command = apply

  # The provider accepts a token only if all three equalities hold, so a
  # repository or owner with other IDs (a recreated or renamed repository,
  # a lookalike owner) fails the condition even if the name matches.
  assert {
    condition     = google_iam_workload_identity_pool_provider.github.attribute_condition == "assertion.repository_id == '111111' && assertion.repository_owner_id == '222222' && assertion.repository == 'example-owner/example-repo'"
    error_message = "The provider must be pinned to the repository and owner IDs, and the name."
  }
  assert {
    condition     = google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.repository_id"] == "assertion.repository_id" && google_iam_workload_identity_pool_provider.github.attribute_mapping["attribute.repository_owner_id"] == "assertion.repository_owner_id"
    error_message = "Both IDs must be mapped into attributes."
  }
}

run "different_ids_change_the_condition" {
  command = apply

  variables {
    github_repository_id = "999"
    github_owner_id      = "888"
  }

  assert {
    condition     = strcontains(google_iam_workload_identity_pool_provider.github.attribute_condition, "assertion.repository_id == '999'") && strcontains(google_iam_workload_identity_pool_provider.github.attribute_condition, "assertion.repository_owner_id == '888'") && !strcontains(google_iam_workload_identity_pool_provider.github.attribute_condition, "111111")
    error_message = "The condition must follow the variables."
  }
}

run "a_non_numeric_id_is_refused" {
  command = plan

  variables {
    github_repository_id = "U8G2GL"
  }

  expect_failures = [var.github_repository_id]
}

run "no_deploy_account_holds_a_role_above_its_own_project" {
  command = apply

  # Project-level roles stay in the account's own project...
  assert {
    condition     = alltrue([for k, b in google_project_iam_member.deploy : b.project == google_project.workload[split("/", k)[0]].project_id])
    error_message = "A deploy role was bound outside its own workload project."
  }
  # ...never on ops...
  assert {
    condition     = alltrue([for b in values(google_project_iam_member.deploy) : b.project != google_project.ops.project_id])
    error_message = "A deploy account holds a role on the ops project."
  }
  # ...each account holds roles only in its own project...
  assert {
    condition     = alltrue([for k, b in google_project_iam_member.deploy : endswith(b.member, google_service_account.deploy[split("/", k)[0]].email)])
    error_message = "A deploy role was granted to the other environment's account."
  }
  # ...and the only folder bindings belong to the read-only drift account.
  assert {
    condition     = alltrue([for b in values(google_folder_iam_member.drift) : b.member == "serviceAccount:${google_service_account.drift.email}"])
    error_message = "A folder role is held by an account other than the drift identity."
  }
  assert {
    condition     = alltrue([for b in values(google_folder_iam_member.drift) : contains(["roles/viewer", "roles/resourcemanager.folderViewer", "roles/iam.securityReviewer", "roles/serviceusage.serviceUsageConsumer", "roles/firebaserules.viewer"], b.role)])
    error_message = "The drift identity must stay read-only."
  }
}

run "no_deploy_role_is_editor_or_owner" {
  command = apply

  assert {
    condition     = alltrue([for b in values(google_project_iam_member.deploy) : !contains(["roles/owner", "roles/editor"], b.role)])
    error_message = "A deploy account holds a primitive role."
  }
}

run "no_deploy_account_can_grant_roles" {
  command = apply

  # Nothing a deploy account holds lets it change IAM, so it cannot widen
  # its own access, such as to delete from the release archive.
  assert {
    condition = alltrue([for b in concat(values(google_project_iam_member.deploy), values(google_project_iam_member.deploy_archive)) :
      !strcontains(lower(b.role), "iam") && !strcontains(lower(b.role), "admin") || b.role == "roles/firebasehosting.admin"
    ])
    error_message = "A deploy account holds a role that can grant roles, or an admin role beyond Hosting."
  }
}

run "the_drift_account_can_plan_and_change_nothing" {
  command = apply

  assert {
    condition     = toset(keys(google_folder_iam_member.drift)) == toset(["roles/viewer", "roles/resourcemanager.folderViewer", "roles/iam.securityReviewer", "roles/serviceusage.serviceUsageConsumer", "roles/firebaserules.viewer"])
    error_message = "The drift identity's folder roles changed."
  }
  assert {
    condition     = google_billing_account_iam_member.drift.role == "roles/billing.viewer" && google_billing_account_iam_member.drift.billing_account_id == "ABCDEF-123456-ABCDEF" && google_billing_account_iam_member.drift.member == "serviceAccount:${google_service_account.drift.email}"
    error_message = "The drift identity must read the billing account's budgets, as a viewer only."
  }
  assert {
    condition     = toset(keys(google_project_iam_member.drift_oauth_secrets)) == toset(["dev", "prod"])
    error_message = "The drift identity gets OAuth secret read access on both workload projects."
  }
  assert {
    condition = alltrue([for k, b in google_project_iam_member.drift_oauth_secrets :
      b.role == "roles/secretmanager.secretAccessor" &&
      b.member == "serviceAccount:${google_service_account.drift.email}" &&
      b.project == google_project.workload[k].project_id &&
      strcontains(b.condition[0].expression, "secrets/github-oauth-client-secret") &&
      strcontains(b.condition[0].expression, "secrets/google-oauth-client-secret")
    ])
    error_message = "OAuth secret access must be conditioned strictly to github-oauth-client-secret and google-oauth-client-secret."
  }
  assert {
    condition     = toset(keys(google_project_iam_custom_role.drift_idp_secret)) == toset(["dev", "prod"])
    error_message = "The drift IdP secret reader custom role must exist on both dev and prod."
  }
  assert {
    condition = alltrue([for k, r in google_project_iam_custom_role.drift_idp_secret :
      r.role_id == "u8g2glDriftIdpSecret" &&
      toset(r.permissions) == toset(["firebaseauth.configs.getSecret"])
    ])
    error_message = "u8g2glDriftIdpSecret must hold only firebaseauth.configs.getSecret."
  }
  assert {
    condition = toset(keys(google_project_iam_member.drift_idp_secret)) == toset(["dev", "prod"]) && alltrue([for k, b in google_project_iam_member.drift_idp_secret :
      b.project == google_project.workload[k].project_id &&
      b.member == "serviceAccount:${google_service_account.drift.email}" &&
      b.role == google_project_iam_custom_role.drift_idp_secret[k].name
    ])
    error_message = "u8g2glDriftIdpSecret must be bound only to gha-drift on dev and prod."
  }
}

run "the_drift_account_is_reachable_only_from_its_own_workflow" {
  command = apply

  assert {
    condition     = strcontains(google_service_account_iam_member.drift_impersonation.member, "attribute.job_workflow_ref/example-owner/example-repo/.github/workflows/infra-drift.yml@refs/heads/main")
    error_message = "The drift account must be bound to its one workflow on main."
  }
}

# H5: the roles are what the workflows use, exactly. Adding one means changing
# this list, on purpose.
run "each_deploy_account_holds_only_what_its_workflow_uses" {
  command = apply

  assert {
    condition = toset(keys(google_project_iam_member.deploy)) == toset([
      "dev/roles/firebasehosting.admin",
      "dev/roles/run.viewer",
      "prod/roles/firebasehosting.admin",
      "prod/roles/run.viewer",
    ])
    error_message = "A deploy account's project roles changed: each holds Hosting admin, reads Cloud Run, and nothing else."
  }
  assert {
    condition     = toset([for b in values(google_project_iam_member.deploy_archive) : b.role]) == toset(["roles/storage.objectCreator", "roles/storage.objectViewer"])
    error_message = "prod may create and read archive objects, and nothing that replaces or deletes them."
  }
  assert {
    condition = alltrue([for b in values(google_project_iam_member.deploy_archive) :
      b.project == google_project.workload["prod"].project_id && b.member == "serviceAccount:${google_service_account.deploy["prod"].email}"
    ])
    error_message = "Only the prod account, in the prod project, reaches the release archive."
  }
  assert {
    condition = alltrue([for b in values(google_project_iam_member.deploy_archive) :
      b.condition[0].expression == "resource.name == 'projects/_/buckets/u8g2gl-prod-release-archive' || resource.name.startsWith('projects/_/buckets/u8g2gl-prod-release-archive/')"
    ])
    error_message = "The archive roles must be limited to the release archive bucket."
  }
}
