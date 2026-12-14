#!/usr/bin/env node
// Opt-in MCP stdio server. No network listener, model-supplied scope, file
// tool or approval fallback. Only a form-capable interactive host is supported.
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { consentDialog } from "./lib/claude-consent.mjs";
import { isWsl, resolveAz } from "./lib/platform.mjs";
import { createAzTransport } from "./lib/transport.mjs";

const tool = {
  name: "request_consent",
  description: "Open the user's Azure WAF consent forms before delegation. Never answer on their behalf. One active tenant per run. No credentials.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};
const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
let initialized = false, supported = false, active = null;
function cancel() {
  if (!active) return;
  active.cancelled = true;
  active.pending?.finish();
}
function form(message, properties) {
  if (!active || active.cancelled) throw new Error("cancelled");
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(), 180000);
    function finish(result) {
      clearTimeout(timer);
      active.pending = null;
      if (result?.action === "accept" && result.content) resolve(result.content);
      else reject(new Error("cancelled"));
    }
    active.pending = { id, finish };
    send({ id, method: "elicitation/create", params: {
      message, requestedSchema: { type: "object", properties, required: Object.keys(properties) },
    } });
  });
}
const reasons = new Set(["profile", "login", "scope", "empty", "disabled", "changed", "count", "cancelled", "exists", "write-role", "scope-count", "independent-check-failed", "groups-not-seen", "aborted", "not-logged-in", "no-az", "identity-unverifiable", "unclassified-role", "folder", "role-id-invalid"]);
async function call(id) {
  active = { id };
  try {
    const cwd = realpathSync(process.argv[2] ?? process.cwd());
    if (cwd !== realpathSync(process.cwd())) throw new Error("scope");
    const azPath = resolveAz();
    if (!azPath) throw new Error("no-az");
    const wsl = isWsl();
    const transport = createAzTransport({ azPath, wsl });
    const result = await consentDialog({ cwd, env: process.env, platform: process.platform, wsl, azPath, transport }, form);
    send({ id, result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
  } catch (e) {
    const reason = reasons.has(e.message) ? e.message : "refused";
    send({ id, result: { isError: true, content: [{ type: "text", text: `Consentimento interrompido (${reason}). Não prossiga com a coleta.` }] } });
  } finally { active = null; }
}
input.on("close", cancel);
input.on("line", (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg?.jsonrpc !== "2.0") return;
  const { method, id, params } = msg;
  if (method === "notifications/cancelled" && active && params?.requestId === active.id) return cancel();
  if (id == null) return;
  if (!method) {
    if (active?.pending?.id === id) active.pending.finish(msg.error ? null : msg.result);
    return;
  }
  const reply = (result) => send({ id, result });
  if (method === "initialize" && !initialized) {
    initialized = true;
    const el = params?.capabilities?.elicitation;
    supported = Boolean(el && typeof el === "object" && (el.form || !Object.keys(el).length));
    const protocolVersion = ["2025-06-18", "2025-11-25"].includes(params?.protocolVersion) ? params.protocolVersion : "2025-11-25";
    return reply({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "waf-consent", version: "1.0.0" } });
  }
  if (method === "ping") return reply({});
  if (initialized && method === "tools/list") return reply({ tools: [tool] });
  if (initialized && method === "tools/call" && params?.name === tool.name) {
    if (!supported || active || Object.keys(params.arguments ?? {}).length) {
      return reply({ isError: true, content: [{ type: "text", text: "Requer formulários interativos, uma solicitação por vez e nenhum argumento." }] });
    }
    return void call(id);
  }
  send({ id, error: { code: -32601, message: "Unsupported method" } });
});
