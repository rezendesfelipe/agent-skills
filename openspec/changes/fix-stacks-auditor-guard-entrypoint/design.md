## Status

Gate 1 is recorded: on 2026-11-29 the maintainer approved with the literal message "Siga com as recomendações e está aprovado". So Q1 to Q10 are decided as recommended (recommendation adopted for each one). Nothing is implemented yet and no version, tag or release exists; the implementation, the live test (Q10) and the release (Q6 to Q8, gate 2 with its own explicit OK naming the version) are still ahead.

| # | Decision (gate 1, 2026-11-29) |
|---|---|
| Q1 | decided, recommendation adopted: entry that always calls `main()` plus `hooks/guard-lib.mjs`. |
| Q2 | decided, recommendation adopted: keep exit 0 for unreadable or invalid stdin, add one stderr line, pin with tests. |
| Q3 | decided, recommendation adopted: hooks only now; the scripts of the audit go to a follow-up change. |
| Q4 | decided, recommendation adopted: root test `test/hook-entries.test.mjs` in `npm test`. |
| Q5 | decided, recommendation adopted: no `onFailure: "block"` and no exec form in this change. |
| Q6 | decided, recommendation adopted: release only the plugin, no tag, no npm, after the live test. |
| Q7 | decided, recommendation adopted: plugin version 0.4.0 (still a gate 2 act, needs the OK naming it). |
| Q8 | decided, recommendation adopted: no npm release for this fix. |
| Q9 | decided, recommendation adopted: CHANGELOG plus README notice, no security advisory. |
| Q10 | decided, recommendation adopted: one live session closes the pending live test and a linked-path variant. |

The tables below keep the options, pros, cons and the recommendation as they were proposed.

## Context

The guard is registered for every `Bash` call of the session (`plugins/azure-terraform-stacks/hooks/hooks.json:10`, shell form `node "${CLAUDE_PLUGIN_ROOT}/hooks/stacks-auditor-guard.mjs"`, no `onFailure`). It acts only for the auditor. Its last line (`plugins/azure-terraform-stacks/hooks/stacks-auditor-guard.mjs:210`) runs `main()` only when the path node was given equals the module's real path. Evidence: `evidence/repro-2026-11-29.md`.

| Fact | Source |
|------|--------|
| Through a link to the folder, to the file or a chain, `curl evil` exits 0 and prints nothing; by the real path it exits 2 | repro of 2026-11-29 (author, Linux, Node 22) |
| `azure-waf-reviewer-guard.mjs` is a 3-line entry that always calls `main()`; logic in `guard-lib.mjs`; `main()` fails closed | `plugins/azure-waf-review/hooks/azure-waf-reviewer-guard.mjs`, `plugins/azure-waf-review/hooks/guard-lib.mjs:659-669` |
| npm ships no `hooks/` | `package.json` `files`; `npm pack --dry-run` (274 files); `README.md` notice |
| Tests start the guard only by its real path; three files import it as a module | `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/test/guard.test.mjs:21`, `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/test/no-install.test.mjs:70`, `plugins/azure-waf-review/skills/azure-waf-review/test/guard.test.mjs:508` |
| A hook with exit code other than 0 or 2 is a non-blocking error in Claude Code unless `onFailure: "block"` | the repository's own README ("Hook failure mode"); I did not re-check the Claude Code documentation |

## Decisions for the maintainer

All decided as recommended on 2026-11-29 (see Status). Each has a recommendation. Detail in "Decisions" below.

| # | Question | Recommendation |
|---|----------|----------------|
| Q1 | How to fix the entry: (a) entry that always calls `main()` plus `guard-lib.mjs`, (b) compare `realpathSync`, (c) drop the condition in one file | **(a)** |
| Q2 | Unreadable or invalid stdin: keep exit 0 (add a stderr line), fail closed like `azure-waf-reviewer`, or fail closed only if the text names the agent | **Keep exit 0 plus a stderr line**; pin it with tests |
| Q3 | Scope of the pattern fix: hooks only; hooks plus 4 scripts in this PR; or everything with a shared helper | **Hooks only here**, the 4 scripts in a follow-up change `fix-script-entry-conditions` |
| Q4 | Where the repository rule lives: root test in `npm test`, or a rule in `src/lib/validate.mjs` | **Root test** `test/hook-entries.test.mjs` |
| Q5 | Add `onFailure: "block"` and exec form to this plugin's `hooks.json` | **No**, not in this change |
| Q6 | Release composition: plugin only (no tag, no npm), the whole `[Unreleased]` batch, or wait | **Plugin only**, after the live test |
| Q7 | Plugin version: 0.3.1 or 0.4.0 | **0.4.0** |
| Q8 | npm version: none, 0.6.1 or 0.7.0 | **No npm release for this fix**; 0.7.0 if the batch ships (Q6) |
| Q9 | Disclosure: CHANGELOG plus README notice, or also a GitHub security advisory | **CHANGELOG plus README**; no advisory |
| Q10 | Fold the pending live test (task 5.1 of `fix-stacks-auditor-guard-agent-type`) and a link variant into one live session before the release | **Yes** |

