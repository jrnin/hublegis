# 12 — Relatório final da Sprint 0

**Data de conclusão:** 6 de novembro de 2026  
**Status:** **BLOCKED** — documentação entregue; há impedimentos críticos para aprovar o produto e começar a Sprint 1.

## 1. Resumo executivo

Foi produzida uma especificação técnica e funcional do ciclo de emendas parlamentares municipais e de recursos estaduais/federais recebidos, orientada a segregação institucional, rastreabilidade financeira, auditoria, transparência e observância do fundamento legal por esfera e exercício.

O repositório atual é uma aplicação legislativa/publicação da Câmara Municipal de Urânia, não uma aplicação identificada como HabitaLegis. Não foi encontrado isolamento multi-tenant nem integração operacional com a Prefeitura; os papéis existentes são mais simples que o RBAC necessário. Por isso não é seguro declarar que o repositório é a arquitetura efetiva do HabitaLegis ou base pronta para receber o módulo.

Também há normas locais novas de Urânia: o Decreto nº 089/2026 referencia Emenda à Lei Orgânica nº 002/2026, determina regra nova para 2027 em diante e preserva o regime anterior para emendas do exercício 2026. A cópia legal consolidada e os atos orçamentários necessários para validar a regra de cada exercício ainda precisam ser certificados.

## 2. Arquitetura encontrada

- Frontend React/Vite, página administrativa/pública e Wouter; backend Node.js/Express com rotas centralizadas e domínios extraídos para pastas.
- TypeScript, PostgreSQL via Neon HTTP e Drizzle; SQL manual convive com configuração e snapshots Drizzle.
- Autenticação OIDC Replit, sessões em PostgreSQL e middleware próprio de autorização aparecem no repositório; o acoplamento e fluxos devem ser mapeados antes de RBAC novo.
- `users` contém identidade e função geral, mas não foi localizado modelo tenant/instituição que isole Câmara e Prefeitura.
- Auditoria existe em domínios específicos, notadamente Ouvidoria; armazenamento também é heterogêneo. Resend e Cloudflare são integrações existentes, mas não foram encontrados clientes Audesp/contabilidade para o módulo.
- Testes unitários e scripts E2E existem, alguns usam PGlite e browser/serviços; nenhum teste/build/typecheck foi executado nesta Sprint 0.

Referências e evidências: `01-diagnostico-arquitetural.md`.

## 3. Documentos produzidos

1. `01-diagnostico-arquitetural.md`
2. `02-matriz-normativa.md`
3. `03-requisitos-funcionais.md`
4. `04-requisitos-nao-funcionais.md`
5. `05-modelo-de-dados.md`
6. `06-fluxos-institucionais.md`
7. `07-permissoes-rbac.md`
8. `08-transparencia-publica.md`
9. `09-integracoes.md`
10. `10-roadmap-sprints.md`
11. `11-criterios-de-aceite.md`
12. `12-relatorio-final-sprint0.md`

## 4. Contagens

| Métrica | Resultado |
|---|---:|
| Requisitos funcionais | **54** |
| Requisitos não funcionais | **22** |
| Entidades de negócio propostas | **30** |
| Fluxos documentados | **5** |
| Integrações avaliadas | **9** |
| Papéis especificados | **12** |
| Critérios de aceite da Sprint 0 | **18** |
| Resultado da matriz de aceite | **8 PASS, 3 FAIL, 7 BLOCKED** |

## 5. Principais decisões

1. Separar tenant, instituição, exercício, esfera e modalidade em todas as autorizações e identificadores.
2. Tratar orçamento local e recursos transferidos estaduais/federais em trilhas diferentes, sem importar percentuais, prazos ou plataformas federais por padrão.
3. Guardar valores como decimais e registrar empenho, liquidação, pagamento, estorno, saldo e restos a pagar como fatos reconciliáveis e não sobrescrevíveis.
4. Segregar portal público, documentos internos e publicação por allowlist com classificação/anonimização antes do endpoint.
5. Fazer regras jurídicas temporais e configurações de prazo/limite dependerem de norma primária aprovada, com bloqueio `PENDENTE_DE_NORMA_LOCAL` se ausente.
6. Não presumir que integração pública use API: a publicação oficial Audesp fornece XSD 2026 e informa exigibilidade de cadastro, mas interface/autenticação/transmissão precisam ser homologadas.
7. Não iniciar implementação sem decisão se o HabitaLegis é outro produto ou se o módulo pertence ao portal de Urânia.

## 6. Matriz de riscos

