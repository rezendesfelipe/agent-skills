## 0. Gate 1 (before implementation)

- [ ] 0.1 Maintainer approves `expand-azure-waf-review-catalog` and confirms decisions `Q1`–`Q4` in `design.md`.

## 1. Catalog & Localization

- [ ] 1.1 Verify `collect.mjs` / `map.mjs` / `reverify.mjs` behavior for any `summarize` or `join` KQL queries needed by `CO-DUP-001` (ensure every violation line keeps an ARM `id` or compatible evidence format without weakening `seal-check`).
- [ ] 1.2 Add any newly projected scalar property paths to `plugins/azure-waf-review/skills/azure-waf-review/catalog/scalar-paths.json` (passing `scalarPathsProblems` with zero secret substrings/segments).
- [ ] 1.3 Add Identity & RBAC checks (`SE-IAM-002`..`SE-IAM-005`) to `catalog/security.json` and update `catalog/pt-BR.json`.
- [ ] 1.4 Add Unused/Orphaned & Duplicate Resource checks (`CO-ORP-003`..`CO-ORP-006`, `CO-VM-001`, `CO-SNP-001`, `CO-DUP-001`) to `catalog/cost.json` and update `catalog/pt-BR.json`.
- [ ] 1.5 Add Environment Optimization checks (`RE-ADV-001`, `OE-ADV-001`, `CO-STG-001`, `RE-STG-001`) to `catalog/reliability.json`, `catalog/operations.json`, and `catalog/cost.json`, and update `catalog/pt-BR.json`.

## 2. Fixtures, Tests & Validation

- [ ] 2.1 Update synthetic fixture `test/fixtures/contoso-exemplo/` (`build.mjs` + generated fixtures) with synthetic cases for the new identity, orphan/duplicate, and optimization checks.
- [ ] 2.2 Add/update unit and contract tests in `plugins/azure-waf-review/skills/azure-waf-review/test/` (`catalog.test.mjs`, `review2.test.mjs`, etc.) verifying KQL allowlist, `scalar-paths.json`, `pt-BR.json` parity, and `seal-check`.
- [ ] 2.3 Run `npm --prefix plugins/azure-waf-review/skills/azure-waf-review test`, `npm test`, `node scripts/validate-skills.mjs`, `node scripts/context-budget.mjs`, and `openspec validate --all --strict --no-interactive`.

## 3. Review, PR & Gate 2

- [ ] 3.1 Independent read-only code & security review (`Verdict: approved`) and green CI on draft PR.
- [ ] 3.2 Maintainer live smoke test (M-3) on real Azure tenant for the new `authorizationresources` and `resources` KQL queries.
- [ ] 3.3 Gate 2: version bump/release only after explicit maintainer OK naming the version.
