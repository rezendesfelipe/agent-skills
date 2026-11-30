// `waf.mjs topology`: the sealed collected data becomes a topology (nodes, edges, levels) for the architecture-diagram skill.
// Only data that is already in collected/ is used (redacted and sealed by collect), plus run.json (counts and, in the default mode, the
// subscription ids the run was planned with). Nothing is read from the tenant and nothing from the alias file. The model never writes it.
//
// What the collected data is: offenders. A resource appears only when at least one check flagged it, so this is a map of the findings
// over the tenant, not an inventory; the topology says so (notCovered). Resources are folded by ARM id (an Advisor or Resource Health
// line belongs to its parent resource), subscription-scope findings (role assignments, Defender, policy) are counted on the
// subscription, and the number of resource nodes is capped so a whole tenant stays a bounded file.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ENGINE_VERSION } from "./collect.mjs";
import { REASON_NAMES, TXT } from "./i18n.mjs";
import { effectiveStates, readAnswers, readManifest } from "./reports.mjs";
import { lf, sha256 } from "./util.mjs";

export const MAX_RESOURCE_NODES = 2000;
export const LEVEL_NAMES = ["L0", "L1", "L2"];
const NETWORK_KINDS = ["microsoft.network/virtualnetworks", "microsoft.network/networksecuritygroups", "microsoft.network/azurefirewalls", "microsoft.network/publicipaddresses", "microsoft.network/privateendpoints", "microsoft.network/privatednszones", "microsoft.network/virtualnetworkgateways", "microsoft.network/routetables", "microsoft.network/loadbalancers", "microsoft.network/applicationgateways", "microsoft.network/networkinterfaces"];
const SEVERITIES = ["Critical", "High", "Medium", "Low", "Info"];
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const h8 = (s) => createHash("sha256").update(s).digest("hex").slice(0, 8);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const MAX_LABEL = 60;

