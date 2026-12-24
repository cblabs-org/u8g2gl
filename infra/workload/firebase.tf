# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/firebase.tf
# Purpose: The Firebase project on the workload project, its web app, the two
#          Hosting sites and every custom domain (hosting_design.md 5, Q1).
#
# Site IDs are unique across all of Firebase, so a bare "landing" would very
# likely be taken. They are the project ID plus the role. H5 reads them from
# the hosting_site_ids output and generates firebase.json with them.

locals {
  site_ids = {
    landing  = "${var.project_id}-landing"
    designer = "${var.project_id}-designer"
  }

  # One entry per name Hosting must answer for. redirect_target is null for a
  # name that serves content and the landing domain for one that redirects.
  custom_domains = merge(
    { (var.landing_domain) = { site = "landing", redirect_target = null } },
    { for d in var.landing_redirect_domains : d => { site = "landing", redirect_target = var.landing_domain } },
    { (var.designer_domain) = { site = "designer", redirect_target = null } },
  )
}

resource "google_firebase_project" "this" {
  provider = google-beta
  project  = var.project_id
}

resource "google_firebase_web_app" "designer" {
  provider     = google-beta
  project      = google_firebase_project.this.project
  display_name = "U8G2GL designer (${var.environment})"
}

resource "google_firebase_hosting_site" "site" {
  provider = google-beta
  for_each = local.site_ids

  project = google_firebase_project.this.project
  site_id = each.value
  # Only the designer's web app is registered. Hosting needs no app.
  app_id = each.key == "designer" ? google_firebase_web_app.designer.app_id : null
}

resource "google_firebase_hosting_custom_domain" "domain" {
  provider = google-beta
  for_each = local.custom_domains

  project       = google_firebase_project.this.project
  site_id       = google_firebase_hosting_site.site[each.value.site].site_id
  custom_domain = each.key

  redirect_target = each.value.redirect_target
  # The records Firebase asks for are only known after the domain exists, and
  # they are published by the bootstrap root, so waiting here would deadlock
  # the first apply. The README's hand-over is the order.
  wait_dns_verification = false
}
