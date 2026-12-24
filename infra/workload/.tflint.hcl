# tflint for the bootstrap root: the core Terraform rules plus the Google
# ruleset. Run `tflint --init` once to fetch the pinned plugin.
plugin "terraform" {
  enabled = true
  preset  = "recommended"
}

plugin "google" {
  enabled = true
  version = "0.41.0"
  source  = "github.com/terraform-linters/tflint-ruleset-google"
}
