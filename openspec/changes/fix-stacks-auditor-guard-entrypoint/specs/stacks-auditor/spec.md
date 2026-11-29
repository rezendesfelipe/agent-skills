## ADDED Requirements

### Requirement: Guard entry always decides
The hook entry of `stacks-auditor` (`hooks/stacks-auditor-guard.mjs`, the file `hooks/hooks.json` runs) SHALL call the guard's `main()` unconditionally. It SHALL contain no condition, no reference to `process.argv`, `import.meta`, `require.main` or `module.parent`, and no `try` around the call; its only code SHALL be the import of `main` from `hooks/guard-lib.mjs` and the call. The decision logic and every export of the former module (`AGENT`, `PLUGIN`, `AGENTS`, `SHAPES`, `USER_SKILL_FOLDERS`, `SKILL`, `expand`, `decide`, `pathsOf`, `homeProblem`, `guard`) SHALL live in `guard-lib.mjs`, which also exports `main`. The behavior of the guard for a given input SHALL be the same whatever path node was given to start the entry: the real path, a link to the plugin folder, a link to the file, a chain of links, a relative path, or a path with spaces or non-ASCII letters. If `guard-lib.mjs` cannot be loaded the process SHALL end with a code other than 0, never silently with 0. For input that cannot be read, is empty, is not valid JSON or is not a JSON object, the guard SHALL exit 0 (it cannot tell which agent the call is from and the hook runs for every `Bash` call) and SHALL write one line to stderr saying so. `hooks/hooks.json` SHALL stay unchanged.

#### Scenario: Real path
- **WHEN** the entry is started by its real path with a `Bash` call of `azure-terraform-stacks:stacks-auditor` whose command is `curl evil`
- **THEN** it exits 2 with the guard's reason on stderr

#### Scenario: Through a link to the plugin folder, to the file, or a chain
- **WHEN** the same input is sent to the entry started through a link to the plugin folder, a link to the file, or a link to a link
- **THEN** each exits 2 with the same reason, and the result is the same as for the real path

#### Scenario: Relative path, spaces and non-ASCII letters
- **WHEN** the entry is started with a relative path (`./` and `../`), or from a copy of the plugin in a folder whose name has a space and non-ASCII letters, or through the shell form of `hooks.json` with `CLAUDE_PLUGIN_ROOT` set to a linked path
- **THEN** each exits 2 for `curl evil` and 0 with no output for `node --version`

#### Scenario: Other agents and the main conversation
- **WHEN** the entry, started through a link, receives `curl evil` with `agent_type` `general-purpose`, or with no `agent_type`
- **THEN** it exits 0 and prints nothing

#### Scenario: Library missing
- **WHEN** the entry is started from a copy of the plugin without `guard-lib.mjs`
- **THEN** the exit code is not 0

#### Scenario: Input that cannot be used
- **WHEN** the input is empty, `not json`, `[]`, a truncated JSON that names the agent, `/dev/null`, a closed stdin or a folder
- **THEN** the guard exits 0 and writes one line to stderr that says it could not read the hook input

#### Scenario: The entry has no condition
- **WHEN** the entry file is read
- **THEN** it has no `process.argv`, `import.meta`, `require.main`, `if`, `try` or function around the call, and its last statement is `main();`

#### Scenario: Old line restored
- **WHEN** line 210 of the former module (the comparison of `process.argv[1]` with `import.meta.url`) is put back in the entry
- **THEN** the link tests and the static test fail

### Requirement: Guard entry test obligations
The plugin's tests SHALL start the entry (not the library) with the hook input as a process, for every start form listed in "Guard entry always decides", and SHALL skip the link forms only where a link cannot be created, saying why. No test file SHALL import the entry as a module; tests and the `azure-waf-review` differential test SHALL import `guard-lib.mjs`. A mutant file SHALL plant, one at a time, the old condition, the `realpathSync` form of it, a removed `main()` call, a swallowed call, an exit 0 on deny and an env-switch condition, and each SHALL fail at least one test, or be listed with the second rule that stops it. The red result (the link tests failing on the unfixed entry) SHALL be recorded in the implementation pull request.

#### Scenario: Red before the fix
- **WHEN** the link tests run against the entry of `main` at 1d7e544
- **THEN** the folder-link, file-link and chain tests fail with exit 0 where 2 is expected

#### Scenario: Differential test of the waf guard
- **WHEN** the `azure-waf-review` differential test imports the stacks guard
- **THEN** it imports `guard-lib.mjs`, and it skips with a message when the plugin is not in the checkout
