#!/usr/bin/env node
// Library of the PreToolUse guard for the `azure-waf-reviewer` subagent (Claude Code only); hooks/azure-waf-reviewer-guard.mjs is the entry and calls main().
// Node 20, no dependency, no write, no network.
// OpenSpec change add-azure-waf-review-agent, PR 4 (spec "Guard hook", design Decision 3 "Guard v2").
//
// It is one layer, not a guarantee. The real boundary is the Azure role of the dedicated identity (Reader and Security Reader).
//   - It acts only when `agent_type` is EXACTLY `azure-waf-reviewer` or `azure-waf-review:azure-waf-reviewer` (plugin hooks fire for the
//     whole session, so for every other agent and for the main conversation it exits 0 and prints nothing). Whether Claude Code sends the
//     namespaced value for THIS agent was taken from the precedent (stacks-auditor) and is NOT verified live.
//   - Once the agent is recognized it FAILS CLOSED: any exception, an unknown tool, a malformed input or an HOME that cannot be resolved
//     denies (exit 2, reason on stderr).
//   - hooks/hooks.json sets `"onFailure": "block"`, so a guard that cannot start (Node missing, the script gone), exits with a code other
//     than 0 or 2, times out or prints invalid output also blocks the call. That is fail closed for this agent AND for every other matched
//     call of the session until the plugin is disabled: install the plugin only in the audit distro (README, "Hook failure mode").
//   - It reads its input first: unreadable, empty or unparseable input exits 2 (a guard that cannot read its input counts as a failure, D5).
//   - It FAILS OPEN on a Claude Code earlier than 2.1.295 (the field is ignored) and when an administrator disables plugin hooks.
// Bash: it rejects shell metacharacters wholesale (no quotes, no escapes, no non-ASCII) instead of parsing the shell, and allows a short
// list of shapes (agents/azure-waf-reviewer.md lists the same lines; a test keeps both equal). Flags are an ALLOWLIST per subcommand with the
// format of each value. Write and Edit: two files of the current run. Read, Grep, Glob: the current run folder and the skill folders.
// MCP: the server `azure-waf`, an exact list of tools, never an authentication method other than `credential`.
// What stays NOT verified: the key that carries the path in `tool_input` for Grep and Glob (taken from the hooks documentation), that the
// matchers fire for a subagent, a check-then-use race on symbolic links, native Windows PowerShell and cmd.
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The agent's `name` (agents/azure-waf-reviewer.md) and the plugin's `name`; a test keeps both equal to the files. */
export const AGENT = "azure-waf-reviewer";
export const PLUGIN = "azure-waf-review";
/** The only two `agent_type` values the guard applies to, compared with `===`: no suffix, pattern, case folding or trimming. */
export const AGENTS = new Set([AGENT, `${PLUGIN}:${AGENT}`]);

/** The allowed command shapes, in the words the agent's instructions use (a test keeps them line for line equal). */
export const SHAPES = [
  "ls -d <path>...",
  "test -f <path>",
  "test -d <path>",
  "node --version",
  "node <waf-engine> plan --run-id <id> [--pillars <list>] [--json]",
  "node <waf-engine> collect --run <id> [--pillar <name>] [--check <check-id>] [--resume] [--json]",
  "node <waf-engine> seal-check --run <id> [--require-assessment] [--json]",
  "node <waf-engine> coverage --run <id> [--lang en|pt-BR] [--json]",
  "node <waf-engine> questionnaire --run <id> [--json]",
  "node <waf-engine> map --run <id> [--lang en|pt-BR] [--json]",
  "node <waf-engine> topology --run <id> [--mode findings|dependencies|iam] [--lang en|pt-BR] [--levels L0,L1,L2] [--json]",
  "node <waf-engine> cap-check --run <id> [--json]",
  "node <waf-engine> render --run <id>",
  "node <waf-engine> status --run <id> [--json] [--message]",
  "node <assess-engine> init --out <run> --root <run>/collected --model <id> [--client|--title|--author|--version <word>] [--date <YYYY-MM-DD>] [--lang en|pt-BR] [--scope-file <skill>/references/scope.azure-waf.pt-BR.json]",
  "node <assess-engine> inventory|classify|check|review|finish|status --out <run> [--json]",
  "node <assess-engine> verify --out <run> [--catalog azure-waf=<skill>/catalog/azure-waf-controls.json] [--json]",
  "node <diagram-engine> build --topology <run>/topology.json|topology-dependencies.json|topology-iam.json --out <run>/diagram/<name>.drawio [--lang en|pt-BR] [--severity-summary <run>/severity-summary.json --assessment <run>/assessment.json]",
  "node <diagram-engine> check <run>/diagram/<name>.drawio [--edited]",
];

export const MCP_SERVER = "azure-waf";
/**
 * The exact tools of the optional MCP configuration (references/azure-mcp-optional.md carries the same list in its `--tool` arguments; a test keeps both
 * equal). They are CANDIDATE names derived from the documented pattern: only `azmcp_subscription_list` and `azmcp_group_list` appear verbatim in the
 * documentation read on 2026-11-29. The real names come from `tools list` of the pinned version (manual test M-8); a name that differs makes the tool
 * unusable here until both lists are changed, which is the safe failure.
 */
export const MCP_TOOLS = [
  "azmcp_subscription_list",
  "azmcp_group_list",
  "azmcp_group_resource_list",
  "azmcp_advisor_recommendation_list",
  "azmcp_policy_assignment_list",
  "azmcp_role_assignment_list",
  "azmcp_resourcehealth_availability-status_get",
];

/**
 * The user-scope skills folders of the five supported tools, relative to the home directory: the ONLY places outside the plugin where an engine is
 * trusted (equal to the `user` folders of src/lib/tools.mjs, by a test). Project-scope folders live inside the audited folder, which is untrusted.
 */
