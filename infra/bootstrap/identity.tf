# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/identity.tf
# Purpose: Workload Identity Federation for GitHub Actions, the two deploy
#          service accounts and the read-only drift identity (hosting_design.md
#          13.1, 11.2 "A compromised deploy pipeline").
#
# One pool and one provider. Which job may become which account is decided by
# a single computed attribute, attribute.channel, so an account is reachable
# from exactly one kind of run:
#
#   prod  hosting-release.yml at a refs/tags/cli-v* tag, in the production
#         environment
#   dev   hosting-dev.yml at refs/heads/main
#   none  anything else, which no account trusts
#
# Both workflow files are written by H5 and do not exist yet.
#
# The environment is read from the OIDC subject, which for a job that names an
# environment is repo:OWNER/REPO:environment:NAME. A tag run without the
# environment, or a branch run in it, is therefore "none".

locals {
  repo_slug = "${var.github_owner}/${var.github_repository}"

  # prod: this repository's release workflow, run at a release tag, in the
  # production environment. dev: this repository's dev workflow, run on main.
  # job_workflow_ref is OWNER/REPO/PATH@REF, so the file and the ref are
  # checked together; a different workflow file on the same tag or branch is
  # "none".
  channel_expression = join("", [
    "(assertion.job_workflow_ref.startsWith('${local.repo_slug}/${var.release_workflow_path}@${var.release_tag_prefix}')",
    " && assertion.ref.startsWith('${var.release_tag_prefix}')",
    " && assertion.sub.endsWith(':environment:production'))",
    " ? 'prod' : ((assertion.job_workflow_ref == '${local.repo_slug}/${var.dev_workflow_path}@refs/heads/main'",
    " && assertion.ref == 'refs/heads/main') ? 'dev' : 'none')",
  ])

  # Predefined roles, narrower than Editor. Each deploy account holds them on
  # its own project only. README.md says why each is there.
  deploy_roles = [
    "roles/browser",
    "roles/firebase.admin",
    "roles/identityplatform.admin",
    "roles/datastore.owner",
    "roles/storage.admin",
    "roles/run.admin",
    "roles/cloudfunctions.developer",
    "roles/cloudscheduler.admin",
    "roles/pubsub.editor",
    "roles/bigquery.admin",
    "roles/secretmanager.admin",
    "roles/monitoring.editor",
    "roles/logging.configWriter",
    "roles/artifactregistry.writer",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.serviceAccountUser",
  ]

  # The one role that cannot be narrowed by choosing another: a workload root
  # must bind roles to the function accounts it creates. It is limited by an
  # IAM condition to var.deploy_grantable_roles.
  grant_role = "roles/resourcemanager.projectIamAdmin"

  drift_folder_roles = [
    "roles/viewer",
    "roles/iam.securityReviewer",
  ]
}

resource "google_iam_workload_identity_pool" "github" {
  project                   = google_project.ops.project_id
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"

  depends_on = [google_project_service.ops]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  project                            = google_project.ops.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  display_name                       = "GitHub OIDC"

  # Nothing from any other repository is accepted, whatever it claims.
  # The immutable IDs are the real pin: a deleted and recreated name belongs
  # to someone else with different IDs. The name is kept as well.
  attribute_condition = join(" && ", [
    "assertion.repository_id == '${var.github_repository_id}'",
    "assertion.repository_owner_id == '${var.github_owner_id}'",
    "assertion.repository == '${local.repo_slug}'",
  ])

  attribute_mapping = {
    "google.subject"                = "assertion.sub"
    "attribute.repository"          = "assertion.repository"
    "attribute.repository_id"       = "assertion.repository_id"
    "attribute.repository_owner_id" = "assertion.repository_owner_id"
    "attribute.ref"                 = "assertion.ref"
    "attribute.job_workflow_ref"    = "assertion.job_workflow_ref"
    "attribute.channel"             = local.channel_expression
  }

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

# ─── Deploy accounts: one per workload project, living in that project ─────

resource "google_service_account" "deploy" {
  for_each = local.workload_envs

  project      = google_project.workload[each.key].project_id
  account_id   = "gha-deploy"
  display_name = "GitHub Actions deploy (${each.key})"

  depends_on = [google_project_service.workload]
}

locals {
  channel_principal_prefix = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.channel"
}

# dev: main only. prod: release tags in the production environment only.
resource "google_service_account_iam_member" "deploy_impersonation" {
  for_each = local.workload_envs

  service_account_id = google_service_account.deploy[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "${local.channel_principal_prefix}/${each.key}"
}

resource "google_project_iam_member" "deploy" {
  for_each = {
    for pair in setproduct(tolist(local.workload_envs), local.deploy_roles) :
    "${pair[0]}/${pair[1]}" => { env = pair[0], role = pair[1] }
  }

  project = google_project.workload[each.value.env].project_id
  role    = each.value.role
  member  = "serviceAccount:${google_service_account.deploy[each.value.env].email}"
}

resource "google_project_iam_member" "deploy_grant" {
  for_each = local.workload_envs

  project = google_project.workload[each.key].project_id
  role    = local.grant_role
  member  = "serviceAccount:${google_service_account.deploy[each.key].email}"

  condition {
    title       = "grant only the roles the workload needs"
    description = "Stops a deploy account from granting itself Owner."
    expression = format(
      "api.getAttribute('iam.googleapis.com/modifiedGrantsByRole', []).hasOnly([%s])",
      join(", ", [for r in var.deploy_grantable_roles : "'${r}'"]),
    )
  }
}

# ─── Read-only drift identity (13.3) ───────────────────────────────────────

resource "google_service_account" "drift" {
  project      = google_project.ops.project_id
  account_id   = "gha-drift"
  display_name = "Infrastructure drift check (read-only)"

  depends_on = [google_project_service.ops]
}

resource "google_service_account_iam_member" "drift_impersonation" {
  service_account_id = google_service_account.drift.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.job_workflow_ref/${local.repo_slug}/${var.drift_workflow_path}@refs/heads/main"
}

resource "google_folder_iam_member" "drift" {
  for_each = toset(local.drift_folder_roles)

  folder = google_folder.u8g2gl.name
  role   = each.value
  member = "serviceAccount:${google_service_account.drift.email}"
}

# It reads state but never writes it, so it runs plan with -lock=false.
resource "google_storage_bucket_iam_member" "drift_state_reader" {
  bucket = google_storage_bucket.state.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.drift.email}"
}

# H1b: the kill-switch function's identity, with only its two permissions.
# H2: nothing here; the workload root is applied by the deploy accounts above.
