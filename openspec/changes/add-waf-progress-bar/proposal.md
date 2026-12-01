## Status

**Gate 1 approved** by the maintainer on 2026-12-01 ("Todos comandos deveriam ser verbosos para não dar a ideia de que está travado. Também deveria ter barra de progresso para saber se está se aproximando do fim." in session). Implementation proceeds on `claude/implement-add-waf-progress-bar`.

## Why

Running `waf.mjs collect` against a multi-subscription tenant with 60 checks (especially per-resource `monitor-metrics` and `graph-read` calls) can take several minutes with no output until the end, making it look hung. Other `waf.mjs` subcommands (`consent`, `plan`, `seal-check`, `coverage`, `questionnaire`, `map`, `topology`, `cap-check`, `render`, `reverify`) also print nothing until completion.

## What Changes

- Add an `onProgress` callback to `runCollect`, `collectCheck`, `runRest`, `runMonitorMetrics`, and `runGraphRead` in `scripts/lib/collect.mjs`.
- Add a lightweight `stderr` progress bar + verbose step logger in `scripts/waf.mjs` active whenever `!args.json && !args.message` (so `--json` and `--message` outputs remain 100% clean for scripts and subagents).
- Add unit tests in `test/collect.test.mjs` and `test/cli.test.mjs`, and update `CHANGELOG.md` (`[Unreleased]`).

## Non-goals

- Adding new CLI flags (`--quiet` / `--verbose`) that would require updating `hooks/guard-lib.mjs` or `azure-waf-reviewer.md`.
- Changing `stdout` output formats or bumping `package.json` / `plugin.json` versions (Gate 2).

## Impact

- `plugins/azure-waf-review/skills/azure-waf-review/scripts/lib/collect.mjs`
- `plugins/azure-waf-review/skills/azure-waf-review/scripts/waf.mjs`
- `plugins/azure-waf-review/skills/azure-waf-review/test/collect.test.mjs`
- `plugins/azure-waf-review/skills/azure-waf-review/test/cli.test.mjs`
