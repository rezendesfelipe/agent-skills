## 0. Gate 1 (before implementation)

- [x] 0.1 Maintainer approves `expand-azure-waf-review-catalog` and confirms decisions `Q1`–`Q6` in `design.md`.

## 1. Collector Extensions (if Q5–Q6 approved) & Schema

- [x] 1.1 Verify `collect.mjs` / `map.mjs` / `reverify.mjs` behavior for `CO-DUP-001` (ensure every violation line keeps an ARM `id` without weakening `seal-check`).
- [x] 1.2 Add bounded read-only `monitor-metrics` handler in `collect.mjs` (and `check.schema.json` / `catalog.mjs`) for 90-day (`P90D`, `PT1D`) Azure Monitor metrics on IaaS/PaaS resources, respecting `queryBudget`.
- [x] 1.3 Add optional read-only `graph-read` handler in `collect.mjs` (and `check.schema.json` / `catalog.mjs`) for `signInActivity` (days since last sign-in) and group membership counts, degrading to `not-verified` when Entra permissions are absent and redacting PII.
- [x] 1.4 Add any newly projected scalar property paths to `catalog/scalar-paths.json` (passing `scalarPathsProblems` with zero secret substrings/segments).

## 2. Catalog & pt-BR Localization

- [x] 2.1 Add Identity & RBAC checks (`SE-IAM-002`..`SE-IAM-006`, including Group RBAC permissions, user inactivity days, and group counts) to `catalog/security.json` and `catalog/pt-BR.json`.
- [x] 2.2 Add Unused/Orphaned & Duplicate Resource checks (`CO-ORP-003`..`CO-ORP-006`, `CO-VM-001`, `CO-SNP-001`, `CO-DUP-001`) to `catalog/cost.json` and `catalog/pt-BR.json`.
- [x] 2.3 Add Environment Optimization & 90-day Monitor checks (`RE-ADV-001`, `OE-ADV-001`, `CO-STG-001`, `RE-STG-001`, `PE-MON-001`, `CO-MON-001`) to `catalog/reliability.json`, `catalog/operations.json`, `catalog/performance.json`, `catalog/cost.json`, and `catalog/pt-BR.json`.

## 3. Fixtures, Tests & Validation

- [x] 3.1 Update synthetic fixture `test/fixtures/contoso-exemplo/` (`build.mjs` + generated fixtures) with synthetic cases for the new identity/group/inactivity, orphan/duplicate, and 90-day Monitor optimization checks.
- [x] 3.2 Add/update unit and contract tests in `plugins/azure-waf-review/skills/azure-waf-review/test/` (`catalog.test.mjs`, `review2.test.mjs`, Monitor/Graph stub tests, and `seal-check` tests).
- [x] 3.3 Run `npm --prefix plugins/azure-waf-review/skills/azure-waf-review test`, `npm test`, `node scripts/validate-skills.mjs`, `node scripts/context-budget.mjs`, and `openspec validate --all --strict --no-interactive`.

## 4. Review, PR & Gate 2

- [x] 4.1 Independent read-only code & security review (`Verdict: approved`) and green CI on draft PR. [PR #47](https://github.com/rezendesfelipe/agent-skills/pull/47) records the independent verdict as `approved`. All 28 final checks passed.
- [ ] 4.2 Maintainer live smoke test (M-3) on real Azure tenant for the new `authorizationresources`, `monitor-metrics`, and optional `graph-read` checks.
- [ ] 4.3 Gate 2: version bump/release only after explicit maintainer OK naming the version.
