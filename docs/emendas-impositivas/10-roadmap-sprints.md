# 10 — Roadmap proposto

O roadmap é uma proposta de sequência após a aprovação formal da Sprint 0. Não é autorização para iniciar a Sprint 1. A sprint em execução somente começa quando os bloqueios de produto, norma local, instituição e tenant forem resolvidos.

## Sprint 1 — Núcleo, exercício, tenant e cadastros

- **Objetivo:** estabelecer fronteiras institucionais seguras e cadastros legalmente válidos.
- **Escopo:** ADR de tenant/identidade, institutions/actors/RBAC; exercício, regras por exercício, quotas quando respaldadas, mandato, unidade, beneficiário e origem; auditoria e baseline de documentos.
- **Dependências:** confirmar HabitaLegis vs. Câmara de Urânia; atos locais certificados; arquitetura e migração aprovada, owners do banco/produção; nenhuma quota codificada até jurídico assinar.
- **Entidades:** tenant, institutions, budget exercise, normative rules, mandates, actors/memberships, quotas, beneficiaries, source catalog, audit events.
- **APIs/telas previstas:** admin onboarding/configuração, exercício/norma, cadastros, convites e roles; endpoints CRUD autenticados, tenant-scoped, sem alterar o módulo atual.
- **Testes/aceite:** acesso cross-tenant negado em cada rota, RBAC deny-by-default, testes de consistência e rollback em banco isolado, migration reversível e revisão por jurídico/segurança.
- **Riscos/homologação:** evolução da sessão OIDC e segregação de poderes. Aprovação das duas instituições e proteção de dados antes de dados reais.

## Sprint 2 — Proposta e tramitação legislativa

- **Objetivo:** registrar proposição, parecer, voto/decisão e encaminhamento com autoria e documentação.
- **Escopo:** RF-LEG, workflow versionado, assinatura/protocolo e auditoria event-sourced.
- **Dependências:** rito/Regimento, prazo e conteúdo normativo certificados por exercício; Sprint 1 e identidades autorizadas.
- **Entidades:** amendment, authors, destinations, appropriation linkage, documents, legal opinions, workflow/event, filing.
- **APIs/telas:** draft, protocolo, análise, parecer, votação/aprovação, recibo de encaminhamento.
- **Testes/aceite:** duplicidade, autoria, quórum/estado local configurado, tentativas fora do rito, documentos protegidos e idempotência do protocolo.
- **Risco/homologação:** não transformar fluxo proposto em rito jurídico. Validar com secretaria legislativa, comissão e procuradoria.

## Sprint 3 — Gestão executiva e impedimentos

- **Objetivo:** tramitar recebimento, análise, plano, viabilidade e impedimento/saneamento.
- **Escopo:** RF-EXE sem execução financeira consolidada; atribuição por unidade, notificações outbox, decisões motivadas e remanejamento sob permissão normativa.
- **Dependências:** convênio institucional/processual, papéis executivos e prazos/hipóteses certificadas.
- **Entidades:** work plans, analyses, impediments, reallocations, units, notices.
- **APIs/telas:** fila de entrada, designação, plano de trabalho, análise, comunicação, saneamento, reanálise e ato.
- **Testes/aceite:** privilégio, prazos condicionais, alteração concorrente, duplicidade de mensagem e reprocessamento sem duplicação.
- **Risco/homologação:** separação de funções e vinculação de ordens entre Prefeitura e Câmara; assinatura executiva/jurídica.

## Sprint 4 — Execução financeira/física e prestação de contas

- **Objetivo:** conciliar fatos de execução sem substituir ERP oficial ou editar lançamento consolidado.
- **Escopo:** interfaces/importação, saldo, pagamentos, ajustes, transferências, restos a pagar, metas, entregas e prestação.
- **Dependências:** schema Audesp vigente; ambiente homologação; ERP/fonte contábil; regra sobre conta e aplicação direta; arquivo/temporalidade.
- **Entidades:** appropriations, source, transfers, linked-account ref, commitment, liquidation, payment, adjustment, payable, goal, delivery, accountability.
- **APIs/telas:** importação/reconciliação, ledger read/append, execução física, prestação, retorno de validação.
- **Testes/aceite:** decimal, atomicidade, contraevento, idempotência, arquivo fiscal, XSD, matching/variância e teste de restore segregado.
- **Risco/homologação:** informação duplicada ou discrepante com ERP/Audesp. Contabilidade/tesouraria assinam a conciliação antes de dados de produção.

## Sprint 5 — Transparência pública

- **Objetivo:** publicar projeção confiável e acessível de informações liberadas.
- **Escopo:** dashboard/lista/detalhe/linha do tempo/docs classificados/API versionada/CSV e data as-of.
- **Dependências:** contratos de projeção, publicação, classificação LGPD/LAI e autorização executiva/legislativa.
- **Entidades:** projeções de amendment, documents public view, audit/public events, source registry, summaries.
- **APIs/telas:** `GET /api/public/v1/...` e páginas públicas responsivas, exports allowlisted.
- **Testes/aceite:** escopo anônimo/cross-tenant, redaction, CSV injection, acessibilidade, integridade de totais, falha/atraso de origem.
- **Risco/homologação:** publicação de sigilo/PII e dados contábeis divergentes. Encarregado, controle interno e autoridade de transparência aprovam antes da abertura.

## Sprint 6 — Integrações, observabilidade e conciliação

- **Objetivo:** automatizar conectores certificados e operação com monitoramento.
- **Escopo:** Audesp/XSD, protocolo, ERP, transferências, Diário Oficial, e-mail/WhatsApp aprovado, outbox, dead-letter, reconciliação e métricas.
- **Dependências:** contratos/API homologados, owners externos, credenciais em secret manager, sandbox, política de incidentes e retenção.
- **Entidades:** integration configs, external identifiers, sync runs, delivery attempts, reconciliation case, audit.
- **APIs/telas:** admin status/retry/idempotent replay, diffs e logs mascarados.
- **Testes/aceite:** sandbox autorizado, timeout/replay, assinatura, schemas versionados, duplicidade e runbook de incidentes/recuperação.
- **Risco/homologação:** fornecedor externo sem interface oficial ou custo; qualquer automação só após autorização e piloto.

## Regras de planejamento

- Cada migration futura será do módulo novo, aditiva, tenant-aware, revisada e validada em banco descartável/isolado. Nenhuma migration existente será reescrita.
- Cada sprint tem definition of ready, threat model, dados sintéticos e critérios de reversão; rollbacks preservam lançamentos e auditoria.
- Feature flag, release por tenant, migração expand/contract e compatibilidade N-1 devem preceder ativação.
- Não carregar dados reais antes de acordo de tratamento de dados e autorização institucional.
- Exigir gate jurídico/contábil em transições com efeito legal/financeiro e gate segurança em publicação/integração.
