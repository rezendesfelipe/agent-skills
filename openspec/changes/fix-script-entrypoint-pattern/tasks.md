Paths are relative to the repository root. No task bumps a version, creates a tag, publishes, edits `.github/workflows/` or a ruleset, applies a label, or writes a credential-shaped literal. Implemented on 2026-11-29 in the pull request of branch `claude/implement-fix-script-entrypoint-pattern`; what stays open says why.

## 1. Gate 1 and baseline

- [x] 1.1 The maintainer answers Q1 to Q7 of `design.md` on the draft pull request. **Verify:** a written approval naming this change is linked on the pull request before any task below starts; specs and tasks are adjusted if an answer differs. **Note (2026-11-29):** the approval is recorded in `design.md`, Status; the approval is linked in the pull request body (Gate 1).
- [x] 1.2 Baseline on `main`: `npm test`, `node scripts/validate-skills.mjs`, `npx --yes @fission-ai/openspec@1.7.0 validate --all --strict --no-interactive`, and in the skill folder `node scripts/vendor-yaml.mjs verify`. **Verify:** exit codes and counts in the pull request. Done: `npm test` 425 of 425, `validate-skills` ok, `vendor-yaml verify` ok (see `evidence/implementation-2026-11-29.md`).

## 2. Red first

- [x] 2.1 Add `test/script-entry.test.mjs` (design Decision 3) and put it in `scripts.test` of `package.json` (the list only). **Verify:** on `main` the link, chain and tampered-file tests fail with exit 0 where output or 1 is expected, and the scan fails on the five lines; paste the failing output in the pull request.
- [x] 2.2 Add to `test/hook-entries.test.mjs` the planted entries of the evidence table (each escape fails; a trailing comment passes; `$CLAUDE_PLUGIN_ROOT` passes; a non-`command` hook is skipped; `bash x.sh` still fails). **Verify:** the escape cases pass today (red) and fail after 3.2; both existing entries pass.

## 3. The fix

- [x] 3.1 Replace the five conditions with the `isMain` of design Decision 2 (import `realpathSync` where missing). **Verify:** the tests of 2.1 pass; the output of each script by real path is byte-identical to `main`; `git diff` shows no other change in those files.
- [x] 3.2 Rewrite the entry rule of `test/hook-entries.test.mjs` as the fixed shape (Decision 4, option A). **Verify:** 2.2 passes; the header states the documented limits.
- [x] 3.3 Mutant run, once: restore the old line in each of the five scripts, one at a time. **Verify:** each fails a test; the sources are restored (`git diff` empty); the output is in the pull request.
- [x] 3.4 `CHANGELOG.md` `[Unreleased]`: Fixed (what was silent, since when, who can be affected, CI not affected, how to check) and the limits of the scan. **Verify:** no credential-shaped text; `node scripts/context-budget.mjs` unchanged.

## 4. Verification

- [x] 4.1 `npm test`, `node scripts/validate-skills.mjs`, `node scripts/delivery-check.mjs scope fix-script-entrypoint-pattern --approved`, `node scripts/delivery-check.mjs evidence openspec/changes/fix-script-entrypoint-pattern/evidence/repro-2026-11-29.md`, `npx --yes @fission-ai/openspec@1.7.0 validate --all --strict --no-interactive`. **Verify:** all exit 0 locally and in CI, the 15 required contexts green with their names unchanged. **Note (2026-11-29):** local part exit 0 (see the pull request for the final counts); CI green on the 15 required contexts of the final head, checked by name.
- [x] 4.2 Independent adversarial review in a fresh context (read-only); cycle limit 3. **Note (2026-11-29):** verdict with reservations, nothing blocking; the findings are fixed (see `evidence/implementation-2026-11-29.md`, last section).

## 5. Release (not part of this change)

- [ ] 5.1 *(left open on purpose)* Release scope per Q6. **Verify:** only with the maintainer's explicit OK that names the version (gate 2).
