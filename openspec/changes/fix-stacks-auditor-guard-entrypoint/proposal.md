## Status

Proposed on 2026-11-29. Gate 1 is recorded: on 2026-11-29 the maintainer approved with the literal message "Siga com as recomendações e está aprovado". So Q1 to Q10 are decided as recommended (recommendation adopted for each one). Nothing is implemented yet and no version, tag or release exists; the implementation, the live test (Q10) and the release (Q6 to Q8, gate 2 with its own explicit OK naming the version) are still ahead. `file:line` references point to `main` at 1d7e544. Decisions: see `design.md`, Status.

## Why

The `PreToolUse` guard of the `stacks-auditor` subagent (`plugins/azure-terraform-stacks/hooks/stacks-auditor-guard.mjs`) ends with

```js
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();   // line 210
```

`import.meta.url` comes from the real path of the module; `process.argv[1]` keeps the path as it was given. When the plugin path goes through a symbolic link, the two strings differ, `main()` does not run and the process exits 0 without a word. A hook that exits 0 allows the call, and the hook has no `onFailure` that could act on it (`plugins/azure-terraform-stacks/hooks/hooks.json:10`, and only a code other than 0 or 2 would count). So the guard **fails open, silently**, for every call of the auditor.

Real repro, run by the author on 2026-11-29 (`evidence/repro-2026-11-29.md`): with `curl evil` as the command, the real path exits 2 with the denial; a link to the plugin folder, a link to the file and a chained link all exit 0 and print nothing. A relative path, a path with a space and `--preserve-symlinks-main` still exit 2. The same defect was found and fixed in `azure-waf-review` (review of pull request 4, finding B1; `plugins/azure-waf-review/hooks/azure-waf-reviewer-guard.mjs`, 3 lines that always call `main()`), and recorded as a follow-up in `openspec/changes/add-azure-waf-review-agent/tasks.md` (section 4 notes).

The guard's 42 tests start it only by its real path (`test/guard.test.mjs`, `GUARD`), so none could see this.

### Correction to the report that opened this proposal

The npm package is **not** affected. `package.json` `files` lists `bin/`, `src/`, `plugins/*/skills/**` and `plugins/*/agents/**`; `npm pack --dry-run` on this tree lists 274 files and none under `hooks/` (README already says so). Only the marketplace plugin `azure-terraform-stacks` ships the guard. Affected: plugin 0.3.0 (tag `v0.6.0`, which has the same line 210) and the head of `main`. The line came in with `f64b559` (2026-11-23); it became relevant for the real agent when pull request 24 fixed the `agent_type` on 2026-11-24. Plugin 0.2.0 had no guard.

## Security assessment (honest severity)

- **What the guard is.** Defense in depth over the agent's `tools:` list (`Read, Grep, Glob, Bash`, so `Bash` is not restricted by the frontmatter), its prompt, and the user's own permission prompts. It was never a guarantee (its header says so).
- **Who benefits from the fail-open.** Not a remote attacker by itself. The attacker needs: (1) a plugin path with a link in it, which nobody plants on purpose (dotfiles tools that link `~/.claude`, `--plugin-dir` through a link, or a platform alias such as `/tmp` on macOS; whether Claude Code produces such a path for `${CLAUDE_PLUGIN_ROOT}` is **not verified**); (2) the auditor run on a repository whose content carries a prompt injection that the model follows despite its rules; and (3) a permission mode in which the model's `Bash` call runs without the user's approval. With all three, the guard that should have denied `curl`, `rm` or a write does not.
- **Severity.** Low to medium: a lost layer, with three preconditions, and no code execution on its own. It is a **silent** loss (no sign for the user), which is why it deserves a fix and a notice, not a security advisory (Q9).
- **How to tell if you are affected.** Find the folder Claude Code loaded the plugin from (`/plugin` shows the installed plugin; the cache folder is under `~/.claude/plugins`). If any part of that path is a link (`ls -ld` on each parent, or `realpath` differs from the path), you may be affected. To test, pipe the repro input of `evidence/repro-2026-11-29.md` into `node <that path>/hooks/stacks-auditor-guard.mjs`: exit 2 means the guard decides, exit 0 with no output means it was skipped. This is the author's method, not run in a live session.
- **Mitigation until a release.** Install or load the plugin by a path with no link (`realpath` of it), or use `permissions.deny` rules in your own settings (see `references/traps.md`), or do not run the auditor on a repository you do not trust.

