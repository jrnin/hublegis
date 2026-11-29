# HubLegis — Ouvidoria & e-SIC: auditoria e Sprint 1

## Escopo e conclusão

Esta entrega implementa somente a fundação administrativa da Sprint 1. Ela não cria entradas públicas de cidadãos, manifestações, tramitação operacional, notificações, IA, transcrição de áudio ou relatórios avançados. As funcionalidades legislativas existentes foram mantidas.

Ao concluir a Sprint 1, a migration aditiva estava preparada, mas ainda não havia sido aplicada. A atualização da Sprint 2, registrada abaixo, descreve a aplicação no banco de desenvolvimento.

## Auditoria da arquitetura existente

- **Interface:** React com TypeScript, Vite e Wouter.
- **Servidor:** Express com TypeScript.
- **Persistência:** PostgreSQL acessado por Drizzle e Neon HTTP.
- **Autenticação e papéis globais:** sessão/autenticação existente e papéis `admin`, `councilor` e `executive`. A implementação preserva esses papéis e acrescenta autorizações funcionais próprias do módulo, verificadas no servidor.
- **Arquivos:** armazenamento de objetos já utilizado pelo projeto; a Sprint 1 não adiciona anexos.
- **Auditoria:** havia trilhas específicas de algumas funcionalidades, mas não um registro geral append-only para alterações administrativas deste módulo.
- **Migrações:** o projeto já usa uma migration inicial e registra migrações pelo journal do Drizzle. A aplicação de migrations em produção é manual; não foi executada nesta entrega.

## Modelo criado

A migration `migrations/0001_ouvidoria_esic_foundation.sql` cria 13 tabelas:

1. `ouvidoria_manifestation_types`
2. `ouvidoria_administrative_units`
3. `ouvidoria_subjects`
4. `ouvidoria_categories`
5. `ouvidoria_subject_categories`
6. `ouvidoria_unit_subjects`
7. `ouvidoria_unit_users`
8. `ouvidoria_module_roles`
9. `ouvidoria_protocol_configurations`
10. `ouvidoria_deadline_rules`
11. `ouvidoria_workflow_states`
12. `ouvidoria_workflow_transitions`
13. `ouvidoria_audit_events`

Há chaves estrangeiras e índices únicos para códigos, relações e versões de prazos. As alterações administrativas registram eventos junto com a gravação de configuração. Um trigger impede editar ou apagar eventos de auditoria.

Os dados iniciais incluem sete tipos, dois prefixos de protocolo, 19 estados e 31 transições de referência. As regras de prazo são cadastradas pelo administrador, justificadas e versionadas; nenhum prazo legal local é presumido.

Papéis funcionais definidos: `OUVIDORIA_ADMIN`, `OUVIDORIA_GESTOR`, `OUVIDORIA_ATENDENTE`, `SIC_GESTOR`, `SIC_ATENDENTE`, `UNIT_RESPONSIBLE` e `AUDITOR`. O `admin` global continua podendo administrar o módulo. A tela de cadastros e sua API exigem administração funcional; a auditoria também pode ser consultada por `AUDITOR`.

## Interface e API

A página `/ouvidoria-esic` oferece:

- Tipos de manifestação configuráveis, com ativação/inativação.
- Unidades, assuntos e categorias.
- Vínculos entre unidades e assuntos, e entre assuntos e categorias.
- Atribuições de unidades e papéis funcionais a usuários que já existem no HubLegis.
- Regras de prazo versionadas e configurações de protocolo.
- Estados e transições iniciais, em modo de consulta.
- Consulta da auditoria para papéis autorizados.

As APIs administrativas ficam sob `/api/admin/ouvidoria-esic`. O endpoint `/access` informa permissões sem expor a lista de usuários; `/config` exige administrador do módulo; `/audit` aplica autorização própria. As alterações são validadas no servidor. Cadastros são inativados ou revogados em vez de apagados.

Não há criação de contas nesta tela. Administradores selecionam contas existentes; o cadastro de usuários e o fluxo seguro de convite permanecem no sistema atual.

## Protocolos, prazos e estados

Os helpers em `server/ouvidoriaEsic/domain.ts` geram códigos com aleatoriedade criptográfica, aceitam o prefixo configurado, produzem chaves de acesso fortes e armazenam apenas o hash quando usados. Também validam transições e calculam uma data-base de prazo sem assumir calendário de dias úteis.

