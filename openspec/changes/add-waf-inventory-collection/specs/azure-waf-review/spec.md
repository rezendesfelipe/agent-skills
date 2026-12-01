## ADDED Requirements

### Requirement: Sealed read-only inventory
`waf.mjs collect` SHALL, on the first full run, read the fixed inventory of `catalog/inventory.json` through Resource Graph only, under the same KQL allowlist, reviewed scalar paths and redaction as the checks: resource counts per subscription, resource group and type (aggregated, no resource listed) and the network resources with their relations. No tag and no property outside the reviewed paths SHALL be read. Each query SHALL end in `ok`, `truncated` (at most 5000 rows kept, the cut declared) or `not-verified` with a reason, and its parts of at most 1 MiB SHALL be sealed under `manifest.inventory` and verified by `seal-check`.

#### Scenario: A tampered inventory is detected
- **WHEN** an inventory part is edited, an inventory entry is removed, or a query hash or state is changed after collect
- **THEN** `waf.mjs seal-check` fails and names the part or the query.

#### Scenario: A run without an inventory still seals
- **WHEN** a run was collected without an inventory (before it existed, or with `--check`)
- **THEN** `seal-check` passes with a note, and the topology states that the inventory was not collected.

### Requirement: Topology draws the inventory and declares what it leaves out
`waf.mjs topology` SHALL draw real counts and, in `--mode dependencies`, real edges (peering, Private Endpoint to subnet and target, NIC, firewall and gateway to subnet, NSG to subnet, Private DNS link), fold what exceeds the page budget into aggregate nodes stating the count, and state in `notCovered` every cut and every query that did not return. A subscription with nothing drawn SHALL be labelled `0 resources (inventory collected)` or `inventory not collected`. `--mode dependencies` SHALL fail with a clear message and write no file when there is no edge.

#### Scenario: Peering and Private Endpoint edges
- **WHEN** the sealed inventory holds a peering and a Private Endpoint
- **THEN** `topology-dependencies.json` has a `peering` edge between the VNets and a `privateEndpoint` edge to its target, even if no check flagged either resource.

#### Scenario: Nothing is cut silently
- **WHEN** a subscription holds more than the page budget
- **THEN** the excess is an aggregate node with its real count and `notCovered` says how many were folded.
