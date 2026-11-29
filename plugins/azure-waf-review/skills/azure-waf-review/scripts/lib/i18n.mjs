// The Portuguese (Brazil) side of the engine's own texts: the twins of the check texts (catalog/pt-BR.json, kept apart from the catalog so
// its hash does not change), pillar and reason names, and the sentences of the finding stubs, the coverage annex and the topology.
// Every text is a function of data the engine already derived from sealed files; nothing here reads the tenant.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOG_DIR } from "./catalog.mjs";
import { UsageError } from "./util.mjs";

export const LANGS = ["en", "pt-BR"];
export const checkLang = (value, what = "--lang") => {
  const v = value ?? "en";
  if (!LANGS.includes(v)) throw new UsageError(`${what} is one of ${LANGS.join(", ")} (got ${JSON.stringify(v)})`);
  return v;
};

let cache = null;
/** The Portuguese twins of the catalog texts: { checkId: { title, proves, doesNotProve } }. */
export function ptCatalog() {
  if (!cache) cache = JSON.parse(readFileSync(join(CATALOG_DIR, "pt-BR.json"), "utf8").replace(/^﻿/, "")).checks;
  return cache;
}
/** title, proves and doesNotProve of a check in a language (English from the catalog itself). */
export function checkTexts(check, lang) {
  if (lang === "en") return { title: check.title, proves: check.proves, doesNotProve: check.doesNotProve };
  const t = ptCatalog()[check.id];
  if (!t) throw new Error(`catalog/pt-BR.json has no twin for ${check.id}`);
  return t;
}

export const PILLAR_NAMES = {
  en: { security: "Security", reliability: "Reliability", cost: "Cost Optimization", operations: "Operational Excellence", performance: "Performance Efficiency" },
  "pt-BR": { security: "Segurança", reliability: "Confiabilidade", cost: "Otimização de custos", operations: "Excelência operacional", performance: "Eficiência de desempenho" },
};
export const REASON_NAMES = {
  en: { "no-permission": "no permission", "scope-incomplete": "scope incomplete", "no-api": "no API", timeout: "timeout", truncated: "truncated", error: "error", unanswered: "unanswered", "needs-questionnaire": "waiting for the questionnaire" },
  "pt-BR": { "no-permission": "sem permissão", "scope-incomplete": "escopo incompleto", "no-api": "sem API", timeout: "tempo esgotado", truncated: "truncado", error: "erro", unanswered: "sem resposta", "needs-questionnaire": "aguarda o questionário" },
};

