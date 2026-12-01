## Status

**Gate 1 approved** by the maintainer on 2026-11-30 ("Ja crie e ja implemente" in session, after evaluating Device42, IBM Turbonomic, and the 6-domain consulting checklist). Implementation proceeds directly on `claude/implement-expand-waf-catalog-consulting`.

## Why

Following the 44-rule expansion (`expand-azure-waf-review-catalog`), a benchmark against **Device42** (discovery, CMDB, dependency mapping, IPAM, lifecycle) and **IBM Turbonomic** (multi-metric right-sizing, workload parking, AKS/PaaS optimization) plus a 6-domain cloud consulting checklist (Discovery, Architecture, Governance, Security, FinOps, Reliability/Operations) identified remaining deterministic read-only gaps:

1. **Discovery & Architecture:** disconnected VNet peerings (`RE-NET-001`), Azure Migrate discovery coverage (`OE-MIG-001`), AKS cluster autoscaler/version posture (`PE-AKS-001`), and 90-day memory/DTU PaaS utilization (`PE-MON-002`).
2. **Governance & Security:** Azure Policy non-compliant resources (`SE-POL-001`), Microsoft Defender Secure Score (`SE-DEF-003`), missing Managed Identity on compute/data factory (`SE-MI-001`), and `owner`/`environment` governance tags (`OE-TAG-001`).
3. **FinOps:** Windows VMs without Azure Hybrid Benefit (`CO-AHB-001`), VMs without auto-shutdown parking (`CO-PRK-001`), Cost Management Budgets (`CO-BUD-001` via `rest-get`), and Cost Management Exports / FinOps hubs (`CO-FIN-001` via `rest-get`).
4. **Reliability & Operations:** Service Health events (`RE-SH-001`), Azure Site Recovery replication (`RE-ASR-001`), Log Analytics retention < 30 days (`OE-MON-001`), and missing Azure Monitor alert rules (`OE-ALT-001`).

## What Changes

- Expand `catalog/{security,reliability,cost,operations,performance}.json` with 16 deterministic checks (bringing total from 44 to **60 checks**).
- Update `catalog/scalar-paths.json`, `catalog/pt-BR.json`, and `references/rules-catalog.md`.
- Update `test/fixtures/contoso-exemplo/` (`build.mjs`, `arg/`, `rest/`, `monitor/`, `key.json`, `tenant.json`), golden pipeline outputs, and unit tests.

## Non-goals

- Automated live mutation/right-sizing/parking (unlike IBM Turbonomic, this agent remains strictly read-only).
- Agent-based OS/application discovery (unlike Device42 appliances; external workloads are covered via Azure Migrate discovery/questionnaire).
- Version bumps in `package.json` or `plugin.json` (Gate 2).

## Impact

- `plugins/azure-waf-review/skills/azure-waf-review/catalog/`
- `plugins/azure-waf-review/skills/azure-waf-review/references/rules-catalog.md`
- `plugins/azure-waf-review/skills/azure-waf-review/test/`
