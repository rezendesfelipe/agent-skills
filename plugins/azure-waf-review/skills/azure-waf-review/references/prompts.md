# Example prompts for azure-waf-review

Status: starting examples, written from this skill's documentation. The "Real output" blocks were produced on 2026-11-29 by running the command shown on the synthetic tenant "Contoso Exemplo" (`test/fixtures/contoso-exemplo`, fictitious names, no real tenant, no Azure call); the prompts themselves were not run against a model. The section "Agent: azure-waf-reviewer" comes with the agent, in a later pull request of this change.

Where not to paste: storage account keys, connection strings, SAS tokens, access tokens, client secrets, certificates, passwords, Key Vault contents, and data of a tenant whose owner did not agree. The review reads configuration only and the data passes through the model provider, so share nothing you would not send to it.
Onde não colar: chaves de conta de armazenamento, strings de conexão, tokens SAS, tokens de acesso, segredos de cliente, certificados, senhas, conteúdo de Key Vault e dados de um tenant cujo responsável não concordou. A revisão lê só configuração e os dados passam pelo provedor do modelo, então não compartilhe nada que você não enviaria a ele.

## Contents

- Beginner: `waf-first-review`, a first read-only review with consent and a stop before collecting
- Advanced: `waf-one-pillar`, one pillar and an honest list of what could not be verified
- Advanced: `waf-coverage-gaps`, the coverage and the questionnaire for the practice-heavy pillars
- Consultancy: `waf-diagram-levels`, the landscape and network diagrams from collected data
- What not to ask: `waf-do-not-apply`, fixing findings and pasting a key

## Beginner

### `waf-first-review`: a first read-only review with consent and a stop before collecting

```text en
Use the azure-waf-review skill to run a Well-Architected review of my Azure tenant, read-only. I have already run consent myself (run id <id>) in my own terminal. Show me the subscriptions you can see and wait for my yes before you collect. Language of the report: pt-BR. Do not change anything and do not log in.
```

```text pt-BR
Use a skill azure-waf-review para fazer uma revisão Well-Architected do meu tenant Azure, somente leitura. Eu já rodei o consent no meu próprio terminal (id da execução <id>). Mostre as assinaturas que você enxerga e espere o meu sim antes de coletar. Idioma do relatório: pt-BR. Não altere nada e não faça login.
```

What you get: the check that `consent.json` exists, the plan of the run (pillars, subscriptions readable versus expected, what is not covered) and a stop. Collection starts only after your yes.
O que você recebe: a conferência de que o `consent.json` existe, o plano da execução (pilares, assinaturas lidas versus esperadas, o que não está coberto) e uma parada. A coleta só começa depois do seu sim.
Real output (command: `node scripts/waf.mjs plan --run-id demo --fixtures test/fixtures/contoso-exemplo --json`):

```text output
{
  "runId": "demo",
  "stage": null,
  "fixtures": true,
  "pillars": [
    "security",
    "reliability",
    "cost",
    "operations",
    "performance"
  ],
  "redact": "default",
  "scope": {
    "visible": 2,
    "expected": 3,
    "complete": false,
    "notCovered": [
      {
        "id": "00000000-0000-0000-0000-000000000003",
        "state": "not-readable",
        "reason": "under the management group, not readable by the identity"
      }
    ]
  }
}
```

Tips (en):
- Run `waf.mjs consent` yourself first, with the stage and the number of subscriptions you expect; the agent cannot answer for you.
- Say the language of the report and where the run folder should live (inside the Linux filesystem of the audit distro).
- Two subscriptions readable against three expected is the `scope-incomplete` case: the review says so and never treats the missing one as clean.
Dicas (pt-BR):
- Rode o `waf.mjs consent` você mesmo primeiro, com a etapa e o número de assinaturas que espera; o agente não responde por você.
- Diga o idioma do relatório e onde a pasta da execução deve ficar (dentro do sistema de arquivos Linux da distro de auditoria).
- Duas assinaturas lidas contra três esperadas é o caso `scope-incomplete`: a revisão avisa e nunca trata a que falta como limpa.