Esses helpers ainda não constituem um fluxo de atendimento: esta Sprint não cria uma tabela de manifestações, não persiste chaves de acesso, não aplica unicidade de protocolo por manifestação e não executa transições. Esses controles precisam ser concluídos junto com a entrada pública e o registro de manifestações em uma Sprint posterior.

## Migrações e operação segura — estado ao concluir a Sprint 1

- Migration incremental registrada em `migrations/meta/_journal.json`.
- Rollback separado em `migrations/0001_ouvidoria_esic_foundation_down.sql`.
- O rollback aborta se detectar auditoria, cadastros ou relações adicionais, ou se as configurações seed tiverem sido alteradas.
- Na conclusão da Sprint 1, nenhuma migration havia sido aplicada; nenhum dado foi modificado naquela entrega.
- O snapshot existente (`migrations/meta/0000_snapshot.json`) já diverge do schema atual em uma tabela legislativa. Ao verificar a geração do Drizzle, a ferramenta perguntou se `situacao` em `legislative_activities` era coluna nova ou renomeação de `needs_approval`. Essa alteração não foi aceita nem incorporada, pois está fora do escopo. Antes de gerar migrations futuras, reconcilie essa divergência e atualize o snapshot; não aceite uma renomeação automática sem revisar os dados.
- A migration SQL foi revisada estaticamente, mas não foi executada contra PostgreSQL. Antes da aplicação em qualquer ambiente, faça backup, aplique primeiro em desenvolvimento/QA e valide os objetos criados. O rollback também não foi executado.

## Verificação da Sprint 1

| Verificação | Resultado |
| --- | --- |
| `npm run test:ouvidoria-esic` | Aprovado: 6 testes |
| `npm run build` | Aprovado. O Vite avisa que o `caniuse-lite` está antigo e que há um chunk grande; isso não bloqueou o build. |
| `npm run check` | Não aprovado: 442 diagnósticos TypeScript em 45 arquivos do projeto. Nenhum diagnóstico foi apontado nos novos arquivos do módulo nem em `shared/schema.ts`. Não houve uma medição anterior à mudança; portanto, não é possível afirmar que todos os diagnósticos já existiam antes desta entrega. |
| Lint | Não executado: não há script de lint configurado em `package.json`. |
| Workflow `Start application` | Reiniciado; o servidor iniciou e abriu a porta 5000. |
| Preview autenticado | Não verificado. A captura chegou à tela de login; a ferramenta de preview não tem uma sessão autenticada. |

## Próxima etapa sugerida na conclusão da Sprint 1

O fluxo público seguro sugerido para a etapa seguinte está implementado na Sprint 2, descrita abaixo.

## Sprint 2 — entrada pública e tramitação segura

- O portal público canônico está em `/ouvidoria`; `/manifestacoes` encaminha para esse fluxo. As migrations e o contrato público estão documentados em `docs/ouvidoria-esic-sprint2.md`.
- O protocolo tem índice único no banco. A chave é exibida no comprovante uma única vez e persistida somente como SHA-256; a identidade fica numa tabela separada e não é criada para manifestações anônimas.
- O prazo usa a regra oficial vigente específica do tipo ou a regra geral do domínio. Sem migration, configuração ou prazo aplicável, o sistema bloqueia o recebimento; nenhum prazo legal é presumido.
- A equipe atende em `/ouvidoria-esic/atendimento`. A fila, os detalhes e as transições aplicam os papéis funcionais e os vínculos de unidade no servidor. Notas internas permanecem na auditoria e notas públicas entram na timeline consultável.
- As transições seguem a máquina de estados e usam atualização condicional; ações restritas à administração e estados de destino não configurados são recusados. A prorrogação ainda não tem uma ação de atendimento.

## Verificação da Sprint 2

| Verificação | Resultado |
| --- | --- |
| `npm run test:ouvidoria-esic` | Aprovado: 46 testes, incluindo API pública com PostgreSQL/PGlite, regras de domínio e atendimento de equipe com PostgreSQL/PGlite. |
| `npm run test:ouvidoria-e2e` | Aprovado: 3/3 fluxos de teclado em celular, tablet e desktop. |
| `npm run build` | Aprovado. Permanecem os avisos de dados do Browserslist desatualizados e de chunk grande. |
| `npm run check` | O check global continua reprovado com 442 diagnósticos em 46 arquivos; não há diagnósticos nos arquivos deste módulo. |
| Banco ligado ao aplicativo | Nenhuma migration foi aplicada; o fluxo integrado com migrations existe somente nos testes isolados. Produção não foi alterada. |
| Preview `/manifestacoes` | Verificado: encaminha ao portal `/ouvidoria`; não houve erros no console do navegador. |
| Ativação do recebimento | Depende de aplicar as migrations no destino confirmado e cadastrar prazos e destinos oficiais; não se presume prazo legal. |

