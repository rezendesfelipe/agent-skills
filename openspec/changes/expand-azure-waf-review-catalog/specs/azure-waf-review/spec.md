## ADDED Requirements

### Requirement: Identity, RBAC, group permissions, and user inactivity coverage
The `azure-waf-review` catalog SHALL include deterministic, read-only checks for:
- privileged Azure RBAC roles (`Owner`, `Contributor`, `User Access Administrator`) assigned to `User`, `ServicePrincipal`, or `Group` principals at subscription or resource group scope, plus custom RBAC role definitions granting wildcard (`*`) actions (`authorizationresources`);
- days since last sign-in (`daysSinceLastSignIn`) and group membership count (`groupCount`) for users holding Azure RBAC assignments via an optional read-only Microsoft Graph check (`graph-read`), which SHALL degrade to `not-verified` with an explicit permission reason when the audit identity lacks Entra read permissions, and SHALL redact user PII in accordance with `--redact`.

#### Scenario: Group RBAC permissions are collected within Reader scope
- **WHEN** `waf.mjs collect --pillar security` runs against a tenant where `Group` principals hold Azure RBAC roles
- **THEN** the collector writes sealed JSONL evidence lines citing each group's `principalId`, role definition, and scope without requiring Entra directory permissions, and `map --lang pt-BR` emits finding stubs mapped to `SE:05`.

#### Scenario: User inactivity and group count degrade honestly without Entra permissions
- **WHEN** `waf.mjs collect --pillar security` runs with an identity holding only Azure RBAC `Reader` and `Security Reader` (no Microsoft Graph `AuditLog.Read.All` / `User.Read.All`)
- **THEN** the Entra inactivity/group-count check ends as `not-verified` with a permission reason rather than failing the run or reporting a false pass.

### Requirement: Unused, orphaned, and possibly duplicate resource checks
The `azure-waf-review` catalog SHALL include deterministic, read-only checks over `resources` for unused/orphaned infrastructure (unattached network interfaces, unassociated network security groups, empty App Service plans, load balancers without backend pools, deallocated virtual machines, and standalone snapshots) and a candidate check for possibly duplicate resources (`CO-DUP-001`) whose `doesNotProve` statement explicitly notes that intentional multi-environment or high-availability deployments require human confirmation.

#### Scenario: Orphaned network and compute resources are collected
- **WHEN** `waf.mjs collect --pillar cost` runs against a tenant containing an unattached NIC, an unassociated NSG, an empty App Service plan, or a deallocated VM
- **THEN** each resource is recorded in `collected/` as sealed evidence with its ARM `id`, and `coverage` reports the checks as evaluated (`fail` when violations exist, `pass` when none exist and scope is complete).

### Requirement: Environment optimization and 90-day Azure Monitor utilization for IaaS and PaaS
The `azure-waf-review` catalog SHALL collect:
- Azure Advisor recommendations for `HighAvailability` (`RE-ADV-001`) and `OperationalExcellence` (`OE-ADV-001`) in addition to `Cost` and `Performance`, plus legacy/unoptimized Storage SKUs;
- 90-day (`P90D`, `PT1D`) Azure Monitor utilization metrics (`monitor-metrics`) for IaaS (Virtual Machines, VM Scale Sets) and PaaS (App Service Plans, Azure SQL Databases) within the `queryBudget` cap, with complete `pt-BR` translations in `catalog/pt-BR.json` and allowlisted scalar paths in `catalog/scalar-paths.json`.

#### Scenario: 90-day Azure Monitor utilization is collected for IaaS and PaaS resources
- **WHEN** `waf.mjs collect --pillar performance` or `cost` runs for a tenant with VMs, App Service Plans, or Azure SQL Databases
- **THEN** the collector queries read-only `Microsoft.Insights/metrics` over `P90D` for allowlisted utilization metrics, seals the average and maximum utilization values into `collected/`, and respects `queryBudget`.
