# Implementation evidence (2026-11-29)

Run by the implementer on Linux 6.18, Node v22.23.5, no network beyond npm. Not run on Windows, macOS, Node 20, CI (see the pull request for CI), a live Claude Code session or an installed copy of the skill.

## Repro before (scripts of `main` at c75667c, run through a link) and after (this branch)

`<S>` is a scratch folder; each link is `ln -s <file> <S>/<name>.mjs`. Tampered copy: one line appended to `scripts/vendor/yaml/dist/schema/json/schema.js`.

### Before
```text
$ delivery-check tasks c (real path)
  first unticked task, openspec/changes/c/tasks.md (line 1)
    - [ ] 1.1 open
  exit=1
$ delivery-check tasks c (link)
  exit=0
$ context-budget (real, last line)
  ok    agent:azure-waf-reviewer: ~8703 tokens [estimate:bytes/4 (approximation)], with margin 30% = ~11314; budget 12500; pre-loads azure-waf-review, architecture-diagram, assessment-report
  Estimates are approximations (bytes / 4), not exact token counts; the official count of the model in use is the reference.
  exit=0
$ context-budget (link, last line)
  exit=0
$ vendor-yaml verify (real)
  ok: 76 files, yaml 2.9.1, tarball sha256 4ef6c54cf559b8a207b7b518378230805a1c84af239b14960e8c67c7d59de5d3
  exit=0
$ vendor-yaml verify (link)
  exit=0
$ vendor-yaml verify, TAMPERED copy (real)
  vendor check FAILED (1):
    - "dist/schema/json/schema.js": content differs from the SHA-256 in PROVENANCE.json
  exit=1
$ vendor-yaml verify, TAMPERED copy (link)
  exit=0
$ deterministic (real)
  83/83 deterministic cases pass
  exit=0
$ deterministic (link)
  exit=0
$ build.mjs (real, on a copy)
  fixtures written
  exit=0
  files written: 7
$ build.mjs (link to a fresh copy)
  exit=0
  files written: 1
```

### After
```text
$ delivery-check tasks c (real path)
  first unticked task, openspec/changes/c/tasks.md (line 1)
    - [ ] 1.1 open
  exit=1
$ delivery-check tasks c (link)
  first unticked task, openspec/changes/c/tasks.md (line 1)
    - [ ] 1.1 open
  exit=1
$ context-budget (real, last line)
  ok    agent:azure-waf-reviewer: ~8703 tokens [estimate:bytes/4 (approximation)], with margin 30% = ~11314; budget 12500; pre-loads azure-waf-review, architecture-diagram, assessment-report
  Estimates are approximations (bytes / 4), not exact token counts; the official count of the model in use is the reference.
  exit=0
$ context-budget (link, last line)
  ok    agent:azure-waf-reviewer: ~8703 tokens [estimate:bytes/4 (approximation)], with margin 30% = ~11314; budget 12500; pre-loads azure-waf-review, architecture-diagram, assessment-report
  Estimates are approximations (bytes / 4), not exact token counts; the official count of the model in use is the reference.
  exit=0
$ vendor-yaml verify (real)
  ok: 76 files, yaml 2.9.1, tarball sha256 4ef6c54cf559b8a207b7b518378230805a1c84af239b14960e8c67c7d59de5d3
  exit=0
$ vendor-yaml verify (link)
  ok: 76 files, yaml 2.9.1, tarball sha256 4ef6c54cf559b8a207b7b518378230805a1c84af239b14960e8c67c7d59de5d3
  exit=0
$ vendor-yaml verify, TAMPERED copy (real)
  vendor check FAILED (1):
    - "dist/schema/json/schema.js": content differs from the SHA-256 in PROVENANCE.json
  exit=1
$ vendor-yaml verify, TAMPERED copy (link)
  vendor check FAILED (1):
    - "dist/schema/json/schema.js": content differs from the SHA-256 in PROVENANCE.json
  exit=1
$ deterministic (real)
  83/83 deterministic cases pass
  exit=0
$ deterministic (link)
  83/83 deterministic cases pass
  exit=0
$ build.mjs (real, on a copy)
  fixtures written
  exit=0
  files written: 7
$ build.mjs (link to a fresh copy)
  fixtures written
  exit=0
  files written: 7
```