export const USER_SKILL_FOLDERS = [".claude/skills", ".agents/skills", ".gemini/skills", ".cursor/skills", ".copilot/skills"];

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINES = {
  waf: { skill: "azure-waf-review", file: "waf.mjs" },
  assess: { skill: "assessment-report", file: "assess.mjs" },
  diagram: { skill: "architecture-diagram", file: "diagram.mjs" },
};
const SKILL_NAMES = ["azure-waf-review", "architecture-diagram", "assessment-report"];
/** The plugin's own copy of a skill: assessment-report is the sibling plugin (repository layout; the installed layout is not verified). */
const ownSkillDir = (skill) => (skill === "assessment-report" ? join(PLUGIN_ROOT, "..", "assessment-report", "skills", skill) : join(PLUGIN_ROOT, "skills", skill));

// RULE: the guard approves a command only when it is SURE what the shell will hand to the program. It does not model quoting at all: any
// quote, backslash, newline or character of ; & | < > ` $ ( ) { } ! * ? [ ] # denies the whole command, and so does every control and every
// non-ASCII character (a Unicode space or look-alike is never a word separator for the guard, and may be one for another shell). What is left
// is words separated by spaces or tabs, where the one thing the shell still rewrites is a tilde, handled by `tildeOk`.
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\u0000-\u0008\u000a-\u001f\u007f-\uffff;&|<>`$(){}\\!*?[\]#"']/;

const deny = (reason) => ({ allow: false, reason });
const allow = () => ({ allow: true });

/** Words separated by spaces and tabs (the command has no quote, so nothing else can group or split them). */
export const tokenize = (cmd) => cmd.split(/[ \t]+/).filter(Boolean);
/** A `~` is allowed only as the first character of a word followed by `/` (the shell expands it there, unquoted); anywhere else it is denied. */
const tildeOk = (token) => !token.includes("~") || (token.startsWith("~/") && token.indexOf("~", 1) === -1);
const isPath = (t) => typeof t === "string" && t.length > 0 && !t.startsWith("-");
const hasDotDot = (p) => p.split(/[\\/]/).includes("..");

const realOf = (p) => { try { return realpathSync(p); } catch { return null; } };
const norm = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
const same = (a, b) => norm(a) === norm(b);
const within = (child, parent) => { const r = relative(norm(parent), norm(child)); return r === "" || (!r.startsWith("..") && !isAbsolute(r)); };

/** `~/x` is the home directory plus `x`; any other path is relative to the working directory. */
export const expand = (p, cwd, home) => (p.startsWith("~/") ? join(home, p.slice(2)) : resolve(cwd, p));

/** The real path of something that may not exist yet: the real path of its nearest existing ancestor plus the rest. Null when a link dangles. */
function futureReal(abs) {
  let head = resolve(abs);
  const tail = [];
  for (let i = 0; i < 4096; i++) {
    try { lstatSync(head); break; } catch {
      const parent = dirname(head);
      if (parent === head) return null;
      tail.unshift(basename(head));
      head = parent;
    }
  }
  const r = realOf(head);
  if (!r) return null;
  return tail.length ? join(r, ...tail) : r;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// places the agent must never read, probe or write through
// ---------------------------------------------------------------------------------------------------------------------------------
const SENSITIVE_DIRS = new Set([".azure", ".ssh", ".gnupg", ".aws", ".kube"]);
const SENSITIVE_FILES = new Set([".netrc", ".git-credentials", ".npmrc", ".pypirc", "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519", "aliases.json", "msal_token_cache.json", "msal_token_cache.bin", "accesstokens.json", "service_principal_entries.json"]);
/** The folders where the engine keeps the alias file (`--redact strict`): outside every run folder, and denied to every read tool. */
export function stateDirs(home, env = process.env) {
  return [
    join(env.XDG_STATE_HOME || join(home, ".local", "state"), "waf-review"),
    join(home, ".local", "state", "waf-review"),
    env.LOCALAPPDATA ? join(env.LOCALAPPDATA, "waf-review") : null,
    join(home, "AppData", "Local", "waf-review"),
  ].filter(Boolean);
}
function sensitiveForm(f, { home, env }) {
  const segs = f.split(/[\\/]+/).map((s) => s.toLowerCase());
  for (let i = 0; i < segs.length; i++) {
    if (SENSITIVE_DIRS.has(segs[i])) return `${segs[i]} holds credentials or keys`;
    if (segs[i] === ".claude" && segs[i + 1] === "projects") return "~/.claude/projects holds the transcripts of every session";
  }
  const base = segs[segs.length - 1] ?? "";
  if (base === ".env" || base.startsWith(".env.")) return "a .env file holds secrets";
  if (SENSITIVE_FILES.has(base)) return `${base} is a credential, key or alias file`;
  if (process.platform !== "win32" && /^\/(proc|sys|dev)(\/|$)/.test(f)) return "/proc, /sys and /dev expose the environment of processes and devices";
  if (stateDirs(home, env).some((d) => within(f, d))) return "the state folder holds the alias file of --redact strict, which never goes to the model";
  return null;
}
/** Null when the path (as written and once resolved) is not one of the places above; otherwise the reason. */
function sensitive(abs, ctx) {
  const forms = [abs];
  const r = realOf(abs);
  if (r && r !== abs) forms.push(r);
  for (const f of forms) { const why = sensitiveForm(f, ctx); if (why) return why; }
  return null;
}

/** Windows-only rules for a path as written (pure, so a test can run them on any OS). Null when nothing is wrong. */
export function winPathProblem(p) {
  if (/^(\\\\|\/\/)[?.]/.test(p)) return "a long-path or device prefix is not accepted";
  if (/^(\\\\|\/\/)/.test(p)) return "a network (UNC) path is not accepted";
  if (/^[A-Za-z]:(?![\\/])/.test(p)) return "a drive-relative path is not accepted";
  const rest = p.replace(/^[A-Za-z]:/, "");
  if (rest.includes(":")) return "a colon (an alternate data stream) is not accepted";
  for (const seg of rest.split(/[\\/]+/)) {
    if (seg === "" || seg === "." || seg === "..") continue;
    if (/[<>|?*"]/.test(seg)) return `"${seg}": a character Windows does not allow in a name`;
    if (seg.includes("~")) return `"${seg}": a tilde may be an 8.3 short name, which names a different path than it shows`;
    if (/[. ]$/.test(seg)) return `"${seg}": Windows drops a trailing dot or space, so the name is not what it shows`;
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(seg)) return `"${seg}" is a reserved Windows device name`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the current run
// ---------------------------------------------------------------------------------------------------------------------------------
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const validRunId = (id) => typeof id === "string" && RUN_ID.test(id) && !/[. ]$/.test(id) && !id.includes("..") && !RESERVED.test(id);

const HEX64 = /^[0-9a-f]{64}$/;
const CLOCK_MARGIN_MS = 5 * 60 * 1000;
const MAX_CONSENT_BYTES = 262144;
/**
 * A strict structural check of a consent.json, with no engine code imported (the guard is started for every call of the session, so it stays small
 * and has no dependency): the shape `waf.mjs consent` writes (schema, run id equal to the folder's, UTC time not in the future, stage, redaction,
 * budget, hashes, identity, scope and acknowledgments). It does NOT recompute the hashes: whoever can write a consent.json that passes this check
 * can also write one that passes the engine's own check, and that case is outside what a guard can stop. What it stops is a stray file, a copy
 * with the wrong run id, and a `{}` that only has a new modification time. Returns the reason or null.
 */
export function consentFileProblem(text, runId, now = Date.now()) {
  if (text.length > MAX_CONSENT_BYTES) return "it is larger than 256 KiB";
  let c;
  try { c = JSON.parse(text); } catch { return "it is not JSON"; }
  if (!c || typeof c !== "object" || Array.isArray(c)) return "it is not a JSON object";
  if (c.schema !== "waf-consent/1") return "its schema is not waf-consent/1";
  if (c.runId !== runId) return "its runId is not the name of its folder";
  if (typeof c.createdAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(c.createdAt)) return "its createdAt is not a UTC time";
  const t = Date.parse(c.createdAt);
  if (!Number.isFinite(t)) return "its createdAt is not a time";
  if (t > now + CLOCK_MARGIN_MS) return "its createdAt is in the future";
  if (!["nonprod", "prod", "root-mg"].includes(c.stage)) return "its stage is not nonprod, prod or root-mg";
  if (!["default", "strict"].includes(c.redact)) return "its redact is not default or strict";
  if (!Number.isInteger(c.queryBudget) || c.queryBudget < 1 || c.queryBudget > 100000) return "its queryBudget is not an integer from 1 to 100000";
  if (!HEX64.test(c.textSha256 ?? "") || !HEX64.test(c.storedTextSha256 ?? "")) return "its text hashes are not SHA-256";
  if (!HEX64.test(c.tenant?.sha256 ?? "")) return "its tenant hash is not SHA-256";
  for (const k of ["identity", "scope", "acks"]) if (!c[k] || typeof c[k] !== "object" || Array.isArray(c[k])) return `its ${k} is missing`;
  return null;
}

/**
 * The current run: the run folder under `<cwd>/waf-review/` whose `consent.json` was written last. The spec says "the current run" and nothing says
 * how the guard learns it; the user starts a run by running `consent` (the agent cannot write consent.json), so the newest consent is the run the user
 * just authorized. It is a modification time, which a tar or zip can set to anything, so three things must hold for the NEWEST one, and when any fails
 * the guard refuses instead of falling back to an older run or guessing: the file is a valid consent (consentFileProblem), its modification time is
 * not later than now plus five minutes, and no other run has the same time. A link in place of `waf-review`, of a run or of consent.json, and a name
 * that is not a valid run id, are never candidates. To continue an older run the user runs consent for it again (tasks.md, "Notes on PR 4").
 * @returns {{id: string, dir: string, real: string} | {problem: string}}
 */
export function currentRun(cwd, now = Date.now()) {
  if (typeof cwd !== "string" || !cwd || !isAbsolute(cwd)) return { problem: "the working directory is not an absolute path (Claude Code sends one), so the guard cannot find the current run" };
  const cwdReal = realOf(cwd);
  if (!cwdReal) return { problem: "the working directory does not exist, so the guard cannot find the current run" };
  if (basename(dirname(cwdReal)) === "waf-review")
    return { problem: "The working directory is inside a run. Stop and ask the main session to restart the reviewer at the audit root (the parent of waf-review). Do not repeat consent." };
  const base = join(cwdReal, "waf-review");
  let st;
  try { st = lstatSync(base); } catch { return { problem: `there is no waf-review folder in ${cwdReal}: the user has not run consent here, so there is no current run` }; }
  if (st.isSymbolicLink()) return { problem: "waf-review is a symbolic link; the guard does not follow it" };
  if (!st.isDirectory()) return { problem: "waf-review is not a folder" };
  const found = [];
  for (const name of readdirSync(base)) {
    if (!validRunId(name)) continue;
    try {
      const d = lstatSync(join(base, name));
      if (d.isSymbolicLink() || !d.isDirectory()) continue;
      const c = lstatSync(join(base, name, "consent.json"));
      if (c.isSymbolicLink() || !c.isFile()) continue;
      found.push({ id: name, t: c.mtimeMs, size: c.size });
    } catch { /* no consent.json: not a run the user authorized */ }
  }
  if (!found.length) return { problem: "no run folder with a consent.json under waf-review/: the user must run `waf.mjs consent` first (the agent cannot)" };
  const top = Math.max(...found.map((f) => f.t));
  const tied = found.filter((f) => f.t === top);
  if (tied.length > 1) return { problem: `the current run is ambiguous: ${tied.length} runs have a consent.json written at the same time` };
  const win = tied[0];
  if (win.t > now + CLOCK_MARGIN_MS) return { problem: `the newest consent.json (run ${JSON.stringify(win.id)}) is dated in the future (by its modification time, which an archive can set): the guard refuses to pick a run by it; look at the folder waf-review/ and run consent again` };
  if (win.size > MAX_CONSENT_BYTES) return { problem: `the newest consent.json (run ${JSON.stringify(win.id)}) is larger than 256 KiB, so it is not one the engine wrote` };
  let text;
  try { text = readFileSync(join(base, win.id, "consent.json"), "utf8"); } catch { return { problem: `the newest consent.json (run ${JSON.stringify(win.id)}) cannot be read` }; }
  const bad = consentFileProblem(text, win.id, now);
  if (bad) return { problem: `the newest consent.json (run ${JSON.stringify(win.id)}) is not a valid one: ${bad}; the guard refuses to pick another run in its place` };
  const dir = join(base, win.id);
  const real = realOf(dir);
  if (!real || !same(real, dir)) return { problem: "the current run folder resolves to another place (a link in its path); the guard does not follow it" };
  return { id: win.id, dir, real };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// trusted engines and skill files
// ---------------------------------------------------------------------------------------------------------------------------------
/** Real paths of the folders of one skill the guard trusts: the plugin's own, then the user's, for the five tools. */
const trustedSkillDirs = (skill, home) => [ownSkillDir(skill), ...USER_SKILL_FOLDERS.map((f) => join(home, f, skill))].map(realOf).filter(Boolean);

/** The folders (real paths) a Read, Grep or Glob may touch besides the current run: every skill of the plugin, assessment-report and the user's copies. */
const skillRoots = (home) => [join(PLUGIN_ROOT, "skills"), ownSkillDir("assessment-report"), ...SKILL_NAMES.flatMap((s) => USER_SKILL_FOLDERS.map((f) => join(home, f, s)))].map(realOf).filter(Boolean);

/**
 * Does `given` name a file we trust? It must resolve (realpath, so a link is followed), have no `..`, lie neither as written nor once resolved
 * inside the working directory (the audit folder is untrusted), and be exactly `want(dir)` for a trusted skill folder. Null when fine, else the reason.
 */
function untrusted(given, what, skill, rel, { cwd, home }) {
  if (hasDotDot(given)) return `${what} has a ".." segment`;
  if (given.endsWith("/")) return `${what} ends with a slash`;
  const abs = expand(given, cwd, home);
  const real = realOf(abs);
  if (!real) return `${what} does not exist or does not resolve`;
  const cwdReal = realOf(cwd) ?? resolve(cwd);
  if (within(abs, resolve(cwd)) || within(real, cwdReal)) return `${what} is inside the working directory, that is, inside the audit folder, which is untrusted`;
  if (!trustedSkillDirs(skill, home).some((d) => same(real, join(d, ...rel)))) {
    return `${what} is not the one of this plugin or one installed in the user's skills folders (${USER_SKILL_FOLDERS.map((f) => `~/${f}`).join(", ")}); a copy elsewhere is never run`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// flag grammar of the three engines: an ALLOWLIST per subcommand, with the format of each value
