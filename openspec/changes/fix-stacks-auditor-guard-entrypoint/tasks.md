Paths are relative to the repository root. `G` is `plugins/azure-terraform-stacks/hooks`; `S` is `plugins/azure-terraform-stacks/skills/azure-terraform-stacks`. No task bumps a version, creates a tag, publishes, edits `.github/workflows/` or a ruleset, applies a label, or writes a credential-shaped literal. Nothing in this list is done: this pull request is the proposal.

## 1. Gate 1 and baseline

- [ ] 1.1 The maintainer answers Q1 to Q10 of `design.md` on the draft pull request of this proposal. **Verify:** a written approval is linked on the pull request before any task below starts; specs are adjusted if an answer differs. **Note (2026-11-29):** the maintainer approved with the message "Siga com as recomendações e está aprovado" (Q1 to Q10 as recommended; recorded in `design.md`, Status). Left unticked on purpose until the approval is linked on the pull request.
- [ ] 1.2 Baseline on `main`: `node --test test/guard.test.mjs` in `S` (42 tests, all pass on 2026-11-29), `node scripts/validate-skills.mjs`, `npm test`, `npx --yes @fission-ai/openspec@1.7.0 validate --all --strict --no-interactive`. **Verify:** exit codes and counts in the pull request.

## 2. Red first

- [ ] 2.1 Add `S/test/guard-entry.test.mjs` with tests 1 to 12 of design Decision 6, starting the entry as a process. **Verify:** on the unfixed entry, the folder-link, file-link, chain and link-copy tests fail (exit 0 where 2 is expected); paste the failing output in the pull request.
- [ ] 2.2 Add the root scan `test/hook-entries.test.mjs` (design Decision 4) and add it to `scripts.test` in `package.json` (the list only, never `version`). **Verify:** it fails on the unfixed `stacks-auditor-guard.mjs` and passes for `azure-waf-reviewer-guard.mjs`; the planted-hook case fails as required.

## 3. The fix

- [ ] 3.1 `git mv G/stacks-auditor-guard.mjs G/guard-lib.mjs`; remove line 210, export `main`, update the header comment (it names the new entry and the stdin policy). Create the entry `G/stacks-auditor-guard.mjs`: a comment, `import { main } from "./guard-lib.mjs";`, `main();`. **Verify:** tests of 2.1 and 2.2 pass; `hooks/hooks.json` is byte-identical.
- [ ] 3.2 Stdin policy per Q2 (recommended: exit 0 plus one stderr line). **Verify:** the stdin tests of 2.1 pin the exit code and the line.
- [ ] 3.3 Point the imports at the library: `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/test/guard.test.mjs:21`, `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/test/no-install.test.mjs:70`, `plugins/azure-waf-review/skills/azure-waf-review/test/guard.test.mjs:508`. **Verify:** the 42 guard tests, `no-install` and the waf suite pass unchanged apart from the path; no test imports the entry.
- [ ] 3.4 `S/test/mutants-entry.mjs` with M1 to M6 (design Decision 6). **Verify:** each mutant fails a test; survivors are listed with the second rule; the run output is in the pull request; the source is restored.

## 4. Documentation

- [ ] 4.1 `CHANGELOG.md` `[Unreleased]`: Fixed and Security entries per design Decision 7 (what was affected, since when, npm not affected, how to check, mitigation, not shown live). `README.md`: a notice next to the guard notice. `S/references/traps.md`: one line on the link and the mitigation. **Verify:** `node scripts/context-budget.mjs` unchanged (no measured file edited); no credential-shaped text.
- [ ] 4.2 Record the audit of design Decision 3 in the pull request and open (propose) the follow-up change for the scripts if Q3 is A. **Verify:** the follow-up is a separate OpenSpec change, not a commit here.

## 5. Verification

- [ ] 5.1 `node --test test/*.test.mjs` in `S`, `node scripts/validate-skills.mjs`, `npm test`, `node scripts/delivery-check.mjs tasks fix-stacks-auditor-guard-entrypoint`, `node scripts/delivery-check.mjs scope fix-stacks-auditor-guard-entrypoint --approved`, `npx --yes @fission-ai/openspec@1.7.0 validate --all --strict --no-interactive`. **Verify:** all exit 0 locally and in CI; the 15 required contexts green with their names unchanged.
- [ ] 5.2 Independent adversarial review in a fresh context (read-only); cycle limit 3.

## 6. Live check (maintainer, needs a real Claude Code session)

- [ ] 6.1 One session on the implementation branch (design Decision 8): (a) `terraform --version` denied, (b) `audit` allowed, (c) main conversation untouched, (d) the `agent_type` value, (e) the same through a plugin folder reached by a link, (f) whether `${CLAUDE_PLUGIN_ROOT}` is linked or resolved. **Verify:** transcript or log in the pull request. This also closes task 5.1 of `fix-stacks-auditor-guard-agent-type`. Not run by the implementer.

## 7. Release (not part of this change)

- [ ] 7.1 *(left open on purpose)* Release per Q6 to Q8 (recommended: `azure-terraform-stacks` 0.4.0 in `plugin.json`, no tag, no npm). **Verify:** only with the maintainer's explicit OK that names the version (gate 2); no tag, publish or workflow edit before it.
