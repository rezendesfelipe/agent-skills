## ADDED Requirements

### Requirement: Resource dependency and Governance/IAM topology modes
`waf.mjs topology` SHALL support `--mode findings|dependencies|iam` (defaulting to `findings`):
- `--mode dependencies` SHALL write `topology-dependencies.json` containing resource nodes and deterministic dependency edges extracted from sealed `collected/*.jsonl` lines, valid for `architecture-diagram` (`diagram.mjs build` and `diagram.mjs check`).
- `--mode iam` SHALL write `topology-iam.json` containing the `managementGroup -> subscription -> resourceGroup` hierarchy, identity/group nodes (`User`, `Group`, `ServicePrincipal`) from sealed `SE-IAM-*` lines, and labeled RBAC role edges to their target scope, respecting `--redact strict`.

#### Scenario: Dependency and IAM topologies build valid draw.io diagrams
- **WHEN** `waf.mjs topology --run <id> --mode dependencies` and `waf.mjs topology --run <id> --mode iam` run on a sealed collection and are passed to `diagram.mjs build` and `diagram.mjs check`
- **THEN** both `topology-dependencies.json` and `topology-iam.json` pass `validateTopology`, contain deterministic nodes and edges, and produce valid `.drawio` files that pass `diagram.mjs check`.
