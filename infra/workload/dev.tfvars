# The dev environment's public names (hosting_design.md 5, 13.6). Not secret, so
# committed. The project ID and the alert address go in dev.local.tfvars, which
# is git-ignored (README.md).
environment     = "dev"
landing_domain  = "dev.u8g2gl.com"
designer_domain = "design.dev.u8g2gl.com"

# The usage-events image this environment runs. Set it here, not in the local
# file, or the drift check reports the service as one to delete (README.md).
events_image_digest = "sha256:163871085e1c2fa6953e0490dcdd0ec964ead426ff84d8e5e27912b196ebdfc3"

# Beta phase 1 accounts (B2) + V-1 WO1 invite allow-list: dev sign-ups are open
# to invited accounts only (enforced by the account-gate blocking function).
# OAuth client secrets are stored in u8g2gl-dev Secret Manager
# (github-oauth-client-secret, google-oauth-client-secret).
enable_accounts        = true
alert_on_auth_handler  = true
allow_signups          = true
github_oauth_client_id = "Ov23liNbZ0iu511jsy9z"
google_oauth_client_id = "737690576931-rmhb8aa9b0k5v0u6d8ltf53r0jmqfvk0.apps.googleusercontent.com"

# Dev-only invite allow-list blocking function (V-1 WO1).
enable_account_gate          = true
account_gate_image_digest    = "sha256:d37e39af302df38d00ba35d921cad75dafd2884f138d3de62bd69771ddfa024e"
account_gate_audience        = "https://account-gate-ik7n6xuq7q-nw.a.run.app"
account_gate_secret_version  = "1"
enable_account_gate_triggers = true
