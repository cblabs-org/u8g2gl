# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/versions.tf
# Purpose: Pins Terraform and the two providers the bootstrap root uses.
#          The exact provider builds are pinned by .terraform.lock.hcl, which
#          is committed (linux_amd64 for CI, darwin_arm64 for the owner).

terraform {
  required_version = ">= 1.9, < 2.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
    github = {
      source  = "integrations/github"
      version = "~> 6.0"
    }
  }
}

# No credentials here. Google uses the owner's application-default
# credentials; GitHub reads GITHUB_TOKEN from the environment at apply time.
provider "google" {
  region = var.region
}

provider "github" {
  owner = var.github_owner
}
