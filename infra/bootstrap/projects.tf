# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/projects.tf
# Purpose: The u8g2gl folder and its three projects (hosting_design.md 13.1,
#          Q18), each linked to billing, with only the APIs each needs.

locals {
  # Project IDs are global (Q18), so a suffix is added when one is taken.
  suffix = var.project_id_suffix == "" ? "" : "-${var.project_id_suffix}"

  project_ids = {
    ops  = "u8g2gl-ops${local.suffix}"
    prod = "u8g2gl-prod${local.suffix}"
    dev  = "u8g2gl-dev${local.suffix}"
  }

  workload_envs = toset(["prod", "dev"])

  # Ops holds what the deploy accounts must never reach: state, DNS, the
  # identity pool, and later the budgets and kill switch (H1b).
  ops_apis = [
    "cloudresourcemanager.googleapis.com",
    "serviceusage.googleapis.com",
    "cloudbilling.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "sts.googleapis.com",
    "dns.googleapis.com",
    "storage.googleapis.com",
    # H1b/B2: cost control (budgets, the topic, alerts, the kill-switch function).
    # firebasehosting, firebaserules and cloudbilling are the APIs the function
    # calls, and a call is billed to and needs the API enabled in the caller's
    # own project.
    "billingbudgets.googleapis.com",
    "pubsub.googleapis.com",
    "monitoring.googleapis.com",
    "cloudfunctions.googleapis.com",
    "run.googleapis.com",
    "cloudbuild.googleapis.com",
    "artifactregistry.googleapis.com",
    "eventarc.googleapis.com",
    "firebasehosting.googleapis.com",
    "firebaserules.googleapis.com",
    "logging.googleapis.com",
  ]

  # The workload layer (H2, H4b, H6, H7) turns these on in the two workload
  # projects. The deploy accounts cannot enable APIs, so the list is complete
  # for the design's 13.1 workload row and H2 amends it if it finds a gap.
  workload_apis = [
    "cloudresourcemanager.googleapis.com",
    "serviceusage.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "firebase.googleapis.com",
    "firebasehosting.googleapis.com",
    "firebaserules.googleapis.com",
    "firebaseappcheck.googleapis.com",
    "identitytoolkit.googleapis.com",
    "firestore.googleapis.com",
    "storage.googleapis.com",
    "run.googleapis.com",
    "cloudfunctions.googleapis.com",
    "cloudbuild.googleapis.com",
    "artifactregistry.googleapis.com",
    "eventarc.googleapis.com",
    "cloudscheduler.googleapis.com",
    "pubsub.googleapis.com",
    "secretmanager.googleapis.com",
    "bigquery.googleapis.com",
    "monitoring.googleapis.com",
    "logging.googleapis.com",
  ]
}

resource "google_folder" "u8g2gl" {
  display_name = var.folder_display_name
  parent       = "organizations/${var.organization_id}"
}

resource "google_project" "ops" {
  project_id          = local.project_ids.ops
  name                = local.project_ids.ops
  folder_id           = google_folder.u8g2gl.name
  billing_account     = var.billing_account_id
  auto_create_network = false
  labels              = { app = "u8g2gl", role = "ops" }
}

resource "google_project" "workload" {
  for_each = local.workload_envs

  project_id          = local.project_ids[each.key]
  name                = local.project_ids[each.key]
  folder_id           = google_folder.u8g2gl.name
  billing_account     = var.billing_account_id
  auto_create_network = false
  labels              = { app = "u8g2gl", role = each.key }
}

resource "google_project_service" "ops" {
  for_each = toset(local.ops_apis)

  project            = google_project.ops.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_project_service" "workload" {
  for_each = {
    for pair in setproduct(tolist(local.workload_envs), local.workload_apis) :
    "${pair[0]}/${pair[1]}" => { env = pair[0], api = pair[1] }
  }

  project            = google_project.workload[each.value.env].project_id
  service            = each.value.api
  disable_on_destroy = false
}
