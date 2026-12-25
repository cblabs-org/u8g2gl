# Every record hosting_design.md 5 and 13.5 name exists, DNSSEC is on, and
# the Firebase inputs that arrive with H2 are optional until then.

mock_provider "google" {}
mock_provider "github" {
  mock_data "github_user" {
    defaults = { id = "12345" }
  }
}

# The mock's random values are not valid account names, so name the accounts.
mock_provider "archive" {}

override_resource {
  target = google_service_account.deploy["prod"]
  values = {
    name  = "projects/u8g2gl-prod/serviceAccounts/gha-deploy@u8g2gl-prod.iam.gserviceaccount.com"
    email = "gha-deploy@u8g2gl-prod.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.deploy["dev"]
  values = {
    name  = "projects/u8g2gl-dev/serviceAccounts/gha-deploy@u8g2gl-dev.iam.gserviceaccount.com"
    email = "gha-deploy@u8g2gl-dev.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.drift
  values = {
    name  = "projects/u8g2gl-ops/serviceAccounts/gha-drift@u8g2gl-ops.iam.gserviceaccount.com"
    email = "gha-drift@u8g2gl-ops.iam.gserviceaccount.com"
  }
}

override_resource {
  target = google_service_account.kill_switch
  values = {
    id    = "projects/u8g2gl-ops/serviceAccounts/kill-switch@u8g2gl-ops.iam.gserviceaccount.com"
    name  = "projects/u8g2gl-ops/serviceAccounts/kill-switch@u8g2gl-ops.iam.gserviceaccount.com"
    email = "kill-switch@u8g2gl-ops.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.kill_switch_trigger
  values = {
    id    = "projects/u8g2gl-ops/serviceAccounts/kill-switch-trigger@u8g2gl-ops.iam.gserviceaccount.com"
    name  = "projects/u8g2gl-ops/serviceAccounts/kill-switch-trigger@u8g2gl-ops.iam.gserviceaccount.com"
    email = "kill-switch-trigger@u8g2gl-ops.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.kill_switch_build
  values = {
    id    = "projects/u8g2gl-ops/serviceAccounts/kill-switch-build@u8g2gl-ops.iam.gserviceaccount.com"
    name  = "projects/u8g2gl-ops/serviceAccounts/kill-switch-build@u8g2gl-ops.iam.gserviceaccount.com"
    email = "kill-switch-build@u8g2gl-ops.iam.gserviceaccount.com"
  }
}

variables {
  organization_id       = "123456789012"
  billing_account_id    = "ABCDEF-123456-ABCDEF"
  github_owner          = "example-owner"
  github_repository     = "example-repo"
  github_repository_id  = "111111"
  github_owner_id       = "222222"
  github_reviewer_login = "example-reviewer"
  owner_alert_email     = "owner@example.invalid"
}

run "no_hosting_addresses_yet_still_gives_the_workspace_records" {
  command = apply

  assert {
    condition     = alltrue([for k in ["primary/@/MX", "primary/@/TXT", "primary/_dmarc/TXT", "secondary/@/TXT", "secondary/_dmarc/TXT", "primary/www/CNAME", "secondary/www/CNAME"] : contains(keys(google_dns_record_set.record), k)])
    error_message = "The records that need nothing from Firebase must exist from the first apply."
  }
  assert {
    condition     = contains(google_dns_record_set.record["secondary/@/TXT"].rrdatas, "\"v=spf1 -all\"") && tolist(google_dns_record_set.record["secondary/_dmarc/TXT"].rrdatas) == tolist(["\"v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s\""])
    error_message = "The secondary domain must publish null SPF and rejecting DMARC."
  }
  assert {
    condition     = !contains(keys(google_dns_record_set.record), "primary/@/A")
    error_message = "A name with no addresses must get no record."
  }
}

run "every_listed_record_exists" {
  command = apply

  variables {
    workspace_verification_txt = "google-site-verification=example"
    hosting_a_records = {
      landing      = ["199.36.158.100"]
      designer     = ["199.36.158.100"]
      dev_landing  = ["199.36.158.100"]
      dev_designer = ["199.36.158.100"]
    }
  }

  # Hosting: the apex and www of both domains, design., dev., design.dev.
  assert {
    condition = alltrue([
      for k in [
        "primary/@/A", "secondary/@/A",
        "primary/www/CNAME", "secondary/www/CNAME",
        "primary/design/A", "primary/dev/A", "primary/design.dev/A",
      ] : contains(keys(google_dns_record_set.record), k)
    ])
    error_message = "A Hosting record named in the design is missing."
  }
  # The Workspace alias: MX, SPF, DMARC and verification.
  assert {
    condition     = alltrue([for k in ["primary/@/MX", "primary/@/TXT", "primary/_dmarc/TXT"] : contains(keys(google_dns_record_set.record), k)])
    error_message = "A Workspace record named in the design is missing."
  }
  assert {
    condition     = contains(google_dns_record_set.record["primary/@/TXT"].rrdatas, "\"v=spf1 include:_spf.google.com ~all\"") && contains(google_dns_record_set.record["primary/@/TXT"].rrdatas, "\"google-site-verification=example\"")
    error_message = "The apex TXT must hold both SPF and the verification token."
  }
  assert {
    condition     = startswith(google_dns_record_set.record["primary/_dmarc/TXT"].rrdatas[0], "\"v=DMARC1")
    error_message = "DMARC must be a quoted DMARC1 record."
  }
  assert {
    condition     = google_dns_record_set.record["primary/design.dev/A"].name == "design.dev.u8g2gl.com."
    error_message = "design.dev must sit under the primary zone."
  }
}

run "every_zone_has_dnssec_on_and_belongs_to_ops" {
  command = apply

  assert {
    condition     = toset(keys(google_dns_managed_zone.zone)) == toset(["primary", "secondary"])
    error_message = "One zone per domain."
  }
  assert {
    condition     = alltrue([for z in values(google_dns_managed_zone.zone) : z.dnssec_config[0].state == "on" && z.project == google_project.ops.project_id && z.visibility == "public"])
    error_message = "Zones must be public, in ops, with DNSSEC on."
  }
}

run "dmarc_rua_is_appended_when_set" {
  command = apply

  variables {
    dmarc_rua = "dmarc@u8g2gl.com"
  }

  assert {
    condition     = tolist(google_dns_record_set.record["primary/_dmarc/TXT"].rrdatas) == tolist(["\"v=DMARC1; p=none; rua=mailto:dmarc@u8g2gl.com\""])
    error_message = "Setting dmarc_rua must append '; rua=mailto:<address>' to the primary DMARC record."
  }
}

run "firebase_txt_merges_into_the_apex_set" {
  command = apply

  variables {
    additional_records = {
      firebase_apex = {
        zone    = "primary"
        name    = ""
        type    = "TXT"
        rrdatas = ["\"hosting-site=example\""]
      }
      firebase_challenge = {
        zone    = "primary"
        name    = "_acme-challenge.design"
        type    = "TXT"
        rrdatas = ["\"token\""]
      }
    }
  }

  assert {
    condition     = contains(google_dns_record_set.record["primary/@/TXT"].rrdatas, "\"hosting-site=example\"") && length(google_dns_record_set.record["primary/@/TXT"].rrdatas) == 2
    error_message = "Extra apex TXT values must join the one apex set, not collide with it."
  }
  assert {
    condition     = contains(keys(google_dns_record_set.record), "primary/_acme-challenge.design/TXT")
    error_message = "An additional record was dropped."
  }
}
