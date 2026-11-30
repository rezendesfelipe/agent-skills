## Status

Proposed on 2026-11-30. **Gate 1 pending**: implementation starts only after the maintainer approves this proposal and answers/confirms `Q1`–`Q4`.

## Context

`azure-waf-review` collects tenant evidence through a deterministic catalog (`plugins/azure-waf-review/skills/azure-waf-review/catalog/*.json`) enforced by:
- `scripts/lib/kql.mjs`: closed table list (`resources`, `resourcecontainers`, `advisorresources`, `securityresources`, `policyresources`, `authorizationresources`, `healthresources`, `servicehealthresources`, `networkresources`, `recoveryservicesresources`), closed operator list (`where`, `project`, `extend`, `summarize`, `join`, `mv-expand`, `order`, `count`), forbidden secret substrings/segments, and `NEVER_PROJECT_TYPES`.
- `catalog/scalar-paths.json`: every projected property path must be explicitly allowlisted as `bool`, `string`, or `number`.
- `catalog/waf-ids.json` & `catalog/azure-waf-controls.json`: every check must map to valid Well-Architected checklist IDs (`SE:01`–`SE:12`, `RE:01`–`RE:10`, `CO:01`–`CO:14`, `OE:01`–`OE:11`, `PE:01`–`PE:12`) or explain `wafReason`.
- `catalog/pt-BR.json`: every check ID needs pt-BR title/finding templates for `--lang pt-BR` mapping.

## Candidate Check Expansion

1. **Identity & RBAC (`security.json`, table `authorizationresources` / `resources`):**
   - `SE-IAM-002`: `Contributor` or `User Access Administrator` role assigned directly to a `User` principal at subscription or resource group scope (`SE:05`).
   - `SE-IAM-003`: Privileged roles (`Owner`, `Contributor`, `User Access Administrator`) assigned to `ServicePrincipal` at subscription scope (`SE:05`).
   - `SE-IAM-004`: Custom RBAC role definitions with wildcard (`*`) data/control actions (`authorizationresources` `microsoft.authorization/roledefinitions`, `SE:05`).
   - `SE-IAM-005`: Resources supporting Managed Identity without system/user-assigned identity or using legacy access patterns where inspectable via `resources` (`SE:05`, `SE:09`).
2. **Unused, Orphaned & Possibly Duplicate Resources (`cost.json`, table `resources`):**
   - `CO-ORP-003`: Unattached network interfaces (`microsoft.network/networkinterfaces` without `properties.virtualMachine`, `CO:07`, `CO:14`).
   - `CO-ORP-004`: Unassociated network security groups (`microsoft.network/networksecuritygroups` with no subnets and no NICs, `CO:14`, `SE:06`).
   - `CO-ORP-005`: Empty App Service plans (`microsoft.web/serverfarms` where `properties.numberOfSites == 0`, `CO:07`, `CO:12`).
   - `CO-ORP-006`: Load Balancers with empty backend address pools (`CO:07`, `CO:14`).
   - `CO-VM-001`: Deallocated VMs (`PowerState/deallocated`) still retaining disks/IPs (`CO:07`, `CO:12`).
   - `CO-SNP-001`: Standalone managed snapshots (`microsoft.compute/snapshots`) for lifecycle/cleanup review (`CO:10`, `CO:14`).
   - `CO-DUP-001`: Possibly duplicate resources — e.g., `resources` flagged via `summarize` / name+type collision across resource groups or same `(type, location, resourceGroup)` pattern, explicitly marked with `doesNotProve` that duplicates are intentional HA/multi-environment deployments until reviewed by the team (`CO:14`).
3. **Environment Optimization (`reliability.json`, `operations.json`, `performance.json`, `cost.json`):**
   - `RE-ADV-001`: Azure Advisor `HighAvailability` recommendations (`advisorresources`, `RE:05`, `RE:10`).
   - `OE-ADV-001`: Azure Advisor `OperationalExcellence` recommendations (`advisorresources`, `OE:01`, `OE:07`).
   - `CO-STG-001` / `PE-STG-001`: Legacy Storage Account `kind == 'Storage'` (v1) or unoptimized tier/SKU signals (`CO:07`, `PE:03`).
   - `RE-STG-001`: Storage Accounts using `Standard_LRS` in production/critical workloads (`RE:05` — informational/review finding, stating `doesNotProve` that LRS is wrong for non-critical data).

