# Optional Azure MCP configuration (opt-in, never shipped)

Status: read on 2026-11-29 by the author of this pull request (the Learn pages "Azure MCP Server Tools" and "Secure your Azure MCP Server deployment", the command reference `azmcp-commands.md` on `main`, the npm registry entry of `@azure/mcp`, and the Learn page on `wsl.conf`). Nothing here was run: no Azure MCP Server was started, no tool list was read from a running server, and no tenant was touched. What stays **not verified** is listed at the end.

This plugin ships **no `.mcp.json`** and declares no MCP server, so no server starts when the plugin is enabled. The collector (`waf.mjs`, fixed catalog, sealed output) is the production path of this review; the Azure MCP Server is an **optional extra source** for a user who decided to use it **after validating it outside production**. The design never depends on it, and every answer it gives is a `statement` capped at `reported` (Medium at most) unless a sealed collector line backs the same check and resource.

## What the vendor says (read this before anything else)

The Learn security page says: "Don't use a local Azure MCP Server to handle production data or production credentials." It is guidance, not a technical block, and the page gives no reason. The same page says that tool descriptions and tool responses are untrusted input, that a tool schema change is a dependency change that needs review and re-approval (a "rug pull" supply-chain case), that the server "reflects your Azure subscription permissions", and that you should "enable only the tools each caller needs" and run a local server in a sandbox with restricted filesystem and network access. The Learn tools page adds that the local server "is intended strictly for developer use within your organization" and that the `Secret` annotation marks a tool whose response "might include secrets, credentials, or keys that should be sanitized before forwarding to the LLM or logging". Using this server against a tenant is therefore a **conscious deviation** from the vendor's guidance. Record it (the template is `decision-record-template.md`) and keep it to non-production, as below.

## The configuration (the block a test parses)

Add the server to your own user or project MCP configuration (how Claude Code takes it is in its MCP documentation; the command and the file were not verified here). The server name must be `azure-waf`, so that its tools are named `mcp__azure-waf__<tool>`, which is what the agent's `tools` entry `mcp__azure-waf__*` and the guard's matcher `mcp__azure-waf__.*` expect.

```json
{
  "mcpServers": {
    "azure-waf": {
      "command": "npx",
      "args": [
        "-y",
        "@azure/mcp@3.0.0",
        "server",
        "start",
        "--read-only",
        "--tool", "azmcp_subscription_list",
        "--tool", "azmcp_group_list",
        "--tool", "azmcp_group_resource_list",
        "--tool", "azmcp_advisor_recommendation_list",
        "--tool", "azmcp_policy_assignment_list",
        "--tool", "azmcp_role_assignment_list",
        "--tool", "azmcp_resourcehealth_availability-status_get"
      ]
    }
  }
}
```

- `--read-only` ("Only expose read-only operations"; the Learn page: "If true, no write operations are allowed"). It is a **tool filter**: it hides tools that are not annotated read-only. It is not an authorization boundary. A tool that is wrongly annotated, a server bug or a beta could still write; the **role of the identity** is the real boundary (Reader and Security Reader only, no Owner or Contributor). That `--read-only` filters out every write tool **in the pinned version** is **not verified**: manual test M-8.
- `--tool` repeated, one exact tool per option, and **no `--namespace`**: the documentation says the two options cannot be used together. The same page says that `--tool` "automatically switches to `all` mode", which is why this configuration uses no `--mode` either. Whether the server then exposes **only** the listed tools was **not verified** (M-8: read `tools list` of the pinned version and compare with this list).
- User confirmation (elicitation) stays **on**, and no option whose name starts with `--dangerously` is ever passed: the documentation calls disabling confirmation "Not recommended" and "never" for production. No `--debug` (verbose logs go to stderr and into the session). The configuration sets **no environment**: no secret, key, token or connection string goes into it, and none is needed, because the server uses the Azure CLI login of the isolated profile of the dedicated identity (below).
- **Version pin.** `@azure/mcp@3.0.0` is the newest non-prerelease on the registry on 2026-11-29 (published 2026-10-12); the dist-tag `latest` points to `4.0.0-beta.11` (a prerelease), so `@latest` would run a beta. Never write `@latest` and never a prerelease. Re-check the registry on the day you use it and pin the newest **stable** version you reviewed. The 3.0.0 package declares `node >=22` in its `engines`, so this route needs Node.js 22 or newer (the engines of this repository need only Node.js 20); other install routes of the server exist (`dnx`, `uvx`, Docker, per its README) and were not verified here.
- The first run of `npx -y` downloads and executes a package: that is a supply-chain surface. Review the package and its tool schemas before the first use and at **each update**, and re-approve before you change the pin.

## The tools: a closed list of candidates

| Tool (candidate name) | Kind | Status of the name |
|---|---|---|
| `azmcp_subscription_list` | subscription | appears verbatim in the Learn page and the command reference |
| `azmcp_group_list` | resource group | appears verbatim in the Learn page and the command reference |
| `azmcp_group_resource_list` | resource group | derived from the documented pattern (`azmcp group resource list`) |
| `azmcp_advisor_recommendation_list` | Advisor recommendation | derived (`azmcp advisor recommendation list`) |
| `azmcp_policy_assignment_list` | policy assignment | derived (`azmcp policy assignment list`) |
| `azmcp_role_assignment_list` | role assignment | derived (`azmcp role assignment list`) |
| `azmcp_resourcehealth_availability-status_get` | resource health availability | derived (`azmcp resourcehealth availability-status get`) |

