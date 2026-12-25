# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/bootstrap/dns.tf
# Purpose: One public Cloud DNS zone per domain, in the ops project, with every
#          record hosting_design.md 5 and 13.5 name, and DNSSEC on. The
#          registrar's name servers are pointed here once, by the owner.
#
# Firebase Hosting's addresses and verification records arrive with H2, so
# they are inputs that default to empty; a name with no addresses gets no
# record until they are supplied.

locals {
  zones = {
    primary   = var.primary_domain
    secondary = var.secondary_domain
  }

  primary_dmarc = var.dmarc_rua == "" ? var.dmarc_record : "${var.dmarc_record}; rua=mailto:${var.dmarc_rua}"

  # Every record the design lists, as (zone, name relative to the zone, type).
  # An empty name is the apex.
  base_records = [
    # u8g2gl.com and u8g2gl.org: the landing site (5).
    { zone = "primary", name = "", type = "A", ttl = 300, rrdatas = var.hosting_a_records.landing },
    { zone = "secondary", name = "", type = "A", ttl = 300, rrdatas = var.hosting_a_records.landing },
    # www redirects to the apex of its own domain; Hosting does the redirect.
    { zone = "primary", name = "www", type = "CNAME", ttl = 300, rrdatas = ["${var.primary_domain}."] },
    { zone = "secondary", name = "www", type = "CNAME", ttl = 300, rrdatas = ["${var.secondary_domain}."] },
    # The designer, and the dev environment (Q6).
    { zone = "primary", name = "design", type = "A", ttl = 300, rrdatas = var.hosting_a_records.designer },
    { zone = "primary", name = "dev", type = "A", ttl = 300, rrdatas = var.hosting_a_records.dev_landing },
    { zone = "primary", name = "design.dev", type = "A", ttl = 300, rrdatas = var.hosting_a_records.dev_designer },
    # The Workspace alias (13.5): mail, sender policy, DMARC and verification.
    { zone = "primary", name = "", type = "MX", ttl = 3600, rrdatas = var.workspace_mx_records },
    {
      zone    = "primary", name = "", type = "TXT", ttl = 3600
      rrdatas = [format("\"%s\"", var.spf_record)]
    },
    { zone = "primary", name = "_dmarc", type = "TXT", ttl = 3600, rrdatas = [format("\"%s\"", local.primary_dmarc)] },
    # The secondary domain never sends mail: null SPF and rejecting DMARC.
    { zone = "secondary", name = "", type = "TXT", ttl = 3600, rrdatas = ["\"v=spf1 -all\""] },
    { zone = "secondary", name = "_dmarc", type = "TXT", ttl = 3600, rrdatas = ["\"v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s\""] },
  ]

  extra_records = [for r in values(var.additional_records) : r]

  all_records = [
    for r in concat(local.base_records, local.extra_records) :
    merge(r, { key = "${r.zone}/${r.name == "" ? "@" : r.name}/${r.type}" })
  ]

  # Records sharing a name and type are one record set (an apex can hold only
  # one TXT set), so Firebase's TXT values merge into the Workspace ones.
  dns_records = {
    for key in distinct([for r in local.all_records : r.key]) :
    key => {
      zone    = [for r in local.all_records : r.zone if r.key == key][0]
      name    = [for r in local.all_records : r.name if r.key == key][0]
      type    = [for r in local.all_records : r.type if r.key == key][0]
      ttl     = [for r in local.all_records : r.ttl if r.key == key][0]
      rrdatas = distinct(flatten([for r in local.all_records : r.rrdatas if r.key == key]))
    }
    if length(flatten([for r in local.all_records : r.rrdatas if r.key == key])) > 0
  }
}

resource "google_dns_managed_zone" "zone" {
  for_each = local.zones

  project     = google_project.ops.project_id
  name        = replace(each.value, ".", "-")
  dns_name    = "${each.value}."
  description = "U8G2GL ${each.key} domain"
  visibility  = "public"

  dnssec_config {
    state = "on"
  }

  depends_on = [google_project_service.ops]
}

resource "google_dns_record_set" "record" {
  for_each = local.dns_records

  project      = google_project.ops.project_id
  managed_zone = google_dns_managed_zone.zone[each.value.zone].name
  name         = each.value.name == "" ? google_dns_managed_zone.zone[each.value.zone].dns_name : "${each.value.name}.${google_dns_managed_zone.zone[each.value.zone].dns_name}"
  type         = each.value.type
  ttl          = each.value.ttl
  # Append sensitive Workspace verification TXT here so `for_each` keys stay non-sensitive.
  rrdatas = each.key == "primary/@/TXT" ? distinct(compact(concat(each.value.rrdatas, [var.workspace_verification_txt == "" ? "" : format("\"%s\"", var.workspace_verification_txt)]))) : each.value.rrdatas
}

# The DS record the owner gives each registrar to switch DNSSEC on.
data "google_dns_keys" "zone" {
  for_each = local.zones

  project      = google_project.ops.project_id
  managed_zone = google_dns_managed_zone.zone[each.key].id
}
