// The sealed inventory (collected/IV-*.jsonl, see collect.mjs collectInventory) as input of `waf.mjs topology`: real counts per subscription,
// resource group and type, the network resources and their relations. Nothing is inferred: what a query did not return is declared, never drawn.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lf } from "./util.mjs";

/** Nodes (resource groups plus leaves) of one subscription: the diagram caps a page at 80 cells, and keeps a few for itself. */
export const PAGE_BUDGET = 70;
export const EDGE_BUDGET = 120;
export const EDGE_PRIORITY = ["peering", "privateEndpoint", "dnsLink", "nsg", "attach", "subnet"];
const INFRA = new Set(["microsoft.network/virtualnetworks", "microsoft.network/virtualnetworks/subnets", "microsoft.network/networksecuritygroups", "microsoft.network/azurefirewalls", "microsoft.network/virtualnetworkgateways", "microsoft.network/privateendpoints", "microsoft.network/privatednszones"]);
const low = (s) => String(s ?? "").toLowerCase();
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const str = (v) => (typeof v === "string" && v ? v : null);

/** @returns {null|{rows: object, bad: object[], cut: string[], usable: boolean, totals: Map|null}} null when the manifest seals no inventory */
export function readInventory({ runDir, manifest }) {
  const inv = manifest.inventory;
  if (!inv) return null;
  const rows = {};
  const bad = [];
  const cut = [];
  for (const [id, e] of Object.entries(inv.entries ?? {}).sort(([x], [y]) => cmp(x, y))) {
    if (e.state !== "ok" && e.state !== "truncated") { bad.push({ id, reason: e.reason ?? e.state }); continue; }
    rows[id] = (e.parts ?? []).flatMap((p) => lf(readFileSync(join(runDir, "collected", p.name), "utf8")).split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean));
    if (e.state === "truncated") cut.push(id);
  }
  const totals = rows["IV-CNT-002"] && !cut.includes("IV-CNT-002") ? new Map() : null;
  for (const r of totals ? rows["IV-CNT-002"] : []) if (str(r.subscriptionId) && Number.isFinite(r.n)) totals.set(low(r.subscriptionId), (totals.get(low(r.subscriptionId)) ?? 0) + r.n);
  return { rows, bad, cut, limits: inv.limits, usable: Object.keys(rows).length > 0, totals };
}

/**
 * Adds the inventory to the maps of topology.mjs and decides what is drawn, per subscription, inside PAGE_BUDGET. Individual nodes that do
 * not fit are folded into "N resources of type X" nodes (findings mode) or left out and counted (dependencies mode); resource groups that
 * do not fit become one node. Every cut is returned in `stats` so the topology can state it.
 */