## What Changes

- **The entry always decides** (Q1, option A): `hooks/stacks-auditor-guard.mjs` becomes a short entry that imports `main` from a new `hooks/guard-lib.mjs` and calls it with no condition; all the current logic moves to the library with the same exports. `hooks/hooks.json` is unchanged. The three test files that import the module import the library.
- **Tests, red first**: the entry through the real path, a link to the folder, a link to the file, a chained link, a relative path, a path with spaces and with non-ASCII letters, the shell form that `hooks.json` uses; another agent and the main conversation still exit 0 and print nothing; a library that cannot be loaded exits with a code other than 0; and a static test that the entry has no condition. A mutant file restores the old line and must be killed.
- **A repository rule** (Q3, Q4): a test that fails when a file registered by a `plugins/*/hooks/hooks.json`, or any `.mjs` in a `hooks/` folder, decides on `process.argv[1]`, `import.meta.url`, `import.meta.main` or `require.main`, and requires the entry to end in an unconditional call.
- **The audit of the pattern** (design, "Audit"): 7 places; 1 hook (this fix; the second hook already fixed), 4 command-line scripts that fail the same silent way (recommended for a follow-up change, Q3) and 2 non-occurrences.
- **Stdin policy** (Q2): recommended to keep the current "cannot tell which agent: exit 0" for unreadable or invalid input, and make it visible with one line on stderr; pinned by tests so it is a decision. The `azure-waf-reviewer` guard fails closed; the reasons for the difference are in the design.
- **Documentation**: CHANGELOG (`[Unreleased]`, Security and Fixed), a notice in the README next to the existing guard notice, and one line in `references/traps.md`.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `stacks-auditor`: ADDED requirements "Guard entry always decides" and "Guard entry test obligations". Not MODIFIED, because the requirement "Command guard" is still only in active changes (`fix-stacks-auditor-agent`, `vendor-stacks-engine-yaml`) and not in `openspec/specs/` (same situation and same handling as `fix-stacks-auditor-guard-agent-type`, Decision 6).
- `contribution-workflow`: ADDED requirement "Hook entries decide unconditionally" (the repository scan).

## Non-goals

- Implementing anything in this pull request. It changes only `openspec/changes/fix-stacks-auditor-guard-entrypoint/`.
- Any change to the allowlist, `agent_type` matching, the home check, the agent file, `audit` or the engine.
- Adding `onFailure: "block"` or exec form to `hooks.json` (Q5).
- Fixing the four command-line scripts in this change unless Q3 says so (Q3 recommends a follow-up change).
- A version bump, tag, `npm publish`, or editing `publish.yml` or the rulesets. A release needs the maintainer's explicit OK that names the version (gate 2).
- Making the guard a guarantee, or testing on Windows or in a live session (see "Not verified").
- A diagram. No diagram is added, so the design system of `CLAUDE.md` does not apply.

## Impact

- **Users who installed plugin 0.3.0**: exposed only if their plugin path has a link; the fix reaches them with a plugin release (the version in `plugin.json` is what Claude Code compares). A merge to `main` already serves new installs from the marketplace head (`docs/aep/delivery-graph.md`, "published"). npm users are not affected and need nothing.
- **Implementation scope outside this folder** (for `delivery-check scope --approved`): `plugins/azure-terraform-stacks/hooks/stacks-auditor-guard.mjs`, new `plugins/azure-terraform-stacks/hooks/guard-lib.mjs`, `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/test/guard.test.mjs`, `test/no-install.test.mjs`, new `test/guard-entry.test.mjs` and `test/mutants-entry.mjs` (same folder), `plugins/azure-waf-review/skills/azure-waf-review/test/guard.test.mjs` (one import path), new `test/hook-entries.test.mjs` at the root, `package.json` (`scripts.test` list only, never `version`), `references/traps.md`, `README.md` (notice), `CHANGELOG.md`.
- **npm package content**: `hooks/` is not packed, so the new library is not either; the edited `references/traps.md` and `package.json` scripts are the only packed files that change. `test/pack.test.mjs` needs no change.
- **Context budget**: no measured file (`SKILL.md`, agent files) is edited; `docs/aep/context-budgets.json` unchanged.
- **CI**: the 15 required contexts keep their names; no workflow edit.
- **Not verified**: Windows and macOS behavior, Claude Code's own path for `${CLAUDE_PLUGIN_ROOT}`, and everything in a live session.
