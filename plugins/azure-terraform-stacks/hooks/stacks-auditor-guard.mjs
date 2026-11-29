#!/usr/bin/env node
// Entry of the PreToolUse guard of the `stacks-auditor` subagent (hooks/hooks.json runs this file). It does one thing: it calls main().
// All the logic is in guard-lib.mjs, which the tests import. There is deliberately NO condition here (no comparison of this file's path with
// the path Claude Code used to start it): such a condition went false when the plugin folder was reached through a symbolic link, and the hook
// then exited 0 without deciding anything, silently (change fix-stacks-auditor-guard-entrypoint). If the library cannot be loaded, node exits
// with code 1, never silently with 0 (Claude Code treats that as a non-blocking error: the guard is then off, which the README says).
import { main } from "./guard-lib.mjs";

main();