Only the first two names appear verbatim in the documentation; the others are **candidates** built from the command names. The exact names come from `tools list` of the pinned version (M-8). If a real name differs, the tool is unusable until you change **both** this block and `MCP_TOOLS` in `hooks/azure-waf-reviewer-guard.mjs` (a test keeps them equal). That is the safe failure: a tool outside the list is denied. The list holds no Well-Architected guidance tool (`wellarchitectedframework`): its name was not read and guidance is not tenant data.

**Excluded on purpose:** every tool of the namespaces `appservice`, `storage`, `monitor`, `sql`, `compute`, `aks`, `keyvault`, `appconfig`, `storagesync`, `fileshares`, `sreagent`, `deploy`, `communication` and `foundry`, and any tool annotated `Secret` (the documentation lists, among others, `keyvault secret get`, the App Service application settings and `insights get`). `--read-only` alone does not remove them (a read can return a secret), which is why the list is exact and not a namespace. The guard denies, for this agent, any other MCP server, any tool not on the list and any input that sets an authentication method other than `credential` (the global parameter `Authentication method` accepts `credential`, `key` or `connectionString`; the exact parameter name was **not verified**, so the guard judges every input key that contains "auth", at any depth).

## The eight workarounds

1. **Collector as the main path.** A fixed catalog, read-only, no free command, sealed output: the MCP is never needed for a production read.
2. **Dedicated identity**, separate from your daily account: an isolated `AZURE_CONFIG_DIR` profile used only for this audit, only Reader and Security Reader (no Owner, no Contributor, no User Access Administrator, never the "elevate access" route), preferably temporary or PIM access. Security Reader also reaches more than configuration (the role page lists log data of workspaces, support tickets and deployment history); the catalog never queries those, but the identity can.
3. **Restrictive configuration** (the block above): `--read-only`, an exact `--tool` list, confirmation on, no namespace.
4. **Pinned version**, never `@latest`, and a review of the tool schemas at each update with re-approval before use.
5. **Sandbox**: run the server in a container or a separate distro with restricted filesystem and network; for the whole audit, a separate WSL distro (below).
6. **Redaction and no data plane**: `--redact strict` of the collector when the policy requires it, and no secret values, blobs or rows; the MCP answer is typed by the model into a `statement`, so it passes through the model provider like everything else.
7. **A recorded decision**: an ADR or exception record for the conscious deviation, plus a security or compliance acceptance that includes the model provider's retention and terms. The record lives with you, not in this repository (`decision-record-template.md`).
8. **Staged escalation**: non-production first, then one or more production subscriptions, then the root management group.

## Staged escalation and who does what

- **Stage 1, non-production.** Validate the server here: list the tools of the pinned version (M-8), compare with the list, start the server with the block above and check that the tool names are `mcp__azure-waf__*`, that a call outside the list and a call with the authentication method set to `key` are denied by the guard (M-9). Do not use the server in any other stage until this passed and was recorded.
- **Stage 2, one or more production subscriptions**, and **stage 3, the root management group**: the collector alone is the path. Using the server there is a separate, recorded decision that goes against the vendor's sentence above. The consent of the review (`waf.mjs consent`, run by you in your own terminal) asks for the typed confirmations of the provider's retention and terms and of the recorded security acceptance for these stages.
- Assigning roles at the root management group is done by someone who holds Owner or User Access Administrator at that scope. This project never assigns roles.

## The audit distro (WSL)

The main platform is Ubuntu on WSL, in a **separate distro used only for the audit**, with the Azure CLI installed inside it. The Learn page on `wsl.conf` (read 2026-11-29) documents these keys, all `true` by default; setting them in `/etc/wsl.conf` of the audit distro keeps a Windows `az` out of reach and Windows drives unmounted:

```text
[interop]
enabled=false
appendWindowsPath=false

[automount]
enabled=false
```

Changes apply after the distro stops and starts again (the page says about 8 seconds; `wsl --terminate <distro>` or `wsl --shutdown`). Windows programs can no longer be launched from that distro. How to create the separate distro (`wsl --export` and `wsl --import`) and how to install the Azure CLI in Ubuntu were **not verified**: check the Microsoft documentation. Keep `waf-review/` on the Linux filesystem (not `/mnt/c`, not OneDrive), keep the environment of the shell profile free of provider or cloud keys, and remove the `~/.claude/projects` transcripts of the audit distro after each run (retention of the transcripts and of the model provider is **not verified**: it is yours to check against the company policy before any production stage).

## What is not verified

- That `--read-only` filters every write tool in `@azure/mcp@3.0.0`, that `--tool` exposes only the listed tools, the real tool names, and that `tools list` accepts the server flags (M-8). The proposal of this change recorded on 2026-11-25 that a UTF-16 search of the 3.0.0 binary found the string `read-only`, which is weak evidence; that search was not repeated here and the binary was never run.
- That the wildcard `mcp__azure-waf__*` works in the `tools` field of a plugin subagent for a user-level server, and the exact name of the authentication parameter (M-9).
- The behavior of the guard in a live session for MCP calls, and that the MCP matcher fires for a subagent.
- Whether `*/read` returns a secret for some resource types (assumed possible, so redaction stays on), the install routes other than `npx`, and Node.js 22 in the audit distro.
