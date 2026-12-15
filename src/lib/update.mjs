// Update CLI-managed installations as a set, including declared skill dependencies.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { parseFrontmatter } from "./frontmatter.mjs";
import { inspect, markerFormat } from "./agents/marker.mjs";
import { targetKind } from "./agents/files.mjs";
import { install, readMarker, skillDigest, MARKER } from "./install.mjs";

function inspectEntry(e, force, adopt) {
  const result = { kind: e.kind, name: e.name, tools: e.tools, path: e.path, dependency: !!e.dependency };
  const refuse = message => ({ ...result, status: "refused", message });
  if (e.refused) return refuse(e.refused);
  const parent = dirname(e.path);
  if ([parent, dirname(parent)].some(path => targetKind(path) === "symlink")) return refuse("linked installation folder");
  const kind = targetKind(e.path);
  if (kind === "absent") return e.dependency ? { ...result, status: "would-install" } : refuse("not installed here; use add");
  if (kind === "symlink") return refuse("symbolic link");
  let edited, legacy = false;
  if (e.kind === "skill") {
    if (!lstatSync(e.path).isDirectory()) return refuse("expected a skill directory");
    const markerKind = targetKind(join(e.path, MARKER));
    const marker = markerKind === "file" ? readMarker(e.path) : null;
    if (markerKind === "absent") {
      if (!adopt.includes(e.name)) return refuse("unmanaged skill. Preview migration with --adopt " + e.name + " --dry-run");
      const file = join(e.path, "SKILL.md");
      if (targetKind(file) !== "file" || parseFrontmatter(readFileSync(file, "utf8"))?.name !== e.name)
        return refuse("SKILL.md must declare the matching skill name");
      result.notes = ["Adopting unmanaged skill. The entire directory will be backed up and replaced."];
    } else if (marker?.skill !== e.name) return refuse("invalid or mismatched install marker");
    const current = skillDigest(e.path);
    if (marker && current === skillDigest(e.item.dir)) return { ...result, status: "current" };
    if (e.name === "azure-waf-review") {
      const dir = join(e.path, "catalog");
      if (!existsSync(dir) || skillDigest(dir) !== skillDigest(join(e.item.dir, "catalog")))
        (result.notes ??= []).push("WAF catalog changed. Existing sealed runs may require the previous installation. Do not recollect or reset an active run.");
    }
    if (existsSync(join(e.path, "node_modules"))) (result.notes ??= []).push("Reinstall runtime dependencies in the updated skill. Existing node_modules stays in the backup.");
    legacy = !!marker && !marker.sha256;
    edited = !!marker && !legacy && current !== marker.sha256;
  } else {
    if (kind !== "file") return refuse("not a regular file");
    const text = readFileSync(e.path, "utf8");
    const state = inspect(text, markerFormat(e.target.ext));
    if (!state.marked) return refuse("unmanaged agent");
    if (text === e.conversion.content) return { ...result, status: "current" };
    edited = !state.intact;
    result.restricted = e.conversion.restricted;
    if (e.conversion.broadened) result.broader = e.conversion.broader;
  }
  if (edited && !force) return refuse("local changes detected; review before using update --force");
  const note = legacy ? "legacy marker without checksum; " : "";
  return { ...result, status: "would-replace", message: note + "previous copy will be backed up" };
}

export function runUpdate(entries, { adopt = [], force, dryRun, version }) {
  const results = entries.map(e => {
    try { return inspectEntry(e, force, adopt); }
    catch (err) { return { kind: e.kind, name: e.name, path: e.path, tools: e.tools, status: "refused", message: err.message }; }
  });
  if (results.some(r => r.status === "refused")) {
    for (const r of results) if (r.status.startsWith("would-")) {
      r.status = "blocked";
      r.message = "another target was refused; nothing changed";
    }
    return results;
  }
  if (dryRun) return results;
  const staged = [];
  try {
    for (const [i, e] of entries.entries()) {
      const r = results[i];
      if (r.status === "current") continue;
      // Keep previous copies outside auto-discovered skill and agent directories.
      const dir = dirname(e.path);
      mkdirSync(dir, { recursive: true });
      const slot = mkdtempSync(join(dirname(dir), ".agent-skills-backup-"));
      const next = join(slot, ".staged");
      const backup = join(slot, basename(e.path));
      staged.push({ e, r, next, backup, slot });
      if (e.kind === "skill") install({ skill: e.item, path: next }, { version });
      else writeFileSync(next, e.conversion.content, { flag: "wx", mode: 0o600 });

    }
    for (const item of staged) {
      const { e, r, next, backup } = item;
      if (inspectEntry(e, force, adopt).status !== r.status) throw new Error("installation changed during update");
      if (r.status === "would-replace") {
        renameSync(e.path, backup);
        r.backup = backup;
      }
      renameSync(next, e.path);
      item.written = true;
      r.status = r.backup ? "replaced" : "installed";
      if (r.backup) r.message = "backup: " + backup;
    }
  } catch (error) {
    for (const { e, r, next, backup, written } of staged.reverse()) {
      try {
        if (written) renameSync(e.path, next);
        if (r.backup) {
          if (existsSync(e.path)) throw new Error("target occupied");
          renameSync(backup, e.path);
        }
      } catch (rollback) {
        r.message = `restore failed: ${rollback.message}; backup: ${backup}`;
        r.status = "failed";
      }
    }
    for (const r of results) {
      if (["current", "failed"].includes(r.status)) continue;
      delete r.backup;
      r.status = "failed";
      r.message = error.message;
    }
  } finally {
    for (const { slot, backup, r } of staged) {
      if (!existsSync(backup) && !r.backup) {
        try { rmSync(slot, { recursive: true }); } catch { (r.notes ??= []).push("Unused staging directory: " + slot); }
      }
    }
  }
  return results;
}
