## Status

**Gate 1 approved** on 2026-11-30 ("Ja crie e ja implemente" in session).

## Context & Design Decisions

All 16 new rules reuse existing collector kinds (`arg`, `rest-get`, `monitor-metrics`, `questionnaire`) with zero new transport mechanisms, zero `az-read.json` changes, and zero secret-bearing projections:

1. **Security (`SE`):**
   - `SE-DEF-003`: `securityresources` `microsoft.security/securescores` where `todouble(properties.score.percentage) < 0.7` (`SE:10`).
   - `SE-POL-001`: `policyresources` `microsoft.policyinsights/policystates` where `tostring(properties.complianceState) =~ 'NonCompliant'` (`SE:01`, `SE:08`).
   - `SE-MI-001`: `resources` (`microsoft.compute/virtualmachines`, `microsoft.datafactory/factories`, `microsoft.containerregistry/registries`) where `isnull(identity.type) or tostring(identity.type) =~ 'None'` (`SE:05`, `SE:09`).
2. **Reliability (`RE`):**
   - `RE-NET-001`: `resources` `microsoft.network/virtualnetworks` where `tostring(properties.virtualNetworkPeerings) contains 'Disconnected'` (`RE:05`).
   - `RE-SH-001`: `servicehealthresources` `microsoft.resourcehealth/events` where `tostring(properties.status) =~ 'Active'` (`RE:10`).
   - `RE-ASR-001`: `recoveryservicesresources` `microsoft.recoveryservices/vaults/replicationfabrics/replicationprotectioncontainers/replicationprotecteditems` where `tostring(properties.replicationHealth) !~ 'Normal'` (`RE:09`).
3. **Cost Optimization / FinOps (`CO`):**
   - `CO-AHB-001`: `resources` `microsoft.compute/virtualmachines` where `tostring(properties.storageProfile.osDisk.osType) =~ 'Windows' and isempty(properties.licenseType)` (`CO:05`, `CO:07`).
   - `CO-PRK-001`: `resources` `microsoft.compute/virtualmachines` left-joined with `microsoft.devtestlab/schedules` (`CO:08`, `CO:12`) — VMs without an auto-shutdown schedule (noting production 24x7 VMs are intentional in `doesNotProve`).
   - `CO-BUD-001`: `rest-get` `https://management.azure.com/subscriptions/{subscriptionId}/providers/Microsoft.Consumption/budgets?api-version=2023-11-01` (`violationWhen: "empty-value"`, `CO:04`).
   - `CO-FIN-001`: `rest-get` `https://management.azure.com/subscriptions/{subscriptionId}/providers/Microsoft.CostManagement/exports?api-version=2023-08-01` (`violationWhen: "empty-value"`, `CO:03`).
4. **Operational Excellence (`OE`):**
   - `OE-MON-001`: `resources` `microsoft.operationalinsights/workspaces` where `toint(properties.retentionInDays) < 30` (`OE:07`).
   - `OE-ALT-001`: `rest-get` `https://management.azure.com/subscriptions/{subscriptionId}/providers/Microsoft.Insights/metricAlerts?api-version=2018-03-01` (`violationWhen: "empty-value"`, `OE:07`, `OE:08`).
   - `OE-TAG-001`: `resources` where `isnull(tags['owner']) or isnull(tags['environment'])` (`OE:01`, `OE:02`).
   - `OE-MIG-001`: `arg` on `microsoft.migrate/migrateprojects` (`evaluated` + `violations` or `questionnaire` `Q-OE-MIG-001` for external workloads & Azure Migrate move groups). Using `questionnaire` `Q-OE-MIG-001` accurately captures external/on-prem workloads not visible inside Azure ARM.
5. **Performance Efficiency (`PE`):**
   - `PE-AKS-001`: `resources` `microsoft.containerservice/managedclusters` where `toint(properties.agentPoolProfiles[0].count) < 2` or `isnull(properties.agentPoolProfiles[0].enableAutoScaling) or properties.agentPoolProfiles[0].enableAutoScaling == false` (`PE:05`, `PE:03`).
   - `PE-MON-002`: `monitor-metrics` (`P90D`, `PT1D`, `mode: "saturated"`, `avgThreshold: 75`, `maxThreshold: 90`) for `microsoft.web/serverfarms` (`MemoryPercentage`) and `microsoft.sql/servers/databases` (`dtu_consumption_percent`) (`PE:04`, `PE:12`).

## Agent graph

Unchanged Level 2 graph (`consent -> plan -> collect (arg, rest-get, monitor-metrics, graph-read) -> seal-check -> map -> assess/verify -> topology/diagram -> cap-check -> render`), now evaluating 60 checks instead of 44.

## Risks / Trade-offs

- **Billing/Consumption REST permissions (`CO-BUD-001`, `CO-FIN-001`):** Azure `Reader` can read `Microsoft.Consumption/budgets` and `Microsoft.CostManagement/exports` on most subscriptions, but if an enterprise agreement or CSP restricts Cost Management reads, `collect.mjs` degrades cleanly to `not-verified:no-permission`.
- **Live M-3 verification:** All new KQL queries (`policyresources`, `servicehealthresources`, `recoveryservicesresources`, `securescores`, `managedclusters`) and REST paths must be verified on a real tenant in manual test `M-3`.