## Decisions

### Decision 1 (Q1). How the entry always decides

| Option | What | For | Against |
|--------|------|-----|---------|
| A (recommended) | `stacks-auditor-guard.mjs` = comments plus `import { main } from "./guard-lib.mjs"; main();`. Logic and exports move to `hooks/guard-lib.mjs` (`git mv`, then a new entry). Tests import the library | No condition that depends on a path, so no link, drive-letter case, 8.3 name, junction or `--preserve-symlinks-main` matters: nothing to compare. Same design as `azure-waf-review`, already reviewed. A load failure of the library is a node error (exit 1), never a silent 0. `hooks.json` and its pinned test are untouched | One more file; three test imports change; importing the entry by mistake would run `main()` and read stdin (a test forbids importing it) |
| B | Keep one file; `realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))` | Smallest diff | Still a condition whose false branch is a silent exit 0. `realpathSync` can throw, and on Windows the JS `realpathSync` and the loader may disagree on case and 8.3 names (not verified), so the same defect can come back by another route. Each fix needs the next platform to prove it. A try/catch that "runs main on error" is more code in the one place that must be obvious |
| C | One file, no condition, `main()` at the end; tests spawn the process or load a copy | No second file | The module cannot be imported: every test that calls `decide`, `guard`, `pathsOf` (about 40 tests, plus the waf differential test) must be rewritten as a spawn or use an env switch. An env switch (`STACKS_GUARD_NO_MAIN`) is a lever that turns the guard off from the environment |

**Recommendation: A.** It removes the decision instead of making it better, and the repository already has the pattern.

Installer and packaging: `agent-skills add` copies skills and agent files only; no tool gets `hooks/` (`package.json` `files`, README). The new file is therefore in the plugin folder, which Claude Code installs whole (the guard already reads `../skills/...` from the plugin folder at `plugins/azure-terraform-stacks/hooks/stacks-auditor-guard.mjs:41`, so a sibling file is as available as that is; a live copy check is part of Q10). `PLUGIN_SKILL_DIR` uses `import.meta.url` of the library, which is in the same folder: the value does not change. `src/lib/tools.mjs`, `test/pack.test.mjs` and CI parity jobs need no change.

Windows: not verified. A removes the comparison, so it does not depend on how Windows spells the path, which is the point.

### Decision 2 (Q2). Unreadable or invalid stdin

Today `main()` exits 0 when `readFileSync(0)` or `JSON.parse` fails (line 202; the repro list in the evidence shows 7 inputs that all exit 0, including `[]`). `azure-waf-reviewer` exits 2 for every caller.

| Option | Behavior | For | Against |
|--------|----------|-----|---------|
| A (recommended) | Keep exit 0, add one line on stderr ("cannot read the hook input; not touching this call"), pin with tests | The hook runs on **every** `Bash` call of everyone who installs this plugin, not only the auditor. Claude Code writes the stdin, so the repository content cannot make it invalid; failing closed would turn a rare read hiccup (for example `EAGAIN`, not observed here) into a refused call in the user's normal session, and gains protection only against a Claude Code bug. No new behavior change in a security fix | A truncated or changed payload for the auditor still passes; the stderr line is seen only in debug output |
| B | Exit 2 for unreadable, empty, invalid or non-object input, for every caller (as `azure-waf-reviewer`) | Parity, no unknown-agent gap; one rule to explain | Blast radius: the waf plugin is meant for an audit distro and uses `onFailure: block`; this plugin is for general use. It is a behavior change for every user, not needed by the defect |
| C | Exit 2 only if the text that was read contains `stacks-auditor`; otherwise exit 0 | Covers a truncated payload for our agent without touching the others | Heuristic on raw text (the earlier waf rule, dropped there as incoherent); two paths to test; a read error with no bytes still passes |

**Recommendation: A.** If the maintainer wants parity, B is a one-function change and the tests are already listed; it should then come with Q5.

