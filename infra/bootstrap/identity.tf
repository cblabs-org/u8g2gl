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
# Both are in .github/workflows/.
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

  # What the deploy workflows use and nothing more (H5): each account releases
  # to Hosting, and prod also keeps the release archive. The workload root is
  # applied by the owner with their own credentials, so no role for it is
  # here; a later work order whose workflow needs one adds it. Each account
  # holds them on its own project only. README.md says why each is there.
  deploy_roles = {
    dev  = ["roles/firebasehosting.admin", "roles/run.viewer"]
    prod = ["roles/firebasehosting.admin", "roles/run.viewer"]
  }

  # The release archive (infra/workload/archive.tf): prod may add and read
  # objects in that one bucket, and neither replace nor delete them.
  archive_roles  = ["roles/storage.objectCreator", "roles/storage.objectViewer"]
  archive_bucket = "projects/_/buckets/${local.project_ids.prod}-release-archive"

  # B2: the only Secret Manager secrets the drift identity may read, so
  # infra-drift.yml can plan Identity Platform directly without duplicating
  # OAuth client secrets into GitHub Secrets.
  oauth_secret_names = ["github-oauth-client-secret", "google-oauth-client-secret"]

  drift_folder_roles = [
    "roles/viewer",
    # Viewer lacks resourcemanager.folders.get, which refreshing google_folder.u8g2gl needs.
    "roles/resourcemanager.folderViewer",
    "roles/iam.securityReviewer",
    # The plans name a quota project (user_project_override), and using one
    # needs serviceusage.services.use, which Viewer lacks. It changes nothing.
    "roles/serviceusage.serviceUsageConsumer",
    # Viewer lacks firebaserules.rulesets.get and firebaserules.releases.get,
    # which refreshing google_firebaserules_ruleset and _release needs.
    "roles/firebaserules.viewer",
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
  for_each = merge([
    for env, roles in local.deploy_roles :
    { for role in roles : "${env}/${role}" => { env = env, role = role } }
  ]...)

  project = google_project.workload[each.value.env].project_id
  role    = each.value.role
  member  = "serviceAccount:${google_service_account.deploy[each.value.env].email}"
}

resource "google_project_iam_member" "deploy_archive" {
  for_each = toset(local.archive_roles)

  project = google_project.workload["prod"].project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.deploy["prod"].email}"

  condition {
    title       = "release archive only"
    description = "The one bucket hosting-release.yml writes to and reads."
    # Listing is checked against the bucket, reading and creating against the
    # object's name beneath it.
    expression = "resource.name == '${local.archive_bucket}' || resource.name.startsWith('${local.archive_bucket}/')"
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

# Budgets belong to the billing account, not to any project or folder, so a
# plan cannot read them without this. Viewer on the account reads and changes
# nothing. Granting it needs Billing Account Administrator (README.md).
resource "google_billing_account_iam_member" "drift" {
  billing_account_id = var.billing_account_id
  role               = "roles/billing.viewer"
  member             = "serviceAccount:${google_service_account.drift.email}"
}

# It reads state but never writes it, so it runs plan with -lock=false.
resource "google_storage_bucket_iam_member" "drift_state_reader" {
  bucket = google_storage_bucket.state.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.drift.email}"
}

# Read-only access to the OAuth client secrets in each workload project so
# infra-drift.yml can plan Identity Platform with zero duplicated GitHub Secrets.
resource "google_project_iam_member" "drift_oauth_secrets" {
  for_each = local.workload_envs

  project = google_project.workload[each.key].project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = "serviceAccount:${google_service_account.drift.email}"

  condition {
    title       = "OAuth client secrets only"
    description = "Read-only access to the GitHub and Google OAuth client secrets for Terraform drift plans."
    expression = join(" || ", [
      for name in local.oauth_secret_names :
      "resource.name == 'projects/${google_project.workload[each.key].number}/secrets/${name}' || resource.name.startsWith('projects/${google_project.workload[each.key].number}/secrets/${name}/')"
    ])
  }
}

# Read-only Identity Platform IdP client_secret access so infra-drift.yml can
# compare live OAuth provider secrets against Secret Manager without granting
# identitytoolkit.admin or disabling drift checks on client_secret.
resource "google_project_iam_custom_role" "drift_idp_secret" {
  for_each = local.workload_envs

  project     = google_project.workload[each.key].project_id
  role_id     = "u8g2glDriftIdpSecret"
  title       = "U8G2GL drift: read Identity Platform IdP secrets"
  description = "Read-only firebaseauth.configs.getSecret for Terraform drift plans."
  permissions = ["firebaseauth.configs.getSecret"]

  depends_on = [google_project_service.workload]
}

resource "google_project_iam_member" "drift_idp_secret" {
  for_each = local.workload_envs

  project = google_project.workload[each.key].project_id
  role    = google_project_iam_custom_role.drift_idp_secret[each.key].name
  member  = "serviceAccount:${google_service_account.drift.email}"
}

# H1b: the kill-switch function's identity is in kill_switch.tf.
# H2: nothing here; the owner applies the workload root.
