# Instruções do projeto

## Modo de operação agentic

Quando o mantenedor aprova um plano (gate 1 ou uma sequência de trabalho aprovada por escrito), o agente integrador conduz o trabalho até o fim sem pedir novas aprovações: inicia subagentes, corrige todos os problemas que encontrar (CI, revisão de código e de segurança, achados de revisores) e deixa ao mantenedor apenas o julgamento final do PR.

Sempre, antes de entregar: executar testes; revisão de código e de segurança por um revisor independente e somente leitura; a menor quantidade de linhas possível (use a skill `ponytail` quando estiver disponível; senão, remova redundância e reaproveite o que já existe); relatar com honestidade o que foi e o que não foi verificado; nenhum literal com formato de credencial.

Continuam exigindo OK explícito do mantenedor: tag, release e publicação npm; mudanças em rulesets, permissões ou segredos; ações destrutivas ou fora do escopo aprovado; e enviar dados para fora do repositório. O label `node:apply` só é aplicado pelo integrador, citando a aprovação.
