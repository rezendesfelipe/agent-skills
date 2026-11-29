## ADDED Requirements

### Requirement: Hook entries decide unconditionally
A test in `npm test` SHALL read every `plugins/*/hooks/hooks.json`, resolve the script each hook runs (`command` or `args`, with `${CLAUDE_PLUGIN_ROOT}` replaced) and fail when that script does not exist, when it contains a reference to `process.argv`, `import.meta`, `require.main` or `module.parent` outside comments, or when its last top-level statement is not a call that is not inside a condition, `try` or function. It SHALL also fail when any `.mjs` file under a `plugins/*/hooks/` folder contains `process.argv[1]`, `argv.at(`, `import.meta.main` or `require.main`, so a library cannot bring the pattern back. The test SHALL run its rules against a planted hook that has the old condition and show that it fails. The test SHALL state that it is a text scan and that the behavior tests of each guard are the real control. Files outside `hooks/` are not covered by this requirement.

#### Scenario: Both existing hooks pass
- **WHEN** the test runs on the repository after the fix
- **THEN** the entries of `azure-terraform-stacks` and `azure-waf-review` pass

#### Scenario: Planted condition
- **WHEN** a temporary hook entry ends with `if (process.argv[1] === fileURLToPath(import.meta.url)) main();`
- **THEN** the scan fails and names the file and the rule

#### Scenario: Registered script is missing
- **WHEN** a `hooks.json` runs a script that does not exist
- **THEN** the test fails and names the hook
