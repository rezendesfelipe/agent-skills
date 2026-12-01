## ADDED Requirements

### Requirement: Consulting benchmark coverage across Security, Reliability, FinOps, Operations, and Performance
The `azure-waf-review` catalog SHALL include deterministic read-only checks covering:
- **Security & Governance:** Defender Secure Score (`SE-DEF-003`), Azure Policy non-compliant states (`SE-POL-001`), and missing Managed Identity (`SE-MI-001`);
- **Reliability & Architecture:** disconnected VNet peerings (`RE-NET-001`), active Service Health events (`RE-SH-001`), and unhealthy Azure Site Recovery items (`RE-ASR-001`);
- **FinOps:** Windows VMs without Azure Hybrid Benefit (`CO-AHB-001`), VMs without auto-shutdown schedules (`CO-PRK-001`), Cost Management Budgets (`CO-BUD-001`), and Cost Management Exports / FinOps hubs (`CO-FIN-001`);
- **Operations & Discovery:** Log Analytics retention below 30 days (`OE-MON-001`), subscriptions without metric alert rules (`OE-ALT-001`), missing `owner`/`environment` governance tags (`OE-TAG-001`), and external workload discovery via Azure Migrate questionnaire (`OE-MIG-001`);
- **Performance:** AKS clusters without autoscaling or single-node pools (`PE-AKS-001`), and 90-day PaaS memory/DTU saturation (`PE-MON-002`),
with complete `pt-BR.json` translations, allowlisted `scalar-paths.json` entries, and synchronized `references/rules-catalog.md` documentation.

#### Scenario: Expanded 60-check catalog validates, collects, maps in pt-BR, and passes seal-check
- **WHEN** `loadCatalog()` validates the catalog and `waf.mjs collect`, `seal-check`, `map --lang pt-BR`, and `coverage --lang pt-BR` run against the synthetic fixture tenant
- **THEN** all 60 checks pass `validateCheck`, `kqlProblems`, `scalarPathsProblems`, `pt-BR.json` parity, and `rules-catalog.md` parity, and `seal-check` passes with zero errors.
