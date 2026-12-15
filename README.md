# agent-skills

[![validate](https://github.com/rezendesfelipe/agent-skills/actions/workflows/validate.yml/badge.svg)](https://github.com/rezendesfelipe/agent-skills/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A public collection of [Agent Skills](https://docs.claude.com/en/docs/claude-code/skills) and custom agents (subagents) for Claude Code and other tools that read `SKILL.md` files or subagent files. Every skill and agent here is designed spec-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec).

[Azure review guide](#azure-waf-review-the-plugin-and-its-agent) · [Português — da coleta ao relatório](docs/blog/pt-br/2026-12-15/azure-well-architected-skills-e-agentes.mdx) · [Release notes](CHANGELOG.md)

## Install

Works with **Claude Code**, **OpenAI Codex**, **Gemini CLI**, **Cursor** and **GitHub Copilot**. Requires Node.js 20 or later.

### With the CLI (any tool)

```bash
npx @frcloudsolutions/agent-skills add
```

In a terminal, `add` shows every skill and agent in this repository in a checkbox list (arrow keys to move, space to select, `a` for all, enter to confirm). It then asks which tools to install into, with the tools found on your machine already selected, and whether to install for your user or only for the current project. It shows a summary to confirm before writing anything.

Pass flags to skip the questions, for example in scripts or when another agent runs the command:

```bash
npx @frcloudsolutions/agent-skills list                                   # every available skill and agent
npx @frcloudsolutions/agent-skills add <name> [<name>...] --tool claude,codex [--scope user|project]
npx @frcloudsolutions/agent-skills remove <name> --tool claude           # only removes what the CLI installed
```

A name is either a skill or an agent: names are unique across both, so `add <name>` needs no extra flag.

Other options: `--force` (replace a skill folder or agent file that already exists), `--allow-broader-access` (see [Agents](#agents)), `--yes` (skip the confirmation), `--dry-run` (show what would change), `--json` (machine-readable output). Run with `--help` for details.

| Tool | `--tool` | Skills, user scope | Skills, project scope | Agents, user scope | Agents, project scope | Agent file |
|-------|-----------|--------------------|-----------------------|--------------------|-----------------------|------------|
| Claude Code | `claude` | `~/.claude/skills/` | `.claude/skills/` | `~/.claude/agents/` | `.claude/agents/` | `.md` |
| OpenAI Codex | `codex` | `~/.agents/skills/` | `.agents/skills/` | `~/.codex/agents/` | `.codex/agents/` | `.toml` |
| Gemini CLI | `gemini` | `~/.gemini/skills/` | `.gemini/skills/` | `~/.gemini/agents/` | `.gemini/agents/` | `.md` |
| Cursor | `cursor` | `~/.cursor/skills/` | `.cursor/skills/` | `~/.cursor/agents/` | `.cursor/agents/` | `.md` |
| GitHub Copilot | `copilot` | `~/.copilot/skills/` | `.github/skills/` | `~/.copilot/agents/` | `.github/agents/` | `.agent.md` |

The CLI uses these folders only. It does not follow relocated configuration folders such as `COPILOT_HOME`; if you moved a tool's folder, copy the files by hand.

Notes:
- Gemini CLI may need Agent Skills enabled in its settings ([docs](https://geminicli.com/docs/cli/skills/)).
- Cursor also reads `.claude/skills/`, and Copilot also reads `.claude/skills/` and `.agents/skills/`. If you install the same skill for Claude Code and one of these, that agent may list it twice. Installing for just one of them is enough.

### Update an installed agent and its skills

Pulling a checkout leaves installed copies unchanged. From the checkout you want to use, preview the differences first. For example, for Claude Code at user scope run

```sh
node bin/agent-skills.mjs update azure-waf-reviewer --tool claude --scope user --dry-run
```

Review the paths and warnings. **If the WAF catalog changed, finish active sealed runs with their original compatible installation before updating.** Keep the run and its seal intact. The CLI checks only its own copies. Check Claude Code's plugin and MCP configuration separately with `/plugin` and `/mcp`, including the active guard hooks.

To apply the preview, run

```sh
node bin/agent-skills.mjs update azure-waf-reviewer --tool claude --scope user
```

Restart Claude Code and repeat the preview. Expect `current` for the reviewer, `azure-waf-review`, `architecture-diagram` and `assessment-report`. You can also name individual installed skills. Use `--json` for machine-readable results.

- The CLI compares file contents even when versions match and restores missing dependencies. Use `add` for a new installation.
- A refusal blocks the whole plan. Review detected local changes before using `--force`. Unmanaged targets remain protected. Older skill markers lack a checksum, so local edits in those copies cannot be distinguished from upstream differences.
- Each replacement keeps the original at the printed backup path outside the discovery folder. To restore, move the updated copy aside and move the backup to the original path. Reinstall runtime dependencies if needed. Existing `node_modules` stays with the backup.

#### Migrate an unmanaged skill

If the preview reports `unmanaged skill` for a manual copy of `azure-waf-review`, preview its replacement explicitly.

```sh
node bin/agent-skills.mjs update azure-waf-reviewer --tool claude --scope user --adopt azure-waf-review --dry-run
```

Check the catalog warning above before removing `--dry-run`. Adoption moves the entire original folder to the printed backup path and installs a fresh managed copy. Local customizations remain in the backup. The folder must have no install marker and its regular `SKILL.md` must declare the requested name. Invalid markers and symbolic links remain blocked. Repeat `--adopt` for each additional unmanaged skill you intend to migrate. Subsequent updates need no adoption flag.

### Agents

An agent is one Markdown file written once in Claude Code's subagent format (`plugins/<plugin>/agents/<name>.md`). Claude Code's plugin marketplace loads it as is; for the other tools the CLI converts it to that tool's format (Codex uses TOML, the others Markdown with different fields), carries the name, description and prompt unchanged, and reports every field it dropped (`model` and Claude-only fields such as `color` or `maxTurns` are written only for Claude Code).

If an agent lists `skills`, installing it also installs those skills for the same tool and scope. A skill folder that already exists is left as it is. `remove` never removes the skills.

**Permissions are never silently widened.** Every agent declares the `tools` it may use. The CLI carries that restriction only where the tool can express it, and otherwise refuses to install the agent for that tool, writes nothing, and exits with a non-zero code.

| Tool | Can express the restriction | Written as |
|-------|------------------|------------|
| Claude Code | yes, documented by the vendor | the source `tools` and `disallowedTools`, unchanged |
| Gemini CLI | documented by the vendor for the eight tools below; not yet verified in a real tool | `tools`, translated to Gemini names (`read_file`, `grep_search`, `glob`, `replace`, `write_file`, `run_shell_command`, `web_fetch`, `google_web_search`) |
| GitHub Copilot | documented by the vendor for the eight tools below; not yet verified in a real tool (Copilot CLI may need `strict-tools-list`) | `tools`, with Claude Code's names (Copilot accepts them as aliases) |
| Cursor | only a read-only agent, documented by the vendor; not yet verified in a real tool | `readonly: true`; Cursor's read-only mode also allows commands that do not change state |
| OpenAI Codex | **no**, by the vendor's documentation | nothing is expressible, so every agent that restricts its tools is refused |

The CLI writes the restriction; whether each tool enforces it is that tool's behavior, and "not yet verified" means the maintainer has not tried it in the real tool yet. The eight tools are `Read`, `Grep`, `Glob`, `Edit`, `Write`, `Bash`, `WebFetch` and `WebSearch`. Any other entry (an MCP tool, `NotebookEdit`, a tool name with a specifier) cannot leave Claude Code. A `disallowedTools` entry with a specifier such as `Bash(git push *)` removes the whole `Bash` tool, as Claude Code does; the CLI reports each such entry.

To install a refused agent anyway, pass `--allow-broader-access`. The agent is then written **without** the restriction the tool cannot express, so it can use more than its source asks; the output says so and the install marker records `broadened=tools`. `--yes` never implies this flag, and the interactive summary lists every agent that will be installed with broader access. For Codex you need the flag for nearly every agent.

Cursor also reads `.claude/agents` and `.codex/agents`. If you install a restricted agent for Claude Code and Cursor, Cursor may load the Claude Code copy without its tool restriction, and the CLI warns you; install it for one of them only.

**Existing files.** `add` leaves an existing agent file alone and exits non-zero. With `--force`, a file this CLI wrote and nobody edited is replaced; any other file is first copied to `<file>.bak` (then `.bak.1`, ...) and the path is printed. A symbolic link at the target is never written through.

**Install marker.** Every file the CLI writes ends with a comment such as `<!-- agent-skills: sha256=... version=... -->` (`# agent-skills: ...` in TOML) that records the version and the SHA-256 of the file before it. `remove` deletes an agent only when the marker is valid and the file still matches it, so your edits are kept (`--force` deletes an edited file anyway). The marker detects edits; it does not prove who wrote the file, because anyone who can write the file can write a marker.

### As a Claude Code plugin marketplace

```text
/plugin marketplace add rezendesfelipe/agent-skills
/plugin install <plugin-name>@rezendesfelipe-agent-skills
```

Run `/plugin` to browse the plugins this marketplace offers.

> **Notice about the `stacks-auditor` command guard (`azure-terraform-stacks`).** Plugin 0.2.0 as published had no command guard: its restriction was the `disallowedTools` list in the agent and the prompt. The guard was introduced in 0.3.0. For a few hours on 2026-11-24 the head of `main` had a guard that never applied, because Claude Code sends the namespaced `agent_type` `azure-terraform-stacks:stacks-auditor` and that guard compared only with `stacks-auditor`; it is corrected. If you run 0.2.0, or installed from the head of `main` that day, update to 0.3.0: `/plugin marketplace update rezendesfelipe-agent-skills`, then **Update now** on the **Installed** tab of `/plugin`, or `claude plugin update azure-terraform-stacks@rezendesfelipe-agent-skills` in your shell, then `/reload-plugins` ([Claude Code documentation](https://code.claude.com/docs/en/discover-plugins#keep-plugins-updated); marketplaces added from a third party do not auto-update by default).
>
> The npm package never included `hooks/` (and npm 0.5.0 did not include agents at all), so the guard exists only in the plugin, and only on Claude Code. It is one extra layer, not a guarantee, and it has not yet been shown working in a live session after the correction. Until it is, do not run the auditor on a repository you do not trust.
>
> **Notice: the guard was silently skipped when the plugin folder is reached through a symbolic link (fixed in azure-terraform-stacks 0.4.0).** The hook entry compared the path Claude Code started it with against the file's real path. Through a link (a link to the plugin folder, to the file, or a chain) the two differed, the guard did not run and the hook exited 0 with no output, so the auditor's `Bash` calls were not checked. **Affected:** the marketplace plugin `azure-terraform-stacks` 0.3.0 and the head of `main` before the fix, only when some part of the plugin's path is a link (the guard line dates from 2026-11-23 and applies to the real agent since 2026-11-24). **Not affected:** the npm package (it never shipped `hooks/`; `npm pack --dry-run` lists none), and any plugin path with no link. Impact: one lost layer, with no code execution on its own; it matters only if the auditor reads a repository whose content carries a prompt injection that the model follows and a permission mode runs its `Bash` without asking. **Check:** find the folder Claude Code loaded the plugin from (`/plugin`, under `~/.claude/plugins`) and compare `realpath` of it with the path; then pipe `{"agent_type":"azure-terraform-stacks:stacks-auditor","tool_name":"Bash","tool_input":{"command":"curl evil"},"cwd":"/tmp"}` into `node <that path>/hooks/stacks-auditor-guard.mjs`: exit 2 means the guard decides, exit 0 with no output means it was skipped (the author's method, run on Linux with links made by hand; not run in a live session). **For older installations:** load the plugin by its `realpath`, or add the `permissions.deny` rules of the skill's `SKILL.md`, or do not run the auditor on a repository you do not trust. Whether Claude Code passes a linked path as `${CLAUDE_PLUGIN_ROOT}` is not verified. Details: `CHANGELOG.md` (0.7.0, Security).

### Copy a skill or an agent by hand

```bash
git clone https://github.com/rezendesfelipe/agent-skills.git
skill=agent-skills/plugins/<plugin>/skills/<skill>

# For your user (all projects): pick the line for your tool
cp -r "$skill" ~/.claude/skills/     # Claude Code
cp -r "$skill" ~/.agents/skills/     # OpenAI Codex
cp -r "$skill" ~/.gemini/skills/     # Gemini CLI
cp -r "$skill" ~/.cursor/skills/     # Cursor
cp -r "$skill" ~/.copilot/skills/    # GitHub Copilot

# Or only for one project, from the project folder
cp -r "$skill" .claude/skills/       # Claude Code
cp -r "$skill" .agents/skills/       # OpenAI Codex
cp -r "$skill" .gemini/skills/       # Gemini CLI
cp -r "$skill" .cursor/skills/       # Cursor
cp -r "$skill" .github/skills/       # GitHub Copilot
```

Create the target folder first (`mkdir -p <folder>`) if it does not exist.

An agent file works as is only in Claude Code, so copying it by hand is for Claude Code only:

```bash
cp agent-skills/plugins/<plugin>/agents/<agent>.md ~/.claude/agents/   # or .claude/agents/ for one project
```

For the other tools use the CLI, which converts the file.

## Catalog

| Plugin | Skills | Agents | Description |
|--------|--------|--------|-------------|
| [`azure-terraform-stacks`](plugins/azure-terraform-stacks/skills/azure-terraform-stacks/SKILL.md) | `azure-terraform-stacks` | `stacks-auditor`: reads an existing infrastructure repository and returns one audit report; read-only by design and by guard, not by guarantee (it keeps `Bash` to run the engine). Installed by the marketplace, or by `agent-skills add stacks-auditor` at user scope, which installs the skill with it (the auditor never runs an engine found inside the audited repository); Cursor and Codex need `--allow-broader-access`; the command guard exists on Claude Code only | Sets up and checks Terraform on Azure as independent stacks (one tfstate per stack and instance) with one parameterized Azure DevOps or GitHub Actions pipeline, an optional private AKS + PostgreSQL architecture (standalone or Azure Landing Zone), Argo CD delivery, a Terraform-to-Kustomize bridge that can open the pull request, an editable draw.io diagram, and a read-only auditor agent that audits an existing repository without a manifest. Needs Node.js 20+; Terraform, actionlint, kubectl and the draw.io desktop app are optional. |
| [`docs-generator`](plugins/docs-generator/skills/docs-generator/SKILL.md) | `docs-generator` | none yet | Writes design documents and reports as structured Markdown and renders them to designed PDF and DOCX (cover, contents, executive summary, sources, annexes, change log), plus a matching Excel template and Office theme. Uses your Claude Design System or brand, or a research-based default theme. Needs Node.js 20+; PDF output also needs Chrome, Edge or Chromium. |
| [`assessment-report`](plugins/assessment-report/skills/assessment-report/SKILL.md) | `assessment-report` | none yet | Produces a technical assessment report for a client in which every finding cites evidence that a script has verified (path, line range and quoted text, or a checked absence search), unverified claims are labelled and demoted by code, severity, effort and the 30/60/90-day roadmap follow fixed rules, and the result is an executive document with a technical annex in English, Portuguese or Spanish, rendered to PDF and DOCX by `docs-generator`. Read-only; no runtime dependencies. The workflow gates guard against shortcuts and accidents, not against an agent that edits the state files; `output` and snapshot evidence prove only consistency with a file the agent saved. Needs Node.js 20+; PDF and DOCX need the `docs-generator` plugin. |
| [`azure-waf-review`](plugins/azure-waf-review/skills/azure-waf-review/SKILL.md) | `azure-waf-review`, `architecture-diagram` | `azure-waf-reviewer`: runs the whole review in its own context and returns files and one fixed-field message whose numbers are printed by the engine; read-only by layers (prompt, collector, guard hook, the identity's role), not by guarantee (it keeps `Bash`, `Write` and `Edit` for the engines and two files). Needs the plugin, with its guard hook and `assessment-report`, in the audit distro; see [the plugin's section](#azure-waf-review-the-plugin-and-its-agent) | Reviews a real, private Azure tenant against the five Well-Architected pillars, read-only, through a fixed-catalog collector (Resource Graph, one fixed REST read, a closed list of `az` reads) whose output is redacted and sealed; every finding cites a sealed line that `assessment-report` verifies, a Critical finding needs the user's own `reverify`, and the coverage per pillar says what was verified, answered by the questionnaire or not verified, with no score. Writes the report in Brazilian Portuguese through `assessment-report` and an editable draw.io diagram (skill `architecture-diagram`, generic: topology JSON to draw.io with a deterministic layout and the project design system). Collected data passes through the model provider, with or without any MCP; the collector removes the MCP-specific risks, not that one. Needs Node.js 20+ and, for a real tenant, the Azure CLI inside a Linux (WSL Ubuntu) audit distro with a dedicated Reader and Security Reader identity; nothing here was run against a real tenant (manual tests M-0 to M-12 are the user's). |

## azure-waf-review: the plugin and its agent

The plugin `azure-waf-review` (skills `azure-waf-review` and `architecture-diagram`, agent `azure-waf-reviewer`, a guard hook and, as a document only, an optional Azure MCP configuration) reviews a **private Azure tenant** against the five Well-Architected pillars in read-only mode. Read this section before you point it at a real tenant. The maintainer reported a successful end-to-end review. Verify your own environment using the [manual checklist](plugins/azure-waf-review/skills/azure-waf-review/references/manual-test.md). A completed run may still contain checks without evidence.

**Claude Code setup.** Install both plugins from the marketplace above. The npm CLI distributes the skills and agents separately and does not install guard hooks.

```text
/plugin install assessment-report@rezendesfelipe-agent-skills
/plugin install azure-waf-review@rezendesfelipe-agent-skills
```

**Prerequisites (do them in this order).**
- A **dedicated identity**, separate from your daily account, with **Reader and Security Reader** and nothing else (no Owner, no Contributor, no User Access Administrator, never the "elevate access" route), preferably temporary or PIM access, in an **isolated Azure CLI profile** (`AZURE_CONFIG_DIR` pointing at a folder used only for this audit). The roles are assigned at the **root management group** only at the last stage of the escalation (non-production, then one or more production subscriptions, then the root management group), by someone who holds Owner or User Access Administrator at that scope.
- A **separate WSL Ubuntu distro** only for the audit, with the Azure CLI installed inside it, `/etc/wsl.conf` with `[interop] enabled=false`, `appendWindowsPath=false` and `[automount] enabled=false`, `waf-review/` on the Linux filesystem (not `/mnt/c`, not OneDrive), and Claude Code 2.1.295 or later. Native Windows is secondary and the engine refuses it today (manual test M-10). How to create the distro and install the CLI was not verified: check Microsoft's documentation.
- Node.js 20 or later for the engines. **Node.js 22** is needed **only** for the optional MCP package `@azure/mcp`; the plugin ships **no `.mcp.json`**, so no MCP server starts by itself. The restricted configuration is a document you apply yourself after validating it outside production: [`references/azure-mcp-optional.md`](plugins/azure-waf-review/references/azure-mcp-optional.md). Microsoft's own guidance says "Don't use a local Azure MCP Server to handle production data or production credentials."; the collector, not the MCP, is the production path.
- Confirm each run **yourself** in [Claude Code forms](plugins/azure-waf-review/skills/azure-waf-review/references/procedure.md#consent-inside-claude-code) or run `waf.mjs consent` in your own terminal. The agent cannot answer its typed confirmations, and the guard denies `consent`, `reverify` and `purge` to it.

**Step-by-step before starting a review (in the audit distro, same shell):**

```bash
# 1. Isolate the Azure CLI profile and sign in with the dedicated Reader + Security Reader identity
mkdir -p ~/.azure-waf-audit && chmod 700 ~/.azure-waf-audit
export AZURE_CONFIG_DIR="$HOME/.azure-waf-audit"
az login --use-device-code

# 2. Enter your audit folder on the Linux filesystem (not /mnt/c, not OneDrive)
mkdir -p ~/waf-audit && cd ~/waf-audit

# 3. Register the local consent form once, using a checkout of this release
WAF="$HOME/agent-skills/plugins/azure-waf-review/skills/azure-waf-review"
claude mcp add --transport stdio --scope local waf-consent -- node "$WAF/scripts/claude-consent.mjs" "$PWD"
claude
```

Check `/plugin` and `/mcp`. Use the [reviewer prompt](#azure-waf-reviewer). Enter a new run ID in the form, choose `prod` if any subscription is production and enter e.g. `Contoso,Fabrikam` for names containing **either** fragment in the active tenant. Check the exact list, expected count, inherited permissions and group memberships yourself. Use a separate run for each tenant. The main conversation asks the pending questionnaire items and waits for your answers. For terminal consent see the [procedure](plugins/azure-waf-review/skills/azure-waf-review/references/procedure.md).

**Resume a run.** Open the same audit directory. Ask the reviewer to verify the seal, preserve existing findings and incorporate confirmed questionnaire answers. Use `prepare-assessment` only on an empty assessment. If a catalog update invalidates the seal, keep the original files and use the compatible version. For a fresh collection start a new run with explicit consent.

**Read the results** under `waf-review/<run-id>/`.

| File | Use |
| --- | --- |
| `coverage.md` | Check scope, unanswered questions and reasons for missing evidence. |
| `assessment.json` | Trace findings to evidence and review recommendations. |
| `report/report.md` and annexes | Read the report and verify its human review status. |
| `report/report.source.md` | Feed the metadata and body to docs-generator for document export. |
| `*.drawio` | Edit the topology. Dependency and IAM views require supporting evidence. Only share strict copies outside the team after review. |

**The data passes through the model provider**, with or without any MCP: what the collector writes into a summary and what the agent reads is sent to the provider as part of the conversation. The collector redacts secrets, tag values and application settings before writing, but names, ids, regions, SKUs and the network layout still pass through. Check the provider's retention and terms against your company's policy before any production stage, remove the audit distro's `~/.claude/projects` transcripts after each run (their retention is not verified), and use `--redact strict` when the policy requires it.

**Read-only is layered, and no layer is a guarantee:** the prompt rules, the collector that can only run fixed read checks, the MCP flag `--read-only` when you opted in (a tool filter, not a boundary), the **guard hook** (Claude Code only) and, above all, **the role of the identity**, which is the real boundary. If you need a hard guarantee, add `permissions.deny` rules to the settings of the audit distro (rule syntax read from Claude Code's permissions page on 2026-11-29; the strings below were not run):

```json
{
  "permissions": {
    "deny": [
      "Bash(az *)", "Bash(terraform *)", "Bash(curl *)", "Bash(wget *)",
      "Read(~/.azure/**)", "Read(~/.ssh/**)", "Read(./.env)", "Read(~/.claude/projects/**)"
    ]
  }
}
```

**Hook failure mode (read this before you enable the plugin).** The plugin registers one `PreToolUse` guard, in **exec form** (`command` plus `args`), for `Bash`, `Write`, `Edit`, `Read`, `Grep`, `Glob` and `mcp__azure-waf__.*`, with `"onFailure": "block"`. The guard acts only for the agent `azure-waf-reviewer` (the value `azure-waf-review:azure-waf-reviewer` or the bare name, compared exactly); for every other agent and for the main conversation it exits 0 and prints nothing. But **plugin hooks fire for the whole session**, and with `block` a hook that cannot start (Node missing, a broken path after an update), exits with a code other than 0 or 2, times out or prints invalid output **blocks every one of those calls of the session**, not only the agent's and not only Bash, until you disable the plugin. Each such call also starts a Node process (a startup cost per call, not measured: manual test M-5). The expected symptom is calls refused with a hook failure notice (its exact text is not verified: manual test M-11). Recovery: disable the plugin in `/plugin` (Bash is blocked in that state, so use the interface or edit the plugin settings by hand outside the session), fix the path or install Node, restart the session. **Enable the plugin only in the audit distro or profile**, so a guard failure blocks that distro only. The field `onFailure` needs Claude Code **2.1.295** (and **2.1.328** for `mcp_tool` hooks); on an earlier version the field is ignored and the guard **fails open**, and it does nothing at all when an administrator disables plugin hooks. A guard that **cannot read its input** (unreadable, empty or unparseable) also exits 2 and blocks the call, for every caller: that is a failure of the hook, which is what `block` means (decision D5). The hook entry (`azure-waf-reviewer-guard.mjs`) has no condition that could skip the decision, so reaching the plugin folder through a symbolic link does not turn the guard off. A tool outside the seven matchers (`WebFetch`, `WebSearch`, `Task` and the like) is never seen by the guard: only the `tools` list of the agent's frontmatter keeps the agent from it. The `stacks-auditor` guard had the same defect (its entry condition went false through a symbolic link and it exited 0 without deciding anything); it is corrected in the change `fix-stacks-auditor-guard-entrypoint` (see the notice about that guard above).

**What the guard does not prove.** That Claude Code sends the namespaced `agent_type` for this agent, that the `Write`, `Edit`, `Read`, `Grep`, `Glob` and MCP matchers fire for a subagent, how Claude Code reports the paths of `Grep` and `Glob` to the hook, and a check-then-use race on symbolic links are **not verified** (manual tests M-1, M-9 and M-11). PowerShell and `cmd` on native Windows are not covered by its tests. The skill `assessment-report` is declared as a dependency and pre-loaded by the agent, but pre-loading a skill of another plugin was not verified (manual test M-2); the agent file says what to do if it is not in its context. Three controls are **instruction only**, because `assessment-report` is not changed: a person who runs `assess.mjs render` or `assess.mjs verify` directly is not gated; the severity of non-Critical findings is not gated; and `review --approve` is not enforced by code against an agent that is not under the guard.

Installing the agent with the CLI (`agent-skills add azure-waf-reviewer`) copies it with its three skills for Claude Code; the plugin's hook and the optional MCP document exist only in the plugin, and for the other tools the agent's `mcp__azure-waf__*` entry cannot be expressed, so the CLI refuses it there unless you pass `--allow-broader-access`, which this agent does not need and you should not use.

## Example prompts

Starting examples, not recipes: each skill has a file of prompts with what each one produces and how to get a good result (`references/prompts.md` in the installed skill folder), in English with a Brazilian Portuguese twin. A block marked "Real output" is what one command printed on fictitious data; "Derived" is read from a generated file; "Illustrative excerpt" was not captured from a run. The prompts themselves were not run against a model yet. Never paste secrets, keys or personal data into a prompt.

Exemplos de partida, não receitas: cada skill tem um arquivo de prompts com o que cada um produz e como obter um bom resultado (`references/prompts.md` na pasta da skill instalada), em inglês com gêmeo em português do Brasil. Um bloco "Real output" é o que um comando imprimiu com dados fictícios; "Derived" foi lido de um arquivo gerado; "Illustrative excerpt" não foi capturado de uma execução. Os prompts em si ainda não foram rodados contra um modelo. Nunca cole segredos, chaves ou dados pessoais em um prompt.

### docs-generator

Full list: [`references/prompts.md`](plugins/docs-generator/skills/docs-generator/references/prompts.md)

```text en
Use the docs-generator skill to write a design document for our new order-scheduling feature, as PDF and Word, in English. Author: <my name>, version 0.1. Ask me which theme to use before you build. The notes are below; do not add facts that are not in them.

<paste notes here: problem, options considered, decision, risks>
```

```text pt-BR
Use a skill docs-generator para escrever um documento de design da nova funcionalidade de agendamento de pedidos, em PDF e Word, em português do Brasil. Autor: <meu nome>, versão 0.1. Pergunte qual tema usar antes de gerar. As notas estão abaixo; não acrescente fatos que não estejam nelas.

<cole as notas aqui: problema, alternativas, decisão, riscos>
```

### azure-terraform-stacks

Full list: [`references/prompts.md`](plugins/azure-terraform-stacks/skills/azure-terraform-stacks/references/prompts.md)

```text en
Use the azure-terraform-stacks skill. I have no infrastructure repository yet. I want independent stacks for network, cluster and orders, an Azure DevOps pipeline where I choose what to run, the private AKS and PostgreSQL profile, standalone landing zone, region brazilsouth. Ask me what is missing. Where I do not have an ID yet, write an obviously fake placeholder and list it at the end. Show me the plan before writing any file.
```

```text pt-BR
Use a skill azure-terraform-stacks. Ainda não tenho repositório de infraestrutura. Quero stacks independentes de rede, cluster e orders, um pipeline do Azure DevOps em que eu escolho o que rodar, o perfil de AKS privado com PostgreSQL, landing zone standalone, região brazilsouth. Pergunte o que faltar. Onde eu ainda não tiver um ID, escreva um placeholder claramente falso e liste no fim. Mostre o plano antes de escrever qualquer arquivo.
```

### assessment-report

Full list: [`references/prompts.md`](plugins/assessment-report/skills/assessment-report/references/prompts.md)

```text en
Use the assessment-report skill to assess the repository in ./client-infra for Example Client Ltd. Questions to answer: can the team recover from losing the primary database, and how is access to production controlled? In scope: infra/ and the pipelines; out of scope: application code. Language: English. Author: <my name>, version 0.1, date <today>. Write only to ./assessment-report/. Stop at the review step and show me the packet; do not approve it.
```

```text pt-BR
Use a skill assessment-report para avaliar o repositório em ./client-infra para a Cliente Exemplo S.A. Perguntas a responder: a equipe consegue se recuperar da perda do banco de dados principal, e como é controlado o acesso à produção? Em escopo: infra/ e os pipelines; fora de escopo: código da aplicação. Idioma: português do Brasil. Autor: <meu nome>, versão 0.1, data <hoje>. Escreva só em ./assessment-report/. Pare na etapa de revisão e mostre o pacote; não aprove.
```

### azure-waf-review

Full list: [`references/prompts.md`](plugins/azure-waf-review/skills/azure-waf-review/references/prompts.md)

```text en
Use the azure-waf-review skill to run a Well-Architected review of my Azure tenant, read-only. If consent is missing, open the waf-consent form without arguments and wait for me. Use the returned run ID only after success. Show me the subscriptions you can see and wait for my yes before you collect. Language of the report: pt-BR. Do not change anything and do not log in.
```

```text pt-BR
Use a skill azure-waf-review para fazer uma revisão Well-Architected do meu tenant Azure, somente leitura. Se faltar consentimento, antes de delegar abra o formulário waf-consent sem argumentos e aguarde minhas respostas. Use o ID retornado somente após o sucesso. Mostre as assinaturas que você enxerga e espere o meu sim antes de coletar. Idioma do relatório: pt-BR. Não altere nada e não faça login.
```

### architecture-diagram

Full list: [`references/prompts.md`](plugins/azure-waf-review/skills/architecture-diagram/references/prompts.md)

```text en
Use the architecture-diagram skill to draw the topology in <path to topology.json> as an editable draw.io file named architecture.drawio, with the project design system and the labels in English. Build it, run check, and tell me the pages, how many nodes each has, and what the topology says it does not cover. Do not draw anything that is not in the topology.
```

```text pt-BR
Use a skill architecture-diagram para desenhar a topologia de <caminho do topology.json> como um arquivo draw.io editável chamado architecture.drawio, com o design system do projeto e os rótulos em português do Brasil. Gere, rode o check e diga quais são as páginas, quantos nós cada uma tem e o que a topologia diz que não cobre. Não desenhe nada que não esteja na topologia.
```

### stacks-auditor

The agent has no folder of its own; its examples are in the section "Agent: stacks-auditor" of [`references/prompts.md`](plugins/azure-terraform-stacks/skills/azure-terraform-stacks/references/prompts.md) of the skill it loads.

```text en
Use the stacks-auditor subagent to audit the repository in the current folder. Report in English. Change nothing.
```

```text pt-BR
Use o subagente stacks-auditor para auditar o repositório da pasta atual. Responda em português do Brasil. Não altere nada.
```

### azure-waf-reviewer

The agent has no folder of its own; its examples are in the section "Agent: azure-waf-reviewer" of [`references/prompts.md`](plugins/azure-waf-review/skills/azure-waf-review/references/prompts.md) of the skill `azure-waf-review`, one of the skills it loads.

```text en
Use the azure-waf-reviewer subagent to run a Well-Architected review of my Azure tenant, read-only. Before delegation, open the waf-consent form without arguments if needed. Wait for success and use the returned run ID. Show me the subscriptions you can read against the number I expected, and wait for my yes before collecting. Write the report in pt-BR. Do not change anything and do not log in.
```

```text pt-BR
Use o subagente azure-waf-reviewer para fazer uma revisão Well-Architected do meu tenant Azure, somente leitura. Se faltar consentimento, antes de delegar abra o formulário waf-consent sem argumentos e aguarde minhas respostas. Use o ID retornado somente após o sucesso. Mostre as assinaturas que você consegue ler contra o número que eu esperava e espere o meu sim antes de coletar. Escreva o relatório em pt-BR. Não altere nada e não faça login.
```

## Layout

```text
.claude-plugin/marketplace.json   # marketplace manifest: lists every plugin
plugins/<plugin>/skills/<skill>/SKILL.md
plugins/<plugin>/agents/<agent>.md  # custom agents (subagents)
templates/skill/SKILL.md          # starting point for new skills
templates/agent/agent-name.md     # starting point for new agents (read-only)
openspec/specs/                   # current specs of this repository
openspec/changes/                 # proposed changes being worked on
scripts/validate-skills.mjs       # format and manifest checks (also run in CI)
bin/, src/                        # the agent-skills CLI published to npm
test/                             # CLI tests (npm test)
```

## Contributing

Every skill and agent starts as an OpenSpec change. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
