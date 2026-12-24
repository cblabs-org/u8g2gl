# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/github.tf
# Purpose: The GitHub deployment environments (hosting_design.md 13.5, Q6).
#          production needs the owner's approval and accepts only release
#          tags; dev has no reviewer and accepts only main. The provider's
#          token is the owner's, read from GITHUB_TOKEN at apply time and
#          never stored.

data "github_user" "reviewer" {
  username = var.github_reviewer_login
}

resource "github_repository_environment" "production" {
  repository  = var.github_repository
  environment = "production"

  reviewers {
    users = [data.github_user.reviewer.id]
  }

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "production_tags" {
  repository  = var.github_repository
  environment = github_repository_environment.production.environment
  tag_pattern = "cli-v*"
}

resource "github_repository_environment" "dev" {
  repository  = var.github_repository
  environment = "dev"

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "dev_main" {
  repository     = var.github_repository
  environment    = github_repository_environment.dev.environment
  branch_pattern = "main"
}
