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

# Beta phase 1 accounts (B2): prod sign-ups open. OAuth client secrets are
# stored in u8g2gl-prod Secret Manager (github-oauth-client-secret,
# google-oauth-client-secret).
enable_accounts        = true
alert_on_auth_handler  = true
allow_signups          = true
github_oauth_client_id = "Ov23licex5LWuzzGzKNG"
google_oauth_client_id = "725751311210-cqtqf5itkujrpktmusettgjrd1l6offg.apps.googleusercontent.com"
