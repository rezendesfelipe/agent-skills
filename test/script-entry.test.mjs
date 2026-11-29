// Change fix-script-entrypoint-pattern. Five command-line scripts ended with `process.argv[1] === <own module path>`; started through a
// symbolic link that is false, `main` never ran, and the process printed nothing and exited 0 (a quiet "ok", also for the vendored-yaml
// integrity check). Each script now ends with the one `isMain` line below (realpath on both sides).
//
// What this file checks:
//   1. each script, started by real path, a link to the file, a chain of links, a link to its folder, a relative path and a path with a
//      space and non-ASCII letters, prints the same output and exits with the same code. `--preserve-symlinks-main` through a link is tried
//      on delivery-check and the fixture builder, which import no sibling file. With that flag node resolves a module's siblings from
//      the link's folder, so context-budget and deterministic (ERR_MODULE_NOT_FOUND) and vendor-yaml (its vendor/ folder is not found:
//      it fails loudly, exit 1) cannot run through a link whatever the entry condition is;
//   2. a tampered vendored file makes `vendor-yaml.mjs verify` exit 1 through a link too;
//   3. importing a script runs nothing; an unresolvable `process.argv[1]` (set, but not a file: a typo, or "-" for `node -` with the
//      script on stdin) runs `main` (Q3 = A, approved); so `echo "import(...)" | node -` runs the main of the script it imports;
//   4. the scan: no .mjs outside tests, mutants and vendor/ compares `process.argv[1]` or calls `argv.at(` except in the one `isMain` line.
// LIMIT: the scan is a TEXT scan (`process["argv"][1]` or a built string defeats it); the behavior tests above are the control.
// A link that cannot be created (Windows without the right) skips that case with the reason. Windows, macOS and Node 20 were not run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STACKS = "plugins/azure-terraform-stacks/skills/azure-terraform-stacks";

/** The one allowed line (design Decision 2). Every script holds it verbatim. */
export const IS_MAIN = 'const isMain = (() => { const a = process.argv[1]; if (!a) return false; try { return realpathSync(a) === realpathSync(fileURLToPath(import.meta.url)); } catch { return true; } })();';

const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "script-entry-")));
const run = (args, cwd) => { const r = spawnSync(process.execPath, args, { cwd, encoding: "utf8" }); return { out: r.stdout, err: r.stderr, code: r.status }; };

/** A link, or null with the reason when the platform refuses it. */
const link = (target, path) => { try { symlinkSync(target, path); return null; } catch (e) { return `cannot create a symbolic link here (${e.code})`; } };

// `args` and `cwd` give an output that does not change between runs. `expect` is the exit code of the real-path run.
const SCRIPTS = [
  { name: "delivery-check", preserve: true, file: "scripts/delivery-check.mjs", code: 1, setup: (d) => { mkdirSync(join(d, "openspec/changes/c"), { recursive: true }); writeFileSync(join(d, "openspec/changes/c/tasks.md"), "- [ ] 1.1 open\n"); }, args: (d) => ["tasks", "c", "--root", d] },
  { name: "context-budget", file: "scripts/context-budget.mjs", code: 0, cwd: ROOT, args: () => [] },
  { name: "vendor-yaml", file: `${STACKS}/scripts/vendor-yaml.mjs`, code: 0, cwd: join(ROOT, STACKS), args: () => ["verify"] },
  { name: "deterministic", file: "plugins/assessment-report/skills/assessment-report/evals/deterministic.mjs", code: 0, cwd: ROOT, args: () => [] },
];