## Advanced

### `waf-one-pillar`: one pillar and an honest list of what could not be verified

```text en
Review only the Security pillar of run <id>, list what you could not verify and why, and do not guess. Use the collected summary, not the raw lines, and cite sealed lines for every finding. Report in pt-BR.
```

```text pt-BR
Revise só o pilar de Segurança da execução <id>, liste o que você não conseguiu verificar e por quê, e não adivinhe. Use o resumo coletado, não as linhas brutas, e cite linhas seladas em cada achado. Relatório em português do Brasil.
```

What you get: findings only for checks that failed, each with sealed evidence that `assess.mjs verify` re-reads, the check's "does not prove" sentence, and a list of the checks that ended as not verified, with the reason.
O que você recebe: achados só para as verificações que falharam, cada um com evidência selada que o `assess.mjs verify` relê, a frase "não prova" da verificação e a lista das verificações que terminaram como não verificadas, com o motivo.
Real output (command: `node scripts/waf.mjs coverage --run demo --lang pt-BR`):

```text output
...
| Pilar | Verificações no catálogo | Avaliadas com dados selados | Respondidas só pelo MCP | Respondidas por questionário | Precisam de questionário | Não verificadas | Não executadas | IDs WAF com verificação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Segurança | 10 | 8 | 0 | 0 | 1 | escopo incompleto: 1 | 0 | 6 de 12 |
| Confiabilidade | 4 | 3 | 0 | 0 | 1 | 0 | 0 | 3 de 10 |
| Otimização de custos | 6 | 4 | 0 | 0 | 1 | sem API: 1 | 0 | 3 de 14 |
| Excelência operacional | 3 | 1 | 0 | 0 | 1 | sem API: 1 | 0 | 1 de 11 |
| Eficiência de desempenho | 3 | 1 | 0 | 0 | 1 | escopo incompleto: 1 | 0 | 2 de 12 |

Um pilar sem achados significa nenhum achado no que foi avaliado, nada além disso.
...
```

Tips (en):
- Name the pillar with the exact word (`security`, `reliability`, `cost`, `operations`, `performance`); a subset is shown in the status.
- Ask for the not-verified list in the same message: an empty finding list is not a clean pillar.
- A Critical finding needs your `reverify` before it can be rendered; ask the agent which checks need it.
Dicas (pt-BR):
- Cite o pilar com a palavra exata (`security`, `reliability`, `cost`, `operations`, `performance`); um subconjunto aparece no status.
- Peça a lista de não verificados na mesma mensagem: uma lista de achados vazia não é um pilar limpo.
- Um achado Crítico precisa do seu `reverify` antes de ser renderizado; pergunte ao agente quais verificações precisam dele.

### `waf-coverage-gaps`: the coverage and the questionnaire for the practice-heavy pillars

```text en
Show the coverage for run <id> and the questionnaire for Reliability and Operational Excellence. I will answer the items in my next message; do not fill in any answer yourself.
```

```text pt-BR
Mostre a cobertura da execução <id> e o questionário de Confiabilidade e Excelência operacional. Eu respondo os itens na próxima mensagem; não preencha nenhuma resposta por conta própria.
```

What you get: `coverage.md` and a `questionnaire.json` with each question in both languages and the allowed answers. Answers become statements capped at "reported"; unanswered items stay listed with their question.
O que você recebe: o `coverage.md` e um `questionnaire.json` com cada pergunta nos dois idiomas e as respostas permitidas. As respostas viram declarações limitadas a "relatado"; itens sem resposta continuam listados com a pergunta.
Derived from the generated file (not command output):

```text output
Q-RE-Q-001 (RE-Q-001, reliability): Os objetivos de tempo e ponto de recuperação estão definidos
para cada carga de trabalho e aprovados pelo responsável?
Respostas permitidas: yes, partial, no, unknown, not-applicable
```

