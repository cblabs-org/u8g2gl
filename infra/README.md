# infra/

Terraform for the hosted designer (`docs/hosting_design.md` §13). Two layers, two
runners. Neither is applied by an agent.

| Folder | Layer | Who runs it | What it holds | State |
|---|---|---|---|---|
| [`bootstrap/`](bootstrap/README.md) | Bootstrap | **The owner**, with their own Google and GitHub credentials | The `u8g2gl` folder, the ops, prod and dev projects, the state bucket, Workload Identity Federation, the deploy accounts, Cloud DNS, the GitHub environments. H1b adds budgets, the kill switch and backups | A bucket in the ops project, after a first local run |
| `workload/` (H2, not yet written) | Workload | **CI**, through Workload Identity Federation: dev on every merge to `main`, prod after the owner approves | Firebase, both Hosting sites, Identity Platform, Firestore, Storage, functions, monitoring | One state per environment |

The split is the security boundary. The workload layer is applied by the deploy
accounts the bootstrap creates, and those accounts have roles on **their own project
only**, so a bad deploy cannot reach DNS, the state, the budgets or the kill switch
(`hosting_design.md` §11.2, §13.1).

Both layers are checked offline in CI by the `infra-checks` job: `terraform fmt`,
`validate`, `tflint` and `terraform test` with mock providers. No check touches a real
cloud resource.
