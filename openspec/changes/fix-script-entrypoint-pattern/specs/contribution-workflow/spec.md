## ADDED Requirements

### Requirement: Command-line scripts run when started through a link
`scripts/delivery-check.mjs`, `scripts/context-budget.mjs`, `plugins/azure-terraform-stacks/skills/azure-terraform-stacks/scripts/vendor-yaml.mjs`, `plugins/assessment-report/skills/assessment-report/evals/deterministic.mjs` and `plugins/azure-waf-review/skills/azure-waf-review/test/fixtures/contoso-exemplo/build.mjs` SHALL run their command-line entry when node starts them by the real path, a relative path, a link to the file, a chain of links, a path with a space, or with `--preserve-symlinks-main`, and SHALL print the same output and exit with the same code in each case. They SHALL NOT run it when another module only imports them. When `process.argv[1]` is set but cannot be resolved they SHALL run it. A test SHALL start each script by those forms and by an import, with a link skipped only where it cannot be created and the reason shown.

#### Scenario: Link to the file
- **WHEN** `vendor-yaml.mjs verify` is started through a link to the file
- **THEN** it prints what the real path prints and exits with the same code

#### Scenario: Tampered vendored file through a link
- **WHEN** a vendored file differs from `PROVENANCE.json` and `vendor-yaml.mjs verify` is started through a link
- **THEN** it prints the failure and exits 1

#### Scenario: Imported only
- **WHEN** a test imports one of the five scripts
- **THEN** its command-line entry does not run and nothing is printed

#### Scenario: Old line restored
- **WHEN** the former comparison of `process.argv[1]` with `import.meta.url` is put back in any of the five
- **THEN** the link test fails

### Requirement: Script entry scan
A test in `npm test` SHALL fail when a tracked `.mjs` file outside `node_modules`, `vendor/`, `*.test.mjs` and `mutants-*.mjs` contains `process.argv[1]` or `argv.at(` other than in the one canonical `isMain` expression, naming the file. It SHALL run on planted files to show that it fails, and SHALL state that it is a text scan and that the link test is the control.

#### Scenario: A new script with the old line
- **WHEN** a planted script ends with `if (process.argv[1] === fileURLToPath(import.meta.url)) main();`
- **THEN** the scan fails and names the file

#### Scenario: The canonical expression
- **WHEN** a script uses the canonical `isMain` expression
- **THEN** the scan passes

### Requirement: Hook entry shape
The script a `hooks.json` runs SHALL consist only of a shebang, comments, blank lines, one `import { NAME } from "./FILE.mjs";` and the line `NAME();`, which MAY end in a comment. The scan SHALL fail for any other statement (including `process.exit`, a call with an argument, `queueMicrotask`, `setTimeout`, a wrapper call, a side-effect `import` and a reference to `argv`), SHALL accept `$CLAUDE_PLUGIN_ROOT` with or without braces, SHALL skip a hook whose `type` is not `command`, and SHALL keep failing a `command` hook that names no `.mjs`, `.cjs` or `.js` script. The test header SHALL list what a text scan does not cover (the library and the modules it imports, hidden patterns, non-Node hooks).

#### Scenario: Statement before the call
- **WHEN** an entry has `process.exit(0);` before `main();`
- **THEN** the scan fails and names the file

#### Scenario: Wrapped call
- **WHEN** an entry ends with `safe(main);`, `queueMicrotask(main);` or `main(process.env.X);`
- **THEN** the scan fails

#### Scenario: Trailing comment
- **WHEN** an entry ends with `main(); // runs the guard`
- **THEN** the scan passes

#### Scenario: Both entries today
- **WHEN** the scan runs on the entries of `azure-terraform-stacks` and `azure-waf-review`
- **THEN** both pass