## Mutants (run once on a COPY of the repository, outside `npm test`)

Each cell: behavior tests of `test/script-entry.test.mjs` (without the scan) / the scan test alone. K = killed (a test fails), S = survived, n/a = the line does not exist in that script.

```text
M1 old condition back (no realpath, no try)              K/K  K/K  K/K  K/K  K/K
M2 realpath of argv[1] only                              K/K  S/K  S/K  S/K  K/K
M3 no realpath (a === own path)                          K/K  K/K  K/K  K/K  K/K
M4 unresolvable argv[1] swallowed (catch -> false)       K/K  K/K  K/K  K/K  K/K
M5 absent argv[1] runs main (import by eval runs it)     K/K  K/K  K/K  K/K  K/K
M6 isMain always true (import runs main)                 K/K  K/K  K/K  K/K  K/K
M7 exit code of main dropped                             K/S  K/S  K/S  K/S  n/a
M8 main wrapped in an empty try/catch                    S/S  S/S  n/a  n/a  n/a
cols: delivery-check context-budget vendor-yaml deterministic build ; cell = behavior tests / scan (K killed, S survived, n/a not applicable)
```

Survivors and their second rule:

- **M2** (`realpathSync` of `argv[1]` only): killed by behavior in `delivery-check` (it imports no sibling file, so `--preserve-symlinks-main` through a link works; the test runs that case; the first table of this file, before review, showed S there) and in the builder. It survives the behavior tests in `context-budget`, `deterministic` and `vendor-yaml`, where it is equivalent: with `--preserve-symlinks-main` node resolves the siblings from the link's folder, so `context-budget` and `deterministic` die with `ERR_MODULE_NOT_FOUND` and `vendor-yaml` does not find `vendor/` (exit 1, loud), whatever the entry condition is; without the flag `import.meta.url` is already resolved. Second rule for those three: the scan, which fails on any drift from the one `isMain` line (killed in all five).
- **M7** (exit code of `main` dropped): the scan does not see it; the behavior tests kill it in all four scripts that return a code (tampered vendor file, failing `tasks`, `context-budget --root <empty>`, a wrong expectation in a copy of the eval cases).
- **M8** (`main` inside an empty `try/catch`): survives in `delivery-check` and `context-budget`. Both `main` functions catch their own errors and return a code (a directory where `tasks.md` should be gives `delivery-check: EISDIR ...` and exit 2; invalid JSON in the budgets gives `problem: ...` and exit 1), so no input found makes an exception reach the entry, and a test cannot fail the mutant without changing `main`. Left as a known survivor, no test added. The independent review confirmed that `main` is synchronous and handles its own errors (EISDIR exit 2, invalid JSON exit 1, an invalid subcommand, a missing `--root`) and that no input lets an exception reach the entry; the risk is limited to a future `main` that throws.
- The first run of this table was wrong (the filter did not exclude the scan test); this is the second, with the filter by test name, and a third after the builder import test and the failing-run test were added.

## Review of the pull request (2026-11-29)

The independent review (fresh context, read-only) returned "with reservations", nothing blocking. Fixed: the M2 text above and its test; the CHANGELOG entry that still said four scripts were left for a follow-up and described the old hook rule; `node -` (argv[1] is `-`, not a file, so `main` runs: Q3 = A, approved, `isMain` unchanged) is documented in the test header and the CHANGELOG and fixed by a test (`echo "import(...)" | node -` runs `context-budget`); the scan no longer skips every dot folder, only `.git`, `node_modules`, `vendor/` and `.claude/worktrees` (a planted `.github/dot.mjs` is caught).