## Decisions (Open for Gate 1)

- **Q1 (Identity scope):** Keep identity checks strictly within Azure RBAC (`authorizationresources` via Resource Graph) using the existing **Reader + Security Reader** identity, rather than adding Microsoft Graph / Entra ID API calls?
  - *Recommended:* **Yes.** Preserves the least-privilege Azure RBAC boundary without requiring Entra Directory Reader permissions. (`SE-Q-001` continues to cover Entra-only controls like MFA/Conditional Access via questionnaire.)
- **Q2 (Duplicate resource check shape):** Should `CO-DUP-001` inspect exact `(name, type)` collisions across resource groups/subscriptions using `summarize` (if `collect.mjs` supports `summarize` row outputs) or project individual resources with a deterministic post-query / KQL grouping?
  - *Recommended:* Verify `collect.mjs` handling of `summarize` rows vs resource-level `id` rows during `apply`; if `collect.mjs` requires an ARM `id` per violation line for `map`/`assess.mjs`/`reverify`, emit resource-level rows joined/filtered to collisions so `seal-check` and `reverify` continue to work without engine changes.
- **Q3 (Deallocated VMs & Snapshots):** Treat `CO-VM-001` (deallocated VMs) and `CO-SNP-001` (snapshots) as findings for human cost-optimization review with clear `doesNotProve` caveats (e.g., intentional DR standby or required backup snapshot)?
  - *Recommended:* **Yes**, consistent with the repository's evidence-only, non-prescriptive style.
- **Q4 (Advisor coverage):** Add `RE-ADV-001` (`HighAvailability`) and `OE-ADV-001` (`OperationalExcellence`) alongside `CO-ADV-001` and `PE-ADV-001`?
  - *Recommended:* **Yes.** Uses the same `advisorresources` table already in `kql.mjs` and `scalar-paths.json`.

## Agent graph

This change modifies only the catalog data consumed by the existing `azure-waf-review` skill and `azure-waf-reviewer` agent; the Level 2 graph nodes and transitions remain unchanged:

```mermaid
flowchart LR
    consent["consent (fixed, user)"] --> plan["plan (fixed)"]
    plan --> collect["collect (fixed, expanded catalog) --> seal-check (fixed)"]
    collect --> map["map (fixed, pt-BR) + assess (model + verify fixed)"]
    map --> diagram["topology + architecture-diagram (fixed)"]
    diagram --> cap["cap-check (fixed) + reverify (fixed, user if Critical)"]
    cap --> render["render (fixed, --unreviewed)"]
```

- **Why a graph fits:** Collection, sealing, mapping, verification, and rendering are deterministic (`fixed`) nodes; only `assess` (writing rationale/impact/likelihood/recommendation from sealed evidence) is a `model` / `agent` step bounded by `verify` (2 repair cycles max).
- **State:** `waf-review/<run-id>/` (`consent.json`, `run.json`, `collected/manifest.json`, `assessment.json`, `coverage.json`).
- **Human interruptions:** `consent`, `scope-incomplete`, questionnaire answers, `reverify` for Critical findings, report approval.
- **Verifier node:** `waf.mjs seal-check` and `assess.mjs verify` validate every finding against sealed JSONL lines before `render`.

## Risks / Trade-offs

- **Query budget:** More checks increase the number of Resource Graph calls per run (2 queries per check: `evaluated` + `violations`), still well within the default `queryBudget` of 6,000, but slightly slower on large tenants.
- **Live Resource Graph behavior:** Exact KQL syntax for `authorizationresources` and `summarize`/`join` against a real tenant will be verified in CI with synthetic fixtures first and confirmed by the maintainer's manual test M-3 on a real tenant.