### Decision 3 (Q3). Audit of the pattern, and what to do with each place

Command: `git grep -n "process.argv\[1\]" -- '*.mjs' '*.js' '*.cjs'`, then `import.meta.url`, `import.meta.main`, `require.main`, `.pathname` (tracked files; vendored `yaml` excluded; `.claude/worktrees/` copies are untracked and ignored). Result, with the effect of a link read by running each script through a link to the file on 2026-11-29:

| # | Place | Kind | Effect through a link | Proposed treatment |
|---|-------|------|----------------------|--------------------|
| 1 | `plugins/azure-terraform-stacks/hooks/stacks-auditor-guard.mjs:210` | **Hook (critical)**: decides a security gate | exit 0, silent: the guard is off | **This change**, Decision 1 |
| 2 | `plugins/azure-waf-review/hooks/azure-waf-reviewer-guard.mjs` | Hook | none: already an unconditional entry | Keep; covered by the new scan (it must pass); its own B1 tests stay |
| 3 | `scripts/delivery-check.mjs:204` | Script (repo CLI). CI uses it for the scope check of proposals (`.github/workflows/validate.yml:53`) | exit 0, no output: a gate that reports nothing and passes | Follow-up change (Q3). Fix: run `main` when the realpaths of `argv[1]` and the module are equal, and also when either cannot be resolved (fail toward running); or unconditional entry plus library if tests import it |
| 4 | `scripts/context-budget.mjs:167` | Script (repo CLI) | exit 0, no output | Same as 3 |
| 5 | `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/scripts/vendor-yaml.mjs:284` | Script **shipped in the skill** (and in npm); CI runs `verify` (`.github/workflows/validate.yml:170`, `:186`, `:214`) | exit 0, no output: the integrity check of the vendored `yaml` reports nothing and passes | Follow-up change; the most important of the four because it is an integrity gate and ships. CI does not use a link (not verified on the runners) |
| 6 | `plugins/assessment-report/skills/assessment-report/evals/deterministic.mjs:91` | Script (maintainer eval runner; excluded from npm by `!plugins/*/skills/*/evals`) | exit 0, no output (also no `resolve`) | Follow-up change |
| 7 | `plugins/azure-waf-review/skills/azure-waf-review/test/fixtures/contoso-exemplo/build.mjs:228` | Test fixture builder | no output, no fixture rebuilt | Follow-up change, lowest priority |
| - | `plugins/azure-waf-review/skills/azure-waf-review/test/mutants-pr4.mjs:103` | Not an occurrence: a mutant that plants the old line as a string | n/a | The scan reads only hook files, so it does not see it |
| - | `bin/agent-skills.mjs`, `scripts/stacks.mjs` | CLIs with no condition (run on load) | n/a | Fine; `bin` is reached through a link by npm (`node_modules/.bin`), which is probably why it has none |
| - | `import.meta.url` as a base of `new URL(...)`/`fileURLToPath` for paths (about 60 places, `fix-engine-windows-paths` swept them) and `.pathname` | Path building | n/a | Out of scope; the Windows `.pathname` case is fixed |

Options for scope:

