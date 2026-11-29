// Repository rule (change fix-stacks-auditor-guard-entrypoint, design Decision 4): the script a plugin registers as a hook decides
// UNCONDITIONALLY. A hook entry that runs its decision only when `process.argv[1]` equals its own module path goes false when the plugin
// folder is reached through a symbolic link, and then exits 0 without deciding anything: a guard that is silently off (found in
// azure-waf-review by the review of PR 4, B1, and in azure-terraform-stacks on 2026-11-29).
//
// What this test checks, for every plugins/*/hooks/hooks.json:
//   1. every `command` hook runs a script (found by the $CLAUDE_PLUGIN_ROOT path, with or without braces, in `command` or `args`), and
//      that script exists; a hook whose `type` is not `command` runs no script and is skipped;
//   2. the entry has exactly one shape (change fix-script-entrypoint-pattern, design Decision 4): a shebang, comments, blank lines, one
//      `import { NAME } from "./FILE.mjs";` and `NAME();`, which may end in a comment. Anything else fails: `process.exit` before the
//      call, a call with an argument, queueMicrotask, setTimeout, a wrapper such as safe(main), a side-effect import, a reference to
//      argv in any spelling, an `if`, a `try`, a function;
//   3. no .mjs file under any plugins/*/hooks/ folder contains process.argv[1], argv.at(, import.meta.main or require.main, so a
//      library cannot bring the pattern back.
// It runs the same scan on planted hooks in a temporary folder to show that each rule fails when it should.
// LIMITS of a TEXT scan, kept on purpose: (a) code inside guard-lib.mjs and the modules it imports (a `process.exit` at load, an early
// return in `main`) is not read; (b) strings, template literals or generated code that hide a pattern are not parsed; (c) a `command`
// hook that is not a Node script (`bash x.sh`, `python x.py`) fails `script-found`, because the scan cannot read it: add a rule when one
// is needed; (d) both semicolons are required, and an entry that needs a second import or an argument must change this rule on purpose.
// The behavior tests of each guard (plugins/*/.../test/guard-entry.test.mjs, guard.test.mjs), which start the entry through links and
// feed it stdin, are the real control. The scripts outside hooks/ are covered by test/script-entry.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Source without full-line `//` comments and `/* ... */` blocks that start a line. Trailing comments stay (a regex may hold `//`). */
const stripComments = (src) => {
  const out = [];
  let block = false;
  for (const line of src.replace(/\r\n/g, "\n").split("\n")) {
    const t = line.trim();
    if (block) { if (t.includes("*/")) block = false; continue; }
    if (t.startsWith("//")) continue;
    if (t.startsWith("/*")) { if (!t.includes("*/")) block = true; continue; }
    out.push(line);
  }
  return out.join("\n");
};

