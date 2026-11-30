# Decision record: reviewing a private Azure tenant with an AI agent (template)

Fill this in and keep it with your own records, outside this repository. Do not write names of people, tenant names, subscription ids, client names or any secret in a copy that leaves your organization.

- Date and author of the decision:
- Scope: stage (non-production, one or more production subscriptions, root management group) and the number of subscriptions expected:
- Identity: a dedicated identity, separate from the daily account, with Reader and Security Reader only (temporary or PIM access: yes or no, until when):
- Tool: the fixed-catalog collector of `azure-waf-review` (read-only) and, only if used after validation outside production, the optional Azure MCP Server (pinned stable version, exact tool list). The vendor guidance "Don't use a local Azure MCP Server to handle production data or production credentials" is acknowledged here, with the reason for any deviation:
- Data that passes through the model provider (configuration of resources, names, regions, SKUs, tag keys, network layout; never secret values or data-plane content), whether `--redact strict` is used, and the provider's retention and terms checked against the company policy (who checked, when, the result):
- Where the data stays: the audit distro, the folder `waf-review/` on the Linux filesystem, who may read it, and when it is removed (`waf.mjs purge` and the transcripts of `~/.claude/projects`):
- Security or compliance acceptance of the deviation (who accepted, when, until when):
- Review of the output: the report is stamped "not human reviewed" until a person approves it; who reviews, and which findings are re-verified by running `waf.mjs reverify` before a Critical rating is released:
- Exit: how access is removed after the review, and the date:
