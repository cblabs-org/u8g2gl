# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/auth.tf
# Purpose: Identity Platform configuration for beta phase 1 accounts (B2):
#          GitHub and Google sign-in only (no passwords, email links, phone, or
#          anonymous accounts), one account per email address, authorised
#          domains restricted to this environment, and a Terraform toggle to
#          close new sign-ups while keeping self-deletion enabled.
#
# OAuth client secrets are read directly from Google Secret Manager in this
# project (never stored in tfvars or GitHub Secrets). data.secret_data is
# marked sensitive by the provider and wrapped in sensitive() so plans and
# drift logs never print the values.

locals {
  auth_authorized_domains = var.environment == "dev" ? [var.designer_domain, "localhost"] : [var.designer_domain]
}

resource "google_identity_platform_config" "this" {
  count = var.enable_accounts ? 1 : 0

  project                    = var.project_id
  autodelete_anonymous_users = false
  authorized_domains         = local.auth_authorized_domains

  # Server returns multi_tenant { allow_tenants = false } by default; pin it
  # explicitly so Terraform drift checks remain clean.
  multi_tenant {
    allow_tenants = false
  }

  sign_in {
    # One account per email address (hosting_design.md 8.4): prevents silently
    # creating duplicate UIDs when someone signs in with both GitHub and Google.
    allow_duplicate_emails = false

    anonymous {
      enabled = false
    }

    email {
      enabled           = false
      password_required = false
    }

    phone_number {
      enabled = false
    }
  }

  client {
    permissions {
      disabled_user_signup   = !var.allow_signups
      disabled_user_deletion = false
    }
  }

  # Stage C (dev only): register beforeCreate and beforeSignIn once the
  # account-gate service is live and verified listening with no bad-list error.
  dynamic "blocking_functions" {
    for_each = local.account_gate_triggers_enabled ? [1] : []
    content {
      triggers {
        event_type   = "beforeCreate"
        function_uri = var.account_gate_audience
      }

      triggers {
        event_type   = "beforeSignIn"
        function_uri = var.account_gate_audience
      }

      forward_inbound_credentials {
        access_token  = false
        id_token      = false
        refresh_token = false
      }
    }
  }

  depends_on = [
    google_firebase_project.this,
    google_cloud_run_v2_service.account_gate,
    google_cloud_run_v2_service_iam_member.account_gate_public,
  ]
}

data "google_secret_manager_secret_version" "github_oauth_secret" {
  count = var.enable_accounts && var.github_oauth_client_id != "" ? 1 : 0

  project = var.project_id
  secret  = var.github_oauth_secret_id
}

data "google_secret_manager_secret_version" "google_oauth_secret" {
  count = var.enable_accounts && var.google_oauth_client_id != "" ? 1 : 0

  project = var.project_id
  secret  = var.google_oauth_secret_id
}

resource "google_identity_platform_default_supported_idp_config" "github" {
  count = var.enable_accounts && var.github_oauth_client_id != "" ? 1 : 0

  project       = var.project_id
  idp_id        = "github.com"
  enabled       = true
  client_id     = var.github_oauth_client_id
  client_secret = sensitive(trimspace(data.google_secret_manager_secret_version.github_oauth_secret[0].secret_data))

  depends_on = [google_identity_platform_config.this]
}

resource "google_identity_platform_default_supported_idp_config" "google" {
  count = var.enable_accounts && var.google_oauth_client_id != "" ? 1 : 0

  project       = var.project_id
  idp_id        = "google.com"
  enabled       = true
  client_id     = var.google_oauth_client_id
  client_secret = sensitive(trimspace(data.google_secret_manager_secret_version.google_oauth_secret[0].secret_data))

  depends_on = [google_identity_platform_config.this]
}

data "google_firebase_web_app_config" "designer" {
  provider = google-beta
  count    = var.enable_accounts ? 1 : 0

  project    = var.project_id
  web_app_id = google_firebase_web_app.designer.app_id
}