// ---------------------------------------------------------------------------------------------------------------------------------
const PILLARS = ["security", "reliability", "cost", "operations", "performance"];
const word = (v) => (/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(v) ? null : "a plain word of letters, digits, dot, dash or underscore (the guard allows no quote, so a value with a space cannot be passed)");
const VALUES = {
  pillars: (v) => { const l = v.split(","); return l.every((p) => PILLARS.includes(p)) && new Set(l).size === l.length ? null : `a comma-separated list of ${PILLARS.join(", ")} (no repeat)`; },
  pillar: (v) => (PILLARS.includes(v) ? null : `one of ${PILLARS.join(", ")}`),
  check: (v) => (/^[A-Z]{2}-[A-Z0-9]+(?:-[A-Z0-9]+)*-[0-9]{3}$/.test(v) ? null : "a catalog check id such as SE-STG-001"),
  lang: (v) => (v === "en" || v === "pt-BR" ? null : "en or pt-BR"),
  mode: (v) => (["findings", "dependencies", "iam"].includes(v) ? null : "findings, dependencies or iam"),
  levels: (v) => { const l = v.split(","); return l.every((x) => ["L0", "L1", "L2"].includes(x)) && new Set(l).size === l.length ? null : "a comma-separated subset of L0, L1, L2"; },
  word,
  model: (v) => (/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(v) ? null : "a model identifier of letters, digits, dot, dash, colon or underscore"),
  date: (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? null : "a date as YYYY-MM-DD"; },
};
const BOOL = Symbol("bool");
const WAF_RUN = { "--run": "run" };
const WAF = {
  plan: { flags: { "--run-id": "run", "--pillars": "pillars", "--json": BOOL }, need: ["--run-id"] },
  collect: { flags: { ...WAF_RUN, "--pillar": "pillar", "--check": "check", "--resume": BOOL, "--json": BOOL }, need: ["--run"] },
  "seal-check": { flags: { ...WAF_RUN, "--require-assessment": BOOL, "--json": BOOL }, need: ["--run"] },
  coverage: { flags: { ...WAF_RUN, "--lang": "lang", "--json": BOOL }, need: ["--run"] },
  questionnaire: { flags: { ...WAF_RUN, "--json": BOOL }, need: ["--run"] },
  map: { flags: { ...WAF_RUN, "--lang": "lang", "--json": BOOL }, need: ["--run"] },
  topology: { flags: { ...WAF_RUN, "--mode": "mode", "--lang": "lang", "--levels": "levels", "--json": BOOL }, need: ["--run"] },
  "cap-check": { flags: { ...WAF_RUN, "--json": BOOL }, need: ["--run"] },
  render: { flags: { ...WAF_RUN }, need: ["--run"] },
  status: { flags: { ...WAF_RUN, "--json": BOOL, "--message": BOOL }, need: ["--run"] },
};
const OUT = { "--out": "out" };
const ASSESS = {
  init: { flags: { ...OUT, "--root": "root", "--model": "model", "--client": "word", "--title": "word", "--author": "word", "--version": "word", "--date": "date", "--lang": "lang", "--scope-file": "scopefile" }, need: ["--out", "--root", "--model"] },
  inventory: { flags: { ...OUT, "--json": BOOL }, need: ["--out"] },
  verify: { flags: { ...OUT, "--catalog": "catalog", "--json": BOOL }, need: ["--out"] },
  classify: { flags: { ...OUT, "--json": BOOL }, need: ["--out"] },
  check: { flags: { ...OUT, "--json": BOOL }, need: ["--out"] },
  review: { flags: { ...OUT, "--json": BOOL }, need: ["--out"] },
  finish: { flags: { ...OUT, "--json": BOOL }, need: ["--out"] },
  status: { flags: { ...OUT, "--json": BOOL }, need: ["--out"] },
};
const DIAGRAM = {
  build: { flags: { "--topology": "topology", "--out": "drawio", "--lang": "lang", "--severity-summary": "severity", "--assessment": "assessment" }, need: ["--topology", "--out"], together: ["--severity-summary", "--assessment"] },
  check: { flags: { "--edited": BOOL }, positional: "drawioFile" },
};
/** The flags of every subcommand, for the parity test with SHAPES and the agent's list (the grammar below is the one the guard applies). */
export const GRAMMAR = Object.fromEntries(Object.entries({ waf: WAF, assess: ASSESS, diagram: DIAGRAM }).map(([e, t]) => [e, Object.fromEntries(Object.entries(t).map(([sub, spec]) => [sub, spec.flags]))]));
/** What the spec and the user's own commands keep out of the agent's hands, named so the reason is clear. */
const NAMED_DENIALS = {
  consent: "consent is the user's: they run it in their own terminal, and nobody can answer its typed confirmations for them",
  reverify: "reverify re-runs a query with the user's own login and is the user's",
  purge: "purge deletes a run and is the user's",
  render: "assess.mjs render is not allowed: the only render is `waf.mjs render`, which runs seal-check and cap-check first",
  capture: "assess.mjs capture records evidence from a command, but collected data is already sealed by the collector",
  schema: "assess.mjs schema is not on the allowlist",
};

