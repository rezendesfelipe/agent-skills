## 0. Gate 1

- [x] 0.1 Maintainer approved creating and implementing the expanded consulting ruleset on 2026-11-30.

## 1. Catalog, Scalar Paths & Localization

- [x] 1.1 Update `catalog/scalar-paths.json` with any new scalar paths needed by the 16 checks (zero secret substrings/segments, zero object leaves).
- [x] 1.2 Add `SE-DEF-003`, `SE-POL-001`, `SE-MI-001` to `catalog/security.json` and `catalog/pt-BR.json`.
- [x] 1.3 Add `RE-NET-001`, `RE-SH-001`, `RE-ASR-001` to `catalog/reliability.json` and `catalog/pt-BR.json`.
- [x] 1.4 Add `CO-AHB-001`, `CO-PRK-001`, `CO-BUD-001`, `CO-FIN-001` to `catalog/cost.json` and `catalog/pt-BR.json`.
- [x] 1.5 Add `OE-MON-001`, `OE-ALT-001`, `OE-TAG-001`, `OE-MIG-001` to `catalog/operations.json` and `catalog/pt-BR.json`.
- [x] 1.6 Add `PE-AKS-001`, `PE-MON-002` to `catalog/performance.json` and `catalog/pt-BR.json`.
- [x] 1.7 Regenerate `references/rules-catalog.md` for all 60 checks and update `CHANGELOG.md` (`[Unreleased]`).

## 2. Fixtures, Tests & Validation

- [x] 2.1 Update `test/fixtures/contoso-exemplo/` (`build.mjs`, `arg/`, `rest/`, `monitor/`, `key.json`, `tenant.json`) and golden pipeline files.
- [x] 2.2 Run `npm --prefix plugins/azure-waf-review/skills/azure-waf-review test`, `npm --prefix plugins/azure-waf-review/skills/architecture-diagram test`, `node scripts/validate-skills.mjs`, `node scripts/context-budget.mjs`, `npm test`, and `openspec validate --all --strict --no-interactive`.

## 3. Review, PR & Gate 2

- [x] 3.1 Independent read-only code & security review (`Verdict: approved`) and green CI on PR. [PR #48](https://github.com/rezendesfelipe/agent-skills/pull/48) records the independent verdict as `approved`. All 28 final checks passed.
- [ ] 3.2 Maintainer live smoke test (M-3) on real Azure tenant.
- [ ] 3.3 Gate 2: version bump/release only after explicit maintainer OK naming the version.
