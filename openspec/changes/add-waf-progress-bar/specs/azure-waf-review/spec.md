## ADDED Requirements

### Requirement: Verbose step output and progress bar on stderr
When `waf.mjs` runs without `--json` or `--message`, it SHALL emit live step progress on `stderr` for all subcommands and display a progress bar with completed/total check counts and percentage during `collect` (including sub-item progress for `rest-get`, `monitor-metrics`, and `graph-read`), without altering `stdout` or `--json` / `--message` behavior.

#### Scenario: Collect emits progress on stderr while --json stays clean
- **WHEN** `waf.mjs collect --run <id>` runs without `--json`
- **THEN** `stderr` reports per-check progress with `[done/total ...%]` and `stdout` prints only the final summary
- **AND WHEN** `waf.mjs collect --run <id> --json` runs
- **THEN** `stdout` is valid JSON and `stderr` contains no progress bar output.
