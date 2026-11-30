## Status

**Proposed (Gate 1 pending)** on 2026-11-30. Requested by the maintainer after the first real-tenant evaluation showed that the initial 26-check catalog of `azure-waf-review` produced thin reports lacking identity/RBAC depth, unused or possibly duplicate resource detection, and environment optimization recommendations. Nothing is implemented yet; this proposal touches only `openspec/changes/expand-azure-waf-review-catalog/`.

## Why

The initial catalog shipped in `plugins/azure-waf-review/skills/azure-waf-review/catalog/` contains 26 checks (10 Security, 4 Reliability, 6 Cost, 3 Operations, 3 Performance). While sufficient to validate the sealed collector pipeline, a real-tenant consultancy review exposed three concrete gaps:

1. **Identity & RBAC management (`security.json`):** only 2 items exist (`SE-IAM-001` for `Owner` at subscription scope, and `SE-Q-001` as a manual questionnaire prompt for Microsoft Entra ID). Excess `Contributor` / `User Access Administrator` assignments, privileged Service Principals, and overly permissive custom roles (`*` actions) in `authorizationresources` are not collected.
2. **Unused, orphaned, and possibly duplicate resources (`cost.json`):** only 2 orphan checks exist (`CO-ORP-001` unattached managed disks, `CO-ORP-002` unassociated public IPs). Unattached NICs, unassociated NSGs, empty App Service plans, Load Balancers with empty backend pools, deallocated VMs, snapshots, and potentially duplicate resources (e.g., identical name+type across scopes or same type+location+resourceGroup patterns) are missed.
3. **Environment optimization (`cost.json`, `performance.json`, `reliability.json`, `operations.json`):** Advisor is queried only for Cost (`CO-ADV-001`) and Performance (`PE-ADV-001`), missing Advisor HighAvailability (`Reliability`) and OperationalExcellence recommendations, legacy/unmanaged disk or StorageV1 SKUs, and actionable consolidation signals.

Expanding the fixed catalog closes these gaps deterministically within the existing **Reader + Security Reader** identity boundary, without widening permissions or adding secret-bearing projections.

## What Changes

- **Expand `catalog/security.json`** with read-only RBAC/identity checks over `authorizationresources` (and `resources` for Managed Identity / RBAC posture where safe), keeping all `NEVER_PROJECT_TYPES` and `scalar-paths.json` rules intact.
- **Expand `catalog/cost.json`** with orphaned/unused resource checks (`CO-ORP-*` / `CO-VM-*` / `CO-SNP-*`) and a deterministic heuristic check for possibly duplicate resources (`CO-DUP-001`, clearly labeled as a candidate for human verification, never auto-deleted).
- **Expand `catalog/reliability.json`, `catalog/operations.json`, and `catalog/performance.json`** with Advisor `HighAvailability` / `OperationalExcellence` checks and environment optimization checks (e.g., legacy/classic/unmanaged resource SKUs, missing lifecycle/autoscaling signals).
- **Update `catalog/scalar-paths.json` and `catalog/pt-BR.json`** for any new scalar paths and Portuguese (`pt-BR`) finding templates/recommendations.
- **Update synthetic fixtures and tests** (`test/fixtures/contoso-exemplo/`, `catalog.test.mjs`, `review2.test.mjs`, and KQL/scalar-path tests) to cover every new check.

## Non-goals

- Adding Microsoft Graph API calls or Entra ID directory permissions (the audit identity remains strictly Azure RBAC **Reader + Security Reader**).
- Changing the sealed collector architecture (`waf.mjs`), `consent.mjs` stages, or `guard-lib.mjs` command allowlists.
- Auto-remediation or deleting/modifying any tenant resource.
- Changing `package.json` or `plugin.json` versions (handled at Gate 2).

## Impact

- `plugins/azure-waf-review/skills/azure-waf-review/catalog/` (`security.json`, `cost.json`, `reliability.json`, `operations.json`, `performance.json`, `scalar-paths.json`, `pt-BR.json`)
- `plugins/azure-waf-review/skills/azure-waf-review/test/` and `test/fixtures/contoso-exemplo/`
- `plugins/azure-waf-review/skills/azure-waf-review/references/prompts.md` (only if example counts or tips change; `SKILL.md` budget stays within 2500 tokens)

## Open Questions for Gate 1

Recorded in `design.md` (`Q1`–`Q4`) for maintainer approval before implementation.
