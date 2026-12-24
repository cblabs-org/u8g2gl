# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/variables.tf
# Purpose: Every external input of the bootstrap root (hosting_design.md
#          13.5). No real identifier is committed: the owner keeps theirs in a
#          git-ignored *.auto.tfvars file (see README.md).

# ─── Google Cloud ──────────────────────────────────────────────────────────

variable "organization_id" {
  description = "Numeric ID of the Google Cloud organisation that comes with the owner's Workspace."
  type        = string
  validation {
    condition     = can(regex("^[0-9]+$", var.organization_id))
    error_message = "organization_id must be the numeric organisation ID."
  }
}

variable "billing_account_id" {
  description = "Billing account ID (XXXXXX-XXXXXX-XXXXXX). Terraform cannot create one (13.5)."
  type        = string
  validation {
    condition     = can(regex("^[0-9A-F]{6}-[0-9A-F]{6}-[0-9A-F]{6}$", var.billing_account_id))
    error_message = "billing_account_id must look like 0123AB-4567CD-89EF01."
  }
}

variable "region" {
  description = "Region for everything that has one (Q10)."
  type        = string
  default     = "europe-west2"
}

variable "folder_display_name" {
  description = "Display name of the folder that holds the three projects (Q18)."
  type        = string
  default     = "u8g2gl"
}

variable "project_id_suffix" {
  description = "Short suffix added to every project ID, because IDs are global (Q18). Empty for none; lowercase letters and digits, at most 8."
  type        = string
  default     = ""
  validation {
    condition     = can(regex("^[a-z0-9]{0,8}$", var.project_id_suffix))
    error_message = "project_id_suffix must be at most 8 lowercase letters or digits."
  }
}

# ─── GitHub ────────────────────────────────────────────────────────────────

variable "github_owner" {
  description = "GitHub user or organisation that owns the repository."
  type        = string
}

variable "github_repository" {
  description = "Repository name, without the owner."
  type        = string
  default     = "U8G2GL"
}

variable "github_reviewer_login" {
  description = "GitHub login of the owner, the required reviewer of the production environment (Q6)."
  type        = string
}

variable "github_repository_id" {
  description = "The repository's immutable numeric ID. A name can be recreated by someone else; the ID cannot. Find it with: gh api repos/OWNER/REPO --jq '.id'."
  type        = string
  validation {
    condition     = can(regex("^[0-9]+$", var.github_repository_id))
    error_message = "github_repository_id must be the numeric repository ID."
  }
}

variable "github_owner_id" {
  description = "The owner's immutable numeric ID. Find it with: gh api repos/OWNER/REPO --jq '.owner.id'."
  type        = string
  validation {
    condition     = can(regex("^[0-9]+$", var.github_owner_id))
    error_message = "github_owner_id must be the numeric owner ID."
  }
}

variable "release_workflow_path" {
  description = "The only workflow file that may deploy to prod, and only at a release tag. H5 writes it."
  type        = string
  default     = ".github/workflows/hosting-release.yml"
}

variable "dev_workflow_path" {
  description = "The only workflow file that may deploy to dev, and only from main. H5 writes it."
  type        = string
  default     = ".github/workflows/hosting-dev.yml"
}

variable "release_tag_prefix" {
  description = "Git ref prefix a production deploy must come from."
  type        = string
  default     = "refs/tags/cli-v"
}

variable "drift_workflow_path" {
  description = "Workflow file allowed to impersonate the read-only drift identity."
  type        = string
  default     = ".github/workflows/infra-drift.yml"
}

# ─── Domains and DNS ───────────────────────────────────────────────────────

variable "primary_domain" {
  description = "The main domain: landing page, designer, dev names and the Workspace alias."
  type        = string
  default     = "u8g2gl.com"
}

variable "secondary_domain" {
  description = "The second domain, which redirects to the primary."
  type        = string
  default     = "u8g2gl.org"
}

variable "hosting_a_records" {
  description = "Firebase Hosting's A records for each site name. They arrive with H2, so they default to empty and a name with no addresses gets no record."
  type = object({
    landing      = optional(list(string), []) # u8g2gl.com and u8g2gl.org
    designer     = optional(list(string), []) # design.u8g2gl.com
    dev_landing  = optional(list(string), []) # dev.u8g2gl.com
    dev_designer = optional(list(string), []) # design.dev.u8g2gl.com
  })
  default = {}
}

variable "additional_records" {
  description = "Further records, such as Firebase's ownership TXT records, keyed by any unique label. zone is primary or secondary; name is relative to the zone ('' for the apex); the value of a TXT record is already quoted."
  type = map(object({
    zone    = string
    name    = string
    type    = string
    ttl     = optional(number, 300)
    rrdatas = list(string)
  }))
  default = {}
  validation {
    condition     = alltrue([for r in values(var.additional_records) : contains(["primary", "secondary"], r.zone)])
    error_message = "additional_records zone must be primary or secondary."
  }
}

variable "workspace_verification_txt" {
  description = "The Workspace domain-alias verification token, a full TXT value such as google-site-verification=... Empty until the owner has it."
  type        = string
  default     = ""
}

variable "workspace_mx_records" {
  description = "MX records for the Workspace alias (13.5), as 'priority host.' strings."
  type        = list(string)
  default     = ["1 smtp.google.com."]
}

variable "spf_record" {
  description = "SPF for the Workspace alias."
  type        = string
  default     = "v=spf1 include:_spf.google.com ~all"
}

variable "dmarc_record" {
  description = "DMARC for the Workspace alias. Start with p=none and tighten once reports look clean."
  type        = string
  default     = "v=DMARC1; p=none"
}

# ─── Deploy accounts ───────────────────────────────────────────────────────

variable "deploy_grantable_roles" {
  description = "The only roles a deploy account may grant inside its own project. H2 amends this list when a new resource needs another role."
  type        = list(string)
  default = [
    "roles/run.invoker",
    "roles/cloudfunctions.invoker",
    "roles/datastore.user",
    "roles/secretmanager.secretAccessor",
    "roles/storage.objectAdmin",
    "roles/storage.objectViewer",
    "roles/bigquery.dataEditor",
    "roles/bigquery.jobUser",
    "roles/pubsub.publisher",
    "roles/logging.logWriter",
    "roles/monitoring.metricWriter",
  ]
}
