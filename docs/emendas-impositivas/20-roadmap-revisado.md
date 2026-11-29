# 20 — Roadmap revisado após Sprint 0.1

**Status:** proposta para avaliação, não autorização de execução.
**Arquitetura orientadora:** serviço do domínio de Emendas separado do portal da Câmara, instalação isolada por município/par institucional, contratos versionados para intercâmbio. O portal atual não é convertido em SaaS multi-tenant nem recebe mudanças por este roadmap.

## Condições globais antes de abrir Sprint 1

1. Autorização expressa do responsável após este relatório; escolher repositório/ambiente do serviço e responsáveis de produto/engenharia.
2. Câmara e Prefeitura nomeiam patrocinadores, controladores/operadores, IAM owners, donos dos dados, contabilidade, controle interno e transparência.
3. Aprovar ADR `15`, threat model, limite de implantação e organização/tenant, identity trust e política de arquivos.
4. Delimitar uso de Urânia como instalação piloto e confirmar que a primeira entrega usará apenas dados sintéticos até aceite jurídico e institucional.
5. Preparar build e testes comprovadamente isolados, sem conexão a produção; definir banco descartável e storage sem efeitos externos.
6. Definir caminho de persistência/migrations somente no repositório novo, com revisão, backup e rollback testável; não alterar o schema/DB do portal atual.
7. Antes de qualquer quota, prazo, transição, votação ou workflow real: certificar fontes em `18` e obter parecer jurídico/contábil. Até lá usar apenas fixture sintética e regra explicitamente marcada como não aplicável.
8. Integração Audesp/ERP segue bloqueada até homologação descrita em `19`; Sprint 1 não pode escrever ou transmitir a sistemas oficiais.

## Sprint 1 — fronteira segura e cadastros mínimos

**Gate de entrada:** condições globais 1–6 aprovadas. **Gate jurídico:** não habilitar processos ou parâmetros reais sem condição 7.

- Criar serviço/repositório separado somente após autorização; boundary por instalação municipal e organizações, identity/membership, autorização deny-by-default, audit-event mínimo e catálogo/exercício sem regras legais não comprovadas.
- Criar esquema/migrations apenas no banco do serviço isolado e aprovado; não compartilhar as tabelas do portal.
- Prova automatizada de acesso cruzado Câmara–Prefeitura, documento/API/job/export, revogação de membership, concorrência, idempotência e rollback em ambiente sintético descartável.
- Não implementar movimentação financeira, publicação pública, integração ERP/Audesp ou concessão de valores legais reais.

## Sprints condicionais

| Etapa | Objetivo e escopo eventual | Gate obrigatório |
|---|---|---|
| 2 — tramitação legislativa | Proposição, autores, ato de aprovação, referência de orçamento, recibo de encaminhamento e histórico. | Lei Orgânica/Regimento, exercícios, papéis e ato de assinatura certificados. |
| 3 — análise executiva | Recebimento, plano, análise, impedimento, comunicação e decisão de remanejamento em nome da autoridade competente. | Decreto 089, ELO, LDO e prazos por exercício assinados; Câmara e Executivo aprovam responsabilidades. |
| 4 — execução financeira/física | Importação/reconciliação, ledger, metas, pagamentos, restituições e prestação. | ERP/contabilidade/Audesp homologados; dados canônicos e controle financeiro assinados. |
| 5 — transparência | Vistas públicas allowlisted, documentos revisados, timeline e exportações. | LGPD/LAI, política de classificação, autoridade publicadora e teste de vazamento aprovados. |
| 6 — integrações | Conectores autorizados, outbox, retries, relatórios de divergência e observabilidade. | Sandbox, API/formatos contratuais, credenciais em secret manager e owners externos aprovados. |

## Reutilizável versus específico

- **Reutilizável no produto:** serviço modular, contrato de eventos, authorization policy engine, auditoria, conectores versionados, documentação e suíte de testes sintéticos.
- **Específico da instalação:** município, instituições, regras e calendários, exercícios, RCL, programas/dotações, membros, unidades, ERP, identificação de atos, storage e aprovadores.
- **Dependência opcional:** integração com portal de Urânia; só com autorização e contrato, sem compartilhar banco ou sessão.

## Isolamento, entrega e reversão

- Um par institucional por instalação inicialmente; provisionamento e banco/objetos separados por configuração aprovada. Compartilhamento entre instalações desabilitado por padrão.
- Expand/contract somente em base isolada; toda migration revisada e ensaiada em descarte, backup e verificação de integridade. Não executar `db:push` no portal ou no banco de produção.
- Feature flag mantém serviço desligado ao público; desativar conector sem apagar inbox/outbox; consumir de novo usando idempotência.
- Reversão interrompe novos comandos, mantém atos e auditoria em modo de leitura restrito, reconcilia eventos e só então restaura snapshot aprovado. Nunca remover lançamento financeiro/histórico por rollback.
- Homologação: aprovação institucional, jurídico, contábil, segurança, acessibilidade e transparência conforme etapa.

**Decisão de andamento:** não abrir Sprint 1 até autorização expressa do responsável; este documento só informa pré-requisitos e fronteiras.