/** Parses the tokens after the subcommand against a spec. Returns {values} or {problem}. */
function parseFlags(tokens, spec, where) {
  const values = new Map();
  const positional = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!t.startsWith("--")) { positional.push(t); continue; }
    const kind = Object.hasOwn(spec.flags, t) ? spec.flags[t] : undefined;
    if (kind === undefined) {
      const name = t.split("=")[0];
      if (/^--(approve|force|fixtures|stage|az|redact|catalog|scope|scope-file|query-budget|root|out|run|run-id)$/.test(name) || t.includes("=")) return { problem: `${where}: the flag ${t} is not allowed for this subcommand${t.includes("=") ? " (write the flag and its value as two words; the guard accepts no --flag=value)" : ""}` };
      return { problem: `${where}: the flag ${t} is not on the allowlist of this subcommand` };
    }
    if (values.has(t)) return { problem: `${where}: the flag ${t} is repeated` };
    if (kind === BOOL) { values.set(t, true); continue; }
    const v = tokens[i + 1];
    if (v === undefined || v.startsWith("--")) return { problem: `${where}: the flag ${t} needs a value` };
    values.set(t, { kind, v });
    i++;
  }
  if (spec.positional) { if (positional.length !== 1) return { problem: `${where}: exactly one file is expected` }; }
  else if (positional.length) return { problem: `${where}: unexpected word "${positional[0]}" (a flag was expected)` };
  for (const n of spec.need ?? []) if (!values.has(n)) return { problem: `${where}: ${n} is required` };
  if (spec.needAny && !spec.needAny.some((n) => values.has(n))) return { problem: `${where}: one of ${spec.needAny.join(" or ")} is required` };
  if (spec.together && spec.together.some((n) => values.has(n)) && !spec.together.every((n) => values.has(n))) return { problem: `${where}: ${spec.together.join(" and ")} are given together or not at all (both are needed for severity badges)` };
  return { values, positional };
}

