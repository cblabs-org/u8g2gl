# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/versions.tf
# Purpose: Pins Terraform and the providers the workload root uses.
#          google-beta is required because the Firebase resources (project,
#          web app, Hosting site, custom domain) exist only in that provider.
#          The exact builds are pinned by .terraform.lock.hcl, which is
#          committed (linux_amd64 for CI, darwin_arm64 for the owner).

terraform {
  required_version = ">= 1.9, < 2.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 6.0"
    }
    # Zips services/events for its build, as the bootstrap does the kill switch.
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
  }

  # Partial configuration: the bucket and the prefix come from
  # backend-<env>.hcl and the command line (README.md), so one root holds
  # one state per environment without Terraform workspaces.
  backend "gcs" {}
}

# No credentials here. The owner's first plan uses application-default
# credentials; CI uses the deploy account through Workload Identity
# Federation (H5). user_project_override makes the Firebase and Monitoring
# APIs bill and authorise against this project, not the caller's own.
provider "google" {
  project               = var.project_id
  region                = var.region
  user_project_override = true
  billing_project       = var.project_id
}

provider "google-beta" {
  project               = var.project_id
  region                = var.region
  user_project_override = true
  billing_project       = var.project_id
}
