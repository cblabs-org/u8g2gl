# Both Hosting sites and every custom domain exist for each environment
# (hosting_design.md 5, 13.6), and the .org and www names redirect.

mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  project_id  = "u8g2gl-test"
  alert_email = "alerts@example.invalid"
}

run "prod_has_both_sites_and_every_domain" {
  command = apply

  variables {
    environment              = "prod"
    landing_domain           = "u8g2gl.com"
    landing_redirect_domains = ["www.u8g2gl.com", "u8g2gl.org", "www.u8g2gl.org"]
    designer_domain          = "design.u8g2gl.com"
  }

  assert {
    condition     = toset(keys(google_firebase_hosting_site.site)) == toset(["landing", "designer"])
    error_message = "There must be exactly the landing and designer sites."
  }
  assert {
    condition     = google_firebase_hosting_site.site["landing"].site_id == "u8g2gl-test-landing" && google_firebase_hosting_site.site["designer"].site_id == "u8g2gl-test-designer"
    error_message = "Site IDs are the project ID plus the role."
  }
  assert {
    condition     = toset(keys(google_firebase_hosting_custom_domain.domain)) == toset(["u8g2gl.com", "www.u8g2gl.com", "u8g2gl.org", "www.u8g2gl.org", "design.u8g2gl.com"])
    error_message = "Prod must carry all five names."
  }
  assert {
    condition     = alltrue([for d in ["u8g2gl.com", "www.u8g2gl.com", "u8g2gl.org", "www.u8g2gl.org"] : google_firebase_hosting_custom_domain.domain[d].site_id == "u8g2gl-test-landing"])
    error_message = "The landing names, redirects included, belong to the landing site."
  }
  assert {
    condition     = google_firebase_hosting_custom_domain.domain["design.u8g2gl.com"].site_id == "u8g2gl-test-designer"
    error_message = "design.u8g2gl.com belongs to the designer site."
  }
  assert {
    condition     = alltrue([for d in ["www.u8g2gl.com", "u8g2gl.org", "www.u8g2gl.org"] : google_firebase_hosting_custom_domain.domain[d].redirect_target == "u8g2gl.com"])
    error_message = "www and the .org names redirect to u8g2gl.com."
  }
  assert {
    condition     = google_firebase_hosting_custom_domain.domain["u8g2gl.com"].redirect_target == null && google_firebase_hosting_custom_domain.domain["design.u8g2gl.com"].redirect_target == null
    error_message = "The two serving names must not redirect."
  }
  assert {
    condition     = alltrue([for d in values(google_firebase_hosting_custom_domain.domain) : d.wait_dns_verification == false])
    error_message = "No domain may wait for DNS: the records are published by another root."
  }
}

run "dev_has_both_sites_and_its_two_domains" {
  command = apply

  variables {
    environment     = "dev"
    landing_domain  = "dev.u8g2gl.com"
    designer_domain = "design.dev.u8g2gl.com"
  }

  assert {
    condition     = toset(keys(google_firebase_hosting_site.site)) == toset(["landing", "designer"])
    error_message = "Dev has the same two sites."
  }
  assert {
    condition     = toset(keys(google_firebase_hosting_custom_domain.domain)) == toset(["dev.u8g2gl.com", "design.dev.u8g2gl.com"])
    error_message = "Dev carries dev.u8g2gl.com and design.dev.u8g2gl.com only."
  }
  assert {
    condition     = google_firebase_hosting_custom_domain.domain["dev.u8g2gl.com"].site_id == "u8g2gl-test-landing" && google_firebase_hosting_custom_domain.domain["design.dev.u8g2gl.com"].site_id == "u8g2gl-test-designer"
    error_message = "Each dev name is on its own site."
  }
}

run "the_designer_registers_a_web_app" {
  command = apply

  variables {
    environment     = "dev"
    landing_domain  = "dev.u8g2gl.com"
    designer_domain = "design.dev.u8g2gl.com"
  }

  assert {
    condition     = google_firebase_web_app.designer.display_name == "U8G2GL designer (dev)"
    error_message = "The web app is named for its environment."
  }
}

run "an_overlong_project_id_is_refused" {
  command = plan

  variables {
    environment     = "dev"
    project_id      = "u8g2gl-dev-abcdefghijklmnopqrstuvwxyz"
    landing_domain  = "dev.u8g2gl.com"
    designer_domain = "design.dev.u8g2gl.com"
  }

  expect_failures = [var.project_id]
}
