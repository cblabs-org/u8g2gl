# infra/

Terraform for the hosted designer (`docs/hosting_design.md` §13). Two layers, two
runners. Neither is applied by an agent.

| Folder | Layer | Who runs it | What it holds | State |
|---|---|---|---|---|
| [`bootstrap/`](bootstrap/README.md) | Bootstrap | **The owner**, with their own Google and GitHub credentials | The `u8g2gl` folder, the ops, prod and dev projects, the state bucket, Workload Identity Federation, the deploy accounts, Cloud DNS, the GitHub environments. H1b adds budgets, the kill switch and backups | A bucket in the ops project, after a first local run |
| [`workload/`](workload/README.md) | Workload | **CI**, through Workload Identity Federation: dev on every merge to `main`, prod after the owner approves. The owner runs the first dev apply | Firebase, both Hosting sites and their domains, the release archive, monitoring. Identity Platform, Firestore, Storage rules and functions arrive with H4b, H6 and H7 | One state per environment, `workload/dev` and `workload/prod` in the state bucket |

The split is the security boundary. The workload layer is applied by the deploy
accounts the bootstrap creates, and those accounts have roles on **their own project
only**, so a bad deploy cannot reach DNS, the state, the budgets or the kill switch
(`hosting_design.md` §11.2, §13.1).

Both layers are checked offline in CI by the `infra-checks` job: `terraform fmt`,
`validate`, `tflint` and `terraform test` with mock providers. No check touches a real
cloud resource.

## The workload layer

`workload/` takes its project ID, region and domain names as variables and reads no
other root's state. Its DNS needs flow to the bootstrap through one output,
`bootstrap_dns_inputs`, which the owner copies into the bootstrap's
`hosting_a_records` and `additional_records` variables
([the hand-over](workload/README.md#the-dns-hand-over-between-the-two-roots)).
`scripts/hosting/generate-firebase-json.mjs` writes the Hosting headers (11.1) that H5
deploys.
