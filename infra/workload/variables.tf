# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/variables.tf
# Purpose: Everything the root takes as input. Nothing is read from the
#          bootstrap state (hosting_design.md 11.2 forbids the deploy account
#          that): the owner copies bootstrap's outputs here (README.md).

variable "environment" {
  description = "dev or prod. Decides which bootstrap DNS input names the outputs use."
  type        = string
  validation {
    condition     = contains(["dev", "prod"], var.environment)
    error_message = "environment must be dev or prod."
  }
}

variable "project_id" {
  description = "This environment's workload project ID, with its suffix: bootstrap output project_ids."
  type        = string
  validation {
    # Hosting site IDs are at most 30 characters and get a -designer suffix.
    condition     = can(regex("^[a-z][a-z0-9-]{4,20}[a-z0-9]$", var.project_id))
    error_message = "project_id must be 6 to 22 lower-case letters, digits or hyphens, because the Hosting site IDs built from it are limited to 30 characters."
  }
}

variable "region" {
  description = "Region for everything that has one (Q10)."
  type        = string
  default     = "europe-west2"
}

variable "landing_domain" {
  description = "The landing site's own address: u8g2gl.com in prod, dev.u8g2gl.com in dev."
  type        = string
}

variable "landing_redirect_domains" {
  description = "Further names on the landing site that redirect to landing_domain: www and the .org pair in prod, none in dev (5)."
  type        = list(string)
  default     = []
}

variable "designer_domain" {
  description = "The designer's address: design.u8g2gl.com in prod, design.dev.u8g2gl.com in dev."
  type        = string
}

variable "primary_domain" {
  description = "Bootstrap's primary Cloud DNS zone, used to place the records Firebase asks for. Must equal the bootstrap value."
  type        = string
  default     = "u8g2gl.com"
}

variable "secondary_domain" {
  description = "Bootstrap's secondary Cloud DNS zone. Must equal the bootstrap value."
  type        = string
  default     = "u8g2gl.org"
}

variable "alert_email" {
  description = "Where uptime alerts go. The owner's own address: never committed (README.md says where it lives)."
  type        = string
  sensitive   = true
  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email must be an email address."
  }
}

variable "alerts_enabled" {
  description = "Whether the uptime alert policy is on. Turn it off until DNS points at Hosting and the first site has been deployed, or it fires on the default 404 page."
  type        = bool
  default     = true
}

variable "alert_on_auth_handler" {
  description = "Whether a failing sign-in handler check raises the alert. Off until H6 configures Identity Platform: until then Hosting has no handler to answer."
  type        = bool
  default     = false
}

variable "events_public_grant" {
  description = "Whether to let anyone call the usage-events service by granting allUsers its invoker role, which a Hosting rewrite needs. Set it to false only if an organisation policy refuses the grant (README.md, \"If the public grant is refused\")."
  type        = bool
  default     = true
}

variable "events_image_digest" {
  description = "Immutable sha256:... digest of the built events container image in this project's Artifact Registry. Empty until the first image is pushed."
  type        = string
  default     = ""
  validation {
    condition     = can(regex("^(sha256:[0-9a-f]{64})?$", var.events_image_digest))
    error_message = "events_image_digest must be sha256:<64 lowercase hex chars>, or empty."
  }
}

variable "analytics_export_dataset" {
  description = "The BigQuery dataset Google Analytics exports to, analytics_<property ID>, in this project and region. Empty until the export exists; naming it turns on the job that removes identifiers after 13 months."
  type        = string
  default     = ""
  validation {
    condition     = can(regex("^(analytics_[0-9]+)?$", var.analytics_export_dataset))
    error_message = "analytics_export_dataset must be analytics_ and the property's number, or empty."
  }
}

# ─── Accounts and Firestore (B2) ───────────────────────────────────────────

variable "enable_accounts" {
  description = "Enables Identity Platform (GitHub + Google only), the Firestore (default) database in London, scheduled backups, and Firestore security rules. Keep false until the environment's OAuth apps and Secret Manager secrets exist."
  type        = bool
  default     = false
}

