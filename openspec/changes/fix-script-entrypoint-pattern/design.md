## Status

Gate 1 is recorded: on 2026-11-29 the maintainer approved in two literal messages, "PR42: Q3. O que vc quer dizer com oodd harnerss? As demais questoes estao aprovadas." and, after the coordinator explained Q3 and recommended option A, "Perfeito. Aprovada também". These were relayed to this author by the coordinating agent; the author did not see them in the maintainer's own channel. So Q1 to Q7 are decided as recommended (recommendation adopted for each one), with Q3 = A: "`argv[1]` cannot be resolved" means a script started by `node -e`, a REPL, stdin, a debugger or a bundler, where `process.argv[1]` is absent or not a real file; option A runs `main` in that case. Nothing is implemented; no version, tag or release exists.

| Q | Decision (gate 1, 2026-11-29) |
|---|---|
| Q1 | decided, recommendation adopted. |
| Q2 | decided, recommendation adopted. |
| Q3 | decided, recommendation adopted (A: run `main`). |
| Q4 | decided, recommendation adopted. |
| Q5 | decided, recommendation adopted. |
| Q6 | decided, recommendation adopted. |
| Q7 | decided, recommendation adopted. |

The options, pros and cons below stay as proposed.

## Context

| Fact | Source |
|------|--------|
| 5 occurrences; each is a no-op through a link | `evidence/repro-2026-11-29.md` |
| 4 of the 5 export functions that other tests import (`context-budget`, `vendor-yaml`, `deterministic`, `build`); `delivery-check` exports 3 functions that no file imports (its test spawns it) | `test/context-budget.test.mjs:8`, `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/test/vendor.test.mjs:11`, `plugins/assessment-report/skills/assessment-report/test/evals.test.mjs:7`, `plugins/azure-waf-review/skills/azure-waf-review/test/fixtures.test.mjs:9` |
| `vendor-yaml.mjs` ships in the plugin and in npm; the plugin folders are self-contained (an installed plugin cannot import from the repo's `scripts/` or `src/`) | `package.json` `files`; `plugins/azure-terraform-stacks/.claude-plugin/plugin.json` (0.3.0) |
| CI matrix runs Node 20 and 24; `engines` is `>=20` | `.github/workflows/validate.yml`, `package.json:24` |
| The hook fix chose entry plus library because a hook has nothing to import; these scripts are imported | `openspec/changes/fix-stacks-auditor-guard-entrypoint/design.md`, Decision 1 |

## Decision 1 (Q1). Which scripts

| Option | For | Against |
|--------|-----|---------|
| **A (recommended): all five** | The same one-line fix for each; the scan of Decision 3 needs no exemption list; the builder and the eval runner are silent in the same way | Touches a test fixture builder and a maintainer eval runner whose harm is small |
| B: the three gates (`delivery-check`, `context-budget`, `vendor-yaml`) | Smaller diff | Leaves two known occurrences, so the scan would need an allowlist of them (more lines than fixing them) |
| C: `vendor-yaml.mjs` only (the shipped one) | Smallest; the only one users can reach | Leaves the pattern in the repository gates and a rule that cannot be turned on |

## Decision 2 (Q2). How to fix each script

Each option keeps `main` out of the way when the module is only imported (the tests import 4 of the 5).

| Option | For | Against |
|--------|-----|---------|
| **A (recommended): inline `isMain` per file, `realpathSync` of both sides** | No new file, so no change to what is packed or shipped; a single condition that handles a link, a chain, a relative path and `--preserve-symlinks-main` (tried, evidence); keeps the importable exports and the existing tests | The expression is copied into 5 files (about 3 lines each); the scan and the link test keep the copies honest. The condition still has a false branch, so the fix is only as good as the test |
| B: one shared `isMainModule` helper | One implementation | Plugin folders and the npm skill are self-contained, so the helper would be copied anyway; two root scripts could share `scripts/lib/`, giving two mechanisms |
| C: unconditional entry plus a library (the hook design) | No condition at all, so no silent branch | Needs a new file per script; `vendor-yaml` would add a file to the plugin and to npm; every importer and the docs that say `node scripts/vendor-yaml.mjs` change; for `delivery-check` alone (no importer) it is possible but then the exports are dead code |
| D: `import.meta.main` or `import.meta.filename` | Built in, shortest | `import.meta.main` needs Node 24.2 and later and `import.meta.filename` 20.11 and later; the matrix has Node 20 and `engines` allows `>=20.0` (not run, see evidence) |

The expression (A):

```js
const isMain = (() => { const a = process.argv[1]; if (!a) return false; try { return realpathSync(a) === realpathSync(fileURLToPath(import.meta.url)); } catch { return true; } })();
```

`realpathSync` is the one the loader's own path comes from, on both sides, so a platform difference in case or 8.3 names would apply to both (argued, not run on Windows or macOS).

### Q3. When `argv[1]` cannot be resolved

It exists but `realpathSync` throws (an extensionless or a missing path). **Recommended: run `main`** (fail toward running; `catch { return true }`). Pro: the script never goes silent for an odd path. Con: a harness that imports the module with a bogus `argv[1]` would start it; none exists here (`argv[1]` is absent under `--eval`, and `node --test` children get a real path). The alternative (`false`) is the old silent no-op for that case.

## Decision 3 (Q4). Tests and a scan for scripts

| Option | For | Against |
|--------|-----|---------|
| **A (recommended): link test of the five plus a scan** | The behavior test is the real control and is red before the fix; the scan catches a sixth script written later with the old line | Two things to maintain; the scan is text |
| B: link test only | One thing | A new script can bring the line back with no test listing it |
| C: nothing, fix only | No lines | The pattern returns; it was already found in two hooks and five scripts |

Shape of A: `test/script-entry.test.mjs` (root, in `scripts.test`, so in the 9 `test` contexts). For each script a harmless argument set (`delivery-check --help`; `context-budget`; `vendor-yaml verify`; `deterministic`; the builder on a copy in a temp folder, because it writes files), run by real path, link to the file, chain of links, expecting the same non-empty output and exit code, and a test that imports the module (child process, `import()`) and expects no output. A failing input through a link (a tampered vendored file in a temp copy) expects exit 1. Link creation failing (Windows without the right) skips with the reason. The scan walks tracked `.mjs` outside `node_modules`, `vendor/`, `*.test.mjs` and `mutants-*.mjs` and fails on `process.argv[1]` or `argv.at(` unless the line is the expression above; planted-file cases show it fails. Mutant check: the old line restored in each script must fail a test (run once by the implementer, not a file in the repo, to keep lines down).

## Decision 4 (Q5). The hook-entry scan

Measured limits of `test/hook-entries.test.mjs` at 4eb41db are in the evidence table. Options:

| Option | For | Against |
|--------|-----|---------|
| **A (recommended): fixed shape** | The entry may contain only a shebang, comments, blank lines, one `import { NAME } from "./x.mjs";` and `NAME();` (trailing comment allowed). One rule replaces the heuristics (`ends-in-call`, brace depth) and closes `process.exit` before the call, `main(arg)`, `queueMicrotask`, `setTimeout`, `safe(main)`, `const {argv}`, `process["argv"]`, a side-effect `import` and the comment false positive. It matches both entries today and the spec text of `stacks-auditor` ("its only code is the import and the call"). Also: accept `$CLAUDE_PLUGIN_ROOT` without braces; skip hooks whose `type` is not `command` (they run no script), instead of failing `script-found` | A hook that needs a second import or an argument must change the rule on purpose (a feature, one line) |
| B: only remove the false positive (strip a trailing comment) | Smallest | Leaves the escapes open |
| C: none, document | No lines | The review of PR 40 found them; the scan would claim more than it checks |

Kept as documented limits of a text scan (stated in the test header and the CHANGELOG): code inside `guard-lib.mjs` (a `process.exit` at load, an early return in `main`) and in modules it imports; strings, template literals or generated code that hide the pattern; a hook that is not a Node script (`bash x.sh`, `python x.py`) still fails `script-found` on purpose, because the scan cannot read it, and the message tells the author to add a rule. The behavior tests of each guard (links, stdin cases) are the control.

## Q6. Release scope (not decided here)

`vendor-yaml.mjs` is inside plugin `azure-terraform-stacks` (and in npm); the other four files are not shipped. By `CONTRIBUTING.md` (gate 2) a plugin change reaches installed users only with a version bump the maintainer approves by naming the version. **Recommended: this change bumps nothing**; the maintainer decides at gate 2 whether the 0.4.0 already planned in `fix-stacks-auditor-guard-entrypoint` carries it (one release for both fixes), a separate patch, or nothing (new installs already get `main`). npm: `vendor-yaml.mjs` is in the package, so a release would change its content; no tag or publish here. Pros of batching: one notice, one live check. Cons: the script fix waits for the hook release.

## Q7. Delivery

**Recommended: one small pull request** (scripts, two tests, CHANGELOG), red tests first, then an independent adversarial review in a fresh context (read-only, cycle limit 3), CI with the 15 required contexts under their names (`validate`; `test` x9; `docs-generator (20)` and `(24)`; `azure-terraform-stacks (20)` and `(24)`; `azure-terraform-stacks-deep`), no version bump. Alternative: two pull requests (scripts; hook scan). Pro: each review is smaller. Con: two cycles for about 40 lines each; Q5 does not depend on Q1 to Q4.

## Risks

- A copy of the expression drifts: the link test runs every copy.
- `catch { return true }` runs `main` for an odd `argv[1]`: Q3.
- The fixture builder rewrites generated fixtures when started: the link test runs it on a copy.
- Not verified: Windows, macOS, Node 20, CI, a live session.