| Option | For | Against |
|--------|-----|---------|
| A (recommended): hooks only now; follow-up change for 3 to 7 | Small PR, as asked; the security fix is not delayed by script work; scripts live in other packages (#5 ships in npm, so it touches the package content) | The four scripts keep the silent-skip until the follow-up |
| B: hooks plus 3 to 6 in this PR | Closes the pattern at once | A PR that mixes a security fix with changes to the CI gate scripts and a shipped skill file; a release of the plugin would carry script changes it does not need; harder review |
| C: B plus a shared `isMain` helper | One implementation | Each script is standalone (plugin folders are self-contained, the repo scripts import nothing shared), so a helper means copies anyway |

**Recommendation: A**, with the audit table recorded here and a follow-up change proposed after gate 1 of this one.

### Decision 4 (Q4). The rule that keeps the pattern out of hooks

A root test `test/hook-entries.test.mjs` (added to `scripts.test` of `package.json`, so it runs in the 9 `test` contexts including Windows and macOS). For every `plugins/*/hooks/hooks.json` it reads the script each `command` or `args` names (after replacing `${CLAUDE_PLUGIN_ROOT}`) and every `.mjs` in a `hooks/` folder, and fails when: the registered script does not exist; the entry mentions `argv`, `import.meta`, `require.main` or `module.parent` (comments stripped); the entry does not end in a top-level call that is not inside `if`, `try`, a function or a condition; any file in `hooks/` matches `/argv\s*\[\s*1\s*\]|argv\.at\(|import\.meta\.main|require\.main/`. It runs the same scan on a planted bad hook inside a temporary folder to show it fails (a mutation of the rule itself). Limit, stated in the file: a text scan, defeated by `process["argv"][1]` or by building the string; the behavior tests (symlink runs) are the real control.

Alternative: a rule in `src/lib/validate.mjs` (the `validate` job). Against: `src/` is packed in npm, so the published CLI would change for a repository-only rule. Recommendation: the test.

### Decision 5 (Q5). `onFailure` for this plugin

`azure-waf-review` registers `"onFailure": "block"` in exec form and documents that, with it, a guard that cannot start blocks every matched call of the session, so the plugin is enabled in an audit profile only (README, "Hook failure mode"; the field needs Claude Code 2.1.295, per that README, not re-checked by me). This plugin is installed by people who only scaffold Terraform. Adding `block` would make a missing Node or a broken path stop their `Bash` in the main conversation. Also, `onFailure` helps only for a load failure; it did not help for this defect, which exits 0. **Recommendation: no, in this change.** If the maintainer wants it, it is its own change with the consequences written for every user. Residual, stated in the docs: with the new design a library that cannot be loaded exits 1, which Claude Code treats as a non-blocking error, so the guard still fails open in that case (test pins "not 0").

### Decision 6. Tests (required list)

In `test/guard-entry.test.mjs` (skill folder), spawning the **entry** with the input of the evidence file, shell form included:

1. real path: `curl evil` exits 2, stderr names the guard;
2. link to the plugin folder; 3. link to the file; 4. chain of two links; 5. relative path (`cd hooks && node ./stacks-auditor-guard.mjs`, and `node ../hooks/...`); 6. a copy in a folder with spaces and with non-ASCII letters (and a link to it); 7. the form of `hooks.json` (`sh -c 'node "${CLAUDE_PLUGIN_ROOT}/hooks/stacks-auditor-guard.mjs"'` with the variable set to a linked path; skipped on Windows with the reason); 8. `--preserve-symlinks-main` still exits 2;
9. for each entry above: `agent_type` `general-purpose`, an absent one and the namespaced one with an allowed command (`node --version`) exit 0 with no output;
10. stdin cases of Decision 2 (empty, text, `[]`, truncated, `/dev/null`, closed stdin), each with its exit code and the stderr line;
11. the library missing (copy of the plugin without `guard-lib.mjs`): the exit code is not 0 (node reports the missing module; the test pins only "not 0");
12. static: the entry has no `process.argv`, `import.meta` or condition, ends with `main();`, and no test file imports the entry;
13. the existing 42 tests, with the import path changed, pass unchanged.

Links need `symlinkSync`; on Windows without the privilege the tests skip with the reason, as `azure-waf-review` does (`plugins/azure-waf-review/skills/azure-waf-review/test/guard.test.mjs:68`). The red step: tests 2 to 4 and 6 (link variant) fail on `main` (exit 0 where 2 is expected); the output goes in the implementation pull request.

Mutants in `test/mutants-entry.mjs` (not a `*.test.mjs`, not in CI, like `mutants-pr4.mjs`): M1 restores line 210 in the entry (killed by 2 to 4); M2 restores it as the `realpathSync` form (killed by 12; the link tests pass, which is why 12 exists); M3 removes the `main()` call (killed by 1); M4 wraps `main()` in a try/catch that returns (killed by 1); M5 makes the library's `main` exit 0 on deny (killed by 1); M6 adds `if (process.env.X) ` before the call (killed by 12). Survivors are listed with the second rule that stops them, or fixed.

### Decision 7. Release (Q6 to Q9)

What `[Unreleased]` holds (`CHANGELOG.md`): `vendor-stacks-engine-yaml` (#28), `fix-engine-windows-paths` (#33), `add-prompt-examples` (#29), the new plugin `azure-waf-review` 0.1.0 (#35 to #38, smoke on the tenant still open), plus this fix. Plugin manifests now: `azure-terraform-stacks` 0.3.0, `assessment-report` 0.1.0, `docs-generator` 0.1.0, `azure-waf-review` 0.1.0; `package.json` 0.6.0. The plugin on `main` already differs from the 0.3.0 tag (the guard no longer allows `npm`; the engine vendors `yaml`; the agent text changed).

| Option | What | For | Against |
|--------|------|-----|---------|
| R1 (recommended) | Bump only `azure-terraform-stacks` in its `plugin.json` after the live test; CHANGELOG section for that plugin; no tag, no npm | The fix reaches installed users fast, without the unfinished `azure-waf-review` smoke or the npm batch; npm is not affected. The tag always triggers `publish.yml` (npm), so not tagging is how npm stays out | A plugin release with no tag is a convention to write down; other plugins touched by prompt examples keep waiting; `package.json` stays 0.6.0 while `main` moves on |
| R2 | The whole batch: npm 0.7.0, tag `v0.7.0`, plugin bumps | One coherent release, matches past practice | Couples the fix to the waf smoke and to a published-forever npm version; the maintainer relaxes the tag ruleset (`release-tags-protection`) by the UI; slower for a defect that npm users do not have |
| R3 | Hold until the waf smoke is done | One release | The silent-skip stays in the published plugin longer |

Versions (Q7): the number must change for Claude Code to offer the update, and `main` already carries behavior changes for this plugin since 0.3.0 (npm denied, vendored engine), and the CHANGELOG says a minor may change behavior while the major is 0. The fix alone would be a patch; the content released is more than the fix. **Recommendation: 0.4.0.** Use 0.3.1 only if the maintainer wants the number to say "just the fix"; that would understate what the users receive. npm (Q8): no release for this fix; if R2, 0.7.0 (new plugin and skills, vendored engine) rather than 0.6.1.

Security note for the CHANGELOG (Q9), to be written at implementation, with these facts: affected = marketplace plugin `azure-terraform-stacks` 0.3.0 and the head of `main`, when the plugin folder path has a link; since the guard line of 2026-11-23, effective for the real agent since 2026-11-24; npm not affected; how to check (the repro command); mitigation until the release (path with no link, `permissions.deny`, a trusted repository only); the corrected release and that it is **not shown in a live session** unless Q10 is done. No security advisory is recommended: three preconditions, a lost layer and no execution on its own; the CHANGELOG and README notice are where the existing guard notice already lives.

Tag and npm only with the maintainer's explicit OK that names the version; no task in this change bumps, tags or publishes.

### Decision 8 (Q10). Live verification

Not verified by me: the live test of the guard on a real Claude Code session (audit running with no npm, `terraform --version` denied) is still pending from the maintainer (task 5.1 of `fix-stacks-auditor-guard-agent-type`, also tasks 6.1 and 6.2 of `fix-stacks-auditor-agent`). It is related: it checks the same hook, and a plugin path through a link would have made it fail silently. **Recommendation: close both in one session** on the implementation branch: (a) `terraform --version` denied, (b) `audit` allowed, (c) main conversation untouched, (d) `agent_type` value; plus (e) the same through a plugin folder reached by a link (for example `--plugin-dir` on a link, or `~/.claude/plugins` linked), and (f) a note of whether Claude Code printed a resolved or a linked `${CLAUDE_PLUGIN_ROOT}`, which settles the first precondition of the threat model. The release (R1) waits for (a) to (d); (e) and (f) are recorded either way.

## Agent graph

Not applicable: this change adds no agent and no skill behavior.

## Risks and residual limits

- The guard remains one layer. It does not run if Node cannot start it (exit 1 is non-blocking without `onFailure`), if plugin hooks are disabled, or on tools other than `Bash`.
- A test importing the entry would run `main()`. Test 12 forbids it; the waf differential test must import the library and skip when it is absent.
- The scan is text based (Decision 4).
- Windows and macOS: only Linux was run. The new tests are written to skip links where they cannot be made; CI covers Windows and macOS for the suite, not for the live behavior.
- The repro's precondition (a link in `${CLAUDE_PLUGIN_ROOT}`) is not verified in Claude Code.

## Delivery plan

One implementation pull request, small: entry, library, 3 import lines, 2 new test files, the root scan, docs and CHANGELOG. Order inside it: red tests first (a commit that fails on `main`), then the fix, then the mutants and notes. Independent adversarial review (fresh context, read-only), cycle limit 3. CI: the 15 required contexts must stay green and keep their names; no workflow is edited. Gate 1 first: no implementation starts before the maintainer's written approval and answers to Q1 to Q10 are linked on the proposal pull request.

## Alternatives rejected

- Making the guard also compare by `realpath` and keeping the condition (Q1, B).
- An environment switch to import without running (Q1, C).
- Removing the guard's importability by copying logic into tests.
- A GitHub security advisory (Q9): disproportionate for the severity.
