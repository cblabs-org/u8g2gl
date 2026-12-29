# The dev environment's public names (hosting_design.md 5, 13.6). Not secret, so
# committed. The project ID and the alert address go in dev.local.tfvars, which
# is git-ignored (README.md).
environment     = "dev"
landing_domain  = "dev.u8g2gl.com"
designer_domain = "design.dev.u8g2gl.com"

# The usage-events image this environment runs. Set it here, not in the local
# file, or the drift check reports the service as one to delete (README.md).
events_image_digest = "sha256:2281e3f3871223fab251f1f8db51c7d81a19d174ec1c1f76e9e6950092b3dcaa"

# Beta phase 1 accounts (B2): dev sign-ups closed (existing accounts keep
# working). OAuth client secrets are stored in u8g2gl-dev Secret Manager
# (github-oauth-client-secret, google-oauth-client-secret).
enable_accounts        = true
alert_on_auth_handler  = true
allow_signups          = false
github_oauth_client_id = "Ov23liNbZ0iu511jsy9z"
google_oauth_client_id = "737690576931-rmhb8aa9b0k5v0u6d8ltf53r0jmqfvk0.apps.googleusercontent.com"