variable "allow_signups" {
  description = "Whether new users may create accounts. When false, Identity Platform sets disabled_user_signup = true while keeping disabled_user_deletion = false so existing users can still sign in and delete their own accounts."
  type        = bool
  default     = true
}

variable "github_oauth_client_id" {
  description = "Public Client ID of this environment's GitHub OAuth App. Empty skips configuring the GitHub IdP."
  type        = string
  default     = ""
}

variable "google_oauth_client_id" {
  description = "Public Client ID of this environment's Google Web OAuth client. Empty skips configuring the Google IdP."
  type        = string
  default     = ""
}

variable "github_oauth_secret_id" {
  description = "Secret Manager secret ID in this project holding the GitHub OAuth App client secret."
  type        = string
  default     = "github-oauth-client-secret"
}

variable "google_oauth_secret_id" {
  description = "Secret Manager secret ID in this project holding the Google Web OAuth client secret."
  type        = string
  default     = "google-oauth-client-secret"
}

variable "firestore_daily_backup_retention" {
  description = "Retention duration for daily Firestore backups (seconds, e.g. 604800s = 7 days)."
  type        = string
  default     = "604800s"
  validation {
    condition     = can(regex("^[0-9]+s$", var.firestore_daily_backup_retention))
    error_message = "firestore_daily_backup_retention must be a duration in seconds ending in 's' (e.g. 604800s)."
  }
}

variable "firestore_weekly_backup_retention" {
  description = "Retention duration for weekly Firestore backups (seconds, e.g. 2419200s = 28 days / 4 weeks; max 14 weeks = 8467200s)."
  type        = string
  default     = "2419200s"
  validation {
    condition     = can(regex("^[0-9]+s$", var.firestore_weekly_backup_retention))
    error_message = "firestore_weekly_backup_retention must be a duration in seconds ending in 's' (e.g. 2419200s)."
  }
}

# ─── Account gate allow-list (V-1 WO1, dev only) ───────────────────────────

variable "enable_account_gate" {
  description = "Dev only: creates the account-gate service accounts, Artifact Registry repo, Secret Manager secret container, and least-privilege IAM (Stage A). Ignored on prod."
  type        = bool
  default     = false
}

variable "enable_account_gate_triggers" {
  description = "Dev only: registers beforeCreate and beforeSignIn blocking functions pointing at account_gate_audience (Stage C). Keep false until the service logs 'account gate listening' with no bad-list error. Ignored on prod."
  type        = bool
  default     = false
}

variable "account_gate_image_digest" {
  description = "Dev only: immutable sha256:... digest of the built account-gate container image (Stage B). Empty leaves the Cloud Run service undeployed."
  type        = string
  default     = ""
  validation {
    condition     = can(regex("^(sha256:[0-9a-f]{64})?$", var.account_gate_image_digest))
    error_message = "account_gate_image_digest must be sha256:<64 lowercase hex chars>, or empty."
  }
}

variable "account_gate_audience" {
  description = "Dev only: exact https:// Cloud Run URL for GATE_AUDIENCE and both blocking-function triggers (no path, no trailing slash)."
  type        = string
  default     = ""
  validation {
    condition     = can(regex("^(https://[^/]+)?$", var.account_gate_audience))
    error_message = "account_gate_audience must be empty or an https:// origin with no path and no trailing slash."
  }
}

variable "account_gate_secret_id" {
  description = "Dev only: Secret Manager secret ID holding the invite allow-list (one Google email or github:<id> per line)."
  type        = string
  default     = "account-gate-allowed"
}

variable "account_gate_secret_version" {
  description = "Dev only: pinned numeric Secret Manager version for GATE_ALLOWED so updating the list rolls out explicitly via a new revision."
  type        = string
  default     = "1"
  validation {
    condition     = can(regex("^[1-9][0-9]*$", var.account_gate_secret_version))
    error_message = "account_gate_secret_version must be a positive integer version number (e.g. \"1\")."
  }
}

variable "account_gate_public_grant" {
  description = "Dev only: whether to grant allUsers roles/run.invoker on account-gate so Identity Platform can call it."
  type        = bool
  default     = true
}
