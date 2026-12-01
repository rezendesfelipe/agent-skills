## Status

**Gate 1 approved** on 2026-12-01 in session.

## Design

- **Progress channel:** `process.stderr` only, and **only** when `!args.json && !args.message` (preserving machine-readable `stdout` and clean `stderr` for `--json` / `--message` callers).
- **Progress bar rendering (`waf.mjs`):**
  - On `process.stderr.isTTY`: single-line `\r[████████░░░░░░░░░░░░] 24/60 (40%) SE-IAM-005 ...` updated per check and per sub-item (`monitor-metrics`, `graph-read`, `rest-get`), cleared/ended with `\n` before the final `stdout` summary.
  - On non-TTY `stderr` (e.g., piped terminals or subshell runs): one concise line per check/step (`[24/60 40%] SE-IAM-005 -> fail (3, 2q)`) without `\r` escape spam, plus step notices for `consent`, `plan`, `seal-check`, `coverage`, `questionnaire`, `map`, `topology`, `cap-check`, `render`, and `reverify`.
- **Agent graph:** Unchanged (`collect`, `plan`, `topology`, etc. remain `fixed` deterministic nodes; progress output is purely observational on `stderr` and never writes tenant strings or secrets).
