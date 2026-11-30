## Status

**Proposed (Gate 1 pending)** on 2026-11-30 (updated with maintainer additions for Entra user inactivity / group permissions and 90-day Azure Monitor IaaS/PaaS utilization). Requested by the maintainer after the first real-tenant evaluation showed that the initial 26-check catalog of `azure-waf-review` produced thin reports lacking identity/RBAC depth, unused or possibly duplicate resource detection, and environment optimization recommendations. Nothing is implemented yet; this proposal touches only `openspec/changes/expand-azure-waf-review-catalog/`.

## Why

The initial catalog shipped in `plugins/azure-waf-review/skills/azure-waf-review/catalog/` contains 26 checks (10 Security, 4 Reliability, 6 Cost, 3 Operations, 3 Performance). While sufficient to validate the sealed collector pipeline, a real-tenant consultancy review exposed three concrete gaps:

1. **Identity & RBAC management (`security.json`):** only 2 items exist (`SE-IAM-001` for `Owner` at subscription scope, and `SE-Q-001` as a manual questionnaire prompt for Microsoft Entra ID). Excess `Contributor` / `User Access Administrator` assignments, privileged Service Principals, custom roles (`*` actions), **group RBAC permissions**, **user group counts**, and **days since last user sign-in** are not reported.
2. **Unused, orphaned, and possibly duplicate resources (`cost.json`):** only 2 orphan checks exist (`CO-ORP-001` unattached managed disks, `CO-ORP-002` unassociated public IPs). Unattached NICs, unassociated NSGs, empty App Service plans, Load Balancers with empty backend pools, deallocated VMs, snapshots, and potentially duplicate resources are missed.
3. **Environment optimization (`cost.json`, `performance.json`, `reliability.json`, `operations.json`):** Advisor is queried only for Cost (`CO-ADV-001`) and Performance (`PE-ADV-001`), missing Advisor HighAvailability (`Reliability`) and OperationalExcellence recommendations, legacy/unmanaged resource SKUs, and **90-day Azure Monitor utilization** for IaaS and PaaS resources (e.g., VMs, VMSS, App Service Plans, Azure SQL).

## What Changes

- **Expand `catalog/security.json` (Identity & RBAC):**
  - Azure RBAC checks over `authorizationresources` (within Reader + Security Reader): `Contributor` / `User Access Administrator` on `User` principals, privileged `ServicePrincipal` assignments, wildcard custom roles, and **RBAC permissions assigned to `Group` principals**.
  - Optional read-only Microsoft Graph checks (gated by Entra permission check, failing gracefully to `not-verified` with reason when the identity lacks Entra directory/audit read permissions): **days since last sign-in** (`signInActivity.lastSignInDateTime`) for users holding Azure RBAC assignments, and **group membership counts**.
- **Expand `catalog/cost.json` (Unused, Orphaned & Duplicate Resources):**
  - Orphaned/unused resource checks (`CO-ORP-003`..`CO-ORP-006`, `CO-VM-001`, `CO-SNP-001`) and candidate duplicate resource detection (`CO-DUP-001`, labeled for human confirmation).
- **Expand `catalog/reliability.json`, `catalog/operations.json`, `catalog/performance.json`, and `catalog/cost.json` (Environment Optimization & 90-day Azure Monitor):**
  - Advisor `HighAvailability` (`RE-ADV-001`) and `OperationalExcellence` (`OE-ADV-001`), plus legacy Storage SKUs (`CO-STG-001`, `RE-STG-001`).
  - **90-day Azure Monitor utilization** (`PE-MON-001` / `CO-MON-001`) for IaaS (VMs, VMSS) and PaaS (App Service Plans, Azure SQL) via a bounded, read-only `monitor-metrics` collector source (`https://management.azure.com/{resourceId}/providers/microsoft.insights/metrics`, `timespan=P90D`, Reader-compatible).
- **Update `catalog/scalar-paths.json`, `catalog/pt-BR.json`, `catalog/check.schema.json`, `scripts/lib/collect.mjs` (if `monitor-metrics` / `graph-read` kinds are approved), fixtures, and tests.**

## Non-goals

- Requiring Entra ID Global Admin or write permissions (any Entra read remains strictly read-only and optional, degrading to `not-verified` if the audit identity only holds Azure Reader + Security Reader).
- Auto-remediation or deleting/modifying any tenant resource.
- Changing `consent.mjs` stages or `guard-lib.mjs` command allowlists.
- Changing `package.json` or `plugin.json` versions (handled at Gate 2).

## Impact

- `plugins/azure-waf-review/skills/azure-waf-review/catalog/` (`security.json`, `cost.json`, `reliability.json`, `operations.json`, `performance.json`, `scalar-paths.json`, `pt-BR.json`, `check.schema.json`)
- `plugins/azure-waf-review/skills/azure-waf-review/scripts/lib/` (`collect.mjs`, `catalog.mjs` if new read-only collector kinds `monitor-metrics` / `graph-read` are approved in Q5–Q6)
- `plugins/azure-waf-review/skills/azure-waf-review/test/` and `test/fixtures/contoso-exemplo/`

## Open Questions for Gate 1

Recorded in `design.md` (`Q1`–`Q6`) for maintainer approval before implementation.