const noDotDot = (v, what) => (hasDotDot(v) ? `${what} has a ".." segment` : v.endsWith("/") ? `${what} ends with a slash` : null);

/** A path value that must be exactly `rel` below the current run folder (it may not exist yet, but no link may be on the way). */
function exactInRun(v, rel, cur, c, what) {
  const bad = noDotDot(v, what) ?? sensitive(expand(v, c.cwd, c.home), c);
  if (bad) return bad;
  const real = futureReal(expand(v, c.cwd, c.home));
  const want = join(cur.real, ...rel);
  if (!real || !same(real, want)) return `${what} must be ${rel.length ? `waf-review/${cur.id}/${rel.join("/")}` : `the current run folder waf-review/${cur.id}`}, not ${JSON.stringify(v.slice(0, 80))}`;
  return null;
}

/** Validates one flag value against the kind the grammar names. Returns a reason or null. */
function checkValue(kind, v, cur, c, flag) {
  if (VALUES[kind]) { const why = VALUES[kind](v); return why ? `${flag}: expected ${why}` : null; }
  const need = () => (cur.problem ? cur.problem : null);
  switch (kind) {
    case "run": {
      if (need()) return need();
      if (validRunId(v)) return v === cur.id ? null : `${flag} names run ${JSON.stringify(v)}, which is not the current run (${cur.id})`;
      const m = /^waf-review\/([^/]+)$/.exec(v);
      if (m && validRunId(m[1])) return m[1] === cur.id ? null : `${flag} names run ${JSON.stringify(m[1])}, which is not the current run (${cur.id})`;
      return exactInRun(v, [], cur, c, flag);
    }
    case "out": return need() ?? exactInRun(v, [], cur, c, flag);
    case "root": {
      if (need()) return need();
      const w = exactInRun(v, ["collected"], cur, c, flag);
      if (w) return w;
      try { return lstatSync(join(cur.real, "collected")).isDirectory() ? null : `${flag}: collected is not a folder`; } catch { return `${flag}: collected/ does not exist yet: run collect first`; }
    }
    case "topology": {
      if (need()) return need();
      const name = basename(v);
      if (!["topology.json", "topology-dependencies.json", "topology-iam.json"].includes(name)) return `${flag}: must be topology.json, topology-dependencies.json or topology-iam.json of the current run folder`;
      return exactInRun(v, [name], cur, c, flag);
    }
    case "severity": return need() ?? exactInRun(v, ["severity-summary.json"], cur, c, flag);
    case "assessment": return need() ?? exactInRun(v, ["assessment.json"], cur, c, flag);
    case "drawio": case "drawioFile": {
      if (need()) return need();
      const name = basename(v);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.drawio$/.test(name)) return `${flag}: the file name must be plain, one word and end in .drawio`;
      return exactInRun(v, ["diagram", name], cur, c, flag);
    }
    case "scopefile": {
      const why = untrusted(v, flag, "azure-waf-review", ["references", "scope.azure-waf.pt-BR.json"], c);
      return why ? `${flag}: only the scope file shipped with the skill (references/scope.azure-waf.pt-BR.json of this plugin or of the user's copy) is accepted: ${why}` : null;
    }
    case "catalog": {
      const i = v.indexOf("=");
      if (i < 0 || v.slice(0, i) !== "azure-waf") return `${flag}: only azure-waf=<the control list shipped with the skill> is accepted`;
      const why = untrusted(v.slice(i + 1), flag, "azure-waf-review", ["catalog", "azure-waf-controls.json"], c);
      return why ? `${flag}: only the control list shipped with the skill (catalog/azure-waf-controls.json) is accepted: ${why}` : null;
    }
    default: return `${flag}: unknown value kind`;
  }
}

