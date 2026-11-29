## Status

Proposed on 2026-11-29 as the follow-up of task 4.2 of `openspec/changes/fix-stacks-auditor-guard-entrypoint/tasks.md`; the maintainer authorized writing it on 2026-11-29 ("C, B, A e D", item A). Gate 1 is recorded: on 2026-11-29 the maintainer approved in two literal messages, "PR42: Q3. O que vc quer dizer com oodd harnerss? As demais questoes estao aprovadas." and, after the coordinator explained Q3 and recommended option A, "Perfeito. Aprovada também". These were relayed to this author by the coordinating agent; the author did not see them in the maintainer's own channel. So Q1 to Q7 are decided as recommended (recommendation adopted for each one), with Q3 = A: "`argv[1]` cannot be resolved" means a script started by `node -e`, a REPL, stdin, a debugger or a bundler, where `process.argv[1]` is absent or not a real file; option A runs `main` in that case.  Nothing is implemented; this pull request changes only `openspec/changes/fix-script-entrypoint-pattern/`. `file:line` references point to `main` at 4eb41db.

## Why

The hooks were fixed for this pattern, but five scripts still end with a condition that compares the path node was given with the module's real path (`evidence/repro-2026-11-29.md`):

```js
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));   // scripts/delivery-check.mjs:204
```

Started through a symbolic link, the condition is false, `main` does not run, and the process prints nothing and exits 0. Real runs on 2026-11-29: `delivery-check`, `context-budget`, `vendor-yaml verify`, `evals/deterministic.mjs` and `build.mjs` all went silent with exit 0 through a link to the file; `delivery-check tasks` and `vendor-yaml verify` exit 1 by real path on a failing input and 0 through the link. The worst case: **the integrity gate of the vendored `yaml` passes on a tampered vendored file** when started through a link.

**Honest impact.** CI starts these scripts by real path (`.github/workflows/validate.yml:53`, `:170`, `:186`, `:214`; `.github/workflows/vendor-watch.yml:30`), and the tests spawn them by real path, so the CI gates are not affected and no skipped CI check was found. The defect shows only outside CI: a maintainer running a script through a link (dotfiles, an alias), and an installed copy of the skill, which ships `vendor-yaml.mjs` in the plugin and in npm (`plugins/*/skills/**` in `package.json` `files`) and so can be run by a user from a linked path. A silent "no output, exit 0" reads as success. Severity: low; it is a quiet false "ok" in tools that are meant to say "not ok". Whether Claude Code or npm ever place the skill behind a link is not verified.

## What Changes (recommended options)

- **Scripts** (Q1 A, Q2 A, Q3 A): the five conditions become one inline `isMain` that compares `realpathSync` of both sides and runs `main` when `argv[1]` cannot be resolved. No new file, no version change.
- **Tests, red first** (Q4 A): `test/script-entry.test.mjs` starts each script by real path, link to the file, chain of links and link to a copy (the fixture builder on a copy, since it writes files), expects the same output and exit code, and that merely importing a script runs nothing; plus a scan that fails when another tracked `.mjs` outside the tests and the vendored code compares `process.argv[1]` outside that one expression. A link that cannot be created skips with its reason.
- **Hook scan** (Q5 A): `test/hook-entries.test.mjs` requires the entry to have exactly the shape `import { main } from "./x.mjs"; main();` (closes the escapes of the PR 40 review that the scan misses today), tolerates a trailing comment, accepts `$CLAUDE_PLUGIN_ROOT` without braces and ignores hooks that are not `command` hooks. What stays a documented limit of a text scan is in `design.md`, Decision 4.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `contribution-workflow`: ADDED "Command-line scripts run when started through a link", "Script entry scan" and "Hook entry shape". Not MODIFIED: "Hook entries decide unconditionally" is still only in the active change `fix-stacks-auditor-guard-entrypoint`, not in `openspec/specs/` (same handling as that change).

## Non-goals

- Implementing anything here; a version bump, tag, `npm publish`, `publish.yml` or ruleset edit (gate 2, Q6); a label or a comment.
- Changing what any script does when it runs, the guards, the `hooks.json` files or the engine.
- Proving a text scan complete: the behavior tests are the control.
- Windows or macOS runs, or a live Claude Code session (not verified).

## Impact

- **Files outside this folder, for `delivery-check scope --approved`**: `scripts/delivery-check.mjs`, `scripts/context-budget.mjs`, `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/scripts/vendor-yaml.mjs`, `plugins/assessment-report/skills/assessment-report/evals/deterministic.mjs`, `plugins/azure-waf-review/skills/azure-waf-review/test/fixtures/contoso-exemplo/build.mjs`, new `test/script-entry.test.mjs`, `test/hook-entries.test.mjs`, `package.json` (`scripts.test` list only, never `version`), `CHANGELOG.md`.
- **Plugin and npm content**: `vendor-yaml.mjs` is inside plugin `azure-terraform-stacks` (0.3.0) and is packed in npm; the other four are not packed (`scripts/` is not in `files`; `evals` and `test` are excluded). A merge to `main` already serves new marketplace installs; a release for installed users is gate 2 (Q6). No task bumps a version.
- **Context budget**: no measured file (`SKILL.md`, agent files) is edited.
- **CI**: the 15 required contexts keep their names; no workflow edit. The two root tests run in the 9 `test` contexts.
