# The prod environment's public names (hosting_design.md 5, 13.6). Not secret, so
# committed. The project ID and the alert address go in prod.local.tfvars, which
# is git-ignored (README.md).
environment              = "prod"
landing_domain           = "u8g2gl.com"
landing_redirect_domains = ["www.u8g2gl.com", "u8g2gl.org", "www.u8g2gl.org"]
designer_domain          = "design.u8g2gl.com"

# The usage-events image this environment runs. Set it here, not in the local
# file, or the drift check reports the service as one to delete (README.md).
events_image_digest = "sha256:452725bbd28f6cbe89a8de42fd09448e329c7318a861b4130e7c366e3c172d2d"
