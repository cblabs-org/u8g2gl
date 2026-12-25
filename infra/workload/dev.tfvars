# The dev environment's public names (hosting_design.md 5, 13.6). Not secret, so
# committed. The project ID and the alert address go in dev.local.tfvars, which
# is git-ignored (README.md).
environment     = "dev"
landing_domain  = "dev.u8g2gl.com"
designer_domain = "design.dev.u8g2gl.com"

# The usage-events image this environment runs. Set it here, not in the local
# file, or the drift check reports the service as one to delete (README.md).
events_image_digest = "sha256:cc9a3a0f161bf8cd536c66eb87bd21ec05853d8ba4099c7f009a79c82544ae85"
