# Partial backend configuration for the prod state. The bucket is bootstrap's
# state_bucket output and is passed on the command line (README.md), so no real
# name is committed:
#   terraform init -backend-config=backend-prod.hcl -backend-config="bucket=<state_bucket>"
prefix = "workload/prod"
