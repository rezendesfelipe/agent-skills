## 0. Gate 1

- [x] 0.1 Maintainer approved creating and implementing the dependency and IAM diagrams on 2026-12-01.

## 1. Topology Modes, CLI & Guard Hook

- [x] 1.1 Extend `scripts/lib/topology.mjs` (`buildTopology`) and `scripts/lib/i18n.mjs` with `mode: "findings" | "dependencies" | "iam"`.
- [x] 1.2 Update `scripts/waf.mjs` `topology` command to accept `--mode` and write `topology.json`, `topology-dependencies.json`, or `topology-iam.json`.
- [x] 1.3 Update `hooks/guard-lib.mjs` (`WAF.topology` `--mode`, `VALUES.mode`, `case "topology"` filename allowlist) and `agents/azure-waf-reviewer.md` (`SHAPES` parity).
- [x] 1.4 Update `SKILL.md` / `references/procedure.md` (keeping within `context-budgets.json`) and `CHANGELOG.md` (`[Unreleased]`).

## 2. Tests & Validation

- [x] 2.1 Add unit & end-to-end `diagram.mjs build` + `diagram.mjs check` tests for `--mode dependencies` and `--mode iam` in `test/` (including `--redact strict` and `guard.test.mjs`).
- [x] 2.2 Run `npm --prefix plugins/azure-waf-review/skills/azure-waf-review test`, `npm --prefix plugins/azure-waf-review/skills/architecture-diagram test`, `node scripts/validate-skills.mjs`, `node scripts/context-budget.mjs`, `npm test`, and `openspec validate --all --strict --no-interactive`.

## 3. Review, PR & Gate 2

- [x] 3.1 Independent read-only code & security review (`Verdict: approved`) and green CI on PR. [PR #50](https://github.com/rezendesfelipe/agent-skills/pull/50) records the independent verdict as `approved`. All 28 final checks passed. The [successful delivery-check rerun](https://github.com/rezendesfelipe/agent-skills/actions/runs/46630260974/job/142594201513) superseded the initial failure.
- [ ] 3.2 Gate 2: version bump/release only after explicit maintainer OK naming the version.