| Risco | Severidade | Fato/efeito | Mitigação antes de Sprint 1 |
|---|---|---|---|
| Sistema/repositório errado ou identidade de produto indefinida | **Crítica** | Código atual é do portal legislativo de Urânia; HabitaLegis não encontrado; alterações indevidas poderiam afetar produto existente. | Sponsor identifica sistema/repositório e autorização para módulo. |
| Ausência de multi-tenancy/isolamento | **Crítica** | Não localizado tenant ou raiz institucional; Câmara e Prefeitura teriam acesso não segregado sem projeto prévio. | ADR multi-tenant, tenant-context, FK composta, threat model e teste cross-tenant antes de dados reais. |
| Rito e regras municipais incompletos | **Crítica** | ELO 002/2026 e Decreto 089/2026 estabelecem transição 2027, mas texto consolidado, 2026 histórico e atos do orçamento precisam validação. | Cópias assinadas, PPA/LDO/LOA, parecer jurídico contábil e parâmetros versionados por exercício. |
| Quota/prazo incorreto | **Alta** | Aplicar percentuais e prazos federais ao município pode produzir programação ou obrigação ilegal. | Sem default; fonte e aprovação obrigatória na configuração normativa. |
| Divergência financeira/Audesp | **Crítica** | Cadastro gerencial não é livro contábil nem envio Audesp; duplicidade e saldo incorreto comprometem prestação de contas. | Contabilidade fonte de verdade, XSD e rotina de homologação, idempotência e conciliação. |
| Dados pessoais/documentos expostos | **Crítica** | Beneficiários, arquivos, contas e dados de autor podem ser pessoais/restritos. | Privacy by design, classificação, allowlist server-side, redação, retenção e auditoria de download. |
| Autorização por papel global | **Alta** | Perfis amplos no código atual não isolam unidade/ente/fase ou segregação de funções. | RBAC + ABAC tenant/instituição/unidade/estado, identidade e auditoria. |
| Conflito de integração de sistemas atuais | **Alta** | Sessões e armazenamento possuem mais de um padrão; migrations manuais e Drizzle coexistem. | Investigar auth/persistência e manter módulo desacoplado e migration reversível. |
| Decisão judicial/comunicado mudou | **Alta** | ADPF 854 tem movimentação até 04/11/2026; obrigação depende do dispositivo/modalidade/destinatário. | Monitoramento jurídico e versão/revisão de regra antes de deploy/execução. |
| Disponibilidade/arquivamento não contratados | **Média/Alta** | Requisitos propostos de SLO/backup e retenção não equivalem a capacidade contratada. | Homologação de infraestrutura e política arquivística. |

## 7. Pendências jurídicas

- Assinar a identificação do ente alvo e decidir se a especificação é para Urânia ou outro município.
- Obter cópia oficial/assinada da Emenda à Lei Orgânica de Urânia 002/2026 e texto consolidado do art. 143-A; validar efeito transitório 2026/2027.
- Conferir inteiro teor e competências do Decreto 089/2026; leis municipais atualizadas PPA/LDO/LOA, reserva, exercício e calendário do regime de transição.
- Identificar lei local que instituiu regime anterior aplicável às emendas do orçamento 2026 e versão aprovada de cada proposta.
- Análise formal da Resolução TCESP 17/2025, SDG 28/2025, comunicados Audesp, manual julho/2026 e decisões atuais no STF (incluindo andamento da ADPF 854 em 04/11/2026).
- Parecer sobre aplicação de LC 210/2024 por modalidade, conta bancária, MROSC, transparência, LGPD, temporalidade e recursos estaduais/federais.
- Designar autoridades e responsabilidades entre Legislativo, Executivo, contabilidade, controle interno, procuradorias e controlador de dados.

## 8. Pendências técnicas

- Decidir aplicação/reposição do código atual e desenhar tenant, instituição e isolamento multi-institucional.
- Definir IAM e fluxos de sessão/RBAC, segregação de funções e provisionamento de usuários externos.
- Confirmar dono dos dados e fonte de verdade de cada fase financeira, diretório/ERP, importação e divergências.
- Aprovar esquema XSD Audesp, autenticação, entrega, validação, protocolo e homologação.
- Definir versionamento/migration do novo módulo sem alterar schema legado; manter migrations estritamente aditivas e reversíveis.
- Definir política de arquivos, classificação, scanning, R2/storage, retenção, restauração, public views e URLs privadas.
- Formalizar SLA/SLI, RPO/RTO, capacidade, observabilidade, suporte, incident response e custo.
- Mapear campos de API/transparência, formas de assinatura/protocolo, requisito de acessibilidade e versão de auditoria.
- Delimitar testes locais descartáveis/sandboxes; não se executaram comandos potencialmente conectados a DB/integrações.

## 9. Resultado dos critérios

**8 PASS:** documentação, diagnóstico estático, fontes base registradas, contagens/artefatos, RNFs mensuráveis, modelos/fluxos/RBAC/transparência/roadmap, nenhuma operação proibida nesta atividade e nenhum dado pessoal real acessado.

**3 FAIL:** identidade produto–repo não alinhada; tenant/segregação Câmara–Prefeitura não localizado; RBAC existente não atende o escopo proposto.

**7 BLOCKED:** pacote de normas locais completo, jurídico das decisões STF/Audesp, integrações contábeis homologadas, auditoria global, build/testes de ambiente seguro, prontidão normativa/técnica e autorização de Sprint 1.

Detalhes e método verificável: `11-criterios-de-aceite.md`.

## 10. Confirmação de escopo e recomendação

- A Sprint 0 **não modificou módulos existentes**. Somente os doze documentos Markdown em `docs/emendas-impositivas/` foram criados neste trabalho.
- Nesta atividade, não foram executadas migrations, seeds, alterações no banco, escrita em storage, integração externa, build, testes, typecheck, alteração de secrets, mudança de deploy, reinício de workflow ou deploy.
- Mudanças preexistentes no working tree pertencem ao contexto anterior; este trabalho não as alterou.
- Não houve consulta a registros de pessoas nem a banco de produção.
- Fontes jurídicas foram levantadas até 06/11/2026, mas não houve parecer ou validação oficial das duas instituições.

**Recomendação para a Sprint 1:** não iniciar ainda. Solicitar ao sponsor, em uma decisão formal: (1) qual produto/repositório é o HabitaLegis; (2) município(s) e instituições abrangidos; (3) cópias normativas consolidadas por exercício; (4) confirmação de tenancy/RBAC e identidade; (5) responsáveis por contabilidade/Audesp e ambientes de homologação. Após resolver AC-04, AC-05, AC-06, AC-07 e AC-08 e obter aprovação expressa deste relatório, reavaliar status e propor Sprint 1. Nenhuma Sprint 1 foi iniciada automaticamente.
