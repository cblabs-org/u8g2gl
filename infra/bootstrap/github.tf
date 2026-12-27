# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/github.tf
# Purpose: The GitHub deployment environments (hosting_design.md 13.5, Q6)
#          and the `main` branch ruleset (`protect-main`).
#          production needs the owner's approval and accepts only release
#          tags; dev has no reviewer and accepts only main. The ruleset
#          requires pull requests with merge commits only, blocks deletion and
#          force-push, and requires the `ci-gate` status check from GitHub
#          Actions. The provider's token is the owner's, read from GITHUB_TOKEN
#          at apply time and never stored.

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

resource "github_repository_ruleset" "main" {
  name        = "protect-main"
  repository  = var.github_repository
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["~DEFAULT_BRANCH"]
      exclude = []
    }
  }

  rules {
    deletion         = true
    non_fast_forward = true

    pull_request {
      allowed_merge_methods             = ["merge"]
      dismiss_stale_reviews_on_push     = false
      require_code_owner_review         = false
      require_last_push_approval        = false
      required_approving_review_count   = 0
      required_review_thread_resolution = false
    }

    required_status_checks {
      strict_required_status_checks_policy = false

      required_check {
        context        = "ci-gate"
        integration_id = 15368
      }
    }
  }
}
