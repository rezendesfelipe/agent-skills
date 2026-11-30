## ADDED Requirements

### Requirement: Identity and RBAC catalog coverage
The `azure-waf-review` catalog SHALL include deterministic, read-only Resource Graph checks over `authorizationresources` (within the existing Reader and Security Reader identity boundary) for:
- privileged RBAC roles (`Owner`, `Contributor`, `User Access Administrator`) assigned to `User` or `ServicePrincipal` principals at subscription or resource group scope;
- custom RBAC role definitions granting wildcard (`*`) actions.

#### Scenario: Excess Contributor or privileged Service Principal is collected
- **WHEN** `waf.mjs collect --pillar security` runs against a tenant with a `User` holding `Contributor` or a `ServicePrincipal` holding `Owner`/`Contributor`/`User Access Administrator` at subscription scope
- **THEN** the collector writes sealed JSONL evidence lines for the matching assignment without projecting any secret or credential field, and `map --lang pt-BR` emits corresponding finding stubs mapped to `SE:05`.

### Requirement: Unused, orphaned, and possibly duplicate resource checks
The `azure-waf-review` catalog SHALL include deterministic, read-only checks over `resources` for unused/orphaned infrastructure (unattached network interfaces, unassociated network security groups, empty App Service plans, load balancers without backend pools, deallocated virtual machines, and standalone snapshots) and a candidate check for possibly duplicate resources (`CO-DUP-001`) whose `doesNotProve` statement explicitly notes that intentional multi-environment or high-availability deployments require human confirmation.

#### Scenario: Orphaned network and compute resources are collected
- **WHEN** `waf.mjs collect --pillar cost` runs against a tenant containing an unattached NIC, an unassociated NSG, an empty App Service plan, or a deallocated VM
- **THEN** each resource is recorded in `collected/` as sealed evidence with its ARM `id`, and `coverage` reports the checks as evaluated (`fail` when violations exist, `pass` when none exist and scope is complete).

### Requirement: Environment optimization checks across pillars
The `azure-waf-review` catalog SHALL collect Azure Advisor recommendations for `HighAvailability` (`RE-ADV-001`) and `OperationalExcellence` (`OE-ADV-001`) in addition to `Cost` and `Performance`, as well as legacy/unoptimized resource SKU signals (such as Storage v1 `kind == 'Storage'`), with complete `pt-BR` translations in `catalog/pt-BR.json` and allowlisted scalar paths in `catalog/scalar-paths.json`.

#### Scenario: Advisor HighAvailability and OperationalExcellence recommendations are mapped in pt-BR
- **WHEN** `waf.mjs collect` and `waf.mjs map --lang pt-BR` run on a tenant with Advisor recommendations in `HighAvailability` and `OperationalExcellence`
- **THEN** `map` generates pt-BR finding stubs citing sealed `advisorresources` lines and valid `azure-waf` control IDs from `catalog/azure-waf-controls.json`.
