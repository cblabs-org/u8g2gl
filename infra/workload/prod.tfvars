# The prod environment's public names (hosting_design.md 5, 13.6). Not secret, so
# committed. The project ID and the alert address go in prod.local.tfvars, which
# is git-ignored (README.md).
environment              = "prod"
landing_domain           = "u8g2gl.com"
landing_redirect_domains = ["www.u8g2gl.com", "u8g2gl.org", "www.u8g2gl.org"]
designer_domain          = "design.u8g2gl.com"