export const TXT = {
  en: {
    finding: ({ id, violations, evaluated, qh, finished, parts, proves, doesNotProve, join, incomplete }) =>
      `Check ${id} found ${violations} offender(s) among ${evaluated} evaluated by the collector (query sha256 ${qh}, finished ${finished}); the first offenders are cited from ${parts}. ${proves} It does not prove: ${doesNotProve}${join ? " The query joins another table and the size of the join's right side is not documented, so a truncated right side would show false offenders (the right side was not verified, manual test M-3)." : ""}${incomplete ? " The scope was incomplete (a subscription was not readable), so a clean result elsewhere would not count as a pass." : ""}`,
    coverage: {
      title: (run) => `# Coverage (run ${run})`, mcp: "Azure MCP: not used in this run.", stages: (s) => `Stages skipped before this run: ${s} (recorded at consent).`,
      note: "Checks in the catalog are a sample of each pillar's recommendations, not the framework. No numeric rating is given.",
      head: ["Pillar", "Checks in catalog", "Evaluated from sealed data", "Answered by MCP only", "Answered by questionnaire", "Needs questionnaire", "Not verified", "Not run", "WAF ids with a check"],
      of: (a, b) => `${a} of ${b}`, tail: "A pillar with no findings means no findings in what was evaluated, nothing more.",
      nv: "Not verified items", nvIntro: "Nothing was collected for these checks. A missing result is not a pass.", nvLine: (c, title, why) => `- ${c} (${JSON.stringify(title)}): ${why}`, question: (q) => `  - Question: ${JSON.stringify(q)}`, none: "None.",
    },
    summary: { head: ["Pillar", "Checks", "Evaluated (sealed data)", "Questionnaire", "Waiting", "Not verified (reasons)", "WAF ids with a check"] },
    scopeOut: (c, title, why) => `Not verified: ${c} (${title}): ${why}`,
    decision: (qid, c, q) => `Answer item ${qid} (${c}): ${q}`,
    topo: {
      title: (run) => `Azure tenant review: ${run}`, tenant: "Tenant", mg: "Management group", sub: (tail) => `Subscription …${tail}`, otherSubs: (n) => `Other subscriptions (${n})`, unread: (n) => `Not read (${n})`,
      notRead: "not read", layers: { L0: "Landscape", L1: "Subscription", L2: "Network" }, noRg: "(no group)",
      notCovered: {
        offenders: "Only resources that failed at least one check are in the collected data; resources that passed every check, and checks that were not verified, do not appear.",
        inventory: "The v1 catalog has no inventory check: VNets, subnets, peerings, gateways, firewalls, Private Endpoints and Private DNS zones appear only when one of them failed a check.",
        relations: "Relations between resources (peerings, private endpoints, attachments, traffic) are not collected, so the diagram has no edges.",
        counts: "Counts are of resources with a finding, not of the tenant.",
        truncated: (drawn, omitted) => `Only the ${drawn} resources with the most failing checks are drawn; ${omitted} more are omitted and counted per resource group (attribute omitted).`,
        scope: (n) => `${n} subscription(s) under the scope were not read (scope incomplete): their resources are absent.`,
        notVerified: (n, why) => `${n} check(s) were not verified (${why}); nothing was collected for them.`,
        fixtures: "Data of a fixtures run (the synthetic tenant), not of a real tenant.",
        tags: "L3 (workload by tag) is not available: tag values are pseudonymized and not collected per resource.",
      },
    },
  },
  "pt-BR": {
    finding: ({ id, violations, evaluated, qh, finished, parts, proves, doesNotProve, join, incomplete }) =>
      `A verificação ${id} encontrou ${violations} item(ns) fora do esperado entre ${evaluated} avaliados pelo coletor (consulta sha256 ${qh}, concluída em ${finished}); os primeiros itens estão citados em ${parts}. ${proves} Não prova: ${doesNotProve}${join ? " A consulta junta outra tabela e o tamanho do lado direito do join não é documentado, então um lado direito truncado mostraria itens falsos (o lado direito não foi verificado, teste manual M-3)." : ""}${incomplete ? " O escopo foi incompleto (uma assinatura não pôde ser lida), então um resultado limpo nas demais não contaria como aprovado." : ""}`,
    coverage: {
      title: (run) => `# Cobertura (execução ${run})`, mcp: "Azure MCP: não usado nesta execução.", stages: (s) => `Etapas puladas antes desta execução: ${s} (registrado no consentimento).`,
      note: "As verificações do catálogo são uma amostra das recomendações de cada pilar, não o framework. Nenhuma nota numérica é atribuída.",
      head: ["Pilar", "Verificações no catálogo", "Avaliadas com dados selados", "Respondidas só pelo MCP", "Respondidas por questionário", "Precisam de questionário", "Não verificadas", "Não executadas", "IDs WAF com verificação"],
      of: (a, b) => `${a} de ${b}`, tail: "Um pilar sem achados significa nenhum achado no que foi avaliado, nada além disso.",
      nv: "Itens não verificados", nvIntro: "Nada foi coletado para estas verificações. A falta de resultado não é uma aprovação.", nvLine: (c, title, why) => `- ${c} (${JSON.stringify(title)}): ${why}`, question: (q) => `  - Pergunta: ${JSON.stringify(q)}`, none: "Nenhum.",
    },
    summary: { head: ["Pilar", "Verificações", "Avaliadas (dados selados)", "Questionário", "Aguardando", "Não verificadas (motivos)", "IDs WAF com verificação"] },
    scopeOut: (c, title, why) => `Não verificado: ${c} (${title}): ${why}`,
    decision: (qid, c, q) => `Responder ao item ${qid} (${c}): ${q}`,
    topo: {
      title: (run) => `Revisão do tenant Azure: ${run}`, tenant: "Tenant", mg: "Grupo de gerenciamento", sub: (tail) => `Assinatura …${tail}`, otherSubs: (n) => `Outras assinaturas (${n})`, unread: (n) => `Não lidas (${n})`,
      notRead: "não lida", layers: { L0: "Panorama", L1: "Assinatura", L2: "Rede" }, noRg: "(sem grupo)",
      notCovered: {
        offenders: "Só os recursos que falharam em ao menos uma verificação estão nos dados coletados; recursos que passaram em todas as verificações, e verificações que não foram verificadas, não aparecem.",
        inventory: "O catálogo da v1 não tem verificação de inventário: VNets, sub-redes, peerings, gateways, firewalls, Private Endpoints e zonas Private DNS só aparecem quando algum deles falhou em uma verificação.",
        relations: "As relações entre recursos (peerings, private endpoints, anexos, tráfego) não são coletadas, então o diagrama não tem arestas.",
        counts: "As contagens são de recursos com achado, não do tenant.",
        truncated: (drawn, omitted) => `Só os ${drawn} recursos com mais verificações falhas são desenhados; outros ${omitted} foram omitidos e contados por grupo de recursos (atributo omitted).`,
        scope: (n) => `${n} assinatura(s) do escopo não foram lidas (escopo incompleto): os recursos delas estão ausentes.`,
        notVerified: (n, why) => `${n} verificação(ões) não foram verificadas (${why}); nada foi coletado para elas.`,
        fixtures: "Dados de uma execução com fixtures (o tenant sintético), não de um tenant real.",
        tags: "O L3 (carga de trabalho por tag) não está disponível: os valores de tag são pseudonimizados e não são coletados por recurso.",
      },
    },
  },
};
