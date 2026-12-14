## 0. Gate 1

- [x] 0.1 The [maintainer’s Gate 1 comment](https://github.com/rezendesfelipe/agent-skills/pull/56#issuecomment-7325020390) explicitly approves only `add-waf-inventory-collection`.

## 1. Inventory read set

- [x] 1.1 `catalog/inventory.json`, 9 reviewed scalar paths and 4 bindings in `catalog/scalar-paths.json`, `validateInventory` and the catalog hash in `scripts/lib/catalog.mjs`.
- [x] 1.2 `collectInventory` and the soft ceiling of `argQuery` in `scripts/lib/collect.mjs`; `manifest.inventory`.
- [x] 1.3 `seal-check` of the inventory (`scripts/lib/seal.mjs`), compatible with runs that have none.

## 2. Topology

- [x] 2.1 `scripts/lib/invtopo.mjs` (reader, page budget, edges) and `scripts/lib/topology.mjs`; texts in `scripts/lib/i18n.mjs`.
- [x] 2.2 `--mode dependencies` refuses with no edge.

## 3. Tests and docs

- [x] 3.1 `test/inventory.test.mjs` and `test/fixtures/inventario` (seal tamper, redaction, ceiling, empty subscription, peering and Private Endpoint edges, compatibility).
- [x] 3.2 `SKILL.md`, `references/catalog-format.md`, `references/privacy.md`, `CHANGELOG.md`.
- [x] 3.3 Review round: KQL validator hardening, strict ARM id aliasing, consent line, budget slice, `inventoryExpected`, resume, edge and label fixes, test cleanup of `/tmp`.
- [x] 3.4 [PR #56](https://github.com/rezendesfelipe/agent-skills/pull/56) records two independent code and security review rounds with no critical or high finding left open. Two macOS jobs were cancelled on the PR. The [validation run on merge commit 3a06f82](https://github.com/rezendesfelipe/agent-skills/actions/runs/46752420573) passed, including macOS on Node 20, 22 and 24.