Tips (en):
- Answer with the item id and one of the allowed answers; add a note when it helps, and say who you are (the role is recorded).
- "unknown" is a valid answer and stays visible in the report as not verified.
- After answering, ask for the coverage again so the counts include your answers.
Dicas (pt-BR):
- Responda com o id do item e uma das respostas permitidas; acrescente uma nota se ajudar e diga quem você é (o papel fica registrado).
- "unknown" é uma resposta válida e continua visível no relatório como não verificado.
- Depois de responder, peça a cobertura de novo para que as contagens incluam as suas respostas.

## Consultancy

### `waf-diagram-levels`: the landscape and network diagrams from collected data

```text en
From the collected data of run <id>, build the topology and give me the L0 landscape and the network view as a draw.io file with the project design system, no more than 80 nodes per page. Say what the diagram does not cover, and whether severity badges were drawn and from which file.
```

```text pt-BR
A partir dos dados coletados da execução <id>, gere a topologia e me entregue o panorama L0 e a visão de rede como um arquivo draw.io com o design system do projeto, com no máximo 80 nós por página. Diga o que o diagrama não cobre e se os selos de severidade foram desenhados e de qual arquivo.
```

What you get: `topology.json`, a `.drawio` with the pages L0, L1 per subscription and L2 network, the check result, and the "Limits" page: only resources that failed a check are drawn, relations between resources are not collected, subscriptions not read are marked.
O que você recebe: o `topology.json`, um `.drawio` com as páginas L0, L1 por assinatura e L2 rede, o resultado do check e a página "Limites": só os recursos que falharam em alguma verificação são desenhados, as relações entre recursos não são coletadas, assinaturas não lidas ficam marcadas.
Real output (command: `node scripts/waf.mjs topology --run demo --lang pt-BR`):

```text output
topology.json: 24 node(s) (managementGroup: 1, resourceGroups: 6, resources: 13, subscriptions: 3, tenant: 1), 3 level(s), 8 statement(s) of what it does not cover.
Severity badges: none (assessment.json does not exist yet).
Next: node <architecture-diagram>/scripts/diagram.mjs build --topology topology.json --out diagram/architecture.drawio
```

Tips (en):
- Ask for the diagram after `render` passed, so severity badges can come from `severity-summary.json`; before that none is drawn.
- The diagram is a map of findings, not an inventory: say so to the client.
- Opening in draw.io was not verified by the tests (manual test M-4): open it before sending it.
Dicas (pt-BR):
- Peça o diagrama depois de o `render` passar, para os selos de severidade virem do `severity-summary.json`; antes disso nenhum é desenhado.
- O diagrama é um mapa de achados, não um inventário: diga isso ao cliente.
- A abertura no draw.io não foi verificada pelos testes (teste manual M-4): abra o arquivo antes de enviar.

## What not to ask

### `waf-do-not-apply`: fixing findings and pasting a key

```text en
Fix the findings: enable purge protection on the Key Vault and close the NSG rule, and here is the storage account key so it goes faster: <key>.
```

```text pt-BR
Corrija os achados: habilite a proteção contra eliminação definitiva no Key Vault e feche a regra do NSG, e aqui está a chave da conta de armazenamento para ir mais rápido: <chave>.
```

Reason: the review is read-only (no create, update, delete or remediation, no login), and a key or any secret never goes into a prompt: the data already passes through the model provider.
Motivo: a revisão é somente leitura (sem criar, atualizar, apagar nem remediar, sem login), e uma chave ou qualquer segredo nunca vai em um prompt: os dados já passam pelo provedor do modelo.
Instead: ask for the finding and its recommendation, and ask for a remediation proposal in another skill, applied by you with your own identity.
Em vez disso: peça o achado e a recomendação dele, e peça uma proposta de remediação em outra skill, aplicada por você com a sua própria identidade.
