## 0. Gate 1

- [x] 0.1 Maintainer requested verbose output and progress bar in session on 2026-12-01.

## 1. Implementation & Tests

- [x] 1.1 Add `onProgress` callback to `collect.mjs` (`runCollect`, `collectCheck`, `runRest`, `runMonitorMetrics`, `runGraphRead`).
- [x] 1.2 Add `stderr` progress bar and verbose step messages in `waf.mjs` (suppressed when `--json` or `--message`).
- [x] 1.3 Add unit & CLI tests in `test/collect.test.mjs` and `test/cli.test.mjs`, and update `CHANGELOG.md`.
- [x] 1.4 Run `npm --prefix plugins/azure-waf-review/skills/azure-waf-review test`, `npm test`, `node scripts/validate-skills.mjs`, and `openspec validate --all --strict --no-interactive`.

## 2. Review, PR & Gate 2

- [x] 2.1 Independent read-only code & security review (`Verdict: approved`) and green CI on PR. [PR #52](https://github.com/rezendesfelipe/agent-skills/pull/52) records the independent verdict as `approved`. All 28 final checks passed.
- [ ] 2.2 Gate 2: version bump/release only after explicit maintainer OK naming the version.