## Configuração oficial de prazos — desenvolvimento, 02/10/2026

O responsável confirmou a adoção das normas gerais federais para a Câmara de Espinosa/MG, sem informar regra local diferente:

| Domínio | Prazo inicial | Prorrogação | Fonte oficial |
| --- | --- | --- | --- |
| Ouvidoria, todos os tipos | 30 dias | Uma única vez, por 30 dias, mediante justificativa | [Lei 13.460/2017, art. 16](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm) |
| e-SIC, todos os tipos | Acesso imediato quando disponível; caso contrário, até 20 dias | Mais 10 dias, mediante justificativa expressa e ciência do requerente | [Lei 12.527/2011, art. 11, §§ 1º e 2º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm) |

Foram incluídas duas regras gerais, versão 1, com vigência no instante do cadastro, exigência de justificativa e referência legal completa. Os registros são os mesmos consultados pela tela administrativa; não houve criação de uma configuração paralela nem alteração de prazos anteriores.

Como não havia sessão administrativa disponível, a inclusão foi feita diretamente no banco de **desenvolvimento**, em uma única operação atômica com dois eventos `DEADLINE_RULE_CREATED`. A autoria administrativa foi deixada nula, e a origem e a autorização foram registradas nos metadados, sem atribuir a execução a um usuário que não a realizou. O banco da aplicação foi confirmado como o mesmo destino de desenvolvimento antes da gravação. Produção não foi alterada; a interface administrativa autenticada ainda não foi verificada.

O responsável escolheu destinos por setor, em vez de atendimento geral, e informou **Contabilidade, Licitação, Administração e Financeiro** para ambos os serviços, com o assunto **Outros**. Foram cadastradas quatro unidades, um assunto e quatro vínculos ativos, em outra operação atômica com nove eventos de auditoria e a mesma identificação explícita de origem. Não foram inventadas categorias, contas, atribuições de usuários ou divisões adicionais.

### Verificação do recebimento liberado

- A configuração pública da aplicação de desenvolvimento retornou os sete tipos com `registrationAvailable: true`.
- Os quatro setores retornaram o assunto “Outros” na API pública de destinos.
- Os três fluxos públicos foram exercitados contra a aplicação em execução, sem substituir banco, API ou regras por fixtures:
  - Reclamação identificada: HTTP 201, protocolo, chave e prazo de 30 dias.
  - Denúncia anônima: HTTP 201, protocolo, chave e prazo de 30 dias.
  - Acesso à informação identificado: HTTP 201, protocolo, chave e prazo de 20 dias.
- A consulta com as credenciais de cada recibo retornou HTTP 200, setor, estado, prazo e a movimentação pública “Manifestação registrada.”; a mesma consulta com chave incorreta retornou HTTP 404. Não foram expostos dados pessoais, descrição operacional, hash ou chave na consulta.
- A persistência foi conferida: snapshots de 30 + 30 e 20 + 10, hashes de chave presentes, prazo inicial preservado e eventos públicos de recebimento.
- `npm run test:ouvidoria-esic`: **52 testes aprovados**, incluindo tramitação pela equipe e acompanhamento público sem exposição de notas internas em PostgreSQL isolado.
- A checagem TypeScript isolada do novo verificador foi aprovada. Não foi repetida a checagem global, cujo problema já está registrado separadamente; não houve alteração de código da aplicação nem dependências.
- Preview público `/ouvidoria` verificado com captura da página inteira: os dois serviços e a consulta estão visíveis, sem erro no console. A tela administrativa autenticada não foi verificada.

O verificador operacional está em `scripts/verify-ouvidoria-development.ts`. Para executá-lo deliberadamente no desenvolvimento:

```sh
npx tsx scripts/verify-ouvidoria-development.ts --confirm-development-test-records
```

Ele usa somente `REPLIT_DEV_DOMAIN` terminado em `.replit.dev`, respeita a limitação de tentativas da API e mantém as chaves apenas em memória. **Cada execução cria três manifestações técnicas e sua auditoria; não execute repetidamente sem necessidade.** A primeira verificação precisou corrigir a comparação de duas representações equivalentes de timestamp no teste, deixando um registro adicional. Ao concluir esta entrega, havia quatro manifestações claramente identificadas como teste técnico em desenvolvimento; elas foram preservadas, sem exclusão de registros ou auditoria. Produção permanece inalterada.