function decideEngine(kind, tokens, c) {
  const sub = tokens[0];
  const table = { waf: WAF, assess: ASSESS, diagram: DIAGRAM }[kind];
  if (sub === undefined || sub.startsWith("-")) return deny(`name a subcommand right after the engine (${Object.keys(table).join(", ")}); flags come after it`);
  if (Object.hasOwn(NAMED_DENIALS, sub) && !(kind === "assess" && sub === "status") && !Object.hasOwn(table, sub)) return deny(`\`${sub}\` is not allowed for the agent: ${NAMED_DENIALS[sub]}`);
  if (kind === "assess" && sub === "render") return deny(NAMED_DENIALS.render);
  if (!Object.hasOwn(table, sub)) return deny(`\`${sub}\` is not on the allowlist of ${ENGINES[kind].file} (${Object.keys(table).join(", ")})`);
  const spec = table[sub];
  const where = `${ENGINES[kind].file} ${sub}`;
  const parsed = parseFlags(tokens.slice(1), spec, where);
  if (parsed.problem) return deny(parsed.problem);
  const cur = currentRun(c.cwd);
  for (const [flag, val] of parsed.values) {
    if (val === true) continue;
    const why = checkValue(val.kind, val.v, cur, c, flag);
    if (why) return deny(`${where}: ${why}`);
  }
  for (const p of parsed.positional ?? []) { const why = checkValue(spec.positional, p, cur, c, "the file"); if (why) return deny(`${where}: ${why}`); }
  return allow();
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Bash
// ---------------------------------------------------------------------------------------------------------------------------------
/**
 * @param {string} command the Bash command of the call
 * @param {{cwd?: string, home?: string, env?: object}} ctx `home` and `env` are for tests; the hook uses the user's
 * @returns {{allow: true} | {allow: false, reason: string}}
 */
export function decide(command, { cwd, home = homedir(), env = process.env } = {}) {
  if (typeof command !== "string" || !command.trim()) return deny("empty command");
  if (FORBIDDEN.test(command)) return deny("shell metacharacters (newline ; & | < > ` $ ( ) { } escapes, quotes, globs, comments, control and non-ASCII characters) are not allowed: run one plain command, and write paths bare");
  if (typeof cwd !== "string" || !isAbsolute(cwd) || !realOf(cwd)) return deny("the working directory is not an absolute path of an existing folder (Claude Code sends one), so the guard cannot resolve paths");
  const c = { cwd, home, env };
  const t = tokenize(command);
  const badTilde = t.find((x) => !tildeOk(x));
  if (badTilde !== undefined) return deny(`"${badTilde}": a tilde is allowed only as the first character of a word, followed by "/" (the shell expands it there; anywhere else the guard cannot be sure what the program receives)`);

  const probe = (token) => { const why = sensitive(expand(token, cwd, home), c); return why ? deny(`${token}: ${why}; not even its existence is probed`) : null; };
  switch (t[0]) {
    case "ls":
      if (t[1] === "-d" && t.length > 2 && t.slice(2).every(isPath)) { for (const p of t.slice(2)) { const d = probe(p); if (d) return d; } return allow(); }
      return deny("only `ls -d <path>...` is allowed");
    case "test":
      if (t.length === 3 && (t[1] === "-f" || t[1] === "-d") && isPath(t[2])) return probe(t[2]) ?? allow();
      return deny("only `test -f <path>` and `test -d <path>` are allowed");
    case "node": {
      if (t.length === 2 && t[1] === "--version") return allow();
      const engine = t[1];
      const kind = Object.keys(ENGINES).find((k) => isPath(engine) && (engine === `${ENGINES[k].skill}/scripts/${ENGINES[k].file}` || engine.endsWith(`/${ENGINES[k].skill}/scripts/${ENGINES[k].file}`)));
      if (!kind) return deny("node may only run the engines waf.mjs (azure-waf-review), assess.mjs (assessment-report) and diagram.mjs (architecture-diagram) of this plugin or of the user's skills folders, or print its version");
      const e = ENGINES[kind];
      const why = untrusted(engine, "the engine", e.skill, ["scripts", e.file], c);
      if (why) return deny(why);
      return decideEngine(kind, t.slice(2), c);
    }
    case "az":
      return deny("az is never run by the agent: the collector starts it with constant arguments, and the identity's role is the real boundary");
    default:
      return deny(`\`${t[0]}\` is not on the allowlist (${SHAPES.slice(0, 4).join("; ")}; and the engines)`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Write, Edit, Read, Grep, Glob
// ---------------------------------------------------------------------------------------------------------------------------------
const WRITABLE = ["assessment.json", "questionnaire.answers.json"];
/** A reason when a path text cannot be judged (empty, control characters, a tilde or a variable the tool may expand its own way, `..`, a Windows trap), else null. */
function pathTextProblem(p) {
  if (typeof p !== "string" || !p.trim() || p.length > 4096) return "the path is missing or not a string";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(p)) return "the path holds a control character";
  if (p.startsWith("~")) return "the path starts with a tilde: Claude Code sends absolute paths, so the guard cannot tell how this one would be expanded";
  if (hasDotDot(p)) return 'the path has a ".." segment';
  if (process.platform === "win32") return winPathProblem(p);
  if (p.includes("\\")) return "the path holds a backslash (not a path separator here)";
  return null;
}
/** A glob or pattern may not leave the folder it searches: no "..", no absolute or drive start (also inside braces or after a comma), no tilde start. */
function globProblem(g) {
  if (typeof g !== "string" || !g.trim()) return "a glob or pattern is required and must be a string";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(g)) return "the glob holds a control character";
  if (g.includes("..")) return 'the glob holds ".."';
  if (g.includes("\\")) return "the glob holds a backslash";
  if (/(^|[{,])\s*[/~]/.test(g) || /(^|[{,])\s*[A-Za-z]:/.test(g)) return "the glob starts with an absolute path, a drive or a tilde (also inside braces)";
  return null;
}

// A recursive tool can traverse a link the caller never named. Inspect only
// the requested run subtree. This snapshot cannot prevent a later path swap.
function safeSearchTree(root) {
  const pending = [root];
  try {
    while (pending.length) {
      const path = pending.pop();
      const st = lstatSync(path, { throwIfNoEntry: false });
      if (!st) continue;
      if (st.isSymbolicLink()) return false;
      if (st.isDirectory()) {
        for (const name of readdirSync(path)) pending.push(join(path, name));
      } else if (!st.isFile() || st.nlink > 1) return false;
    }
    return true;
  } catch { return false; }
}

/** @returns {{allow: true} | {allow: false, reason: string}} */
export function decideFile(tool, input, { cwd, home = homedir(), env = process.env } = {}) {
  if (!["Write", "Edit", "Read", "Grep", "Glob"].includes(tool)) return deny(`${tool} is not a tool of this agent`);
  if (!input || typeof input !== "object" || Array.isArray(input)) return deny(`${tool}: the tool input is missing or not an object`);
  if (typeof cwd !== "string" || !isAbsolute(cwd) || !realOf(cwd)) return deny("the working directory is not an absolute path of an existing folder, so the guard cannot resolve paths");
  const c = { cwd, home, env };
  const cur = currentRun(cwd);
  const raw = tool === "Write" || tool === "Edit" || tool === "Read" ? input.file_path : input.path;

  if (tool === "Grep" && (typeof input.pattern !== "string" || !input.pattern)) return deny("Grep: a pattern is required");
  if (tool === "Grep" && input.glob !== undefined) { const g = globProblem(input.glob); if (g) return deny(`Grep glob: ${g}`); }
  if (tool === "Glob") { const g = globProblem(input.pattern); if (g) return deny(`Glob pattern: ${g}`); }
  if ((tool === "Grep" || tool === "Glob") && (raw === undefined || raw === null || raw === "")) return deny(`${tool} needs an explicit path inside the current run folder or a skill folder: without one it searches the working directory, which holds every run`);
  const bad = pathTextProblem(raw);
  if (bad) return deny(`${tool}: ${bad}`);
  const abs = isAbsolute(raw) ? resolve(raw) : resolve(cwd, raw);

  if (tool === "Write" || tool === "Edit") {
    if (/[\\/]$/.test(raw)) return deny(`${tool} is allowed only for assessment.json and questionnaire.answers.json of the current run: a folder is not one of them`);
    const name = basename(abs);
    const only = `${tool} is allowed only for ${WRITABLE.join(" and ")} of the current run folder; ${JSON.stringify(basename(raw).slice(0, 60))} is not one of them (collected/, .state/, report/, consent.json, map.json, reverify/, severity-summary.json and the catalog are never written by the agent)`;
    if (!WRITABLE.includes(name)) return deny(only);
    if (cur.problem) return deny(cur.problem);
    const real = futureReal(abs);
    if (!real || !same(real, join(cur.real, name))) return deny(`${only.split(";")[0]}: this path is not in the current run folder waf-review/${cur.id}/ (as resolved: ${JSON.stringify(String(real).slice(0, 120))})`);
    try {
      const l = lstatSync(abs);
      if (l.isSymbolicLink()) return deny(`${tool} is allowed only for the plain file ${name}: it is a symbolic link`);
      if (!l.isFile()) return deny(`${tool} is allowed only for the plain file ${name}: it is not a regular file`);
    } catch { /* it does not exist yet: Write creates it */ }
    return allow();
  }

  // Read, Grep, Glob: the current run folder and the skill folders, nothing else
  const why = sensitive(abs, c);
  if (why) return deny(`${tool}: ${why}; it is not allowed`);
  const real = futureReal(abs);
  if (!real) return deny(`${tool}: the path does not resolve (a dangling link?), so it is not allowed`);
  const why2 = sensitive(real, c);
  if (why2) return deny(`${tool}: ${why2}; it is not allowed`);
  const roots = [...(cur.problem ? [] : [cur.real]), ...skillRoots(home)];
  if ((tool === "Grep" || tool === "Glob") && !cur.problem && within(real, cur.real) && !safeSearchTree(real)) {
    return deny(`${tool}: the run subtree contains a link, a special file or an unreadable path`);
  }
  if (roots.some((r) => within(real, r))) return allow();
  return deny(`${tool}: ${JSON.stringify(abs.slice(0, 120))} is outside the current run folder${cur.problem ? ` (${cur.problem})` : ` waf-review/${cur.id}/`} and the skill folders; only those are allowed (other runs, the home folder, ~/.azure, ~/.ssh and .env files never are)`);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// MCP
// ---------------------------------------------------------------------------------------------------------------------------------
const AUTH_KEY = /auth/i;
/** `Authentication method`, `auth-method`, `authMethod`, `auth_method` and the like are one key: lower case, without dash, underscore or space. */
const keyForm = (k) => String(k).toLowerCase().replace(/^--/, "").replace(/[-_\s]/g, "");
/**
 * The parameters the guard expects for each tool: the documented options of the command (azmcp-commands.md on main, read 2026-11-29), plus the global
 * retry parameters and the authentication method (judged apart) that the Learn page lists. They are the CLI option names; the names of the
 * MCP input are NOT verified (manual test M-8), so a name that differs is denied until it is added here, which is the safe failure. Any other key,
 * for example `connectionString`, `key` or `password`, is denied even if the tool would accept it.
 */
const RETRY_PARAMS = ["maxretries", "retrydelay", "retrydelaymaximum", "retrymode", "retrynetworktimeout"];
export const MCP_PARAMS = {
  azmcp_subscription_list: ["tenantid"],
  azmcp_group_list: ["subscription"],
  azmcp_group_resource_list: ["subscription", "resourcegroup"],
  azmcp_advisor_recommendation_list: ["subscriptions", "resourcegroup", "servicegroup", "prioritized", "top", "continuationtoken", "category", "productfamily", "impact", "status", "recommendationtypeids", "resourcetypes", "resource"],
  azmcp_policy_assignment_list: ["subscription", "scope", "tenant"],
  azmcp_role_assignment_list: ["scope", "subscription"],
  "azmcp_resourcehealth_availability-status_get": ["subscription", "resourceid", "resourcegroup"],
};
const scalar = (v) => typeof v === "string" ? v.length <= 1024 : typeof v === "number" || typeof v === "boolean";
/** @returns {{allow: true} | {allow: false, reason: string}} */
export function decideMcp(toolName, input) {
  const prefix = `mcp__${MCP_SERVER}__`;
  if (typeof toolName !== "string" || !toolName.startsWith(prefix)) return deny(`only the MCP server ${MCP_SERVER} is allowed (${JSON.stringify(String(toolName).slice(0, 60))})`);
  const tool = toolName.slice(prefix.length);
  if (!MCP_TOOLS.includes(tool)) return deny(`the MCP tool ${JSON.stringify(tool.slice(0, 60))} is not on the exact list of ${MCP_TOOLS.length} read-only tools`);
  if (!input || typeof input !== "object" || Array.isArray(input)) return deny("the MCP tool input is missing or not an object");
  const expected = new Set([...(MCP_PARAMS[tool] ?? []), ...RETRY_PARAMS]);
  for (const [k, v] of Object.entries(input)) {
    if (AUTH_KEY.test(k)) {
      if (v !== "credential") return deny(`the input key ${JSON.stringify(k.slice(0, 40))} sets an authentication method other than credential (key and connectionString are denied; the exact parameter name is not verified, so any key containing "auth" is judged)`);
      continue;
    }
    if (!expected.has(keyForm(k))) return deny(`the input key ${JSON.stringify(k.slice(0, 40))} is not a parameter the guard expects for ${tool} (the names are not verified against a running server, manual test M-8; add a name to MCP_PARAMS when it was seen there)`);
    const ok = scalar(v) || (Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === "string" && x.length <= 1024));
    if (!ok) return deny(`the value of ${JSON.stringify(k.slice(0, 40))} is not a plain string, number, boolean or list of strings`);
  }
  return allow();
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the hook
// ---------------------------------------------------------------------------------------------------------------------------------
/**
 * Null when `~` means the same directory to the guard and to the shell, or the reason when it may not. The guard judges `~/x` against `home`
 * (Node's `os.homedir()`); the shell expands `~` from `HOME`. An empty or relative HOME is never a home directory.
 */
export function homeProblem(env = process.env, home = homedir()) {
  const h = env.HOME;
  if (h === undefined) return null;
  const bad = (why) => `HOME ${why}, so the guard cannot tell where \`~\` points. Set HOME to the user's home directory and start the session again.`;
  if (h === "") return bad("is empty");
  if (!isAbsolute(h)) return bad("is not an absolute path");
  if (typeof home !== "string" || home === "") return bad("is set but Node reports no home directory");
  if (norm(resolve(h)) !== norm(resolve(home))) return bad("differs from the home directory Node reports (os.homedir())");
  return null;
}

/**
 * The hook's decision for one input object (already parsed). `env` and `home` are for tests. `homeOf` computes the home directory and is called only
 * once the agent is recognized, inside the try: os.homedir() throws when HOME is undefined and the uid has no passwd entry, and that must block the
 * agent (exit 2) and must not touch anyone else (exit 0, no output).
 */
export function guard(input, { env = process.env, home, homeOf = homedir } = {}) {
  if (!input || typeof input !== "object" || !AGENTS.has(input.agent_type)) return allow(); // not our agent: touch nothing
  try {
    const h = home ?? homeOf();
    const problem = homeProblem(env, h);
    if (problem) return deny(problem);
    const tool = input.tool_name;
    if (tool === "Bash") {
      if (!input.tool_input || typeof input.tool_input !== "object") return deny("Bash: the tool input is missing");
      return decide(input.tool_input.command, { cwd: input.cwd, home: h, env });
    }
    if (["Write", "Edit", "Read", "Grep", "Glob"].includes(tool)) return decideFile(tool, input.tool_input, { cwd: input.cwd, home: h, env });
    if (typeof tool === "string" && tool.startsWith("mcp__")) return decideMcp(tool, input.tool_input);
    return deny(`${JSON.stringify(String(tool).slice(0, 60))} is not a tool this guard knows for the agent`);
  } catch (e) {
    return deny(`the guard failed on this call (${e?.message ?? e})`); // once it is our agent, an internal error blocks
  }
}

const refuse = (reason) => { process.stderr.write(`${AGENT} guard: ${reason}\nThis call is denied. Report it to the user and stop; do not look for another way to do it.\n`); process.exit(2); };

/**
 * The hook. Fail closed at every step: a guard that cannot read its input counts as a failure of the hook (decision D5, onFailure block), so
 * unreadable, empty or unparseable input and input that is not an object exit 2 with a message, for every caller, because without the input
 * nobody can tell which agent the call is from. Claude Code always sends a JSON object, so this never blocks a working session.
 */
export function main() {
  let raw;
  try { raw = readFileSync(0, "utf8"); } catch (e) { refuse(`the hook input could not be read (${e?.code ?? e?.message ?? "error"}), so the call is denied`); return; }
  if (!raw.trim()) { refuse("the hook input is empty, so the call is denied"); return; }
  let input;
  try { input = JSON.parse(raw); } catch { refuse("the hook input could not be parsed as JSON, so the call is denied"); return; }
  if (!input || typeof input !== "object" || Array.isArray(input)) { refuse("the hook input is not a JSON object, so the call is denied"); return; }
  const r = guard(input);
  if (r.allow) process.exit(0);
  refuse(r.reason);
}
