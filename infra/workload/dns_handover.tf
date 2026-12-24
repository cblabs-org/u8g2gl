# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: infra/workload/dns_handover.tf
# Purpose: Turns what Firebase Hosting asks for (each custom domain's
#          required_dns_updates) into the two bootstrap variables that publish
#          it: hosting_a_records and additional_records. The owner copies the
#          bootstrap_dns_inputs output into the bootstrap root and re-applies
#          it (README.md). This root never writes DNS: the zones live in the
#          ops project, which the deploy account cannot reach (11.2).
#
# Rules, each for a reason:
#   - A records go to hosting_a_records for the two serving names only. The
#     www and .org redirect names resolve through the bootstrap's own CNAME
#     (www) and the shared landing A records (.org apex), so an A at a www
#     name would collide with that CNAME.
#   - Everything else (TXT ownership, CNAME challenge, AAAA) goes to
#     additional_records, already quoted or dot-terminated as bootstrap wants.
#   - A record Firebase marks REMOVE is dropped, but one it marks NONE (already
#     published) is kept: filtering on ADD would delete a verified record the
#     next time the owner re-applies bootstrap.

locals {
  zone_domains = {
    primary   = var.primary_domain
    secondary = var.secondary_domain
  }

  # Bootstrap's names for the four serving addresses, by environment.
  a_record_keys = var.environment == "prod" ? {
    landing  = "landing"
    designer = "designer"
    } : {
    landing  = "dev_landing"
    designer = "dev_designer"
  }

  required_records = flatten([
    for domain, d in google_firebase_hosting_custom_domain.domain : [
      for u in d.required_dns_updates : [
        for want in u.desired : [
          for r in want.records : {
            domain = domain
            fqdn   = trimsuffix(r.domain_name, ".")
            type   = r.type
            rdata  = r.rdata
            action = r.required_action
          } if r.required_action != "REMOVE"
        ]
      ]
    ]
  ])

  # The zone and the name inside it, for each record.
  placed_records = [
    for r in local.required_records : merge(r, {
      zone = (r.fqdn == var.secondary_domain || endswith(r.fqdn, ".${var.secondary_domain}")) ? "secondary" : "primary"
    })
  ]

  serving_names = {
    landing  = var.landing_domain
    designer = var.designer_domain
  }

  hosting_a_records = {
    for role, name in local.serving_names :
    local.a_record_keys[role] => distinct([
      for r in local.placed_records : r.rdata if r.type == "A" && r.fqdn == name
    ])
  }

  additional_records = {
    for r in local.placed_records :
    "firebase-${substr(sha256("${r.fqdn}/${r.type}/${r.rdata}"), 0, 12)}" => {
      zone = r.zone
      name = r.fqdn == local.zone_domains[r.zone] ? "" : trimsuffix(r.fqdn, ".${local.zone_domains[r.zone]}")
      type = r.type
      ttl  = 300
      rrdatas = [
        r.type == "TXT" ? (startswith(r.rdata, "\"") ? r.rdata : format("\"%s\"", r.rdata)) :
        r.type == "CNAME" ? (endswith(r.rdata, ".") ? r.rdata : "${r.rdata}.") :
        r.rdata
      ]
    } if r.type != "A"
  }
}
