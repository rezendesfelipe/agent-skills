## Status

Proposed on 2026-11-30 (updated with Q5–Q6 for Entra user inactivity/group counts and 90-day Azure Monitor IaaS/PaaS metrics). **Gate 1 pending**: implementation starts only after the maintainer approves this proposal and answers/confirms `Q1`–`Q6`.

## Context

`azure-waf-review` collects tenant evidence through a deterministic catalog (`plugins/azure-waf-review/skills/azure-waf-review/catalog/*.json`) enforced by:
- `scripts/lib/kql.mjs`: closed table list (`resources`, `resourcecontainers`, `advisorresources`, `securityresources`, `policyresources`, `authorizationresources`, `healthresources`, `servicehealthresources`, `networkresources`, `recoveryservicesresources`), closed operator list (`where`, `project`, `extend`, `summarize`, `join`, `mv-expand`, `order`, `count`), forbidden secret substrings/segments, and `NEVER_PROJECT_TYPES`.
- `catalog/scalar-paths.json`: every projected property path must be explicitly allowlisted as `bool`, `string`, or `number`.
- `catalog/waf-ids.json` & `catalog/azure-waf-controls.json`: every check must map to valid Well-Architected checklist IDs (`SE:01`–`SE:12`, `RE:01`–`RE:10`, `CO:01`–`CO:14`, `OE:01`–`OE:11`, `PE:01`–`PE:12`).
- `catalog/pt-BR.json`: every check ID needs pt-BR title/finding templates for `--lang pt-BR` mapping.

## Candidate Check Expansion

1. **Identity & RBAC (`security.json`):**
   - `SE-IAM-002`: `Contributor` or `User Access Administrator` assigned to `User` principals at subscription or resource group scope (`authorizationresources`, `SE:05`).
   - `SE-IAM-003`: Privileged roles (`Owner`, `Contributor`, `User Access Administrator`) assigned to `ServicePrincipal` at subscription scope (`authorizationresources`, `SE:05`).
   - `SE-IAM-004`: Custom RBAC role definitions with wildcard (`*`) actions (`authorizationresources`, `SE:05`).
   - `SE-IAM-005`: **Group RBAC permissions** — role assignments held by `Group` principals (`principalType == 'Group'` in `authorizationresources`), reporting group `principalId`, role, and scope (`SE:05`).
   - `SE-IAM-006` (Entra optional): **User inactivity (days since last sign-in)** and **group membership counts** for users holding Azure RBAC assignments, read via Microsoft Graph (`https://graph.microsoft.com/v1.0/users`, `memberOf/$count` / `signInActivity`), degrading to `not-verified` with explicit reason if the audit identity lacks Entra `User.Read.All` / `AuditLog.Read.All` (or Entra P1/P2 for `signInActivity`). Never projects user UPN/email/PII beyond redacted object ID or `last4`/hash if `--redact strict` is set.
2. **Unused, Orphaned & Possibly Duplicate Resources (`cost.json`, table `resources`):**
   - `CO-ORP-003`: Unattached network interfaces (`microsoft.network/networkinterfaces` without `properties.virtualMachine`).
   - `CO-ORP-004`: Unassociated network security groups (`microsoft.network/networksecuritygroups` with no subnets and no NICs).
   - `CO-ORP-005`: Empty App Service plans (`microsoft.web/serverfarms` where `properties.numberOfSites == 0`).
   - `CO-ORP-006`: Load Balancers with empty backend address pools.
   - `CO-VM-001`: Deallocated VMs (`PowerState/deallocated`) still retaining disks/IPs.
   - `CO-SNP-001`: Standalone managed snapshots (`microsoft.compute/snapshots`) for cleanup review.
   - `CO-DUP-001`: Possibly duplicate resources (`resources` with matching `(name, type)` across resource groups/subscriptions), with `doesNotProve` noting intentional HA/multi-environment deployments require human confirmation.
3. **Environment Optimization & 90-day Azure Monitor (`reliability.json`, `operations.json`, `performance.json`, `cost.json`):**
   - `RE-ADV-001`: Azure Advisor `HighAvailability` recommendations (`advisorresources`, `RE:05`, `RE:10`).
   - `OE-ADV-001`: Azure Advisor `OperationalExcellence` recommendations (`advisorresources`, `OE:01`, `OE:07`).
   - `CO-STG-001` / `RE-STG-001`: Legacy Storage Account `kind == 'Storage'` (v1) and `Standard_LRS` review checks.
   - `PE-MON-001` & `CO-MON-001`: **90-day Azure Monitor utilization for IaaS and PaaS** (`P90D`, daily `PT1D` aggregation: average and max `Percentage CPU` for VMs/VMSS, `CpuPercentage` / `MemoryPercentage` for App Service Plans, `dtu_consumption_percent` / `cpu_percent` for Azure SQL). Uses existing Azure `Reader` permission (`Microsoft.Insights/metrics/read`) via fixed `az rest --method get` URLs to `management.azure.com`.

