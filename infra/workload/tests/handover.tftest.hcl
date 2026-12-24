# What Firebase asks for becomes bootstrap's hosting_a_records and
# additional_records (README.md, "The DNS hand-over"). The mock supplies the
# required_dns_updates a real apply would return.

mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  project_id  = "u8g2gl-test"
  alert_email = "alerts@example.invalid"
}

override_resource {
  target = google_firebase_hosting_custom_domain.domain["u8g2gl.com"]
  values = {
    required_dns_updates = [{
      check_time = "2026-12-24T00:00:00Z"
      discovered = []
      desired = [{
        domain_name = "u8g2gl.com"
        records = [
          { domain_name = "u8g2gl.com.", type = "A", rdata = "199.36.158.100", required_action = "ADD" },
          { domain_name = "u8g2gl.com.", type = "TXT", rdata = "hosting-site=u8g2gl-test-landing", required_action = "ADD" },
          { domain_name = "u8g2gl.com.", type = "A", rdata = "199.36.158.101", required_action = "REMOVE" },
        ]
      }]
    }]
  }
}

override_resource {
  target = google_firebase_hosting_custom_domain.domain["u8g2gl.org"]
  values = {
    required_dns_updates = [{
      check_time = "2026-12-24T00:00:00Z"
      discovered = []
      desired = [{
        domain_name = "u8g2gl.org"
        records = [
          { domain_name = "u8g2gl.org", type = "A", rdata = "199.36.158.100", required_action = "ADD" },
          { domain_name = "u8g2gl.org", type = "TXT", rdata = "hosting-site=u8g2gl-test-landing", required_action = "NONE" },
        ]
      }]
    }]
  }
}

override_resource {
  target = google_firebase_hosting_custom_domain.domain["design.u8g2gl.com"]
  values = {
    required_dns_updates = [{
      check_time = "2026-12-24T00:00:00Z"
      discovered = []
      desired = [{
        domain_name = "design.u8g2gl.com"
        records = [
          { domain_name = "design.u8g2gl.com", type = "A", rdata = "199.36.158.100", required_action = "ADD" },
          { domain_name = "_acme-challenge.design.u8g2gl.com", type = "CNAME", rdata = "abc.authorize.certificatemanager.goog", required_action = "ADD" },
        ]
      }]
    }]
  }
}

override_resource {
  target = google_firebase_hosting_custom_domain.domain["www.u8g2gl.com"]
  values = {
    required_dns_updates = [{
      check_time = "2026-12-24T00:00:00Z"
      discovered = []
      desired = [{
        domain_name = "www.u8g2gl.com"
        records = [
          { domain_name = "www.u8g2gl.com", type = "A", rdata = "199.36.158.100", required_action = "ADD" },
        ]
      }]
    }]
  }
}

run "prod_records_land_under_bootstrap_names_in_the_right_zone" {
  command = apply

  variables {
    environment              = "prod"
    landing_domain           = "u8g2gl.com"
    landing_redirect_domains = ["www.u8g2gl.com", "u8g2gl.org"]
    designer_domain          = "design.u8g2gl.com"
  }

  assert {
    condition     = jsonencode(output.bootstrap_dns_inputs.hosting_a_records) == jsonencode({ landing = ["199.36.158.100"], designer = ["199.36.158.100"] })
    error_message = "A records for the two serving names, under bootstrap's prod keys; a REMOVE and a www A are left out."
  }
  assert {
    condition     = length([for r in values(output.bootstrap_dns_inputs.additional_records) : r if r.type == "TXT" && r.zone == "primary" && r.name == "" && r.rrdatas == ["\"hosting-site=u8g2gl-test-landing\""]]) == 1
    error_message = "The apex TXT is quoted and placed at the primary zone's apex."
  }
  assert {
    condition     = length([for r in values(output.bootstrap_dns_inputs.additional_records) : r if r.type == "TXT" && r.zone == "secondary" && r.name == ""]) == 1
    error_message = "A record Firebase marks NONE is kept, in the secondary zone."
  }
  assert {
    condition     = length([for r in values(output.bootstrap_dns_inputs.additional_records) : r if r.type == "CNAME" && r.name == "_acme-challenge.design" && r.rrdatas == ["abc.authorize.certificatemanager.goog."]]) == 1
    error_message = "A CNAME challenge is relative to its zone and dot-terminated."
  }
  assert {
    condition     = length([for r in values(output.bootstrap_dns_inputs.additional_records) : r if r.type == "A"]) == 0
    error_message = "No A record may go through additional_records."
  }
}

run "dev_uses_bootstrap_dev_keys" {
  command = apply

  variables {
    environment     = "dev"
    landing_domain  = "dev.u8g2gl.com"
    designer_domain = "design.dev.u8g2gl.com"
  }

  assert {
    condition     = toset(keys(output.bootstrap_dns_inputs.hosting_a_records)) == toset(["dev_designer", "dev_landing"])
    error_message = "Dev answers under dev_landing and dev_designer."
  }
}