export function inventoryOverlay({ inv, mode, res, groups, subs, getSub, parseArmId, h8, T, fit, connectedIds }) {
  const R = inv.rows;
  const deps = mode === "dependencies";
  const gkOf = (sub, rg) => `${low(sub)}|${low(rg)}`;
  const nodeOf = (k) => `res:${h8(k)}`;
  const stats = { folded: 0, groupsOmitted: 0, groupResources: 0, unconnected: 0, skippedEdges: 0, unlisted: 0 };
  const ensure = (armId, create) => {
    const p = parseArmId(armId);
    if (!p || p.scope !== "resource") return null;
    if (!res.has(p.key)) {
      if (!create || !subs.has(low(p.sub))) return null;
      const gk = gkOf(p.sub, p.rg);
      if (!groups.has(gk)) groups.set(gk, { sub: p.sub, rg: p.rg });
      res.set(p.key, { kind: p.kind, name: null, tail: p.name, armId: p.armId, sub: p.sub, rg: p.rg, checks: new Set() });
    }
    return p.key;
  };
  for (const r of R["IV-CNT-001"] ?? []) if (str(r.subscriptionId)) getSub(r.subscriptionId);
  for (const r of R["IV-CNT-002"] ?? []) if (str(r.subscriptionId)) getSub(r.subscriptionId);
  for (const r of R["IV-NET-001"] ?? []) {
    const p = parseArmId(r.id);
    if (p) getSub(p.sub);
    const k = ensure(r.id, true);
    if (k && str(r.name) && !res.get(k).name) res.get(k).name = r.name;
  }

  // the relations (dependencies mode only: the findings view draws no edge)
  const E = new Map();
  const nics = new Map(); // subnet key -> Set of NIC keys
  const link = (a, b, kind, label = "", ca = false, cb = false) => {
    if (!str(a) || !str(b)) return;
    const ka = ensure(a, ca);
    const kb = ensure(b, cb);
    if (!ka || !kb) { stats.skippedEdges++; return; }
    if (ka !== kb) E.set(`${ka}|${kb}|${kind}|${label}`, { a: ka, b: kb, kind, label });
  };
  if (deps) {
    for (const r of R["IV-NET-002"] ?? []) { link(r.id, r.subnetId, "subnet", "", false, true); link(r.nsgId, r.subnetId, "nsg", "NSG", false, true); }
    for (const r of R["IV-NET-003"] ?? []) link(r.id, r.remoteVnetId, "peering", str(r.peeringState) ?? "");
    for (const r of R["IV-NET-004"] ?? []) link(r.id, r.subnetId, "privateEndpoint", "", false, true);
    for (const r of R["IV-NET-005"] ?? []) link(r.id, r.targetId, "privateEndpoint", "private link", false, true);
    for (const r of R["IV-NET-006"] ?? []) {
      const what = { "microsoft.network/networkinterfaces": "NIC", "microsoft.network/azurefirewalls": "Firewall", "microsoft.network/virtualnetworkgateways": "Gateway" }[low(r.rtype)];
      if (!what) continue;
      link(r.id, r.subnetId, "attach", what, true, true);
      link(r.id, r.vmId, "attach", "VM", true, false);
      const n = ensure(r.id, false);
      const s = str(r.subnetId) ? ensure(r.subnetId, false) : null;
      if (n && s && what === "NIC") { if (!nics.has(s)) nics.set(s, new Set()); nics.get(s).add(n); }
    }
    for (const r of R["IV-NET-007"] ?? []) link(String(r.id ?? "").replace(/\/virtualnetworklinks\/[^/]+$/i, ""), r.vnetId, "dnsLink", "DNS");
  }
  const cand = [...E.values()];
  const conn = new Set([...cand.flatMap((e) => [nodeOf(e.a), nodeOf(e.b)]), ...(connectedIds ?? [])]);

  // what each resource group holds: the individual nodes, and counts per type for the rest
  const recs = new Map();
  const need = (gk) => { if (!recs.has(gk)) recs.set(gk, { gk, sub: groups.get(gk).sub, ind: [], agg: new Map(), total: 0, w: 0 }); return recs.get(gk); };
  const score = (k) => ((INFRA.has(res.get(k).kind) ? 2 : res.get(k).checks.size ? 1 : 0) * 1000) + Math.min(999, cand.filter((e) => e.a === k || e.b === k).length);
  for (const k of res.keys()) {
    if (deps && !conn.has(nodeOf(k))) { stats.unconnected++; continue; }
    const r = res.get(k);
    need(gkOf(r.sub, r.rg)).ind.push(k);
  }
  if (!deps) {
    for (const r of R["IV-CNT-001"] ?? []) {
      if (!str(r.subscriptionId) || !str(r.resourceGroup) || !str(r.type) || !Number.isFinite(r.n)) continue;
      getSub(r.subscriptionId);
      const gk = gkOf(r.subscriptionId, r.resourceGroup);
      if (!groups.has(gk)) groups.set(gk, { sub: r.subscriptionId, rg: r.resourceGroup });
      const rec = need(gk);
      const type = low(r.type);
      rec.total += r.n;
      const rest = r.n - rec.ind.filter((k) => res.get(k).kind === type).length;
      if (rest > 0) rec.agg.set(type, (rec.agg.get(type) ?? 0) + rest);
    }
  }
  for (const rec of recs.values()) rec.w = rec.ind.reduce((a, k) => a + score(k), 0);

  // per subscription: fold the lowest-ranked individuals, then the lightest groups, until the page budget holds
  const bySub = new Map();
  for (const rec of recs.values()) { const s = low(rec.sub); if (!bySub.has(s)) bySub.set(s, []); bySub.get(s).push(rec); }
  const kept = new Set();
  const aggs = [];
  const rgKeep = new Set();
  const subDrawn = new Map();
  for (const [s, list] of [...bySub].sort(([x], [y]) => cmp(x, y))) {
    const over = { g: 0, n: 0 };
    const listed = list.reduce((a, r) => a + r.total, 0);
    const unlisted = !deps && inv.totals ? Math.max(0, (inv.totals.get(s) ?? 0) - listed) : 0;
    const cost = () => list.reduce((a, r) => a + 1 + r.ind.length + r.agg.size, 0) + (over.g ? 1 : 0) + (unlisted ? 1 : 0);
    const lowest = list.flatMap((r) => r.ind.map((k) => ({ r, k, sc: score(k) }))).sort((x, y) => x.sc - y.sc || cmp(x.k, y.k));
    while (cost() > PAGE_BUDGET && lowest.length) {
      const { r, k } = lowest.shift();
      r.ind.splice(r.ind.indexOf(k), 1);
      stats.folded++;
      if (!deps) r.agg.set(res.get(k).kind, (r.agg.get(res.get(k).kind) ?? 0) + 1);
    }
    for (const r of [...list].sort((x, y) => x.w - y.w || cmp(x.gk, y.gk))) {
      if (cost() <= PAGE_BUDGET) break;
      list.splice(list.indexOf(r), 1);
      over.g++;
      over.n += r.total || r.ind.length;
    }
    const subId = `sub:${h8(s)}`;
    let drawn = 0;
    for (const r of list) {
      if (!r.ind.length && !r.agg.size) continue;
      rgKeep.add(r.gk);
      for (const k of r.ind) kept.add(k);
      drawn += r.ind.length + r.agg.size;
      for (const [type, n] of [...r.agg].sort(([x], [y]) => cmp(x, y))) aggs.push({ id: `agg:${h8(`${r.gk}|${type}`)}`, parent: `rg:${h8(r.gk)}`, kind: type, label: fit(T.aggType(n, type.split("/").slice(1).join("/") || type)), attributes: { aggregate: "true", count: String(n) } });
    }
    if (over.g) { stats.groupsOmitted += over.g; stats.groupResources += over.n; drawn++; aggs.push({ id: `agg:${h8(`${s}|groups`)}`, parent: subId, kind: "aggregate", label: fit(T.aggGroups(over.g, over.n)), attributes: { aggregate: "true", count: String(over.n) } }); }
    if (unlisted) { stats.unlisted += unlisted; drawn++; aggs.push({ id: `agg:${h8(`${s}|unlisted`)}`, parent: subId, kind: "aggregate", label: fit(T.aggUnlisted(unlisted)), attributes: { aggregate: "true", count: String(unlisted) } }); }
    subDrawn.set(s, drawn);
  }
  const rgTotals = new Map([...recs].filter(([, r]) => r.total).map(([gk, r]) => [gk, r.total]));
  const extra = new Map([...nics].filter(([k]) => kept.has(k)).map(([k, set]) => [k, { nics: String(set.size) }]));
  const asEdge = (e) => ({ from: nodeOf(e.a), to: nodeOf(e.b), kind: e.kind, ...(e.label ? { label: fit(e.label) } : {}) });
  return { kept, aggs, rgKeep, rgTotals, subTotals: inv.totals, subDrawn, extra, edges: cand.filter((e) => kept.has(e.a) && kept.has(e.b)).map(asEdge), allEdges: cand.map(asEdge), stats };
}
