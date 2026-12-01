## Status

**Gate 1 pending.** The user decided in session to collect a real inventory; the maintainer's approval naming this change is still required before merge. Branch `feat/waf-inventory-check`, stacked on `fix/topology-embedded-guid-labels` (PR #55).

## Why

The catalog only returns resources that FAILED a check. A real review (9 subscriptions, about 450 resources with a finding) produced useless diagrams: 6 of 9 subscriptions with 0 nodes, one subscription with 392 resources drawn as 80 (the page limit, no warning), no edge at all (peerings, Private Endpoints and attachments are not collected), and `topology --mode dependencies` a copy of the findings view.

## What Changes

- A fixed, minimal **inventory read set** (`catalog/inventory.json`), distinct from the checks: counts per subscription x resource group x type (`summarize count()`, no resource listed) and the network resources with their relations (VNets and subnets, NSG per subnet, peerings, firewalls, gateways, Private Endpoints with subnet and target, Private DNS zones and VNet links, NICs and the VM they attach to).
- `collect` runs it once on the first full run; a ceiling of 5000 rows per query is declared (`truncated`), a failed query is `not-verified`; parts of at most 1 MiB are sealed under `manifest.inventory` and verified by `seal-check`.
- `topology` consumes it: real counts, aggregate nodes "N resources of type X" and a single node for resource groups that do not fit a page (budget 70 nodes per subscription), real edges, an explicit statement of what was not drawn, and a label on every subscription with nothing drawn. `--mode dependencies` draws the inventory's edges and refuses (no file) when there is none.
- Runs without an inventory keep working: `seal-check` passes with a note and `topology` says the inventory was not collected.

## Non-goals

No change to the checks, the consent text, the guard hook or `architecture-diagram`. No Resource Graph column outside the reviewed scalar paths, no tags, no REST or Graph calls, no inference of what a query did not return.

## Impact

`catalog/inventory.json` (new), `catalog/scalar-paths.json` (9 reviewed paths, 4 bindings), `scripts/lib/{catalog,collect,seal,topology,invtopo,i18n}.mjs`, `references/{catalog-format,privacy}.md`, `SKILL.md`, tests and `test/fixtures/inventario`. The catalog hash changes (it covers the inventory and the scalar paths): a run sealed before this change fails `seal-check` on the hash and must be collected again, as with any catalog change.
