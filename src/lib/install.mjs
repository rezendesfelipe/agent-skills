// Plans and performs skill installs and removals in tools' skills folders.
import { createHash } from "node:crypto";
import { readdirSync, cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { skillsDir } from "./tools.mjs";

export const PACKAGE_NAME = "@frcloudsolutions/agent-skills";
export const MARKER = ".agent-skills.json";
const SKIP = new Set(["node_modules", MARKER]);

// Hash relative paths and bytes, independent of mtimes and package version.
export function skillDigest(dir) {
  const hash = createHash("sha256");
  function visit(path) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
      if (SKIP.has(entry.name)) continue;
      const file = join(path, entry.name);
      hash.update(JSON.stringify(entry.name));
      if (entry.isDirectory()) {
        hash.update("{");
        visit(file);
        hash.update("}");
      } else if (entry.isFile()) {
        hash.update(createHash("sha256").update(readFileSync(file)).digest());
      } else throw new Error("Unsupported link or special file: " + file);
    }
  }
  visit(dir);
  return hash.digest("hex");
}

/**
 * One target per (skill, folder). Tools that resolve to the same folder share a target.
 * @returns {{skill: object, tools: string[], path: string}[]}
 */
export function planTargets(skills, tools, scope, env) {
  const targets = new Map();
  for (const skill of skills) {
    for (const tool of tools) {
      const path = join(skillsDir(tool, scope, env), skill.name);
      if (!targets.has(path)) targets.set(path, { skill, tools: [], path });
      targets.get(path).tools.push(tool);
    }
  }
  return [...targets.values()];
}

export function readMarker(path) {
  try {
    const data = JSON.parse(readFileSync(join(path, MARKER), "utf8"));
    return data?.package === PACKAGE_NAME ? data : null;
  } catch {
    return null;
  }
}

/** @returns {"installed"|"replaced"|"skipped"|"would-install"|"would-replace"} */
export function install(target, { force = false, dryRun = false, version, now = new Date() }) {
  const exists = existsSync(target.path);
  if (exists && !force) return { status: "skipped", message: "already exists (use --force to replace it)" };
  if (dryRun) return { status: exists ? "would-replace" : "would-install" };
  if (exists) rmSync(target.path, { recursive: true, force: true });
  cpSync(target.skill.dir, target.path, {
    recursive: true,
    filter: (src) => !SKIP.has(basename(src)),
  });
  const marker = { package: PACKAGE_NAME, version, skill: target.skill.name, sha256: skillDigest(target.path), installedAt: now.toISOString() };
  writeFileSync(join(target.path, MARKER), JSON.stringify(marker, null, 2) + "\n");
  return { status: exists ? "replaced" : "installed" };
}

/** @returns {"removed"|"would-remove"|"not-found"|"not-managed"} */
export function remove(target, { dryRun = false }) {
  if (!existsSync(target.path)) return { status: "not-found", message: "not installed here" };
  if (!readMarker(target.path)) return { status: "not-managed", message: "not installed by agent-skills; left in place" };
  if (dryRun) return { status: "would-remove" };
  rmSync(target.path, { recursive: true, force: true });
  return { status: "removed" };
}

// "not-found" counts as success: removal is idempotent, the requested end state already holds.
// "present" is a skill an agent depends on that was already installed: it is left as it is and is not a failure.
export const OK_STATUSES = new Set(["current", "installed", "replaced", "would-install", "would-replace", "removed", "would-remove", "not-found", "present"]);

/** Skills from the catalog that this CLI installed for at least one of the tools. */
export function installedSkills(catalog, tools, scope, env) {
  return catalog.filter((skill) =>
    tools.some((tool) => readMarker(join(skillsDir(tool, scope, env), skill.name))),
  );
}