for (const s of SCRIPTS) {
  const real = join(ROOT, s.file);
  test(`${s.name}: the same output and exit code by real path, link, chain, folder link, relative path, odd name and --preserve-symlinks-main`, (t) => {
    const d = tmp();
    try {
      s.setup?.(d);
      const args = s.args(d);
      const cwd = s.cwd ?? ROOT;
      const base = run([real, ...args], cwd);
      assert.equal(base.code, s.code, `real path: ${base.out}${base.err}`);
      assert.ok(base.out.length + base.err.length > 0, "the real-path run printed nothing, so the comparison would prove nothing");
      const same = (label, r) => { assert.deepEqual(r, base, `${label} differs from the real path`); };
      // a link to the file, then a link to that link
      const l1 = join(d, "l1.mjs"), l2 = join(d, "l2.mjs");
      const skip = link(real, l1) ?? link(l1, l2);
      if (skip) return t.skip(skip);
      same("link to the file", run([l1, ...args], cwd));
      same("chain of links", run([l2, ...args], cwd));
      if (s.preserve) same("--preserve-symlinks-main, chain", run(["--preserve-symlinks-main", l2, ...args], cwd));
      // a link to the folder, and a name with a space and non-ASCII letters
      const dl = join(d, "dir link é");
      link(dirname(real), dl);
      same("link to the folder", run([join(dl, basename(real)), ...args], cwd));
      const odd = join(d, "um nome ção.mjs");
      link(real, odd);
      same("name with space and non-ASCII letters", run([odd, ...args], cwd));
      // a relative path from the working folder
      same("relative path", run([relative(cwd, real), ...args], cwd));
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
}

test("vendor-yaml verify: a tampered vendored file fails with exit 1 by real path and through a link", (t) => {
  const d = tmp();
  try {
    const skill = join(d, "skill");
    mkdirSync(skill);
    for (const n of ["scripts", "package.json", "package-lock.json"]) cpSync(join(ROOT, STACKS, n), join(skill, n), { recursive: true });
    appendFileSync(join(skill, "scripts/vendor/yaml/dist/schema/json/schema.js"), "\n// tampered\n");
    const script = join(skill, "scripts/vendor-yaml.mjs");
    const base = run([script, "verify"], skill);
    assert.equal(base.code, 1);
    assert.match(base.err + base.out, /vendor check FAILED/);
    const l = join(d, "vy.mjs");
    const skip = link(script, l);
    if (skip) return t.skip(skip);
    assert.deepEqual(run([l, "verify"], skill), base);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("a failing run keeps its exit code through a link (context-budget without budgets, deterministic with a wrong expectation)", (t) => {
  const d = tmp();
  try {
    const skill = join(d, "skill");
    const ar = join(ROOT, "plugins/assessment-report/skills/assessment-report");
    cpSync(join(ar, "scripts"), join(skill, "scripts"), { recursive: true });
    cpSync(join(ar, "evals"), join(skill, "evals"), { recursive: true, filter: (src) => !/evals[\\/](results|cases[\\/]model)/.test(src) });
    const conf = join(skill, "evals/cases/deterministic/confidence.json");
    const j = JSON.parse(readFileSync(conf, "utf8"));
    j.cases[0].expect = { wrong: true };
    writeFileSync(conf, JSON.stringify(j));
    const empty = join(d, "empty");
    mkdirSync(empty);
    const cases = [[join(ROOT, "scripts/context-budget.mjs"), ["--root", empty]], [join(skill, "evals/deterministic.mjs"), []]];
    for (const [script, args] of cases) {
      const base = run([script, ...args], d);
      assert.equal(base.code, 1, `${basename(script)}: ${base.out}${base.err}`);
      assert.doesNotMatch(base.err, /ERR_MODULE_NOT_FOUND|at .*\(node:/, `${basename(script)} died on a stack trace, not on its own check`);
      const l = join(d, basename(script, ".mjs") + "-link.mjs");
      const skip = link(script, l);
      if (skip) return t.skip(skip);
      assert.deepEqual(run([l, ...args], d), base, basename(script));
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("importing a script runs nothing; an argv[1] that is set but not a file runs main (Q3 = A)", () => {
  const d = tmp();
  try {
    const importer = join(d, "importer.mjs");
    for (const s of SCRIPTS) {
      const url = pathToFileURL(join(ROOT, s.file)).href;
      const cwd = s.cwd ?? ROOT;
      writeFileSync(importer, `await import(${JSON.stringify(url)});\n`);
      const viaFile = run([importer], cwd);
      assert.deepEqual(viaFile, { out: "", err: "", code: 0 }, `${s.name}: imported from a file`);
      const viaEval = run(["--input-type=module", "-e", `await import(${JSON.stringify(url)})`], cwd);
      assert.deepEqual(viaEval, { out: "", err: "", code: 0 }, `${s.name}: imported with --eval (no argv[1])`);
      const odd = run(["--input-type=module", "-e", `await import(${JSON.stringify(url)})`, join(d, "does-not-exist")], cwd);
      assert.ok(odd.out.length + odd.err.length > 0, `${s.name}: argv[1] is not a file, main must run`);
    }
    // `node -` (script on stdin): argv[1] is "-", not a file, so main runs (Q3 = A); context-budget only reads
    const cb = SCRIPTS.find((x) => x.name === "context-budget");
    const stdin = spawnSync(process.execPath, ["-"], { cwd: ROOT, encoding: "utf8", input: `import(${JSON.stringify(pathToFileURL(join(ROOT, cb.file)).href)});\n` });
    assert.equal(stdin.status, 0);
    assert.equal(stdin.stdout, run([join(ROOT, cb.file)], ROOT).out, "node - : main of the imported script must run");
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("build.mjs (the fixture builder, which writes files) runs through a link, a chain and a folder link, on a copy", (t) => {
  const src = join(ROOT, "plugins/azure-waf-review/skills/azure-waf-review/test/fixtures/contoso-exemplo/build.mjs");
  const d = tmp();
  try {
    const fresh = (n) => { const f = join(d, n); mkdirSync(f); cpSync(src, join(f, "build.mjs")); return f; };
    const written = (f) => readdirSync(f).filter((x) => x !== "build.mjs").length;
    const real = fresh("real");
    const base = run([join(real, "build.mjs")], d);
    assert.deepEqual([base.out, base.code], ["fixtures written\n", 0]);
    assert.ok(written(real) > 0, "the real-path run wrote nothing");
    // imported only: nothing runs and nothing is written; an argv[1] that is not a file runs main
    const imp = fresh("copy-import"), url = JSON.stringify(pathToFileURL(join(imp, "build.mjs")).href);
    writeFileSync(join(d, "imp.mjs"), `await import(${url});\n`);
    assert.deepEqual(run([join(d, "imp.mjs")], d), { out: "", err: "", code: 0 }, "imported from a file");
    assert.deepEqual(run(["--input-type=module", "-e", `await import(${url})`], d), { out: "", err: "", code: 0 }, "imported with --eval");
    assert.equal(written(imp), 0, "an import wrote files");
    assert.equal(run(["--input-type=module", "-e", `await import(${url})`, join(d, "nope")], d).out, base.out, "argv[1] is not a file: main must run");
    const forms = { link: (f) => { const l = join(d, f.length + "-l.mjs"); return [link(join(f, "build.mjs"), l), l]; }, folder: (f) => { const l = join(d, f.length + "-dir"); return [link(f, l), join(l, "build.mjs")]; } };
    for (const [label, make] of Object.entries(forms)) {
      const f = fresh("copy-" + label);
      const [skip, entry] = make(f);
      if (skip) return t.skip(skip);
      const r = run([entry], d);
      assert.deepEqual([r.out, r.code], [base.out, 0], label);
      assert.equal(written(f), written(real), `${label}: the builder wrote a different set of files`);
    }
    const f = fresh("copy-chain"), l1 = join(d, "c1.mjs"), l2 = join(d, "c2.mjs");
    const skip = link(join(f, "build.mjs"), l1) ?? link(l1, l2);
    if (skip) return t.skip(skip);
    assert.equal(run([l2], d).out, base.out);
    assert.equal(written(f), written(real));
    // the flag keeps the link's own path as the module's path: both sides of the comparison must be resolved
    const pl = join(d, "pl"), fp = fresh("copy-preserve"), p1 = join(pl, "p1.mjs"), p2 = join(pl, "p2.mjs");
    mkdirSync(pl);
    const skip2 = link(join(fp, "build.mjs"), p1) ?? link(p1, p2);
    if (skip2) return t.skip(skip2);
    const r = run(["--preserve-symlinks-main", p2], d);
    assert.deepEqual([r.out, r.code], [base.out, 0], "--preserve-symlinks-main, chain");
    assert.ok(written(pl) > 2, "the builder wrote nothing next to the link");
  } finally { rmSync(d, { recursive: true, force: true }); }
});

// ---- the scan ----
const SKIP_DIRS = new Set(["node_modules", ".git", "vendor"]);
const SKIP_PATHS = new Set([".claude/worktrees"]); // checkouts of other branches, not this tree
const OLD = /process\s*\.\s*argv\s*\[\s*1\s*\]|argv\s*\.\s*at\s*\(/;

/** [{file, line}] for each .mjs under `root` that uses the old pattern outside the IS_MAIN line. */
export function scanScripts(root) {
  const bad = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { const sub = join(dir, e.name); if (!SKIP_DIRS.has(e.name) && !SKIP_PATHS.has(relative(root, sub).split("\\").join("/"))) walk(sub); continue; }
      if (!e.name.endsWith(".mjs") || e.name.endsWith(".test.mjs") || e.name.startsWith("mutants-")) continue;
      const file = join(dir, e.name);
      readFileSync(file, "utf8").replace(/\r\n/g, "\n").split("\n").forEach((raw, i) => {
        const l = raw.trim();
        if (/^(\/\/|\/\*|\*)/.test(l) || l === IS_MAIN || !OLD.test(l)) return; // comments and the one allowed line
        bad.push({ file: relative(root, file).split("\\").join("/"), line: i + 1 });
      });
    }
  };
  walk(root);
  return bad;
}

test("scan: no script compares process.argv[1] or calls argv.at( outside the isMain line, and the five scripts hold that line", () => {
  assert.deepEqual(scanScripts(ROOT), []);
  for (const s of [...SCRIPTS.map((x) => x.file), "plugins/azure-waf-review/skills/azure-waf-review/test/fixtures/contoso-exemplo/build.mjs"]) {
    assert.ok(readFileSync(join(ROOT, s), "utf8").split("\n").some((l) => l.trim() === IS_MAIN), `${s} lacks the isMain line`);
  }
});

test("scan on planted files: the old line, argv.at( and a drifted copy fail; the canonical line, tests, vendor/, worktrees and comments pass; a dot folder is scanned", () => {
  const d = tmp();
  try {
    mkdirSync(join(d, "vendor"));
    mkdirSync(join(d, ".github"));
    mkdirSync(join(d, ".claude/worktrees/w"), { recursive: true });
    const put = (n, t) => writeFileSync(join(d, n), t);
    put("old.mjs", 'if (process.argv[1] === fileURLToPath(import.meta.url)) main();\n');
    put("at.mjs", "const a = process.argv.at(1);\n");
    put("drift.mjs", IS_MAIN.replace("catch { return true; }", "catch { return false; }") + "\n");
    put("ok.mjs", `// process.argv[1] in a comment\n  ${IS_MAIN}\nif (isMain) main();\n`);
    put("ok.test.mjs", "process.argv[1];\n");
    put("mutants-x.mjs", "process.argv[1];\n");
    put("vendor/v.mjs", "process.argv[1];\n");
    put(".github/dot.mjs", "process.argv[1];\n");
    put(".claude/worktrees/w/other.mjs", "process.argv[1];\n");
    assert.deepEqual(scanScripts(d).map((v) => v.file).sort(), [".github/dot.mjs", "at.mjs", "drift.mjs", "old.mjs"]);
    assert.ok(existsSync(join(d, "ok.mjs")));
  } finally { rmSync(d, { recursive: true, force: true }); }
});
