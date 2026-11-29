#!/usr/bin/env node
// Entry of the PreToolUse guard of the `azure-waf-reviewer` subagent (hooks/hooks.json runs this file). It does one thing: it calls main().
// All the logic is in guard-lib.mjs, which the tests import. There is deliberately NO condition here (no comparison of this file's path with
// the path Claude Code used to start it): such a condition went false when the plugin folder was reached through a symbolic link, and the hook
// then exited 0 without deciding anything, silently (independent review of PR 4, B1). If the library cannot be loaded, node exits with a code
// other than 0 or 2, which `"onFailure": "block"` counts as a failure of the hook and blocks the call.
import { main } from "./guard-lib.mjs";

main();