const LIB_FORBIDDEN = /argv\s*\[\s*1\s*\]|argv\s*\.\s*at\s*\(|import\s*\.\s*meta\s*\.\s*main|require\s*\.\s*main/;
// The whole entry once the shebang and the comments are gone. The name imported must be the name called.
const SHAPE = /^import\s*\{\s*([A-Za-z_$][\w$]*)\s*\}\s*from\s*(["'])\.\/[^"'\\\n]+\.mjs\2\s*;\s*([A-Za-z_$][\w$]*)\s*\(\s*\)\s*;$/;

/** Violations of the entry rule for one script: [{rule, why}]. */
export function entryViolations(src) {
  const code = src.replace(/\r\n/g, "\n").replace(/^#![^\n]*/, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").trim();
  const m = SHAPE.exec(code);
  if (m && m[1] === m[3]) return [];
  return [{ rule: "entry-shape", why: `the entry must be only \`import { NAME } from "./x.mjs"; NAME();\` (comments allowed); it is ${JSON.stringify(code.slice(0, 120))}` }];
}

/** Everything the rule says, for a repository root: [{file, rule, why}]. `seen` counts the entries and libraries looked at. */
export function scanHooks(root) {
  const violations = [];
  const seen = { entries: [], hookFiles: [] };
  const pluginsDir = join(root, "plugins");
  const plugins = existsSync(pluginsDir) ? readdirSync(pluginsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [];
  for (const plugin of plugins) {
    const hooksDir = join(pluginsDir, plugin, "hooks");
    const cfgPath = join(hooksDir, "hooks.json");
    if (existsSync(cfgPath)) {
      const cfgRel = relative(root, cfgPath).split("\\").join("/");
      let cfg;
      try { cfg = JSON.parse(readFileSync(cfgPath, "utf8")); } catch (e) { violations.push({ file: cfgRel, rule: "hooks-json", why: `not valid JSON (${e.message})` }); continue; }
      for (const [event, groups] of Object.entries(cfg.hooks ?? {})) {
        for (const group of groups) {
          for (const h of group.hooks ?? []) {
            if (h.type !== undefined && h.type !== "command") continue; // a prompt, agent or http hook runs no script of the plugin
            const text = [h.command, ...(Array.isArray(h.args) ? h.args : [])].filter((x) => typeof x === "string").join(" ");
            const paths = [...text.matchAll(/\$(?:\{CLAUDE_PLUGIN_ROOT\}|CLAUDE_PLUGIN_ROOT)\/([^\s"']+\.(?:mjs|cjs|js))/g)].map((m) => m[1]);
            const who = `${cfgRel} (${event}, matcher ${group.matcher ?? "-"})`;
            if (!paths.length) { violations.push({ file: cfgRel, rule: "script-found", why: `${who}: no script of the plugin found in ${JSON.stringify(text)}` }); continue; }
            for (const p of paths) {
              const file = join(pluginsDir, plugin, ...p.split("/"));
              const rel = relative(root, file).split("\\").join("/");
              if (!existsSync(file)) { violations.push({ file: rel, rule: "script-exists", why: `${who} runs a script that does not exist` }); continue; }
              seen.entries.push(rel);
              for (const v of entryViolations(readFileSync(file, "utf8"))) violations.push({ file: rel, ...v });
            }
          }
        }
      }
    }
    if (existsSync(hooksDir)) {
      for (const n of readdirSync(hooksDir).filter((x) => x.endsWith(".mjs")).sort()) {
        const rel = relative(root, join(hooksDir, n)).split("\\").join("/");
        seen.hookFiles.push(rel);
        const m = LIB_FORBIDDEN.exec(stripComments(readFileSync(join(hooksDir, n), "utf8")));
        if (m) violations.push({ file: rel, rule: "no-path-test-in-hooks", why: `a file under hooks/ contains ${JSON.stringify(m[0])}` });
      }
    }
  }
  return { violations, seen };
}

test("every hook script registered by a plugin has the fixed entry shape, and no file under hooks/ tests its own path", () => {
  const { violations, seen } = scanHooks(ROOT);
  assert.deepEqual(violations, []);
  for (const must of ["plugins/azure-terraform-stacks/hooks/stacks-auditor-guard.mjs", "plugins/azure-waf-review/hooks/azure-waf-reviewer-guard.mjs"]) {
    assert.ok(seen.entries.includes(must), `the scan did not see ${must} (it would pass for nothing)`);
  }
  for (const must of ["plugins/azure-terraform-stacks/hooks/guard-lib.mjs", "plugins/azure-waf-review/hooks/guard-lib.mjs"]) {
    assert.ok(seen.hookFiles.includes(must), `the scan did not see ${must}`);
  }
});

// ---- the rule applied to planted hooks: each must fail, with the file and the rule named ----
const plant = (files, hooksJson) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "hook-entries-")));
  const dir = join(root, "plugins", "p", "hooks");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "hooks.json"), JSON.stringify(hooksJson ?? { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/entry.mjs"' }] }] } }));
  for (const [n, t] of Object.entries(files)) writeFileSync(join(dir, n), t);
  return root;
};
const LIB = 'export function main() { process.exit(0); }\n';
const OK_ENTRY = '#!/usr/bin/env node\n// comment about import.meta and process.argv[1] is not code\nimport { main } from "./lib.mjs";\n\nmain();\n';
const cases = [
  ["the good entry passes", { "entry.mjs": OK_ENTRY, "lib.mjs": LIB }, undefined, null],
  ["the good entry with CRLF line endings (a Windows checkout) passes", { "entry.mjs": OK_ENTRY.replace(/\n/g, "\r\n"), "lib.mjs": LIB.replace(/\n/g, "\r\n") }, undefined, null],
  ["the old condition (the line of 2026-11-29)", { "entry.mjs": 'import { resolve } from "node:path";\nimport { fileURLToPath } from "node:url";\nfunction main() { process.exit(2); }\nif (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();\n' }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["the old condition on a line of its own before the call", { "entry.mjs": 'import { main } from "./lib.mjs";\nif (process.env.X)\n  main();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["an environment switch", { "entry.mjs": 'import { main } from "./lib.mjs";\nif (process.env.NO_GUARD !== "1") main();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["an environment switch with a ternary", { "entry.mjs": 'import { main } from "./lib.mjs";\nprocess.env.NO_GUARD ? 0 : main();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a call inside a try", { "entry.mjs": 'import { main } from "./lib.mjs";\ntry {\n  main();\n} catch {}\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a call inside a function that nobody calls", { "entry.mjs": 'import { main } from "./lib.mjs";\nfunction run() {\n  main();\n}\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a call inside an else", { "entry.mjs": 'import { main } from "./lib.mjs";\nif (false) {} else\n  main();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["no call at all", { "entry.mjs": 'import { main } from "./lib.mjs";\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a reference to import.meta in the entry", { "entry.mjs": 'import { main } from "./lib.mjs";\nconsole.log(import.meta.url);\nmain();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a library that compares argv[1]", { "entry.mjs": OK_ENTRY, "lib.mjs": 'export function main() {}\nexport const direct = process.argv[1] === "x";\n' }, undefined, ["hooks/lib.mjs", "no-path-test-in-hooks"]],
  ["a library with import.meta.main", { "entry.mjs": OK_ENTRY, "lib.mjs": "export const direct = import.meta.main;\n" }, undefined, ["hooks/lib.mjs", "no-path-test-in-hooks"]],
  ["a library with require.main", { "entry.mjs": OK_ENTRY, "lib.mjs": "export const direct = require.main === module;\n" }, undefined, ["hooks/lib.mjs", "no-path-test-in-hooks"]],
  ["a library with argv.at(1)", { "entry.mjs": OK_ENTRY, "lib.mjs": "export const direct = process.argv.at(1);\n" }, undefined, ["hooks/lib.mjs", "no-path-test-in-hooks"]],
  ["a registered script that does not exist", { "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "script-exists"]],
  ["a hook that names no script of the plugin", { "entry.mjs": OK_ENTRY, "lib.mjs": LIB }, { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo hi" }] }] } }, ["hooks/hooks.json", "script-found"]],
  ["process.exit before the call", { "entry.mjs": 'import { main } from "./lib.mjs";\nprocess.exit(0);\nmain();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["an environment exit before the call", { "entry.mjs": 'import { main } from "./lib.mjs";\nif (process.env.X) process.exit(0);\nmain();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a call with an argument", { "entry.mjs": 'import { main } from "./lib.mjs";\nmain(process.env.X);\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["queueMicrotask(main)", { "entry.mjs": 'import { main } from "./lib.mjs";\nqueueMicrotask(main);\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["setTimeout(main, 0)", { "entry.mjs": 'import { main } from "./lib.mjs";\nsetTimeout(main, 0);\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a wrapper, safe(main)", { "entry.mjs": 'import { main } from "./lib.mjs";\nsafe(main);\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a side-effect import before the real one", { "entry.mjs": 'import "./off.mjs";\nimport { main } from "./lib.mjs";\nmain();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["argv through a destructuring", { "entry.mjs": 'import { main } from "./lib.mjs";\nconst {argv}=process;\nif (argv[1]) main();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["argv through a string key", { "entry.mjs": 'import { main } from "./lib.mjs";\nif (process["argv"][1]) main();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["the call is not the imported name", { "entry.mjs": 'import { main } from "./lib.mjs";\nother();\n', "lib.mjs": LIB }, undefined, ["hooks/entry.mjs", "entry-shape"]],
  ["a trailing line comment passes", { "entry.mjs": 'import { main } from "./lib.mjs";\nmain(); // runs the guard\n', "lib.mjs": LIB }, undefined, null],
  ["a trailing block comment passes", { "entry.mjs": 'import { main } from "./lib.mjs";\nmain(); /* c */\n', "lib.mjs": LIB }, undefined, null],
  ["$CLAUDE_PLUGIN_ROOT without braces passes", { "entry.mjs": OK_ENTRY, "lib.mjs": LIB }, { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: 'node "$CLAUDE_PLUGIN_ROOT/hooks/entry.mjs"' }] }] } }, null],
  ["$CLAUDE_PLUGIN_ROOT without braces: the entry is still read", { "entry.mjs": 'import { main } from "./lib.mjs";\nprocess.exit(0);\nmain();\n', "lib.mjs": LIB }, { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: 'node "$CLAUDE_PLUGIN_ROOT/hooks/entry.mjs"' }] }] } }, ["hooks/entry.mjs", "entry-shape"]],
  ["a hook that is not a command hook is skipped", { "entry.mjs": OK_ENTRY, "lib.mjs": LIB }, { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "prompt", prompt: "no script here" }, { type: "command", command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/entry.mjs"' }] }] } }, null],
  ["a bash hook still fails script-found", { "entry.mjs": OK_ENTRY, "lib.mjs": LIB }, { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: 'bash "${CLAUDE_PLUGIN_ROOT}/hooks/e.sh"' }] }] } }, ["hooks/hooks.json", "script-found"]],
  ["exec form: the script is in args", { "entry.mjs": 'import { main } from "./lib.mjs";\nif (process.argv[1]) main();\n', "lib.mjs": LIB }, { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/hooks/entry.mjs"] }] }] } }, ["hooks/entry.mjs", "entry-shape"]],
];
for (const [name, files, hooksJson, expected] of cases) {
  test(`planted hook: ${name}`, () => {
    const root = plant(files, hooksJson);
    try {
      const { violations } = scanHooks(root);
      if (expected === null) return assert.deepEqual(violations, []);
      assert.ok(violations.some((v) => v.file.endsWith(expected[0]) && v.rule === expected[1]), `expected ${expected.join(" / ")}, got ${JSON.stringify(violations)}`);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}
