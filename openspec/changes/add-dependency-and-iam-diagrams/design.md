## Status

**Gate 1 approved** on 2026-12-01 ("Faça os diagramas" in session).

## Design

- **`waf.mjs topology --run <id> [--mode findings|dependencies|iam] [--lang en|pt-BR] [--levels L0,L1,L2,L3] [--json]`**:
  - `findings` (default): writes `topology.json` (unchanged).
  - `dependencies`: writes `topology-dependencies.json`. Extracts dependency edges between collected ARM resources from sealed fields (`sourceResourceId` -> `targetResourceUri`, `targetResourceId` -> `id`, `scope` -> `id`, and parent `resourceGroup`/`subscription`), deduplicating edges and capping labels at `MAX_LABEL` (60 chars). Every resource referenced as a dependency target that is not already a node gets a lightweight placeholder node under its subscription/RG (with `notCovered` noting that only collected/flagged relationships appear).
  - `iam`: writes `topology-iam.json`. Builds the `tenant -> managementGroup -> subscription -> resourceGroup` tree and adds `identity` nodes (`identity:user`, `identity:group`, `identity:serviceprincipal`) from `SE-IAM-*` collected lines (`principalId`, `principalType`, `roleDefinitionId`, `roleName`, `scope`, `groupCount`, `daysSinceLastSignIn`), plus labeled RBAC `edges` from each identity/group node to its target MG, Subscription, or RG node. Respects `--redact strict` (pseudonymized/shortened IDs, no raw GUIDs when strict).
- **Guard hook (`hooks/guard-lib.mjs`)**:
  - `WAF.topology.flags` adds `"--mode": "mode"` (`VALUES.mode` allows `findings`, `dependencies`, `iam`).
  - `checkValue("topology", ...)` accepts `topology.json`, `topology-dependencies.json`, or `topology-iam.json` in the current run folder.
  - `agents/azure-waf-reviewer.md` `SHAPES` updated to match `GRAMMAR` (tested by `guard.test.mjs`).

## Agent graph

Unchanged Level 2 graph (`consent -> plan -> collect -> seal-check -> map -> assess/verify -> topology (findings|dependencies|iam) -> architecture-diagram build/check -> cap-check -> render`). `topology` and `architecture-diagram` remain `fixed` deterministic nodes; no model node writes coordinates or geometry.
