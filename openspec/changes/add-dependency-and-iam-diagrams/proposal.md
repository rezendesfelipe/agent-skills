## Status

**Gate 1 approved** by the maintainer on 2026-12-01 ("Faça os diagramas" in session). Implementation proceeds on `claude/add-dependency-and-iam-diagrams`.

## Why

Today `waf.mjs topology` (`plugins/azure-waf-review/skills/azure-waf-review/scripts/lib/topology.mjs`) builds only a findings-only view (`topology.json`) without resource-to-resource dependency edges and folds all `microsoft.authorization/roleassignments` lines into a scalar counter on the subscription. As a result, consultants cannot generate:
1. A **resource dependency diagram** showing relationships between collected resources (backup target -> VM, security assessment -> target resource, replication/network/compute dependencies).
2. A **Governance & IAM hierarchy diagram** showing Management Groups -> Subscriptions -> Resource Groups -> Identities & Groups (`User`, `Group`, `ServicePrincipal`) and their RBAC role edges.

## What Changes

- **Extend `waf.mjs topology`** with `--mode findings|dependencies|iam` (default `findings` for full backward compatibility):
  - `findings`: existing `topology.json` (unchanged).
  - `dependencies`: writes `topology-dependencies.json` with resource nodes and explicit dependency `edges` (`from -> to`, `kind`, `label`) extracted deterministically from sealed `collected/*.jsonl` fields (`sourceResourceId`, `targetResourceUri`, `targetResourceId`, `scope`, `principalId`, plus parent containment).
  - `iam`: writes `topology-iam.json` with `managementGroup -> subscription -> resourceGroup` hierarchy plus `identity` nodes (`User`, `Group`, `ServicePrincipal`, redacted under `--redact strict`) and labeled RBAC role `edges` (`--[role]-->` MG/Subscription/RG), plus group count / inactivity attributes when `SE-IAM-006` data is present.
- **Update `hooks/guard-lib.mjs` and `agents/azure-waf-reviewer.md`**: allow `--mode findings|dependencies|iam` on `waf.mjs topology` and allow `topology.json`, `topology-dependencies.json`, and `topology-iam.json` in `diagram.mjs build --topology`.
- **Update `SKILL.md` / `references/procedure.md` / `CHANGELOG.md`** and add unit + guard + fixture pipeline tests.

## Non-goals

- Making live Azure API calls inside `waf.mjs topology` (topology stays 100% deterministic over sealed `collected/*.jsonl` and `run.json`).
- Changing `architecture-diagram` layout limits (80 nodes / 120 edges per page) or `package.json` / `plugin.json` versions (Gate 2).

## Impact

- `plugins/azure-waf-review/skills/azure-waf-review/scripts/lib/topology.mjs`
- `plugins/azure-waf-review/skills/azure-waf-review/scripts/waf.mjs`
- `plugins/azure-waf-review/skills/azure-waf-review/scripts/lib/i18n.mjs`
- `plugins/azure-waf-review/hooks/guard-lib.mjs`
- `plugins/azure-waf-review/agents/azure-waf-reviewer.md`
- `plugins/azure-waf-review/skills/azure-waf-review/test/`
