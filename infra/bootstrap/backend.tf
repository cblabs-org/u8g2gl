# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/backend.tf
# Purpose: Configures the remote GCS Terraform state backend for the bootstrap
#          root in the u8g2gl-ops project (hosting_design.md 13.2).

terraform {
  backend "gcs" {
    bucket = "u8g2gl-ops-tfstate"
    prefix = "bootstrap"
  }
}