/** One ARM id, split. `scope`: "subscription" (the id is the subscription), "subscription-scope" (a resource at subscription level), "resource". */
export function parseArmId(id) {
  const m = /^\/subscriptions\/([^/]+)(\/.*)?$/i.exec(String(id ?? ""));
  if (!m) return null;
  const sub = m[1];
  const rest = m[2] ?? "";
  if (!rest || rest === "/") return { scope: "subscription", sub };
  const rg = /^\/resourceGroups\/([^/]+)(\/.*)?$/i.exec(rest);
  const prov = (tail) => {
    const parts = tail.split(/\/providers\//i).filter(Boolean);
    const first = parts[0]?.split("/").filter(Boolean) ?? [];
    if (first.length < 3) return null;
    const ns = first[0];
    const segs = first.slice(1);
    const types = segs.filter((_, i) => i % 2 === 0);
    const names = segs.filter((_, i) => i % 2 === 1);
    return { path: `/providers/${parts[0]}`, kind: `${ns}/${types.join("/")}`.toLowerCase(), name: names.at(-1) ?? segs.at(-1), nested: parts.length > 1 };
  };
  if (!rg) { const p = /^\/providers\/(.+)$/i.exec(rest); const r = p ? prov(p[1]) : null; return r ? { scope: "subscription-scope", sub, kind: r.kind } : { scope: "other", sub }; }
  const rgName = rg[1];
  const p = rg[2] ? /^\/providers\/(.+)$/i.exec(rg[2]) : null;
  const r = p ? prov(p[1]) : null;
  if (!r) return { scope: "group", sub, rg: rgName };
  return { scope: "resource", sub, rg: rgName, kind: r.kind, name: r.name, key: `/subscriptions/${sub}/resourceGroups/${rgName}${r.path}`.toLowerCase(), armId: `/subscriptions/${sub}/resourceGroups/${rgName}${r.path}` };
}

function readPart(runDir, name) {
  return lf(readFileSync(join(runDir, "collected", name), "utf8")).split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((r) => r && typeof r.id === "string");
}

/** The severity of each node from severity-summary.json, only when it is valid (the hash of assessment.json) and the run id agrees. */
export function severityByKey({ runDir, manifest, run }) {
  const apath = join(runDir, "assessment.json");
  const spath = join(runDir, "severity-summary.json");
  if (!existsSync(apath)) return { used: false, reason: "assessment.json does not exist yet" };
  if (!existsSync(spath)) return { used: false, reason: "severity-summary.json does not exist: cap-check has not passed" };
  let buf, a, sum;
  try { buf = readFileSync(apath); a = JSON.parse(buf.toString("utf8")); sum = JSON.parse(readFileSync(spath, "utf8")); } catch { return { used: false, reason: "assessment.json or severity-summary.json cannot be read" }; }
  if (sum?.assessmentSha256 !== sha256(buf)) return { used: false, reason: "severity-summary.json is stale: its hash differs from assessment.json" };
  if (sum?.runId !== run.runId) return { used: false, reason: "severity-summary.json is for another run" };
  const findingsOf = Array.isArray(a.findings) ? a.findings : [];
  const recount = Object.fromEntries(SEVERITIES.map((k) => [k, findingsOf.filter((f) => f?.severity === k).length]));
  if (SEVERITIES.some((k) => sum.counts?.[k] !== recount[k])) return { used: false, reason: "severity-summary.json counts differ from the severities in assessment.json" };
  const listed = new Map((sum.findings ?? []).map((f) => [f.id, f.severity]));
  if (listed.size !== findingsOf.length || findingsOf.some((f) => listed.get(f?.id) !== f?.severity)) return { used: false, reason: "the findings listed by severity-summary.json differ from the severities in assessment.json (counts are checked too)" };
  const sevOf = listed;
  const partsOf = (name) => Object.values(manifest.checks ?? {}).some((c) => (c.parts ?? []).some((p) => p.name === name));
  const evidence = new Map((a.evidence ?? []).map((e) => [e.id, e]));
  const perFinding = [];
  for (const f of a.findings ?? []) {
    const sev = sevOf.get(f.id);
    if (!SEVERITIES.includes(sev)) continue;
    const keys = new Set();
    for (const eid of f.evidence ?? []) {
      const e = evidence.get(eid);
      if (e?.kind !== "file" || !/^[A-Z]{2}-[A-Z]+-\d{3}\.\d{3}\.jsonl$/.test(e.path ?? "") || !partsOf(e.path)) continue;
      let lines;
      try { lines = readPart(runDir, e.path); } catch { continue; }
      for (let n = e.startLine; Number.isInteger(n) && n <= e.endLine && n <= lines.length; n++) keys.add(lines[n - 1].id);
    }
    perFinding.push({ severity: sev, ids: [...keys] });
  }
  return { used: true, perFinding };
}

/** @returns {object} the topology (schemaVersion 1) of the architecture-diagram skill, plus what it does not cover */
export function buildTopology({ runDir, run, catalog, lang = "en", title = null, levels = LEVEL_NAMES }) {
  const T = TXT[lang].topo;
  let labelsCut = 0;
  // the diagram refuses a label of more than 60 characters, so the topology cuts it the same way and says how many it cut
  const fit = (label) => { const a = [...String(label)]; if (a.length <= MAX_LABEL) return a.join(""); labelsCut++; return `${a.slice(0, MAX_LABEL - 1).join("")}…`; };
  const manifest = readManifest(runDir);
  const strict = run.redact === "strict";
  const a = readAnswers(runDir, catalog);
  const states = effectiveStates({ catalog, manifest, answers: a.answers ?? null, pillars: run.pillars });

  // 1. the lines, folded by resource
  const subs = new Map(); // lower sub segment -> { seg, name, checks:Set, scoped:Set }
  const groups = new Map(); // lower sub|rg -> { sub, rg }
  const res = new Map(); // key -> { kind, name, armId, sub, rg, checks:Set }
  const getSub = (seg) => { const k = seg.toLowerCase(); if (!subs.has(k)) subs.set(k, { seg, name: null, checks: new Set(), scoped: new Set() }); return subs.get(k); };
  let unparsed = 0;
  for (const [checkId, e] of Object.entries(manifest.checks ?? {}).sort(([x], [y]) => cmp(x, y))) {
    for (const part of e.parts ?? []) {
      for (const row of readPart(runDir, part.name)) {
        const p = parseArmId(row.id);
        if (!p) { unparsed++; continue; }
        const s = getSub(p.sub);
        if (p.scope === "subscription") { s.checks.add(checkId); if (typeof row.name === "string" && row.name && !s.name) s.name = row.name; }
        else if (p.scope === "subscription-scope") { s.scoped.add(row.id.toLowerCase()); s.checks.add(checkId); }
        else if (p.scope === "resource" && p.kind === "microsoft.authorization/roleassignments") {
          const gk = `${p.sub.toLowerCase()}|${p.rg.toLowerCase()}`;
          if (!groups.has(gk)) groups.set(gk, { sub: p.sub, rg: p.rg });
          s.scoped.add(row.id.toLowerCase());
          s.checks.add(checkId);
        } else if (p.scope === "resource") {
          const gk = `${p.sub.toLowerCase()}|${p.rg.toLowerCase()}`;
          if (!groups.has(gk)) groups.set(gk, { sub: p.sub, rg: p.rg });
          if (!res.has(p.key)) res.set(p.key, { kind: p.kind, name: null, tail: p.name, armId: p.armId, sub: p.sub, rg: p.rg, checks: new Set() });
          const r = res.get(p.key);
          r.checks.add(checkId);
          // the name comes from the line of the resource itself, not from an extension resource under it
          if (typeof row.name === "string" && row.name && row.id.toLowerCase() === p.armId.toLowerCase()) r.name = row.name;
        } else if (p.scope === "group") { const gk = `${p.sub.toLowerCase()}|${p.rg.toLowerCase()}`; if (!groups.has(gk)) groups.set(gk, { sub: p.sub, rg: p.rg }); s.checks.add(checkId); }
        else unparsed++;
      }
    }
  }

  // 2. severity (only from a valid severity-summary.json)
  const sev = severityByKey({ runDir, manifest, run });
  const countsByNode = new Map(); // node id -> { Critical: n, ... }
  const nodeOf = (id) => {
    const p = parseArmId(id);
    if (!p) return [];
    const chain = [];
    if (p.scope === "resource" && p.kind === "microsoft.authorization/roleassignments") chain.push(`rg:${h8(`${p.sub.toLowerCase()}|${p.rg.toLowerCase()}`)}`);
    else if (p.scope === "resource") chain.push(`res:${h8(p.key)}`, `rg:${h8(`${p.sub.toLowerCase()}|${p.rg.toLowerCase()}`)}`);
    else if (p.scope === "group") chain.push(`rg:${h8(`${p.sub.toLowerCase()}|${p.rg.toLowerCase()}`)}`);
    chain.push(`sub:${h8(p.sub.toLowerCase())}`);
    return chain;
  };
  if (sev.used) for (const f of sev.perFinding) {
    const touched = new Set(f.ids.flatMap(nodeOf));
    for (const n of touched) { const c = countsByNode.get(n) ?? {}; c[f.severity] = (c[f.severity] ?? 0) + 1; countsByNode.set(n, c); }
  }
  const badgesFor = (id) => SEVERITIES.filter((k) => countsByNode.get(id)?.[k]).map((k) => ({ kind: "severity", severity: k, count: countsByNode.get(id)[k] }));

  // 3. nodes
  const nodes = [{ id: "tenant", kind: "tenant", label: T.tenant, parent: null }];
  const scope = run.scope ?? {};
  const mgRaw = scope.managementGroup;
  let top = "tenant";
  if (mgRaw) {
    nodes.push({ id: "mg", kind: "managementGroup", label: !strict && !GUID.test(mgRaw) ? String(mgRaw).slice(0, 60) : T.mg, parent: "tenant" });
    top = "mg";
  }
  const subLabel = (s) => (strict ? s.seg : s.name ?? T.sub(s.seg.slice(-4)));
  const subKeysSeen = new Set(subs.keys());
  if (!strict) {
    for (const id of scope.subscriptions ?? []) getSub(id);
    for (const n of scope.notCovered ?? []) if (GUID.test(n.id ?? "")) getSub(n.id);
  }
  const notReadIds = new Set((scope.notCovered ?? []).map((n) => String(n.id).toLowerCase()));
  let notReadDrawn = 0;
  for (const [k, s] of [...subs].sort(([x], [y]) => cmp(x, y))) {
    void subKeysSeen;
    const id = `sub:${h8(k)}`;
    const n = { id, kind: "subscription", label: fit(subLabel(s)), parent: top, attributes: {} };
    if (!strict && notReadIds.has(k)) { n.badges = [{ kind: "info", text: T.notRead }]; notReadDrawn++; }
    if (s.scoped.size) n.attributes.subscriptionScope = String(s.scoped.size);
    n.attributes.checks = [...s.checks].sort().join(",");
    if (!n.attributes.checks) delete n.attributes.checks;
    const b = badgesFor(id);
    if (b.length) n.badges = [...(n.badges ?? []), ...b];
    nodes.push(n);
  }
  if (strict) {
    // the run's own ids are real subscription ids: only counts leave run.json in strict mode
    const seen = subs.size;
    const readable = Number.isInteger(scope.visible) ? Math.max(0, scope.visible - seen) : 0;
    const unread = (scope.notCovered ?? []).length;
    if (readable) nodes.push({ id: "sub:other", kind: "subscription", label: T.otherSubs(readable), parent: top, attributes: { aggregate: "true" } });
    if (unread) { nodes.push({ id: "sub:unread", kind: "subscription", label: T.unread(unread), parent: top, badges: [{ kind: "info", text: T.notRead }], attributes: { aggregate: "true" } }); notReadDrawn += unread; }
  }
  // resource groups and resources, with the cap
  const ranked = [...res.entries()].sort(([ka, a1], [kb, b1]) => b1.checks.size - a1.checks.size || cmp(ka, kb));
  const kept = new Set(ranked.slice(0, MAX_RESOURCE_NODES).map(([k]) => k));
  const omittedByGroup = new Map();
  const perGroup = new Map();
  for (const [k, r] of res) {
    const gk = `${r.sub.toLowerCase()}|${r.rg.toLowerCase()}`;
    perGroup.set(gk, (perGroup.get(gk) ?? 0) + 1);
    if (!kept.has(k)) omittedByGroup.set(gk, (omittedByGroup.get(gk) ?? 0) + 1);
  }
  for (const [gk, g] of [...groups].sort(([x], [y]) => cmp(x, y))) {
    const id = `rg:${h8(gk)}`;
    const attributes = { resources: String(perGroup.get(gk) ?? 0) };
    if (omittedByGroup.get(gk)) attributes.omitted = String(omittedByGroup.get(gk));
    const n = { id, kind: "resourceGroup", label: fit(g.rg), parent: `sub:${h8(g.sub.toLowerCase())}`, attributes };
    const b = badgesFor(id);
    if (b.length) n.badges = b;
    nodes.push(n);
  }
  for (const [k, r] of [...res].sort(([x], [y]) => cmp(x, y))) {
    if (!kept.has(k)) continue;
    const short = r.kind.split("/").at(-1);
    const raw = r.name ?? r.tail ?? short;
    const label = GUID.test(raw) ? `${short} …${raw.slice(-4)}` : raw;
    const id = `res:${h8(k)}`;
    const n = { id, kind: r.kind, label: fit(label), parent: `rg:${h8(`${r.sub.toLowerCase()}|${r.rg.toLowerCase()}`)}`, attributes: { checks: [...r.checks].sort().join(","), armId: r.armId } };
    const b = badgesFor(id);
    if (b.length) n.badges = b;
    nodes.push(n);
  }
  // a subscription knows how many resources it has with findings
  const subRes = new Map();
  for (const r of res.values()) subRes.set(r.sub.toLowerCase(), (subRes.get(r.sub.toLowerCase()) ?? 0) + 1);
  for (const n of nodes) if (n.kind === "subscription" && !n.attributes?.aggregate) { const k = [...subs.keys()].find((x) => `sub:${h8(x)}` === n.id); n.attributes.resources = String(subRes.get(k) ?? 0); }

  // 4. what is not covered, said in the topology itself
  const omitted = [...omittedByGroup.values()].reduce((x, y) => x + y, 0);
  const nv = [...states].filter(([, v]) => v.state === "not-verified" || v.state === "needs-questionnaire").map(([id, v]) => ({ check: id, reason: v.state === "needs-questionnaire" ? "needs-questionnaire" : v.reason })).sort((x, y) => cmp(x.check, y.check));
  const nvReasons = {};
  for (const x of nv) nvReasons[x.reason] = (nvReasons[x.reason] ?? 0) + 1;
  const NC = T.notCovered;
  const notCovered = [NC.offenders, NC.inventory, NC.relations, NC.counts];
  if (omitted) notCovered.push(NC.truncated(MAX_RESOURCE_NODES, omitted));
  const unreadCount = notReadDrawn || (scope.notCovered ?? []).length;
  if (unreadCount) notCovered.push(NC.scope(unreadCount));
  if (nv.length) notCovered.push(NC.notVerified(nv.length, Object.entries(nvReasons).sort(([x], [y]) => cmp(x, y)).map(([r, n]) => `${REASON_NAMES[lang][r] ?? r}: ${n}`).join(", ")));
  notCovered.push(NC.tags);
  if (run.fixtures !== false) notCovered.push(NC.fixtures);

  const lv = [
    { id: "L0", title: T.layers.L0, type: "tree", kinds: ["tenant", "managementGroup", "subscription"] },
    { id: "L1", title: T.layers.L1, type: "containers", per: "subscription", groupKind: "resourceGroup", maxPages: 12 },
    { id: "L2", title: T.layers.L2, type: "containers", kinds: NETWORK_KINDS, groupKind: "subscription" },
  ].filter((l) => levels.includes(l.id));
  return {
    schemaVersion: 1,
    title: (title ?? T.title(run.runId)).slice(0, 200),
    source: {
      kind: "azure-waf-review", runId: run.runId, fixtures: run.fixtures !== false, redact: run.redact, engineVersion: ENGINE_VERSION, catalogSha256: catalog.sha256.slice(0, 12),
      manifestSha256: sha256(readFileSync(join(runDir, "collected", "manifest.json"))).slice(0, 16), lang,
      scope: { visible: scope.visible ?? null, expected: scope.expected ?? null, complete: scope.complete ?? null },
      notVerified: nv, unparsedLines: unparsed,
      truncated: { resourcesDrawn: kept.size, resourcesOmitted: omitted }, labelsCut,
      severity: sev.used ? { used: true } : { used: false, reason: sev.reason },
    },
    nodes,
    edges: [],
    levels: lv,
    notCovered,
  };
}
