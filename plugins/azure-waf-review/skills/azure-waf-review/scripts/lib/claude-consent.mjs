// Local, opt-in Claude Code form adapter. The model can request a dialog,
// but neither the scope nor any answer comes from tool arguments.
import { runConsent, screenSafe, parseExpectedSubs } from "./consent.mjs";
import { isolatedProfileProblem } from "./platform.mjs";
import { checkRunId, GUID_RE } from "./util.mjs";

function selected(accounts, tenant, filter) {
  if (!Array.isArray(accounts) || !GUID_RE.test(tenant)) throw new Error("login");
  const ids = new Set();
  const other = new Set();
  for (const account of accounts) {
    if (typeof account.name !== "string" || !account.name.toLowerCase().includes(filter)) continue;
    if (!GUID_RE.test(account.tenantId) || !GUID_RE.test(account.id)) throw new Error("scope");
    if (account.tenantId.toLowerCase() !== tenant) {
      other.add(account.tenantId.toLowerCase());
      continue;
    }
    if (account.state !== "Enabled") throw new Error("disabled");
    ids.add(account.id.toLowerCase());
  }
  if (!ids.size) throw new Error("empty");
  return { subscriptions: [...ids].sort().join(","), other: other.size };
}

const field = (title) => ({ type: "string", title });
export async function consentDialog(ctx, form) {
  if (ctx.platform !== "linux" || isolatedProfileProblem({ env: ctx.env, platform: ctx.platform })) throw new Error("profile");
  const { runId, stage, filter } = await form(
    "Auditoria Azure em modo estrito. Buscar assinaturas pelo nome no tenant ativo do perfil isolado? Use prod se houver produção. Não digite credenciais.",
    { runId: field("Identificador da execução"), stage: { ...field("Etapa"), enum: ["nonprod", "prod"] }, filter: field("Parte do nome da assinatura") });
  checkRunId(runId, "runId");
  if (!["nonprod", "prod"].includes(stage) || typeof filter !== "string" || !filter.trim() || filter.length > 100) throw new Error("scope");
  const match = filter.trim().toLowerCase();
  const { transport } = ctx;
  const show = await transport.azRead(["az", "account", "show", "--output", "json"]);
  const tenant = show.body?.tenantId?.toLowerCase();
  if (show.status !== 200 || !GUID_RE.test(tenant)) throw new Error("login");
  const list = await transport.azRead(["az", "account", "list", "--all", "--output", "json"]);
  if (list.status !== 200) throw new Error("login");
  const { subscriptions, other } = selected(list.body, tenant, match);
  const count = subscriptions.split(",").length;
  const { expected } = await form(
    `Tenant ativo …${tenant.slice(-4)}. Filtro "${screenSafe(match)}". Encontradas ${count} assinaturas neste tenant. Outros tenants com correspondências no perfil: ${other}. Eles NÃO serão incluídos. Faça uma execução separada para cada tenant. Confira a quantidade no inventário da empresa antes de prosseguir.`,
    { expected: field("Quantidade esperada neste tenant") });
  if (parseExpectedSubs(expected) !== count) throw new Error("count");

  // Recheck discovery on the engine's own reads, before the scope goes to ARG.
  const pinned = { ...transport, async azRead(vector) {
    const r = await transport.azRead(vector);
    if (vector[1] === "account" && r.status === 200) {
      if (vector[2] === "show" && r.body?.tenantId?.toLowerCase() !== tenant) throw new Error("changed");
      if (vector[2] === "list" && selected(r.body, tenant, match).subscriptions !== subscriptions) throw new Error("changed");
    }
    return r;
  } };
  let preview = "";
  const io = {
    print(message) { preview = message; },
    async ask(question) {
      const { answer } = await form(preview ? preview + "\n\n" + question : question, { answer: field("Digite a confirmação exata ou cancele") });
      preview = "";
      if (typeof answer !== "string") throw new Error("cancelled");
      return answer;
    },
  };
  const result = await runConsent({ ...ctx, transport: pinned, io, args: { runId, stage, expectedSubs: expected, subscriptions, redact: "strict" } });
  if (!result.ok) throw new Error(result.reason);
  return { runId, stage, count, otherTenants: other, redact: "strict" };
}
