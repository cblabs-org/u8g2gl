# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/variables_cost.tf
# Purpose: The inputs of cost control (hosting_design.md 14, H1b): Q4's budget
#          figures, the step ratios, the usage-alert thresholds and the kill
#          switch's dry-run switch. Kept apart from variables.tf, which is H1's.

variable "owner_alert_email" {
  description = "Where budget and usage alerts are emailed (a Monitoring email channel). No default and never committed: put it in the git-ignored owner.auto.tfvars."
  type        = string
  sensitive   = true
  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.owner_alert_email))
    error_message = "owner_alert_email must be an email address."
  }
}

variable "monthly_budget_usd" {
  description = "Monthly budget for each workload project (Q4: prod $50, dev $10)."
  type        = map(number)
  default = {
    prod = 50
    dev  = 10
  }
  validation {
    condition     = alltrue([for env in ["prod", "dev"] : try(var.monthly_budget_usd[env] > 0, false)])
    error_message = "monthly_budget_usd needs a positive figure for prod and for dev."
  }
}

variable "budget_currency" {
  description = "Currency of the billing account. A budget's currency must match it."
  type        = string
  default     = "USD"
}

variable "budget_alert_thresholds" {
  description = "Step 1: fractions of the budget at which the owner is emailed (Q4: 50%, 90%, 100%)."
  type        = list(number)
  default     = [0.5, 0.9, 1.0]
}

variable "step_two_ratio" {
  description = "Step 2: the fraction of the budget at which the designer site is disabled (Q4: 120%)."
  type        = number
  default     = 1.2
  validation {
    condition     = var.step_two_ratio > 1
    error_message = "step_two_ratio must exceed 1."
  }
}

variable "step_three_ratio" {
  description = "Step 3: the fraction of the budget at which the project's billing is unlinked (Q4: 200%)."
  type        = number
  default     = 2.0
  validation {
    condition     = var.step_three_ratio > var.step_two_ratio
    error_message = "step_three_ratio must exceed step_two_ratio."
  }
}

variable "usage_thresholds" {
  description = "Step 2 usage alerts, per environment. Hosting bytes sent and function requests are totals over one hour; Storage is bytes stored at the day's peak. The design (Q4) fixes only the budgets, so these are starting figures to tune after a month of real data."
  type = map(object({
    hosting_bytes_per_hour     = number
    storage_bytes              = number
    function_requests_per_hour = number
  }))
  default = {
    prod = {
      hosting_bytes_per_hour     = 26843545600  # 25 GiB an hour, about $3.75 of egress an hour
      storage_bytes              = 107374182400 # 100 GiB
      function_requests_per_hour = 100000
    }
    dev = {
      hosting_bytes_per_hour     = 5368709120  # 5 GiB
      storage_bytes              = 10737418240 # 10 GiB
      function_requests_per_hour = 10000
    }
  }
}

variable "enable_hosting_usage_alert" {
  description = "Whether to create the Hosting bytes-sent usage alert. The metric's delay is undocumented (README, cost control); turn this off if the drill shows it arrives no sooner than the budget."
  type        = bool
  default     = true
}

variable "kill_switch_dry_run" {
  description = "Per environment: when true the kill switch logs what it would do and acts on nothing. On in dev until the owner turns it off."
  type        = map(bool)
  default = {
    prod = false
    dev  = true
  }
}

variable "designer_site_ids" {
  description = "Firebase Hosting site ID of each environment's designer site, which step 2 disables. H2 creates the sites; its IDs must match. Empty means the default, the project ID plus -designer."
  type        = map(string)
  default     = {}
}

variable "kill_switch_max_instances" {
  description = "Maximum instances of the kill-switch function."
  type        = number
  default     = 1
}