## Decisions (Open for Gate 1)

- **Q1 (Azure RBAC group permissions):** Collect `Group` principal RBAC role assignments via `authorizationresources` (`SE-IAM-005`) using the existing Reader + Security Reader identity?
  - *Recommended:* **Yes.** Works out-of-the-box with zero new permissions.
- **Q2 (Duplicate resource check shape):** Emit resource-level rows with ARM `id` for `CO-DUP-001` so `map`, `seal-check`, and `reverify` work without changing the evidence verifier?
  - *Recommended:* **Yes.**
- **Q3 (Deallocated VMs & Snapshots):** Treat `CO-VM-001` and `CO-SNP-001` as findings for human cost-optimization review with clear `doesNotProve` caveats?
  - *Recommended:* **Yes.**
- **Q4 (Advisor coverage):** Add `RE-ADV-001` (`HighAvailability`) and `OE-ADV-001` (`OperationalExcellence`) alongside `CO-ADV-001` and `PE-ADV-001`?
  - *Recommended:* **Yes.**
- **Q5 (Entra ID user inactivity days & group counts):** Azure RBAC `Reader` + `Security Reader` cannot read Entra `signInActivity` (`lastSignInDateTime` requires `AuditLog.Read.All` + `User.Read.All` + Entra P1/P2) or list a user's Entra groups (`GroupMember.Read.All` / `User.Read.All`). Should `SE-IAM-006` use an optional read-only `graph-read` collector step that reports `not-verified` with the missing Entra permission reason when the audit identity only holds Azure RBAC Reader/Security Reader, and projects only redacted/non-PII summaries (objectId hash/last4, `daysSinceLastSignIn`, `groupCount`) when permitted?
  - *Recommended:* **Yes.** Preserves least privilege and fail-closed honesty (`not-verified` instead of silent omission), while unlocking full inactivity & group count data if the user grants read-only Entra permissions to the audit identity.
- **Q6 (90-day Azure Monitor metrics for IaaS and PaaS):** Add a bounded `monitor-metrics` collector kind in `collect.mjs` (using `az rest --method get` against `management.azure.com/.../providers/microsoft.insights/metrics` with `timespan=P90D`, `interval=PT1D`, allowlisted metric names, and `queryBudget` cap) for VMs, VMSS, App Service Plans, and Azure SQL?
  - *Recommended:* **Yes.** Standard Azure Monitor metrics retain 93 days and work with the existing Azure `Reader` role (`Microsoft.Insights/metrics/read`).

## Agent graph

This change expands the catalog and adds bounded read-only `monitor-metrics` / optional `graph-read` collector handlers inside the existing `collect` node; the Level 2 graph nodes and transitions remain unchanged:

```mermaid
flowchart LR
    consent["consent (fixed, user)"] --> plan["plan (fixed)"]
    plan --> collect["collect (fixed: arg, rest-get, monitor-metrics, optional graph-read) --> seal-check (fixed)"]
    collect --> map["map (fixed, pt-BR) + assess (model + verify fixed)"]
    map --> diagram["topology + architecture-diagram (fixed)"]
    diagram --> cap["cap-check (fixed) + reverify (fixed, user if Critical)"]
    cap --> render["render (fixed, --unreviewed)"]
```

- **Why a graph fits:** Collection, sealing, mapping, verification, and rendering are deterministic (`fixed`) nodes; only `assess` is a `model` / `agent` step bounded by `verify` (2 repair cycles max).
- **State:** `waf-review/<run-id>/` (`consent.json`, `run.json`, `collected/manifest.json`, `assessment.json`, `coverage.json`).
- **Human interruptions:** `consent`, `scope-incomplete`, questionnaire answers, `reverify` for Critical findings, report approval.
- **Verifier node:** `waf.mjs seal-check` and `assess.mjs verify` validate every finding against sealed JSONL lines before `render`.

## Risks / Trade-offs

- **Query budget & latency:** Querying 90-day Monitor metrics per IaaS/PaaS resource adds 1 REST call per target resource; `collect` will enforce `queryBudget` and stop cleanly with `not-verified:budget-exhausted` if a large tenant exceeds the budget.
- **Entra PII & permissions:** `signInActivity` and group memberships live in Microsoft Graph, not Azure Resource Manager; without Entra read permissions `SE-IAM-006` will report `not-verified` with an explicit explanation.
- **Live verification:** Exact Resource Graph KQL, Graph API responses, and Monitor API responses will be tested with synthetic fixtures in CI first and verified by the maintainer's manual test M-3 on a real tenant.
